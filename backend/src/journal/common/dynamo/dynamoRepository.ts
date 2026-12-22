import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
  type DynamoDBDocumentClient,
} from "@aws-sdk/lib-dynamodb";
import { env } from "@/journal/common";
import { documentClient } from "./documentClient";
import { partitionKey } from "./keys";

const INTERNAL_ATTRIBUTES = ["PK", "SK", "rev"] as const;

export interface StoredItem {
  PK: string;
  SK: string;
  rev: number;
}

export interface UpdateSpec {
  set?: Record<string, unknown>;
  remove?: readonly string[];
  add?: Record<string, Set<string>>;
  deleteFrom?: Record<string, Set<string>>;
}

function isConditionalCheckFailed(error: unknown): boolean {
  return error instanceof Error && error.name === "ConditionalCheckFailedException";
}

export class DynamoRepository {
  protected readonly client: DynamoDBDocumentClient = documentClient();
  protected readonly tableName: string = env().tableName;
  protected readonly pk: string;

  constructor(userId: string) {
    if (!userId) throw new Error("Repository needs a user id.");
    this.pk = partitionKey(userId);
  }

  protected async queryPrefix<T extends StoredItem>(
    prefix: string,
    options: { descending?: boolean } = {},
  ): Promise<T[]> {
    const items: T[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const result = await this.client.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: "#pk = :pk AND begins_with(#sk, :prefix)",
          ExpressionAttributeNames: { "#pk": "PK", "#sk": "SK" },
          ExpressionAttributeValues: { ":pk": this.pk, ":prefix": prefix },
          ScanIndexForward: options.descending !== true,
          ...(startKey ? { ExclusiveStartKey: startKey } : {}),
        }),
      );
      items.push(...((result.Items ?? []) as T[]));
      startKey = result.LastEvaluatedKey;
    } while (startKey);
    return items;
  }

  protected async getItem<T extends StoredItem>(sk: string): Promise<T | null> {
    const result = await this.client.send(new GetCommand({ TableName: this.tableName, Key: { PK: this.pk, SK: sk } }));
    return (result.Item as T | undefined) ?? null;
  }

  protected async putNew(item: Record<string, unknown>): Promise<boolean> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: { ...item, PK: this.pk, rev: 0 },
          ConditionExpression: "attribute_not_exists(SK)",
        }),
      );
      return true;
    } catch (error) {
      if (isConditionalCheckFailed(error)) return false;
      throw error;
    }
  }

  protected async putItem(item: Record<string, unknown>, expectedRev?: number): Promise<boolean> {
    const nextRev = (expectedRev ?? -1) + 1;
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: { ...item, PK: this.pk, rev: nextRev },
          ...(expectedRev === undefined
            ? {}
            : {
                ConditionExpression: "#rev = :rev",
                ExpressionAttributeNames: { "#rev": "rev" },
                ExpressionAttributeValues: { ":rev": expectedRev },
              }),
        }),
      );
      return true;
    } catch (error) {
      if (isConditionalCheckFailed(error)) return false;
      throw error;
    }
  }

  protected async updateItem<T extends StoredItem>(
    sk: string,
    spec: UpdateSpec,
    options: {
      condition?: string;
      conditionNames?: Record<string, string>;
      conditionValues?: Record<string, unknown>;
    } = {},
  ): Promise<T | null> {
    const names: Record<string, string> = { "#rev": "rev", ...(options.conditionNames ?? {}) };
    const values: Record<string, unknown> = { ":one": 1, ...(options.conditionValues ?? {}) };
    const sets: string[] = ["#rev = if_not_exists(#rev, :zero) + :one"];
    const removes: string[] = [];
    values[":zero"] = 0;

    let index = 0;
    for (const [attribute, value] of Object.entries(spec.set ?? {})) {
      if (value === undefined) continue;
      names[`#s${index}`] = attribute;
      values[`:s${index}`] = value;
      sets.push(`#s${index} = :s${index}`);
      index += 1;
    }

    let removeIndex = 0;
    for (const attribute of spec.remove ?? []) {
      names[`#r${removeIndex}`] = attribute;
      removes.push(`#r${removeIndex}`);
      removeIndex += 1;
    }

    const adds: string[] = [];
    let addIndex = 0;
    for (const [attribute, value] of Object.entries(spec.add ?? {})) {
      if (value.size === 0) continue;
      names[`#a${addIndex}`] = attribute;
      values[`:a${addIndex}`] = value;
      adds.push(`#a${addIndex} :a${addIndex}`);
      addIndex += 1;
    }

    const deletes: string[] = [];
    let deleteIndex = 0;
    for (const [attribute, value] of Object.entries(spec.deleteFrom ?? {})) {
      if (value.size === 0) continue;
      names[`#d${deleteIndex}`] = attribute;
      values[`:d${deleteIndex}`] = value;
      deletes.push(`#d${deleteIndex} :d${deleteIndex}`);
      deleteIndex += 1;
    }

    const expression = [
      `SET ${sets.join(", ")}`,
      ...(removes.length > 0 ? [`REMOVE ${removes.join(", ")}`] : []),
      ...(adds.length > 0 ? [`ADD ${adds.join(", ")}`] : []),
      ...(deletes.length > 0 ? [`DELETE ${deletes.join(", ")}`] : []),
    ].join(" ");

    try {
      const result = await this.client.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { PK: this.pk, SK: sk },
          UpdateExpression: expression,
          ConditionExpression: options.condition ?? "attribute_exists(SK)",
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ReturnValues: "ALL_NEW",
        }),
      );
      return (result.Attributes as T | undefined) ?? null;
    } catch (error) {
      if (isConditionalCheckFailed(error)) return null;
      throw error;
    }
  }

  protected async deleteItem(sk: string, options: { requireExisting?: boolean } = {}): Promise<boolean> {
    try {
      await this.client.send(
        new DeleteCommand({
          TableName: this.tableName,
          Key: { PK: this.pk, SK: sk },
          ...(options.requireExisting === false ? {} : { ConditionExpression: "attribute_exists(SK)" }),
        }),
      );
      return true;
    } catch (error) {
      if (isConditionalCheckFailed(error)) return false;
      throw error;
    }
  }

  protected strip<T>(item: StoredItem): T {
    const copy: Record<string, unknown> = { ...item };
    for (const attribute of INTERNAL_ATTRIBUTES) delete copy[attribute];
    return copy as T;
  }
}
