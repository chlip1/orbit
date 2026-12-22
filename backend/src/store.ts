import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { Snapshot } from "@orbit/protocol";
import {
  normalizeExpense,
  normalizePayment,
  type Basket,
  type Comment,
  type Expense,
  type LogEntry,
  type Member,
  type Payment,
} from "./model.js";

const GROUP_PK = "GROUP#main";

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

type Kind = "MEMBER" | "EXPENSE" | "PAYMENT" | "LOG" | "BASKET" | "COMMENT" | "TRIP";

const LOG_LIMIT = 500;

export type { Snapshot };

const strip = <T>(item: Record<string, unknown>): T => {
  const { PK: _pk, SK: _sk, kind: _kind, ...rest } = item;
  return rest as T;
};

export class Store {
  constructor(private readonly table: string) {}

  async snapshot(): Promise<Snapshot> {
    const items: Record<string, unknown>[] = [];
    let cursor: Record<string, unknown> | undefined;
    do {
      const page = await client.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: { ":pk": GROUP_PK },
          ExclusiveStartKey: cursor,
        }),
      );
      items.push(...((page.Items ?? []) as Record<string, unknown>[]));
      cursor = page.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (cursor);

    const snapshot: Snapshot = { members: [], expenses: [], payments: [], log: [], baskets: [], comments: [] };
    for (const item of items) {
      if (item.kind === "MEMBER") snapshot.members.push(strip<Member>(item));
      if (item.kind === "EXPENSE") snapshot.expenses.push(normalizeExpense(strip<Expense>(item)));
      if (item.kind === "PAYMENT") snapshot.payments.push(normalizePayment(strip<Payment>(item)));
      if (item.kind === "LOG") snapshot.log.push(strip<LogEntry>(item));
      if (item.kind === "BASKET") snapshot.baskets.push(strip<Basket>(item));
      if (item.kind === "COMMENT") snapshot.comments.push(strip<Comment>(item));
    }
    snapshot.members.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    snapshot.baskets.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    snapshot.comments.sort((a, b) => a.at.localeCompare(b.at));
    snapshot.log.sort((a, b) => b.at.localeCompare(a.at));
    snapshot.log = snapshot.log.slice(0, LOG_LIMIT);
    return snapshot;
  }

  async memberIds(): Promise<Set<string>> {
    const { members } = await this.snapshot();
    return new Set(members.map(member => member.id));
  }

  async get<T>(kind: Kind, id: string): Promise<T | null> {
    const result = await client.send(
      new GetCommand({ TableName: this.table, Key: { PK: GROUP_PK, SK: `${kind}#${id}` } }),
    );
    return result.Item ? strip<T>(result.Item) : null;
  }

  async put(kind: Kind, value: { id: string; [key: string]: unknown }): Promise<void> {
    await client.send(
      new PutCommand({ TableName: this.table, Item: { PK: GROUP_PK, SK: `${kind}#${value.id}`, kind, ...value } }),
    );
  }

  async remove(kind: Kind, id: string): Promise<boolean> {
    const result = await client.send(
      new DeleteCommand({ TableName: this.table, Key: { PK: GROUP_PK, SK: `${kind}#${id}` }, ReturnValues: "ALL_OLD" }),
    );
    return Boolean(result.Attributes);
  }
}
