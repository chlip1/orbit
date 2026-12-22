import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE } from "./brand";
import { parseHash } from "./routes";
import { lastGame, lastGroup, markGroupSeen, rememberGame, rememberGroup, rememberVisit, seenGroups } from "./seen";

class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

describe("what this phone remembers between visits", () => {
  beforeEach(() => {
    Object.assign(globalThis, { localStorage: new MemoryStorage() });
  });

  it("remembers the last group from the board, from any group screen and from a game", () => {
    expect(lastGroup()).toBeNull();
    markGroupSeen("narty");
    expect(lastGroup()).toBe("narty");
    rememberGroup("mieszkanie");
    expect(lastGroup()).toBe("mieszkanie");
    rememberGame("narty", "casino");
    expect(lastGroup()).toBe("narty");
  });

  it("remembers the last game separately in every group", () => {
    expect(lastGame("narty")).toBeNull();
    rememberGame("narty", "casino");
    rememberGame("mieszkanie", "wheel");
    rememberGame("narty", "rocket");
    expect(lastGame("narty")).toBe("rocket");
    expect(lastGame("mieszkanie")).toBe("wheel");
  });

  it("ignores a broken or unknown stored game", () => {
    localStorage.setItem(STORAGE.lastGame, "{nie json");
    expect(lastGame("narty")).toBeNull();
    localStorage.setItem(STORAGE.lastGame, JSON.stringify({ narty: "poker" }));
    expect(lastGame("narty")).toBeNull();
  });

  it("does not crash where storage is unavailable", () => {
    Object.assign(globalThis, { localStorage: undefined });
    expect(lastGroup()).toBeNull();
    expect(lastGame("narty")).toBeNull();
    expect(() => rememberGame("narty", "race")).not.toThrow();
  });

  it("remembers the group and the game from the new addresses inside the group", () => {
    rememberVisit(parseHash("#/g/narty/gry/rakieta"));
    expect(lastGroup()).toBe("narty");
    expect(lastGame("narty")).toBe("rocket");
    rememberVisit(parseHash("#/g/mieszkanie/gry"));
    expect(lastGroup()).toBe("mieszkanie");
    expect(lastGame("narty")).toBe("rocket");
    expect(lastGame("mieszkanie")).toBeNull();
    rememberVisit(parseHash("#/g/narty/kasyno"));
    expect(lastGame("narty")).toBe("casino");
    expect(lastGroup()).toBe("narty");
  });

  it("marks the group seen only on its balance, and ignores screens outside groups", () => {
    rememberVisit(parseHash("#/g/narty/historia"));
    expect(seenGroups().narty).toBeUndefined();
    rememberVisit(parseHash("#/g/narty"));
    expect(seenGroups().narty).toBeTruthy();
    rememberVisit(parseHash("#/ekipa"));
    rememberVisit(parseHash("#/gry"));
    expect(lastGroup()).toBe("narty");
  });
});
