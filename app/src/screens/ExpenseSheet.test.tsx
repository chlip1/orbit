import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { visibleTo } from "../../../backend/src/model";
import { ME, snapshot } from "../../harness/fixtures";
import type { Expense } from "../model";
import { makeStore, StoreContext } from "../store";
import { dateWord, ExpenseSheet } from "./ExpenseSheet";

const noop = () => undefined;
const NARTY = ["m-lukasz", "m-ela", "m-jarema", "m-mietek"];
const CATEGORY_LABELS = ["Kategoria", "Jedzenie", "Picie", "Dojazd", "Nocleg<", "Bilety<", "Inne"];

function render(expense: Expense | null = null): string {
  const store = makeStore(visibleTo(snapshot, ME, false), ME, { status: "ready", offline: false, admin: false, reload: async () => undefined, apply: noop, signOut: noop });
  return renderToStaticMarkup(
    <StoreContext.Provider value={store}>
      <ExpenseSheet expense={expense} basketId="b-narty" onClose={noop} />
    </StoreContext.Provider>,
  );
}

const saved = (id: string) => snapshot.expenses.find(expense => expense.id === id)!;
const splits = (html: string) => html.match(/aria-label="Podział"/g) ?? [];

describe("the new expense sheet", () => {
  it("offers every member of the group in the split, all chosen at first", () => {
    const html = render();
    for (const id of NARTY) expect(html).toMatch(new RegExp(`role="checkbox" aria-checked="true" data-pick="${id}"`));
    expect(html.match(/data-pick=/g)).toHaveLength(NARTY.length);
  });

  it("shows the split in one place only, with no second summary of who pays how much", () => {
    const html = render();
    expect(splits(html)).toHaveLength(1);
    expect(html).not.toContain("na osobę");
    expect(html).not.toContain("split-note");
  });

  it("asks for no category", () => {
    const html = render();
    for (const label of CATEGORY_LABELS) expect(html).not.toContain(label);
  });

  it("has no payer field: the person adding the expense pays", () => {
    const html = render();
    expect(html).toContain("<small>Płacisz</small>");
    expect(html).not.toContain("np.");
  });
});

describe("a saved expense", () => {
  it("opens for the payer as a form with the same single split", () => {
    const html = render(saved("e-kawa"));
    expect(html).toContain("Zapisz 84,50 zł");
    expect(html).toContain("Usuń wydatek");
    expect(splits(html)).toHaveLength(1);
  });

  it("opens for the others as a read-only card with everyone's part", () => {
    const html = render(saved("e-pizza"));
    expect(html).toContain("Płaci Mietek");
    expect(html.match(/80,00 zł/g)).toHaveLength(NARTY.length);
    expect(splits(html)).toHaveLength(1);
    expect(html).not.toContain("Usuń wydatek");
    expect(html).not.toContain("keypad");
    expect(html).toContain("Kwestionuję ten wydatek");
  });
});

describe("the date on the sheet", () => {
  it("is a word for today and yesterday, a day and month before that", () => {
    expect(dateWord("2026-12-22", "2026-12-22")).toBe("Dziś");
    expect(dateWord("2026-12-21", "2026-12-22")).toBe("Wczoraj");
    expect(dateWord("2026-12-19", "2026-12-22")).toBe("19 gru");
  });
});
