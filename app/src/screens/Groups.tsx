import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../api";
import { Icon } from "../design/Icon";
import { CREW_NAME, leadGroup, managedOnly, nextMove, type GroupSummary } from "../groups";
import { formatMoney } from "../money";
import { GAME_INFO } from "../gameInfo";
import { gamesHref } from "../routes";
import { lastGame, lastGroup } from "../seen";
import { CrewSkeleton, NoCrew } from "../shell/CrewStates";
import { useStore } from "../store";
import type { Basket } from "../model";
import { Amount, Avatar, Empty, MemberPicker, MoneyParts, peopleWord, SectionHead, Sheet } from "../ui";
import { useContext } from "react";
import { EditContext } from "./History";


/** Nazwa grupy do wyświetlenia; null to grupa całej ekipy. */
export function useGroupName() {
  const { full } = useStore();
  return (basketId: string | null | undefined) => (basketId ? full.baskets.find(basket => basket.id === basketId)?.name ?? "grupa" : CREW_NAME);
}

const standingWord = (cents: number) => (cents > 0 ? "należy ci się" : cents < 0 ? "wisisz" : "na zero");

const VERB = (cents: number) => (cents < 0 ? "Wisisz" : cents > 0 ? "Należy ci się" : "Jesteś na zero");

function NewsTag({ group }: { group: GroupSummary }) {
  if (group.attention + group.fresh === 0) return null;
  return (
    <span className="group-news" aria-label={group.attention > 0 ? `${group.attention} czeka na ciebie` : `${group.fresh} nowe`}>
      <i className="dot-new" />
      {group.attention > 0 ? `${group.attention} czeka` : "nowe"}
    </span>
  );
}

/** Ostatnio otwarta grupa na wierzchu Ekipy: saldo, moje przelewy i dodanie wydatku bez wchodzenia w grupę. */
function LeadGroup({ group, meId }: { group: GroupSummary; meId: string }) {
  const { memberById } = useStore();
  const { newExpense, settle } = useContext(EditContext);
  const move = nextMove(group, meId);
  const balance = group.standingCents;
  const name = (id: string) => (id === meId ? "ty" : memberById.get(id)?.name ?? "ktoś");
  const shown = group.mine.slice(0, 3);
  return (
    <section className={`lead-group tone-${balance < 0 ? "neg" : balance > 0 ? "pos" : "zero"}`} aria-labelledby="lead-group-name">
      <a className="lead-top" href={`#/g/${group.id}`}>
        <span className="lead-name">
          <b id="lead-group-name">{group.name}</b>
          <NewsTag group={group} />
        </span>
        <span className="lead-open">
          Otwórz <Icon name="right" />
        </span>
      </a>
      <div className="lead-balance">
        <p className="hero-verb">{VERB(balance)}</p>
        <p className="lead-amount num">
          <MoneyParts cents={balance} />
        </p>
      </div>
      {shown.length > 0 ? (
        <ul className="lead-moves">
          {shown.map(transfer => {
            const other = transfer.fromId === meId ? transfer.toId : transfer.fromId;
            return (
              <li key={`${transfer.fromId}-${transfer.toId}`}>
                <Avatar member={memberById.get(other)} size={26} />
                <span className="lead-pair">
                  {transfer.fromId === meId ? "Ty" : name(transfer.fromId)} <Icon name="arrow" /> {name(transfer.toId)}
                </span>
                <b className={`num ${transfer.fromId === meId ? "neg" : "pos"}`}>{formatMoney(transfer.amountCents)}</b>
              </li>
            );
          })}
          {group.mine.length > shown.length && <li className="lead-more">i jeszcze {group.mine.length - shown.length}</li>}
        </ul>
      ) : (
        <p className="lead-quiet">Nikt tu nikomu nic nie wisi.</p>
      )}
      <div className="lead-actions">
        <button type="button" className="btn primary" onClick={() => newExpense(group.basketId)}>
          <Icon name="plus" /> Wydatek
        </button>
        {move ? (
          <button type="button" className="btn" onClick={() => settle(move.transfer)}>
            {move.pay ? "Oddaję" : "Odebrane"}
          </button>
        ) : (
          <a className="btn" href={`#/g/${group.id}/historia`}>
            Historia
          </a>
        )}
      </div>
      <LeadGames groupId={group.id} />
    </section>
  );
}

