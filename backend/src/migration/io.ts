export type Key = { PK: string; SK: string };
export type Item = Record<string, unknown> & Key;
export type ObjectInfo = { key: string; size: number; etag: string };
export type StoredObject = { body: Uint8Array; contentType: string | undefined; cacheControl: string | undefined };
export type PoolUser = {
  username: string;
  sub: string;
  name: string | null;
  email: string | null;
  enabled: boolean;
  status: string;
};

export interface Io {
  scan(table: string): Promise<Item[]>;
  query(table: string, partition: string): Promise<Item[]>;
  get(table: string, key: Key): Promise<Item | null>;
  putIfAbsent(table: string, item: Item): Promise<boolean>;
  deleteIfPresent(table: string, key: Key): Promise<boolean>;
  listObjects(bucket: string): Promise<ObjectInfo[]>;
  headObject(bucket: string, key: string): Promise<ObjectInfo | null>;
  getObject(bucket: string, key: string): Promise<StoredObject>;
  putObjectIfAbsent(bucket: string, key: string, object: StoredObject): Promise<string | null>;
  deleteObject(bucket: string, key: string): Promise<void>;
  listUsers(pool: string): Promise<PoolUser[]>;
}

export class ReadOnlyViolation extends Error {}

export function guard(io: Io, readOnly: { tables: string[]; buckets: string[] }): Io {
  const tables = new Set(readOnly.tables);
  const buckets = new Set(readOnly.buckets);
  const table = (name: string) => {
    if (tables.has(name)) throw new ReadOnlyViolation(`refusing to write to source table ${name}`);
  };
  const bucket = (name: string) => {
    if (buckets.has(name)) throw new ReadOnlyViolation(`refusing to write to source bucket ${name}`);
  };
  return {
    scan: name => io.scan(name),
    query: (name, partition) => io.query(name, partition),
    get: (name, key) => io.get(name, key),
    putIfAbsent: async (name, item) => {
      table(name);
      return io.putIfAbsent(name, item);
    },
    deleteIfPresent: async (name, key) => {
      table(name);
      return io.deleteIfPresent(name, key);
    },
    listObjects: name => io.listObjects(name),
    headObject: (name, key) => io.headObject(name, key),
    getObject: (name, key) => io.getObject(name, key),
    putObjectIfAbsent: async (name, key, object) => {
      bucket(name);
      return io.putObjectIfAbsent(name, key, object);
    },
    deleteObject: async (name, key) => {
      bucket(name);
      return io.deleteObject(name, key);
    },
    listUsers: pool => io.listUsers(pool),
  };
}
