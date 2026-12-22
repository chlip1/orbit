const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function patternOf(ids: Iterable<string>): RegExp | null {
  const list = [...new Set(ids)].filter(id => id.length > 0).sort((left, right) => right.length - left.length);
  return list.length === 0 ? null : new RegExp(list.map(escape).join("|"), "g");
}

export function rewriter(map: ReadonlyMap<string, string>): (value: unknown) => unknown {
  const pattern = patternOf(map.keys());
  const text = (value: string) => (pattern ? value.replace(pattern, match => map.get(match) ?? match) : value);
  const walk = (value: unknown): unknown => {
    if (typeof value === "string") return text(value);
    if (Array.isArray(value)) return value.map(walk);
    if (value instanceof Set) return new Set([...value].map(walk));
    if (value instanceof Uint8Array) return value;
    if (value && typeof value === "object")
      return Object.fromEntries(Object.entries(value).map(([key, inner]) => [text(key), walk(inner)]));
    return value;
  };
  return walk;
}

export function referencedIds(value: unknown, ids: Iterable<string>): Set<string> {
  const pattern = patternOf(ids);
  const found = new Set<string>();
  if (!pattern) return found;
  const text = (input: string) => {
    for (const match of input.matchAll(pattern)) found.add(match[0]);
  };
  const walk = (inner: unknown): void => {
    if (typeof inner === "string") text(inner);
    else if (Array.isArray(inner)) inner.forEach(walk);
    else if (inner instanceof Set) [...inner].forEach(walk);
    else if (inner instanceof Uint8Array) return;
    else if (inner && typeof inner === "object")
      for (const [key, nested] of Object.entries(inner)) {
        text(key);
        walk(nested);
      }
  };
  walk(value);
  return found;
}

export function mediaKeysIn(value: unknown): string[] {
  const found: string[] = [];
  const walk = (inner: unknown): void => {
    if (typeof inner === "string" && /^media\/[a-z0-9/_-]+\.jpg$/.test(inner)) found.push(inner);
    else if (Array.isArray(inner)) inner.forEach(walk);
    else if (inner instanceof Set) [...inner].forEach(walk);
    else if (inner instanceof Uint8Array) return;
    else if (inner && typeof inner === "object") Object.values(inner).forEach(walk);
  };
  walk(value);
  return found;
}