/** Gry ostatniej grupy prosto z Ekipy: ostatnia gra jednym dotknięciem, obok skrót do wszystkich. */
function LeadGames({ groupId }: { groupId: string }) {
  const recent = GAME_INFO.find(game => game.game === lastGame(groupId));
  return (
    <div className="lead-games">
      <a className="lead-play" href={gamesHref(groupId, recent?.game)}>
        <span className="game-icon">
          <Icon name={recent?.icon ?? "games"} />
        </span>
        <span className="row-main">
          <small>{recent ? "Zagraj dalej" : "Gry grupy"}</small>
          <b>{recent ? recent.name : "Koło, ruletka, rakieta i inne"}</b>
        </span>
      </a>
      {recent && (
        <a className="lead-all-games" href={gamesHref(groupId)}>
          Wszystkie gry
          <Icon name="right" />
        </a>
      )}
    </div>
  );
}

function GroupRow({ group, current }: { group: GroupSummary; current: boolean }) {
  const { memberById } = useStore();
  return (
    <li>
      <a className={`list-row group-row${current ? " current" : ""}`} href={`#/g/${group.id}`}>
        <span className="row-main">
          <span className="group-title">
            <b>{group.name}</b>
            <NewsTag group={group} />
          </span>
          <span className="group-sub">
            <span className="faces">
              {group.memberIds.slice(0, 5).map(id => (
                <Avatar key={id} member={memberById.get(id)} size={22} />
              ))}
            </span>
            {group.memberIds.length > 5 && <span className="faces-more">+{group.memberIds.length - 5}</span>}
            <small>{peopleWord(group.memberIds.length)}</small>
          </span>
        </span>
        <span className="group-side">
          <Amount cents={group.standingCents} sign />
          <small>{standingWord(group.standingCents)}</small>
        </span>
      </a>
    </li>
  );
}

