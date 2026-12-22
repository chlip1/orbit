import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api, ApiError, errorMessage, type CasinoTable } from "../api";
import { addTile, CHIPS_MAX, chipsProblem, chipsWord, formatChips, grantInTurn, grantLabel, pressChips, signedDelta, type ChipsDraft } from "../chips";
import { Icon } from "../design/Icon";
import { GAME_INFO } from "../gameInfo";
import type { GroupSummary } from "../groups";
import type { Member } from "../model";
import { gamesHref, type GameName } from "../routes";
import { lastGame } from "../seen";
import { useStore } from "../store";
import { Avatar, CHIP_KEYS, Keypad, MemberPicker, peopleWord, SectionHead, Segment, Sheet, useToast, useTypedKeys } from "../ui";
import { GroupHeader } from "./GroupHeader";

export type ChipsRow = { memberId: string; balance: number; spins: number; biggestWin: number };

/** Ranking żetonów: każdy członek grupy, także ten, kto jeszcze nie grał, od najbogatszego. */
export function chipsRanking(members: Member[], table: CasinoTable | null): ChipsRow[] {
  const players = new Map((table?.players ?? []).map(row => [row.memberId, row]));
  return members
    .map(member => {
      const row = players.get(member.id);
      return { memberId: member.id, balance: row?.balance ?? 0, spins: row?.spins ?? 0, biggestWin: row?.biggestWin ?? 0 };
    })
    .sort((a, b) => b.balance - a.balance);
}

const firstName = (name: string | undefined) => (name ?? "Ktoś").trim().split(/\s+/)[0]!;

function grantError(cause: unknown, name: string): string {
  if (cause instanceof ApiError && cause.code === "not_enough_chips") return `${name} ma już mniej żetonów. Odśwież i spróbuj jeszcze raz.`;
  return errorMessage(cause);
}

/** Sekcja Gry w grupie: gry tej grupy, moje żetony i ranking; admin przydziela tu żetony. */
export function GroupGames({ groups, recent }: { groups: GroupSummary[]; recent?: GameName | null }) {
  const { groupId } = useStore();
  const [table, setTable] = useState<CasinoTable | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!groupId) return;
    let live = true;
    api
      .casino(groupId)
      .then(next => live && setTable(next))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [groupId, attempt]);

  return (
    <GamesView
      groups={groups}
      recent={recent === undefined ? lastGame(groupId ?? "") : recent}
      table={table}
      failed={failed && !table}
      onTable={setTable}
      onRetry={() => {
        setFailed(false);
        setAttempt(value => value + 1);
      }}
    />
  );
}

