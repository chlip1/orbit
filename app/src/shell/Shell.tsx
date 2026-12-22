import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useJournal } from "@/day/data";
import { ADD_LABEL, AddSheet, type AddKind } from "@/day/AddSheet";
import { CalendarScreen } from "@/day/Calendar";
import { DayScreen } from "@/day/DayScreen";
import { HabitsScreen } from "@/day/Habits";
import { NotesScreen } from "@/day/Notes";
import { NoteScreen } from "@/day/NoteScreen";
import { Palette } from "@/day/Palette";
import { StatsScreen, WorkoutsScreen } from "@/day/Reviews";
import { TodosScreen } from "@/day/Todos";
import { useToday } from "@/day/lib/day";
import { groupSummaries, quickGroup, scopeSnapshot, type GroupSummary } from "@/groups";
import type { Transfer } from "@/ledger";
import type { Basket, Expense, Payment } from "@/model";
import { gamesHref, groupOf, hrefOf, type Route } from "@/routes";
import { Admin } from "@/screens/Admin";
import { GroupScreen } from "@/screens/Board";
import { ExpenseSheet } from "@/screens/ExpenseSheet";
import { GroupGames } from "@/screens/Games";
import { GroupPicker, GroupSheet, GroupsScreen } from "@/screens/Groups";
import { EditContext, History } from "@/screens/History";
import { PaymentSheet, SettleSheet } from "@/screens/PaymentSheet";
import { People, Profile } from "@/screens/People";
import { YouScreen } from "@/screens/You";
import { lastGroup, rememberVisit, seenGroups } from "@/seen";
import { GroupScope, useStore } from "@/store";
import { seenAt } from "@/trust";
import { BackLink, Empty, useToast } from "@/ui";
import { CrewError, CrewSkeleton, NoCrew } from "./CrewStates";
import { OfflineBar } from "./OfflineBar";
import { PullToRefresh } from "./PullToRefresh";
import { TabBar } from "./TabBar";
import { summonKeyboard } from "./summonKeyboard";
import { go, useRoute } from "./useRoute";

const Blackjack = lazy(() => import("@/screens/Blackjack").then(module => ({ default: module.Blackjack })));
const Casino = lazy(() => import("@/screens/Casino").then(module => ({ default: module.Casino })));
const Race = lazy(() => import("@/screens/Race").then(module => ({ default: module.Race })));
const Rocket = lazy(() => import("@/screens/Rocket").then(module => ({ default: module.Rocket })));
const Trip = lazy(() => import("@/screens/Trip").then(module => ({ default: module.Trip })));
const Wheel = lazy(() => import("@/screens/Wheel").then(module => ({ default: module.Wheel })));

const ADD_ON: Partial<Record<Route["view"], AddKind>> = { todos: "todo", habits: "habit", notes: "note", plan: "event" };

const addKindOf = (route: Route): AddKind | null => (route.tab === "day" ? (ADD_ON[route.view] ?? null) : null);

type Overlay =
  | { kind: "expense"; expense: Expense | null; basketId: string | null }
  | { kind: "payment"; payment: Payment | null; basketId: string | null }
  | { kind: "basket"; basket: Basket | null }
  | { kind: "settle"; transfer: Transfer }
  | { kind: "pick-group" }
  | { kind: "day-add"; type: AddKind | null; date: string }
  | { kind: "palette" }
  | null;

