import { describe, expect, it } from "vitest";
import { ADD_LABEL, addKindFor } from "./AddSheet";

describe("the plus on the day tab", () => {
  it("starts from what is on the screen", () => {
    expect(addKindFor("today")).toBe("todo");
    expect(addKindFor("todos")).toBe("todo");
    expect(addKindFor("habits")).toBe("habit");
    expect(addKindFor("notes")).toBe("note");
    expect(addKindFor("plan")).toBe("event");
  });

  it("says what it adds", () => {
    expect(ADD_LABEL[addKindFor("habits")]).toBe("Dodaj nawyk");
    expect(ADD_LABEL[addKindFor("plan")]).toBe("Dodaj wydarzenie");
  });
});
