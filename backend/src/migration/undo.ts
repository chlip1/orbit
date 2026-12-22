import type { ManifestEntry } from "./apply.js";
import type { Config } from "./config.js";
import { hashOf } from "./digest.js";
import type { Io } from "./io.js";

export type UndoResult = {
  ok: boolean;
  reason: string | null;
  items: { remove: number; gone: number; modified: number; removed: number };
  objects: { remove: number; gone: number; modified: number; removed: number };
};

export type UndoOptions = {
  io: Io;
  config: Config;
  entries: ManifestEntry[];
  execute: boolean;
  includeModified: boolean;
};

export async function undo({ io, config, entries, execute, includeModified }: UndoOptions): Promise<UndoResult> {
  const result: UndoResult = {
    ok: true,
    reason: null,
    items: { remove: 0, gone: 0, modified: 0, removed: 0 },
    objects: { remove: 0, gone: 0, modified: 0, removed: 0 },
  };
  const foreign = entries.filter(entry =>
    entry.type === "item" ? entry.table !== config.target.table : entry.bucket !== config.target.mediaBucket,
  );
  if (foreign.length > 0)
    return {
      ...result,
      ok: false,
      reason: `the manifest names ${foreign.length} entry(ies) outside the target table and bucket; nothing was removed`,
    };

  for (const entry of [...entries].reverse()) {
    if (entry.type === "item") {
      const current = await io.get(entry.table, { PK: entry.PK, SK: entry.SK });
      if (!current) {
        result.items.gone += 1;
        continue;
      }
      const same = hashOf(current) === entry.hash;
      if (!same) result.items.modified += 1;
      if (!same && !includeModified) continue;
      result.items.remove += 1;
      if (execute && (await io.deleteIfPresent(entry.table, { PK: entry.PK, SK: entry.SK }))) result.items.removed += 1;
    } else {
      const head = await io.headObject(entry.bucket, entry.key);
      if (!head) {
        result.objects.gone += 1;
        continue;
      }
      const same = head.etag === entry.etag;
      if (!same) result.objects.modified += 1;
      if (!same && !includeModified) continue;
      result.objects.remove += 1;
      if (execute) {
        await io.deleteObject(entry.bucket, entry.key);
        result.objects.removed += 1;
      }
    }
  }
  return result;
}
