import { createHash } from "node:crypto";

const order = (left: unknown, right: unknown) => JSON.stringify(left).localeCompare(JSON.stringify(right));

export function canonical(value: unknown): unknown {
  if (value instanceof Set) return { $set: [...value].map(canonical).sort(order) };
  if (value instanceof Uint8Array) return { $bytes: Buffer.from(value).toString("base64") };
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, canonical((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

export const sha = (text: string) => createHash("sha256").update(text).digest("hex");

export const hashOf = (value: unknown) => sha(JSON.stringify(canonical(value))).slice(0, 16);

export type Digest = { count: number; sha256: string };

export function digestOf(entries: { group: string; id: string; hash: string }[]): Record<string, Digest> {
  const groups = new Map<string, string[]>();
  for (const entry of entries)
    groups.set(entry.group, [...(groups.get(entry.group) ?? []), `${entry.id}\u0000${entry.hash}`]);
  return Object.fromEntries(
    [...groups]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([group, lines]) => [group, { count: lines.length, sha256: sha(lines.sort().join("\n")).slice(0, 16) }]),
  );
}
