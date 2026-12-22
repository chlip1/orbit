import { BRAND } from "@/brand";
import { Icon, type IconName } from "@/design/Icon";
import { Mark } from "@/design/Mark";
import type { Route, Tab } from "@/routes";

/** Trzy zakładki: gry są częścią grupy w Ekipie, nie osobnym wejściem. */
export const TABS: { tab: Tab; label: string; icon: IconName; href: string }[] = [
  { tab: "day", label: "Dzień", icon: "day", href: "#/dzien" },
  { tab: "crew", label: "Ekipa", icon: "crew", href: "#/ekipa" },
  { tab: "you", label: "Ty", icon: "you", href: "#/ty" },
];

/** Dolny pasek: Dzień, Ekipa, Ty i kontekstowy „+” na końcu. W grach „+” znika, bo nie ma tam czego dodać. */
export function TabBar({ route, onAdd, addLabel, crewBadge }: { route: Route; onAdd: (() => void) | null; addLabel: string; crewBadge: number }) {
  const tab = (item: (typeof TABS)[number]) => {
    const on = route.tab === item.tab;
    return (
      <a key={item.tab} href={item.href} className={`tab${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
        <span className="tab-icon">
          <Icon name={item.icon} />
          {item.tab === "crew" && crewBadge > 0 && (
            <span className="badge" aria-label={`${crewBadge} do sprawdzenia`}>
              {crewBadge}
            </span>
          )}
        </span>
        <span className="tab-label">{item.label}</span>
      </a>
    );
  };
  return (
    <nav className={`tabbar${onAdd ? "" : " no-add"}`} aria-label="Główna nawigacja">
      <a className="rail-brand" href="#/dzien">
        <Mark size={30} />
        {BRAND.name}
      </a>
      {TABS.map(tab)}
      {onAdd && (
        <button type="button" className="tab-add" onClick={onAdd} aria-label={addLabel}>
          <Icon name="plus" />
          <span className="rail-only">{addLabel}</span>
        </button>
      )}
    </nav>
  );
}
