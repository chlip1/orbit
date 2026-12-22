import { describe, expect, it } from "vitest";
import { addTile, CHIPS_MAX, chipsProblem, chipsWord, dative, grantInTurn, grantLabel, pressChips, signedDelta, type ChipsDraft } from "./chips";

const type = (keys: string[]) => keys.reduce((amount, key) => pressChips(amount, key), "");
const give = (amount: string): ChipsDraft => ({ mode: "give", amount });

describe("chips keypad", () => {
  it("types whole chips only, without leading zeros", () => {
    expect(type(["5", "00"])).toBe("500");
    expect(type(["0", "0", "7"])).toBe("7");
    expect(type(["00"])).toBe("");
    expect(type([","])).toBe("");
    expect(type(["1", "2", "del"])).toBe("1");
  });

  it("stops at a million, the most the server accepts", () => {
    expect(type(["1", "00", "00", "00"])).toBe(String(CHIPS_MAX));
    expect(type(["1", "00", "00", "00", "0"])).toBe(String(CHIPS_MAX));
    expect(type(["9", "9", "9", "9", "9", "9", "9"])).toBe("999999");
  });
});

describe("quick tiles and the give/take switch", () => {
  it("adds tiles to the signed change", () => {
    expect(addTile(give(""), 500)).toEqual(give("500"));
    expect(addTile(give("500"), 1000)).toEqual(give("1500"));
    expect(addTile(give("500"), -100)).toEqual(give("400"));
  });

  it("turns into taking away when the change goes below zero", () => {
    expect(addTile(give(""), -100)).toEqual({ mode: "take", amount: "100" });
    expect(addTile({ mode: "take", amount: "100" }, 100)).toEqual({ mode: "take", amount: "" });
    expect(addTile({ mode: "take", amount: "100" }, 500)).toEqual(give("400"));
  });

  it("flips the sign with the switch, never the amount", () => {
    expect(signedDelta(give("300"))).toBe(300);
    expect(signedDelta({ mode: "take", amount: "300" })).toBe(-300);
    expect(signedDelta(give(""))).toBe(0);
  });

  it("never goes past a million either way", () => {
    expect(addTile(give(String(CHIPS_MAX)), 1000)).toEqual(give(String(CHIPS_MAX)));
    expect(addTile({ mode: "take", amount: String(CHIPS_MAX) }, -100)).toEqual({ mode: "take", amount: String(CHIPS_MAX) });
  });
});

describe("balance preview limits", () => {
  it("needs a number", () => {
    expect(chipsProblem(0, 960, "Ela")).toBe("Wpisz liczbę żetonów");
  });

  it("lets the admin take at most the whole balance, like the server", () => {
    expect(chipsProblem(-960, 960, "Ela")).toBeNull();
    expect(chipsProblem(-961, 960, "Ela")).toBe("Ela ma tylko 960");
    expect(chipsProblem(-1, 0, "Ela")).toBe("Ela nie ma żetonów");
  });

  it("allows any gift up to a million", () => {
    expect(chipsProblem(500, 0, "Ela")).toBeNull();
    expect(chipsProblem(CHIPS_MAX, 0, "Ela")).toBeNull();
    expect(chipsProblem(CHIPS_MAX + 1, 0, "Ela")).toBe("Najwyżej milion naraz");
  });

  it("uses the right word for the count", () => {
    expect(chipsWord(1)).toBe("żeton");
    expect(chipsWord(3)).toBe("żetony");
    expect(chipsWord(12)).toBe("żetonów");
    expect(chipsWord(500)).toBe("żetonów");
    expect(chipsWord(-22)).toBe("żetony");
  });
});

describe("the button says who gets what", () => {
  it("declines common first names", () => {
    const cases: Record<string, string> = {
      Ela: "Eli",
      Jarema: "Jaremie",
      Mietek: "Mietkowi",
      Łukasz: "Łukaszowi",
      Bronia: "Broni",
      Tosia: "Tosi",
      Julia: "Julii",
      Maja: "Mai",
      Patrycja: "Patrycji",
      Monika: "Monice",
      Marta: "Marcie",
      Anna: "Annie",
      Olga: "Oldze",
      Magda: "Magdzie",
      Paweł: "Pawłowi",
      Jacek: "Jackowi",
      Piotr: "Piotrowi",
    };
    for (const [name, to] of Object.entries(cases)) expect(dative(name)).toBe(to);
    expect(dative("Ela Kowalska")).toBe("Eli");
  });

  it("does not guess when unsure", () => {
    for (const name of ["Leo", "Heniek", "Daniel", "Krzyś", "jarema", "TOSIA", "Al"]) expect(dative(name)).toBeNull();
  });

  it("builds the summary on the main button", () => {
    expect(grantLabel(500, "Ela")).toBe("Daj Eli 500");
    expect(grantLabel(-100, "Jarema")).toBe("Odejmij Jaremie 100");
    expect(grantLabel(1000, "Leo")).toBe("Daj 1000: Leo");
  });
});

describe("give everyone, one call per person", () => {
  const ids = ["m-1", "m-2", "m-3", "m-4"];

  it("grants to everyone in order", async () => {
    const calls: string[] = [];
    const outcome = await grantInTurn(ids, async id => void calls.push(id));
    expect(calls).toEqual(ids);
    expect(outcome).toEqual({ done: ids, failed: null, rest: [] });
  });

  it("stops at the first error, says who got chips and retries only the rest", async () => {
    const granted: string[] = [];
    let offline = true;
    const call = async (id: string) => {
      if (id === "m-3" && offline) throw new Error("offline");
      granted.push(id);
    };
    const first = await grantInTurn(ids, call);
    expect(first.done).toEqual(["m-1", "m-2"]);
    expect(first.failed?.memberId).toBe("m-3");
    expect(first.rest).toEqual(["m-3", "m-4"]);
    offline = false;
    const second = await grantInTurn(first.rest, call);
    expect(second).toEqual({ done: ["m-3", "m-4"], failed: null, rest: [] });
    expect(granted).toEqual(ids);
  });

  it("stops between people when asked, without a second grant to anyone", async () => {
    const granted: string[] = [];
    let stop = false;
    const outcome = await grantInTurn(
      ids,
      async id => void granted.push(id),
      (_id, index) => (stop = index === 1),
      () => stop,
    );
    expect(outcome).toEqual({ done: ["m-1", "m-2"], failed: null, rest: ["m-3", "m-4"] });
    expect(new Set(granted).size).toBe(granted.length);
  });
});
