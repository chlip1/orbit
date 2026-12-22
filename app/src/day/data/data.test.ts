import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Removals } from "./removals";
import { WriteQueue } from "./writeQueue";

describe("the write queue", () => {
  it("sends writes to one thing in the order they were made", async () => {
    const queue = new WriteQueue();
    const sent: string[] = [];
    let release = () => {};
    const slow = queue.run("log:2026-12-22", () => new Promise<void>(done => (release = done)).then(() => void sent.push("first")));
    const fast = queue.run("log:2026-12-22", async () => void sent.push("second"));
    const other = queue.run("todo:t1", async () => void sent.push("other"));
    await other;
    expect(sent).toEqual(["other"]);
    release();
    await Promise.all([slow, fast]);
    expect(sent).toEqual(["other", "first", "second"]);
  });

  it("goes on after a failed write and tells its caller", async () => {
    const queue = new WriteQueue();
    const failed = queue.run("a", async () => {
      throw new Error("offline");
    });
    const next = queue.run("a", async () => "saved");
    await expect(failed).rejects.toThrow("offline");
    await expect(next).resolves.toBe("saved");
    await queue.idle();
    expect(queue.stamp).toBe(2);
  });
});

describe("removing with a way back", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const setup = () => {
    let hidden: ReadonlySet<string> = new Set();
    const commit = vi.fn();
    const removals = new Removals(next => (hidden = next), 1000);
    return { removals, commit, hidden: () => [...hidden] };
  };

  it("hides at once and deletes only when the time to undo is over", () => {
    const { removals, commit, hidden } = setup();
    removals.schedule("t1", commit);
    expect(hidden()).toEqual(["t1"]);
    vi.advanceTimersByTime(999);
    expect(commit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(commit).toHaveBeenCalledOnce();
    expect(hidden()).toEqual([]);
  });

  it("brings the item back untouched", () => {
    const { removals, commit, hidden } = setup();
    const undo = removals.schedule("t1", commit);
    expect(undo()).toBe(true);
    expect(hidden()).toEqual([]);
    vi.advanceTimersByTime(5000);
    expect(commit).not.toHaveBeenCalled();
  });

  it("deletes right away when the app goes to the background, and then cannot undo", () => {
    const { removals, commit } = setup();
    const undo = removals.schedule("t1", commit);
    removals.flush();
    expect(commit).toHaveBeenCalledOnce();
    expect(undo()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(commit).toHaveBeenCalledOnce();
  });
});