export function Shell() {
  const route = useRoute();
  const store = useStore();
  const journal = useJournal();
  const today = useToday();
  const toast = useToast();
  const [date, setDate] = useState(today);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const close = useCallback(() => setOverlay(null), []);
  const crewReady = store.status === "ready" && Boolean(store.me);

  const groups: GroupSummary[] = useMemo(
    () => (crewReady && store.me ? groupSummaries(store.full, store.me.id, seenGroups(), seenAt) : []),
    [crewReady, store.full, store.me],
  );

  const routeGroup = groupOf(route);
  useEffect(() => {
    if (!routeGroup || !store.me || !scopeSnapshot(store.full, routeGroup, store.me.id)) return;
    rememberVisit(route);
  }, [routeGroup, route, store.full, store.me]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOverlay(current => (current?.kind === "palette" ? null : { kind: "palette" }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const expenseFor = useCallback(
    (groupId: string | null) => {
      if (!crewReady) {
        toast(store.status === "no_profile" ? "Nie należysz do żadnej grupy." : "Ekipa jeszcze się wczytuje.");
        return;
      }
      if (groupId && store.me && scopeSnapshot(store.full, groupId, store.me.id)) {
        setOverlay({ kind: "expense", expense: null, basketId: groupId === "all" ? null : groupId });
        return;
      }
      const quick = quickGroup(groups, lastGroup());
      if (groups.length === 0) toast("Nie należysz do żadnej grupy.");
      else if (quick) setOverlay({ kind: "expense", expense: null, basketId: quick.basketId });
      else setOverlay({ kind: "pick-group" });
    },
    [crewReady, store.status, store.me, store.full, groups, toast],
  );

  const writeNote = (day: string) => {
    setOverlay(null);
    summonKeyboard();
    go(hrefOf({ tab: "day", view: "new-note", day: day === today ? null : day }));
  };

  const addToDay = (type: AddKind | null) => {
    const day = route.tab === "day" && (route.view === "today" || route.view === "plan") ? date : today;
    if (type === "note") writeNote(day);
    else setOverlay({ kind: "day-add", type, date: day });
  };

  const add = () => {
    if (route.tab === "crew") expenseFor(routeGroup);
    else addToDay(addKindOf(route));
  };

  const crewBadge = groups.reduce((sum, group) => sum + group.attention, 0);

  const edit = useMemo(
    () => ({
      editExpense: (expense: Expense) => setOverlay({ kind: "expense", expense, basketId: expense.basketId }),
      newExpense: (basketId: string | null) => setOverlay({ kind: "expense", expense: null, basketId }),
      openPayment: (payment: Payment) => setOverlay({ kind: "payment", payment, basketId: payment.basketId }),
      editBasket: (basket: Basket | null) => setOverlay({ kind: "basket", basket }),
      settle: (transfer: Transfer) => setOverlay({ kind: "settle", transfer }),
    }),
    [],
  );

  const refresh = useCallback(async () => {
    await Promise.all([store.reload(), Promise.resolve(journal.reload())]);
  }, [store, journal]);

  const inGames = route.tab === "crew" && (route.view === "games" || route.view === "game");
  const addKind = addKindOf(route);
  const addLabel = route.tab === "crew" ? "Dodaj wydatek" : addKind ? ADD_LABEL[addKind] : "Dodaj";

  return (
    <EditContext.Provider value={edit}>
      <div className={`app tab-${route.tab}`}>
        <TabBar route={route} onAdd={inGames ? null : add} addLabel={addLabel} crewBadge={crewBadge} />
        <main className="screen" id="main">
          <PullToRefresh onRefresh={refresh} />
          <OfflineBar offline={store.offline} journalError={journal.error} />
          <Screen
            route={route}
            date={date}
            today={today}
            onDate={setDate}
            groups={groups}
            onPalette={() => setOverlay({ kind: "palette" })}
            onAdd={add}
            onDayAdd={addToDay}
          />
        </main>
        {overlay?.kind === "expense" && (
          <ScopedSheet groupId={overlay.basketId ?? "all"}>
            <ExpenseSheet expense={overlay.expense} basketId={overlay.basketId} onClose={close} />
          </ScopedSheet>
        )}
        {overlay?.kind === "payment" && (
          <ScopedSheet groupId={overlay.basketId ?? "all"}>
            <PaymentSheet payment={overlay.payment} basketId={overlay.basketId} onClose={close} />
          </ScopedSheet>
        )}
        {overlay?.kind === "settle" && (
          <ScopedSheet groupId={overlay.transfer.basketId ?? "all"}>
            <SettleSheet transfer={overlay.transfer} onClose={close} />
          </ScopedSheet>
        )}
        {overlay?.kind === "basket" && <GroupSheet basket={overlay.basket} onClose={close} onCreated={id => go(`#/g/${id}`)} />}
        {overlay?.kind === "pick-group" && (
          <GroupPicker groups={groups} onClose={close} onPick={(group: GroupSummary) => setOverlay({ kind: "expense", expense: null, basketId: group.basketId })} />
        )}
        {overlay?.kind === "day-add" && <AddSheet kind={overlay.type} date={overlay.date} today={today} onNote={() => writeNote(overlay.date)} onClose={close} />}
        {overlay?.kind === "palette" && (
          <Palette
            onClose={close}
            onGo={(hash, day) => {
              if (day) setDate(day);
              go(hash);
              close();
            }}
          />
        )}
      </div>
    </EditContext.Provider>
  );
}

function ScopedSheet({ groupId, children }: { groupId: string; children: ReactNode }) {
  return <GroupScope groupId={groupId}>{children}</GroupScope>;
}

function Screen({
  route,
  date,
  today,
  onDate,
  groups,
  onPalette,
  onAdd,
  onDayAdd,
}: {
  route: Route;
  date: string;
  today: string;
  onDate: (date: string) => void;
  groups: GroupSummary[];
  onPalette: () => void;
  onAdd: () => void;
  onDayAdd: (type: AddKind) => void;
}) {
  if (route.tab === "day") {
    if (route.view === "todos") return <TodosScreen today={today} onAdd={() => onDayAdd("todo")} />;
    if (route.view === "habits") return <HabitsScreen today={today} onAdd={() => onDayAdd("habit")} />;
    if (route.view === "notes") return <NotesScreen today={today} onAdd={() => onDayAdd("note")} />;
    if (route.view === "note") return <NoteScreen key={route.note} id={route.note} day={today} />;
    if (route.view === "new-note") return <NoteScreen key="new" id={null} day={route.day ?? today} />;
    if (route.view === "plan") return <CalendarScreen date={date} today={today} onDate={onDate} />;
    return <DayScreen date={date} today={today} onDate={onDate} onPalette={onPalette} onAdd={onDayAdd} />;
  }
  if (route.tab === "you") {
    if (route.view === "stats") return <StatsScreen today={today} />;
    if (route.view === "workouts") return <WorkoutsScreen date={date} today={today} onDate={onDate} />;
    if (route.view === "admin") return <AdminScreen />;
    return <YouScreen />;
  }
  if (route.tab === "crew" && route.view === "groups") return <GroupsScreen groups={groups} />;
  return <CrewRoute route={route} groups={groups} onAdd={onAdd} />;
}

function AdminScreen() {
  const { admin, status } = useStore();
  if (status === "loading") return <CrewSkeleton />;
  if (!admin)
    return (
      <div className="page">
        <BackLink href="#/ty" label="Ty" />
        <Empty title="Panel tylko dla admina">Grupy i konta zakłada osoba, która prowadzi ekipę.</Empty>
      </div>
    );
  return <Admin />;
}

export function CrewRoute({ route, groups, onAdd }: { route: Route; groups: GroupSummary[]; onAdd: () => void }) {
  const store = useStore();
  const group = groupOf(route);
  if (store.status === "loading") return <CrewSkeleton />;
  if (store.status === "no_profile") return <NoCrew />;
  if (store.status === "error" || !store.me) return <CrewError />;
  if (!group) return null;
  return (
    <GroupScope key={group} groupId={group}>
      <Suspense fallback={<CrewSkeleton />}>
        <ScopedRoute route={route} groups={groups} onAdd={onAdd} />
      </Suspense>
    </GroupScope>
  );
}

function ScopedRoute({ route, groups, onAdd }: { route: Route; groups: GroupSummary[]; onAdd: () => void }) {
  const { allowed, groupId } = useStore();
  if (!allowed || !groupId)
    return (
      <div className="page">
        <BackLink href="#/ekipa" label="Grupy" />
        <Empty title="Tej grupy tu nie ma">Grupa nie istnieje albo do niej nie należysz.</Empty>
      </div>
    );
  const back = (view: Route) => () => go(hrefOf(view));
  if (route.tab !== "crew") return null;
  if (route.view === "games") return <GroupGames groups={groups} />;
  if (route.view === "game") {
    const hub = () => go(gamesHref(groupId));
    if (route.game === "wheel") return <Wheel scope={groupId} onBack={hub} />;
    if (route.game === "casino") return <Casino scope={groupId} onBack={hub} />;
    if (route.game === "race") return <Race scope={groupId} onBack={hub} />;
    if (route.game === "rocket") return <Rocket scope={groupId} onBack={hub} />;
    return <Blackjack scope={groupId} onBack={hub} />;
  }
  const board = { tab: "crew", view: "board", group: groupId } as const;
  if (route.view === "history") return <History groups={groups} />;
  if (route.view === "people") return <People groups={groups} onOpenProfile={id => go(`#/g/${groupId}/ekipa/${id}`)} />;
  if (route.view === "member") return <Profile key={route.member} memberId={route.member} onBack={() => window.history.back()} />;
  if (route.view === "trip") return <Trip basketId={groupId} onBack={back(board)} />;
  return <GroupScreen groups={groups} onAdd={onAdd} />;
}

