import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { visibleTo } from "../../../backend/src/model";
import { ME, snapshot } from "../../harness/fixtures";
import { makeStore, StoreContext } from "../store";
import { ExpenseSheet, toggleMember } from "./ExpenseSheet";

const noop = () => undefined;
const NARTY = ["m-lukasz", "m-ela", "m-jarema", "m-mietek"];

function render(): string {
  const store = makeStore(visibleTo(snapshot, ME, false), ME, { status: "ready", offline: false, admin: false, reload: async () => undefined, apply: noop, signOut: noop });
  return renderToStaticMarkup(
    <StoreContext.Provider value={store}>
      <ExpenseSheet expense={null} basketId="b-narty" onClose={noop} />
    </StoreContext.Provider>,
  );
}

describe("the new expense sheet", () => {
  it("offers every member of the group in the split, all chosen at first", () => {
    const html = render();
    for (const id of NARTY) expect(html).toMatch(new RegExp(`role="checkbox" aria-checked="true" data-pick="${id}"`));
    expect(html.match(/data-pick=/g)).toHaveLength(NARTY.length);
  });

  it("has no payer field: the person adding the expense pays", () => {
    const html = render();
    expect(html).toContain("Płacisz ty");
    expect(html).not.toContain(">Płaci<");
    expect(html).not.toContain("Wybierz, kto się składa");
    expect(html).not.toContain("np.");
  });

  it("toggles every person in the split off and back on", () => {
    let chosen: Set<string> = new Set(NARTY);
    for (const id of NARTY) {
      chosen = toggleMember(chosen, id);
      expect(chosen.has(id)).toBe(false);
      expect(chosen.size).toBe(NARTY.length - 1);
      chosen = toggleMember(chosen, id);
      expect(chosen.has(id)).toBe(true);
    }
    expect([...chosen].sort()).toEqual([...NARTY].sort());
  });

  it("does not change the set it was given", () => {
    const start = new Set(NARTY);
    toggleMember(start, "m-ela");
    expect(start.size).toBe(NARTY.length);
  });
});
