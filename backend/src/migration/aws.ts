import {
  CognitoIdentityProviderClient,
  ListUsersCommand,
  type UserType,
} from "@aws-sdk/client-cognito-identity-provider";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";
import type { Io, Item, ObjectInfo, PoolUser } from "./io.js";

const named = (error: unknown, ...names: string[]) => {
  const value = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return (
    names.includes(value?.name ?? "") ||
    (names.includes("412") && value?.$metadata?.httpStatusCode === 412) ||
    (names.includes("404") && value?.$metadata?.httpStatusCode === 404)
  );
};

function userOf(user: UserType): PoolUser {
  const attribute = (name: string) => user.Attributes?.find(entry => entry.Name === name)?.Value ?? null;
  return {
    username: user.Username ?? "",
    sub: attribute("sub") ?? "",
    name: attribute("name"),
    email: attribute("email"),
    enabled: user.Enabled ?? false,
    status: user.UserStatus ?? "",
  };
}

export function awsIo(region: string): Io {
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
    marshallOptions: { removeUndefinedValues: true, convertClassInstanceToMap: false },
  });
  const s3 = new S3Client({ region });
  const cognito = new CognitoIdentityProviderClient({ region });

  const pages = async (
    read: (
      start: Record<string, unknown> | undefined,
    ) => Promise<{ Items?: Record<string, unknown>[]; LastEvaluatedKey?: Record<string, unknown> }>,
  ) => {
    const items: Item[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const page = await read(start);
      items.push(...((page.Items ?? []) as Item[]));
      start = page.LastEvaluatedKey;
    } while (start);
    return items;
  };

  return {
    scan: table =>
      pages(start => db.send(new ScanCommand({ TableName: table, ConsistentRead: true, ExclusiveStartKey: start }))),
    query: (table, partition) =>
      pages(start =>
        db.send(
          new QueryCommand({
            TableName: table,
            KeyConditionExpression: "#pk = :pk",
            ExpressionAttributeNames: { "#pk": "PK" },
            ExpressionAttributeValues: { ":pk": partition },
            ConsistentRead: true,
            ExclusiveStartKey: start,
          }),
        ),
      ),
    get: async (table, key) =>
      ((await db.send(new GetCommand({ TableName: table, Key: key, ConsistentRead: true }))).Item as
        Item | undefined) ?? null,
    putIfAbsent: async (table, item) => {
      try {
        await db.send(
          new PutCommand({
            TableName: table,
            Item: item,
            ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)",
          }),
        );
        return true;
      } catch (error) {
        if (named(error, "ConditionalCheckFailedException")) return false;
        throw error;
      }
    },
    deleteIfPresent: async (table, key) => {
      try {
        await db.send(new DeleteCommand({ TableName: table, Key: key, ConditionExpression: "attribute_exists(SK)" }));
        return true;
      } catch (error) {
        if (named(error, "ConditionalCheckFailedException")) return false;
        throw error;
      }
    },
    listObjects: async bucket => {
      const objects: ObjectInfo[] = [];
      let token: string | undefined;
      do {
        const page = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }));
        for (const entry of page.Contents ?? [])
          objects.push({ key: entry.Key ?? "", size: entry.Size ?? 0, etag: entry.ETag ?? "" });
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);
      return objects;
    },
    headObject: async (bucket, key) => {
      try {
        const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return { key, size: head.ContentLength ?? 0, etag: head.ETag ?? "" };
      } catch (error) {
        if (named(error, "NotFound", "NoSuchKey", "404")) return null;
        throw error;
      }
    },
    getObject: async (bucket, key) => {
      const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!object.Body) throw new Error("empty object body");
      return {
        body: await object.Body.transformToByteArray(),
        contentType: object.ContentType,
        cacheControl: object.CacheControl,
      };
    },
    putObjectIfAbsent: async (bucket, key, object) => {
      try {
        const put = await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: object.body,
            ContentType: object.contentType,
            CacheControl: object.cacheControl,
            IfNoneMatch: "*",
          }),
        );
        return put.ETag ?? "";
      } catch (error) {
        if (named(error, "PreconditionFailed", "ConditionalRequestConflict", "412")) return null;
        throw error;
      }
    },
    deleteObject: async (bucket, key) => {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
    listUsers: async pool => {
      const users: PoolUser[] = [];
      let token: string | undefined;
      do {
        const page = await cognito.send(new ListUsersCommand({ UserPoolId: pool, PaginationToken: token }));
        users.push(...(page.Users ?? []).map(userOf));
        token = page.PaginationToken;
      } while (token);
      return users;
    },
  };
}