/** Zakładka Ekipa: lista grup, w których jestem, z saldem w każdej i znacznikiem nowej aktywności. */
export function GroupsScreen({ groups, last = lastGroup() }: { groups: GroupSummary[]; last?: string | null }) {
  const store = useStore();
  const { editBasket } = useContext(EditContext);
  if (store.status === "loading") return <CrewSkeleton title="Ekipa" />;
  if (store.status === "no_profile") return <NoCrew />;
  if (store.status === "error" || !store.me)
    return (
      <div className="page">
        <Empty
          title={store.offline ? "Czekam na zasięg" : "Nie udało się wczytać ekipy"}
          actions={
            <button type="button" className="btn primary" onClick={() => void store.reload()}>
              Spróbuj ponownie
            </button>
          }
        >
          {store.offline ? "Grupy wczytają się same, gdy wróci sieć. Dziennik działa dalej bez niej." : "Serwer nie odpowiedział. Dziennik działa dalej."}
        </Empty>
      </div>
    );

  const total = groups.reduce((sum, group) => sum + group.standingCents, 0);
  const managed = managedOnly(store.full, store.me.id, store.admin);
  const lead = leadGroup(groups, last);
  const others = groups.filter(group => group.id !== lead?.id);

  return (
    <div className="page">
      <header className="page-head">
        <div className="head-row">
          <h1>Ekipa</h1>
          {store.admin && (
            <button type="button" className="btn small" onClick={() => editBasket(null)}>
              <Icon name="plus" /> Grupa
            </button>
          )}
        </div>
        {groups.length > 1 && (
          <p className="lead crew-total">
            Razem w {groups.length} grupach: <Amount cents={total} sign /> <span className="muted">{standingWord(total)}</span>
          </p>
        )}
      </header>

      {groups.length === 0 ? (
        <Empty
          title="Nie jesteś jeszcze w żadnej grupie"
          actions={
            store.admin ? (
              <button type="button" className="btn primary" onClick={() => editBasket(null)}>
                <Icon name="plus" /> Załóż pierwszą grupę
              </button>
            ) : undefined
          }
        >
          {store.admin ? null : "Pojawi się tu, gdy admin cię doda."}
        </Empty>
      ) : (
        <>
          {lead && <LeadGroup group={lead} meId={store.me.id} />}
          {others.length > 0 && (
            <section className="sec">
              <SectionHead title="Pozostałe grupy">
                <span className="sec-meta">{others.length}</span>
              </SectionHead>
              <ul className="list groups">
                {others.map(group => (
                  <GroupRow key={group.id} group={group} current={false} />
                ))}
              </ul>
            </section>
          )}
          <p className="sec-foot crew-privacy">
            <Icon name="lock" /> Wydatki, salda i rozmowy każdej grupy widzą tylko jej członkowie.
          </p>
        </>
      )}

      {managed.length > 0 && (
        <section className="sec">
          <SectionHead title="Zarządzasz, ale nie należysz" />
          <ul className="list">
            {managed.map(basket => (
              <li key={basket.id}>
                <button type="button" className="list-row" onClick={() => editBasket(basket)}>
                  <span className="row-main">
                    <b className="row-title">{basket.name}</b>
                    <small>{peopleWord(basket.memberIds.length)} · wydatków tej grupy nie widzisz</small>
                  </span>
                  <Icon name="edit" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** „+” z listy grup albo z Gier: do której grupy dodać wydatek. */
export function GroupPicker({ groups, onPick, onClose }: { groups: GroupSummary[]; onPick: (group: GroupSummary) => void; onClose: () => void }) {
  return (
    <Sheet onClose={onClose} title="Wydatek do grupy" closeLabel="Anuluj">
      <ul className="list picker-list">
        {groups.map(group => (
          <li key={group.id}>
            <button type="button" className="list-row" onClick={() => onPick(group)}>
              <span className="row-main">
                <b className="row-title">{group.name}</b>
                <small>{peopleWord(group.memberIds.length)}</small>
              </span>
              <Amount cents={group.standingCents} sign />
              <Icon name="right" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** Szybkie przełączanie grup z nagłówka grupy. */
export function GroupSwitcher({ groups, current, onClose, suffix = "" }: { groups: GroupSummary[]; current: string; onClose: () => void; suffix?: string }) {
  return (
    <Sheet onClose={onClose} title="Przełącz grupę">
      <ul className="list picker-list">
        {groups.map(group => (
          <li key={group.id}>
            <a className={`list-row${group.id === current ? " current" : ""}`} href={`#/g/${group.id}${suffix}`} onClick={onClose} aria-current={group.id === current ? "page" : undefined}>
              <span className="row-main">
                <span className="group-title">
                  <b>{group.name}</b>
                  {group.attention + group.fresh > 0 && <i className="dot-new" aria-label="nowa aktywność" />}
                </span>
                <small>{peopleWord(group.memberIds.length)}</small>
              </span>
              <Amount cents={group.standingCents} sign />
              {group.id === current && <Icon name="check" />}
            </a>
          </li>
        ))}
      </ul>
      <a className="btn ghost wide switcher-all" href="#/ekipa" onClick={onClose}>
        Wszystkie grupy
      </a>
    </Sheet>
  );
}

export function GroupSheet({ basket, onClose, onCreated }: { basket: Basket | null; onClose: () => void; onCreated: (id: string) => void }) {
  const { snapshot, me, apply } = useStore();
  const [name, setName] = useState(basket?.name ?? "");
  const [members, setMembers] = useState<Set<string>>(() => new Set(basket?.memberIds ?? (me ? [me.id] : [])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ready = name.trim().length > 0 && members.size >= 2;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const draft = { name: name.trim(), memberIds: [...members] };
      const saved = basket ? await api.updateBasket(basket.id, draft) : await api.createBasket(draft);
      apply(current => ({ ...current, baskets: [saved, ...current.baskets.filter(item => item.id !== saved.id)] }));
      onClose();
      if (!basket) onCreated(saved.id);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  async function remove() {
    if (!basket) return;
    setBusy(true);
    try {
      await api.deleteBasket(basket.id);
      apply(current => ({ ...current, baskets: current.baskets.filter(item => item.id !== basket.id) }));
      onClose();
      window.location.hash = "#/ty/admin";
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose} title={basket ? "Grupa" : "Nowa grupa"} closeLabel="Anuluj">
      <form className="stack" onSubmit={save}>
        <label className="field">
          <span>Nazwa</span>
          <input value={name} onChange={event => setName(event.target.value)} maxLength={40} autoFocus={!basket} required />
        </label>
        <div className="field">
          <span>
            Kto należy
            <em className="field-aside">{members.size} os.</em>
          </span>
          <MemberPicker
            members={snapshot.members}
            meId={me?.id}
            selected={members}
            multiple
            onToggle={id =>
              setMembers(current => {
                const next = new Set(current);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
          />
        </div>
        <p className="hint">Wydatki, spłaty i historię tej grupy widzą tylko jej członkowie.</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          {basket &&
            (confirmDelete ? (
              <button type="button" className="btn danger" onClick={remove} disabled={busy}>
                Na pewno usuń
              </button>
            ) : (
              <button type="button" className="link link-danger" onClick={() => setConfirmDelete(true)}>
                Usuń grupę
              </button>
            ))}
          <button className="btn primary" disabled={!ready || busy}>
            {busy ? "Zapisuję…" : basket ? "Zapisz" : "Załóż grupę"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
