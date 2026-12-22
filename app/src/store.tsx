import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, setUnauthorizedHandler } from "./api";
import { clearSession, validSession } from "./auth";
import { scopeSnapshot } from "./groups";
import { counted, memberStats, pairTransfers, type MemberStats, type Transfer } from "./ledger";
import type { Basket, Member, Snapshot } from "./model";

/** „all” to grupa całej ekipy (wpisy bez basketId). */
export type GroupId = string;

type Store = {
  /** dane widoczne w bieżącym zakresie: cała apka albo jedna grupa */
  snapshot: Snapshot;
  /** wszystko, co serwer pokazał temu użytkownikowi */
  full: Snapshot;
  /** null: poza grupą; inaczej bieżąca grupa */
  groupId: GroupId | null;
  group: Basket | null;
  /** false: ta osoba nie należy do bieżącej grupy (albo grupy nie ma) i nie widzi jej danych */
  allowed: boolean;
  /** ostatnie odświeżenie nie doszło do serwera; pokazujemy ostatni znany stan */
  offline: boolean;
  me: Member | null;
  admin: boolean;
  memberById: Map<string, Member>;
  stats: Map<string, MemberStats>;
  transfers: Transfer[];
  status: "loading" | "ready" | "error" | "no_profile";
  reload: () => Promise<void>;
  apply: (update: (snapshot: Snapshot) => Snapshot) => void;
  signOut: () => void;
};

const Context = createContext<Store | null>(null);

const EMPTY: Snapshot = { members: [], expenses: [], payments: [], log: [], baskets: [], comments: [] };

function derive(snapshot: Snapshot) {
  const settled = counted(snapshot);
  return { stats: memberStats(settled), transfers: pairTransfers(settled) };
}

type Session = Pick<Store, "status" | "offline" | "admin" | "reload" | "apply" | "signOut">;

/** Wartość całej apki (bez zawężenia do grupy): to samo dla prawdziwego providera i dla testów. */
export function makeStore(snapshot: Snapshot, meId: string | null, session: Session): Store {
  const memberById = new Map(snapshot.members.map(member => [member.id, member]));
  return {
    snapshot,
    full: snapshot,
    groupId: null,
    group: null,
    allowed: true,
    me: meId ? memberById.get(meId) ?? null : null,
    memberById,
    ...derive(snapshot),
    ...session,
  };
}

export const StoreContext = Context;

export function StoreProvider({ children, onSignedOut }: { children: ReactNode; onSignedOut: () => void }) {
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY);
  const [meId, setMeId] = useState<string | null>(null);
  const [admin, setAdmin] = useState(false);
  const [status, setStatus] = useState<Store["status"]>("loading");
  const [offline, setOffline] = useState(false);

  const signOut = useCallback(() => {
    clearSession();
    onSignedOut();
  }, [onSignedOut]);

  useEffect(() => setUnauthorizedHandler(signOut), [signOut]);

  const reload = useCallback(async () => {
    try {
      const { meId: id, admin: isAdmin, ...next } = await api.state();
      setSnapshot({ ...next, comments: next.comments ?? [] });
      setMeId(id);
      setAdmin(Boolean(isAdmin));
      setStatus("ready");
      setOffline(false);
    } catch (error) {
      if (error instanceof ApiError && error.code === "no_profile") {
        setStatus("no_profile");
        setOffline(false);
        return;
      }
      setOffline(error instanceof ApiError && error.code === "offline");
      setStatus(current => (current === "ready" ? current : "error"));
    }
  }, []);

  useEffect(() => {
    // świeży token przy starcie, żeby uprawnienia admina (cognito:groups) były aktualne
    void validSession(true)
      .catch(() => null)
      .then(() => reload());
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  const value = useMemo<Store>(
    () => makeStore(snapshot, meId, { status, offline, admin, reload, apply: update => setSnapshot(current => update(current)), signOut }),
    [snapshot, meId, admin, status, offline, reload, signOut],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Zawęża wszystko pod spodem do jednej grupy: wydatki, spłaty, dziennik, skład i salda. Obca grupa jest pusta. */
export function GroupScope({ groupId, children }: { groupId: GroupId; children: ReactNode }) {
  const parent = useStore();
  const value = useMemo<Store>(() => {
    const scoped = scopeSnapshot(parent.full, groupId, parent.me?.id);
    if (!scoped) return { ...parent, snapshot: { ...EMPTY, members: [] }, groupId, group: null, allowed: false, ...derive(EMPTY) };
    return { ...parent, snapshot: scoped, groupId, group: scoped.baskets[0] ?? null, allowed: true, ...derive(scoped) };
  }, [parent, groupId]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useStore(): Store {
  const store = useContext(Context);
  if (!store) throw new Error("useStore outside StoreProvider");
  return store;
}
