import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoteSaver, type SaveStatus } from "./noteSaver";

const setup = (options: { id?: string; text?: string } = {}) => {
  const statuses: SaveStatus[] = [];
  const create = vi.fn(async (_text: string) => "n-new");
  const update = vi.fn(async (_id: string, _text: string) => undefined);
  const saver = new NoteSaver({ id: options.id ?? null, text: options.text ?? "", create, update, onStatus: status => statuses.push(status), delay: 500 });
  return { saver, create, update, statuses };
};

describe("saving a note while it is being written", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("waits for a pause in typing, creates once and then updates the same note", async () => {
    const { saver, create, update, statuses } = setup();
    saver.edit("Lista");
    await vi.advanceTimersByTimeAsync(300);
    saver.edit("Lista zakupów");
    await vi.advanceTimersByTimeAsync(499);
    expect(create).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(create).toHaveBeenCalledExactlyOnceWith("Lista zakupów");
    saver.edit("Lista zakupów\nmleko");
    await vi.advanceTimersByTimeAsync(500);
    expect(create).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledExactlyOnceWith("n-new", "Lista zakupów\nmleko");
    expect(statuses).toEqual(["saving", "saved", "saving", "saved"]);
  });

  it("does not create a second note when typing goes on during the first save", async () => {
    const { saver, create, update } = setup();
    let created = (_id: string) => {};
    create.mockImplementationOnce(() => new Promise<string>(done => (created = done)));
    saver.edit("a");
    const first = saver.flush();
    saver.edit("ab");
    const second = saver.flush();
    created("n-1");
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(create).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledExactlyOnceWith("n-1", "ab");
  });

  it("saves nothing when the note is empty or unchanged", async () => {
    const blank = setup();
    blank.saver.edit("   ");
    expect(await blank.saver.flush()).toBe(true);
    expect(blank.create).not.toHaveBeenCalled();
    const same = setup({ id: "n1", text: "Bez zmian" });
    same.saver.edit("Bez zmian ");
    await vi.advanceTimersByTimeAsync(1000);
    expect(same.update).not.toHaveBeenCalled();
    same.saver.edit("");
    expect(await same.saver.flush()).toBe(true);
    expect(same.update).not.toHaveBeenCalled();
    expect(same.saver.empty).toBe(true);
  });

  it("keeps the text after a failed save and sends it on the next try", async () => {
    const { saver, update, statuses } = setup({ id: "n1", text: "stare" });
    update.mockRejectedValueOnce(new Error("offline"));
    saver.edit("nowe");
    expect(await saver.flush()).toBe(false);
    expect(statuses.at(-1)).toBe("failed");
    expect(await saver.flush()).toBe(true);
    expect(update).toHaveBeenLastCalledWith("n1", "nowe");
    expect(statuses.at(-1)).toBe("saved");
  });
});
