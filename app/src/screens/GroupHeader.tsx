import { useState, type ReactNode } from "react";
import { Icon } from "../design/Icon";
import { CREW_NAME, type GroupSummary } from "../groups";
import type { GroupSection } from "../routes";
import { useStore } from "../store";
import { GroupSwitcher } from "./Groups";

export const GROUP_SECTIONS: { view: GroupSection; label: string; path: string }[] = [
  { view: "board", label: "Saldo", path: "" },
  { view: "history", label: "Wydatki", path: "/historia" },
  { view: "games", label: "Gry", path: "/gry" },
  { view: "people", label: "Członkowie", path: "/ekipa" },
];

/** Nagłówek każdej sekcji grupy: nazwa z przełącznikiem grup i podzakładki. Przełączenie grupy zostaje w tej samej sekcji. */
export function GroupHeader({ view, groups, meta }: { view: GroupSection; groups: GroupSummary[]; meta?: ReactNode }) {
  const { group, groupId } = useStore();
  const [switching, setSwitching] = useState(false);
  const name = group?.name ?? CREW_NAME;
  const current = GROUP_SECTIONS.find(section => section.view === view)!;
  return (
    <>
      <header className="page-head group-head">
        <button type="button" className="group-pick" onClick={() => setSwitching(true)} aria-haspopup="dialog" aria-label={`${name}. Przełącz grupę`}>
          <h1 className={name.length > 24 ? "name-longer" : name.length > 14 ? "name-long" : undefined}>
            {name}
            <Icon name="down" />
          </h1>
        </button>
        {meta && <p className="group-meta">{meta}</p>}
      </header>
      <nav className="group-tabs" aria-label="Sekcje grupy">
        {GROUP_SECTIONS.map(section => (
          <a key={section.view} href={`#/g/${groupId}${section.path}`} className={section.view === view ? "on" : undefined} aria-current={section.view === view ? "page" : undefined}>
            {section.label}
          </a>
        ))}
      </nav>
      {switching && <GroupSwitcher groups={groups} current={groupId ?? ""} suffix={current.path} onClose={() => setSwitching(false)} />}
    </>
  );
}
