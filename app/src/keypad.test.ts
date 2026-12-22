import { describe, expect, it } from "vitest";
import { pressKey } from "./screens/ExpenseSheet";
import { parseMoney } from "./money";

const type = (keys: string) => [...keys].reduce((amount, key) => pressKey(amount, key === "<" ? "del" : key), "");

describe("amount keypad", () => {
  it("types a price the way it is said", () => {
    expect(type("84,50")).toBe("84,50");
    expect(parseMoney(type("84,50"))).toBe(8450);
    expect(type(",5")).toBe("0,5");
    expect(type("0007")).toBe("7");
  });

  it("stops at two decimals, one comma and seven digits", () => {
    expect(type("1,999")).toBe("1,99");
    expect(type("1,,2")).toBe("1,2");
    expect(type("123456789")).toBe("1234567");
  });

  it("deletes one character at a time", () => {
    expect(type("12,3<")).toBe("12,");
    expect(type("1<<")).toBe("");
  });
});