export function GamesView({
  groups,
  recent,
  table,
  failed = false,
  onTable,
  onRetry = () => undefined,
}: {
  groups: GroupSummary[];
  recent: GameName | null;
  table: CasinoTable | null;
  failed?: boolean;
  onTable: (table: CasinoTable) => void;
  onRetry?: () => void;
}) {
  const { me, memberById, groupId, admin, snapshot } = useStore();
  const toast = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const [everyone, setEveryone] = useState(false);
  const rows = useMemo(() => chipsRanking(snapshot.members, table), [snapshot.members, table]);
  const balances = useMemo(() => new Map(rows.map(row => [row.memberId, row.balance])), [rows]);
  const mine = rows.find(row => row.memberId === me?.id)?.balance ?? 0;
  const again = GAME_INFO.find(game => game.game === recent);
  const canGrant = admin && Boolean(table) && Boolean(groupId);
  const scope = groupId ?? "";
  const editedMember = editing ? memberById.get(editing) : undefined;

  const undo = async (memberId: string, delta: number) => {
    const name = firstName(memberById.get(memberId)?.name);
    try {
      const next = await api.grantChips(scope, memberId, -delta);
      onTable(next);
      toast(`Cofnięte: ${name} ma znów ${formatChips(next.players.find(row => row.memberId === memberId)?.balance ?? 0)}.`);
    } catch (cause) {
      toast(cause instanceof ApiError && cause.code === "not_enough_chips" ? "Część tych żetonów już poszła w grę. Odejmij ręcznie." : errorMessage(cause));
    }
  };

  return (
    <div className="page games">
      <GroupHeader
        view="games"
        groups={groups}
        meta={
          <span className="chips-pill" aria-label={`Twoje żetony: ${table ? formatChips(mine) : "wczytuję"}`}>
            <b className="num">{table ? formatChips(mine) : "…"}</b>
            <small>{table ? chipsWord(mine) : "żetonów"}</small>
          </span>
        }
      />

      {again && (
        <a className="play-again" href={gamesHref(scope, again.game)}>
          <span className="play-art">
            <Icon name={again.icon} />
          </span>
          <span className="row-main">
            <small>Zagraj dalej</small>
            <b>{again.name}</b>
            <span className="play-text">{again.text}</span>
          </span>
          <span className="play-go" aria-hidden="true">
            <Icon name="arrow" />
          </span>
        </a>
      )}

      <section className="sec sec-tight" aria-label="Wszystkie gry">
        <ul className="game-grid">
          {GAME_INFO.filter(game => game !== again).map(game => (
            <li key={game.game}>
              <a className="game-tile" href={gamesHref(scope, game.game)}>
                <span className="game-icon">
                  <Icon name={game.icon} />
                </span>
                <b>{game.name}</b>
                <small>{game.text}</small>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="sec chips-board" aria-labelledby="chips-rank-title">
        <SectionHead title="Żetony grupy" id="chips-rank-title">
          {canGrant && (
            <button type="button" className="btn small give-all" onClick={() => setEveryone(true)} aria-haspopup="dialog">
              <Icon name="users" /> Daj wszystkim
            </button>
          )}
        </SectionHead>
        {failed ? (
          <div className="list">
            <p className="list-empty">
              Nie udało się wczytać żetonów.{" "}
              <button type="button" className="link" onClick={onRetry}>
                Spróbuj ponownie
              </button>
            </p>
          </div>
        ) : (
          <ol className={`list chips-rank${table ? "" : " is-loading"}`} aria-busy={!table}>
            {rows.map((row, index) => {
              const member = memberById.get(row.memberId);
              const lead = Boolean(table) && index === 0 && row.balance > 0;
              const body = (
                <>
                  <span className="rank num">{index + 1}</span>
                  <Avatar member={member} size={34} crown={lead} />
                  <span className="row-main">
                    <b className="row-title">{row.memberId === me?.id ? `${member?.name} (ty)` : member?.name}</b>
                    <small>{!table ? "wczytuję" : lead ? "prowadzi" : row.balance <= 0 ? "bez żetonów" : row.spins > 0 ? `${row.spins} gier, rekord +${formatChips(row.biggestWin)}` : "jeszcze nie grał(a)"}</small>
                  </span>
                  <b className={`num rank-balance${table && row.balance <= 0 ? " neg" : ""}`}>{table ? formatChips(row.balance) : "…"}</b>
                </>
              );
              return (
                <li key={row.memberId}>
                  {canGrant ? (
                    <button
                      type="button"
                      className="list-row rank-row"
                      data-member={row.memberId}
                      aria-haspopup="dialog"
                      aria-label={`${member?.name ?? "Ktoś"}: ${formatChips(row.balance)} ${chipsWord(row.balance)}. Daj albo odejmij`}
                      onClick={() => setEditing(row.memberId)}
                    >
                      {body}
                      <span className="rank-edit" aria-hidden="true">
                        <Icon name="plus" />
                      </span>
                    </button>
                  ) : (
                    <div className="list-row">{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        <p className="sec-foot">{canGrant ? "Dotknij gracza, żeby dać albo odjąć żetony. Każda zmiana trafia do dziennika grupy." : "Żetony przydziela admin grupy. Gracie bez prawdziwych pieniędzy."}</p>
      </section>

      {canGrant && editedMember && (
        <ChipsSheet
          member={editedMember}
          balance={balances.get(editedMember.id) ?? 0}
          scope={scope}
          onClose={() => setEditing(null)}
          onSaved={(next, delta) => {
            onTable(next);
            setEditing(null);
            toast(`${firstName(editedMember.name)}: ${delta > 0 ? "+" : "−"}${formatChips(Math.abs(delta))} ${chipsWord(delta)}`, { label: "Cofnij", run: () => void undo(editedMember.id, delta) });
          }}
        />
      )}

      {canGrant && everyone && (
        <GiveAllSheet
          members={snapshot.members}
          meId={me?.id}
          scope={scope}
          onClose={() => setEveryone(false)}
          onTable={onTable}
          onFinished={(count, amount) => {
            setEveryone(false);
            toast(`Rozdane: ${peopleWord(count)} po ${formatChips(amount)} ${chipsWord(amount)}.`);
          }}
        />
      )}
    </div>
  );
}

const TILES = [100, 500, 1000, -100] as const;

/** Arkusz admina dla jednego gracza: ile dać albo odjąć, z podglądem salda po zmianie. */
export function ChipsSheet({
  member,
  balance,
  scope,
  onClose,
  onSaved,
  initial = { mode: "give", amount: "" },
}: {
  member: Member;
  balance: number;
  scope: string;
  onClose: () => void;
  onSaved: (table: CasinoTable, delta: number) => void;
  initial?: ChipsDraft;
}) {
  const [draft, setDraft] = useState<ChipsDraft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = firstName(member.name);
  const delta = signedDelta(draft);
  const after = balance + delta;
  const problem = chipsProblem(delta, balance, name);
  const tooMuch = delta < 0 && -delta > balance && balance > 0;

  const change = useCallback((next: (draft: ChipsDraft) => ChipsDraft) => {
    setError(null);
    setDraft(next);
  }, []);
  const press = useCallback((key: string) => change(current => ({ ...current, amount: pressChips(current.amount, key) })), [change]);
  useTypedKeys(press, !busy, false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (problem || busy) return;
    setBusy(true);
    setError(null);
    try {
      onSaved(await api.grantChips(scope, member.id, delta), delta);
    } catch (cause) {
      setError(grantError(cause, name));
      setBusy(false);
    }
  }

  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return (
    <Sheet onClose={busy ? () => undefined : onClose} title="Żetony" closeLabel="Anuluj">
      <form className="chips-sheet" onSubmit={save} aria-busy={busy}>
        <fieldset disabled={busy} className="stack">
          <div className="chips-who">
            <Avatar member={member} size={48} />
            <span className="row-main">
              <b>{member.name}</b>
              <small>
                ma teraz <span className="num">{formatChips(balance)}</span> {chipsWord(balance)}
              </small>
            </span>
          </div>

          <Segment
            className="chips-mode"
            label="Daj albo odejmij"
            value={draft.mode}
            onChange={mode => change(current => ({ ...current, mode }))}
            options={[
              ["give", "Daj"],
              ["take", "Odejmij"],
            ]}
          />

          <div className={`chips-preview tone-${delta > 0 ? "pos" : delta < 0 ? "neg" : "zero"}`}>
            <p className="chips-delta num" aria-label={`Zmiana: ${sign}${formatChips(Math.abs(delta))}`}>
              {sign}
              {formatChips(Math.abs(delta))}
            </p>
            <p className="chips-after" aria-live="polite">
              <small>Saldo po zmianie</small>
              <span className="num">
                <span className="was">{formatChips(balance)}</span>
                <Icon name="arrow" />
                <b className={after < 0 ? "neg" : undefined}>{after < 0 ? "za mało" : formatChips(after)}</b>
              </span>
            </p>
          </div>

          <div className="chips-tiles" role="group" aria-label="Szybkie kwoty">
            {TILES.map(tile => (
              <button type="button" key={tile} className={`chip-tile${tile < 0 ? " minus" : ""}`} onClick={() => change(current => addTile(current, tile))} aria-label={`${tile > 0 ? "Dodaj" : "Odejmij"} ${tile > 0 ? tile : -tile}`}>
                {tile > 0 ? "+" : "−"}
                {formatChips(Math.abs(tile))}
              </button>
            ))}
          </div>

          <Keypad keys={CHIP_KEYS} onPress={press} label="Klawiatura żetonów" />
        </fieldset>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="sheet-foot">
          {tooMuch && (
            <button type="button" className="btn ghost wide" onClick={() => change(() => ({ mode: "take", amount: String(balance) }))}>
              Odejmij wszystkie {formatChips(balance)}
            </button>
          )}
          <button className="btn primary wide" disabled={Boolean(problem) || busy}>
            {busy ? "Zapisuję…" : problem ?? grantLabel(delta, member.name)}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

type Run = { state: "edit" } | { state: "running" } | { state: "stopped" } | { state: "failed"; memberId: string; message: string };

/** „Daj wszystkim”: ta sama liczba każdemu wybranemu, po kolei, z postępem i ponowieniem reszty po błędzie. */
export function GiveAllSheet({
  members,
  meId,
  scope,
  onClose,
  onTable,
  onFinished,
}: {
  members: Member[];
  meId: string | undefined;
  scope: string;
  onClose: () => void;
  onTable: (table: CasinoTable) => void;
  onFinished: (count: number, amount: number) => void;
}) {
  const [amount, setAmount] = useState("");
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(members.map(member => member.id)));
  const [done, setDone] = useState<Set<string>>(() => new Set());
  const [run, setRun] = useState<Run>({ state: "edit" });
  const stop = useRef(false);
  const value = Number(amount || 0);
  const picked = members.filter(member => chosen.has(member.id));
  const queue = picked.filter(member => !done.has(member.id)).map(member => member.id);
  const running = run.state === "running";
  const started = run.state !== "edit";
  const problem = value === 0 ? "Wpisz liczbę żetonów" : picked.length === 0 ? "Wybierz, komu dać" : null;

  const press = useCallback((key: string) => setAmount(current => pressChips(current, key)), []);
  useTypedKeys(press, !started, false);

  async function start() {
    if (problem || running) return;
    stop.current = false;
    setRun({ state: "running" });
    const last: { table: CasinoTable | null } = { table: null };
    const outcome = await grantInTurn(
      queue,
      async memberId => {
        last.table = await api.grantChips(scope, memberId, value);
      },
      memberId => setDone(current => new Set(current).add(memberId)),
      () => stop.current,
    );
    if (last.table) onTable(last.table);
    if (outcome.failed) setRun({ state: "failed", memberId: outcome.failed.memberId, message: errorMessage(outcome.failed.error) });
    else if (outcome.rest.length > 0) setRun({ state: "stopped" });
    else onFinished(picked.length, value);
  }

  const name = (member: Member) => (member.id === meId ? `${member.name} (ty)` : member.name);
  const failedName = run.state === "failed" ? firstName(members.find(member => member.id === run.memberId)?.name) : "";

  return (
    <Sheet
      onClose={() => {
        if (running) stop.current = true;
        else onClose();
      }}
      title="Daj wszystkim"
      closeLabel={running ? "Zatrzymaj" : started ? "Zamknij" : "Anuluj"}
    >
      <div className="give-sheet stack" aria-busy={running}>
        {!started ? (
          <>
            <p className="chips-delta num give-amount" aria-live="polite">
              {value > 0 ? `+${formatChips(value)}` : "0"}
              <small>każdemu</small>
            </p>
            <div className="chips-tiles three" role="group" aria-label="Szybkie kwoty">
              {[100, 500, 1000].map(tile => (
                <button type="button" key={tile} className="chip-tile" onClick={() => setAmount(current => String(Math.min(CHIPS_MAX, Number(current || 0) + tile)))} aria-label={`Dodaj ${tile}`}>
                  +{formatChips(tile)}
                </button>
              ))}
            </div>
            <Keypad keys={CHIP_KEYS} onPress={press} label="Klawiatura żetonów" />
            <div className="field">
              <span>
                Komu
                <em className="field-aside">{peopleWord(picked.length)}</em>
              </span>
              <MemberPicker
                members={members}
                meId={meId}
                selected={chosen}
                multiple
                size={40}
                onToggle={id =>
                  setChosen(current => {
                    const next = new Set(current);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
              />
            </div>
          </>
        ) : (
          <>
            <div className="give-progress-head">
              <b className="num">
                {done.size} z {picked.length}
              </b>
              <span>{running ? `rozdaję po ${formatChips(value)}…` : run.state === "failed" ? "przerwane" : "zatrzymane"}</span>
            </div>
            <div className="give-progress" role="progressbar" aria-label="Postęp rozdawania" aria-valuemin={0} aria-valuemax={picked.length} aria-valuenow={done.size}>
              <i style={{ width: `${picked.length ? (done.size / picked.length) * 100 : 0}%` }} />
            </div>
            <ul className="list give-list">
              {picked.map(member => {
                const state = done.has(member.id) ? "done" : run.state === "failed" && run.memberId === member.id ? "failed" : running ? "waiting" : "rest";
                return (
                  <li key={member.id} className={`list-row give-row is-${state}`}>
                    <Avatar member={member} size={32} />
                    <span className="row-main">
                      <b className="row-title">{name(member)}</b>
                    </span>
                    <span className="give-state">
                      {state === "done" && (
                        <>
                          <Icon name="check" /> +{formatChips(value)}
                        </>
                      )}
                      {state === "failed" && (
                        <>
                          <Icon name="alert" /> nie wyszło
                        </>
                      )}
                      {state === "waiting" && "czeka"}
                      {state === "rest" && "jeszcze nie"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {run.state === "failed" && (
          <p className="form-error" role="alert">
            {failedName}: {run.message.replace(/\.$/, "")}. Kto ma znacznik, już dostał żetony; ponowienie da tylko pozostałym.
          </p>
        )}
        {run.state === "stopped" && (
          <p className="hint" role="status">
            Zatrzymane. Kto ma znacznik, już dostał żetony.
          </p>
        )}

        <div className="sheet-foot">
          {!started && !problem && (
            <p className="give-sum">
              {peopleWord(picked.length)} × {formatChips(value)} = <b className="num">{formatChips(picked.length * value)}</b> {chipsWord(picked.length * value)}
            </p>
          )}
          {running ? (
            <button type="button" className="btn wide" onClick={() => (stop.current = true)}>
              Zatrzymaj
            </button>
          ) : (
            <button type="button" className="btn primary wide" disabled={Boolean(problem)} onClick={() => void start()}>
              {problem ?? (started ? `Ponów dla pozostałych (${queue.length})` : `Daj każdemu ${formatChips(value)}`)}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
