import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api, errorMessage, uploadPhoto } from "../api";
import { accountLogin, changePassword, PASSWORD_MIN_LENGTH, storedSession } from "../auth";
import { BRAND } from "../brand";
import { useJournal } from "../day/data";
import { rangeRate, streakOf } from "../day/features/habits/habitRhythm";
import { addDays, useToday } from "../day/lib/day";
import { Icon } from "../design/Icon";
import { introEnabled, setIntroEnabled } from "../Intro";
import { setSound, soundOn } from "../sfx";
import { useStore } from "../store";
import { applyTheme, storedTheme, type ThemeChoice } from "../theme";
import { Avatar, Row, Segment, SectionHead, Sheet, Toggle, useToast } from "../ui";
import { formatMoneyShort } from "../money";

async function squareJpeg(file: File, size = 512): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("encode"))), "image/jpeg", 0.86));
}

type InstallPrompt = Event & { prompt: () => Promise<void> };

let deferredInstall: InstallPrompt | null = null;
if (typeof window !== "undefined")
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstall = event as InstallPrompt;
  });

const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export function YouScreen() {
  const store = useStore();
  const journal = useJournal();
  const today = useToday();
  const toast = useToast();
  const login = accountLogin(storedSession());
  const me = store.me;
  const [theme, setTheme] = useState<ThemeChoice>(storedTheme);
  const [intro, setIntro] = useState(introEnabled);
  const [sound, setSoundState] = useState(soundOn);
  const [sheet, setSheet] = useState<"password" | "profile" | "install" | null>(null);

  const line = useMemo(() => {
    const best = journal.habits.reduce((max, habit) => Math.max(max, streakOf(habit, journal.log, today)), 0);
    const monthStart = `${today.slice(0, 7)}-01`;
    const rate = rangeRate(journal.habits, journal.log, monthStart, today).rate;
    const spent =
      me && store.status === "ready"
        ? store.full.expenses
            .filter(expense => expense.date >= addDays(today, -29) && expense.disputes.length === 0)
            .reduce((sum, expense) => sum + (expense.shares.find(share => share.memberId === me.id)?.amountCents ?? 0), 0)
        : null;
    return { best, rate, spent };
  }, [journal.habits, journal.log, today, me, store.status, store.full]);

  const name = me?.name ?? login ?? "Ty";

  return (
    <div className="page you">
      <header className="page-head">
        <div className="me">
          <Avatar member={me ?? { id: login ?? "ty", name, photoKey: null, createdAt: "" }} size={72} />
          <div>
            <h1>{name}</h1>
            <p className="muted">
              {login ? `@${login}` : ""}
              {store.status === "no_profile" ? " · konto z dziennikiem" : store.admin ? " · admin ekipy" : ""}
            </p>
          </div>
        </div>
        <dl className="me-stats">
          <div>
            <dt>Najdłuższa seria</dt>
            <dd className="num">{line.best} dni</dd>
          </div>
          <div>
            <dt>Nawyki w miesiącu</dt>
            <dd className="num">{line.rate === null ? "—" : `${line.rate}%`}</dd>
          </div>
          {line.spent !== null && (
            <div>
              <dt>Twoje wydatki, 30 dni</dt>
              <dd className="num">{formatMoneyShort(line.spent)}</dd>
            </div>
          )}
        </dl>
      </header>

      <section className="sec">
        <SectionHead title="Twoje" />
        <div className="rows">
          <Row icon="chart" label="Statystyki" href="#/ty/statystyki" />
          {journal.features.includes("workouts") && <Row icon="dumbbell" label="Treningi" hint={`${journal.workouts.filter(session => session.date.slice(0, 7) === today.slice(0, 7)).length} w tym miesiącu`} href="#/ty/treningi" />}
          <Row icon="note" label="Notatki" href="#/dzien/notatki" />
          <Row icon="habit" label="Nawyki" href="#/dzien/nawyki" />
        </div>
      </section>

      <section className="sec">
        <SectionHead title="Wygląd" />
        <div className="rows">
          <div className="row row-static row-wrap">
            <Icon name={theme === "light" ? "sun" : "moon"} />
            <span className="row-main">Motyw</span>
            <Segment
              className="seg-small"
              label="Motyw"
              value={theme}
              onChange={value => {
                applyTheme(value);
                setTheme(value);
              }}
              options={[
                ["light", "Jasny"],
                ["dark", "Ciemny"],
                ["auto", "Auto"],
              ]}
            />
          </div>
          <Row
            icon="spin"
            label="Intro przy starcie"
            hint="1,3 s, dotknięcie pomija"
            end={
              <Toggle
                on={intro}
                label="Intro przy starcie"
                onChange={on => {
                  setIntroEnabled(on);
                  setIntro(on);
                }}
              />
            }
          />
          <Row
            icon="sound"
            label="Dźwięki w grach"
            end={
              <Toggle
                on={sound}
                label="Dźwięki w grach"
                onChange={on => {
                  setSound(on);
                  setSoundState(on);
                }}
              />
            }
          />
        </div>
      </section>

      <section className="sec">
        <SectionHead title="Konto" />
        <div className="rows">
          {me && <Row icon="camera" label="Zdjęcie i imię w ekipie" onClick={() => setSheet("profile")} />}
          <Row icon="key" label="Zmień hasło" onClick={() => setSheet("password")} />
          {!standalone() && <Row icon="download" label="Dodaj do ekranu głównego" hint="działa jak aplikacja, także offline" onClick={() => setSheet("install")} />}
          {store.admin && <Row icon="shield" label="Panel admina" hint="grupy i konta" href="#/ty/admin" />}
        </div>
      </section>

      <section className="sec">
        <SectionHead title="Ekipa" />
        <div className="rows">
          <Row icon="crew" label="Twoje grupy" href="#/ekipa" />
        </div>
      </section>

      <section className="sec">
        <div className="rows">
          <Row icon="logout" label="Wyloguj" danger onClick={store.signOut} end={null} />
        </div>
        <p className="sec-foot center">{BRAND.name} 2.0</p>
      </section>

      {sheet === "password" && <PasswordSheet onClose={() => setSheet(null)} onDone={() => toast("Hasło zmienione.")} />}
      {sheet === "profile" && <ProfileSheet onClose={() => setSheet(null)} />}
      {sheet === "install" && <InstallSheet onClose={() => setSheet(null)} />}
    </div>
  );
}

function PasswordSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [previous, setPrevious] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await changePassword(previous, next);
      onDone();
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose} title="Zmień hasło" closeLabel="Anuluj">
      <form className="stack" onSubmit={submit}>
        <label className="field">
          <span>Obecne hasło</span>
          <input type="password" value={previous} onChange={event => setPrevious(event.target.value)} autoComplete="current-password" required />
        </label>
        <label className="field">
          <span>Nowe hasło</span>
          <input type="password" value={next} onChange={event => setNext(event.target.value)} autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required />
        </label>
        <p className="hint">Co najmniej {PASSWORD_MIN_LENGTH} znaków, w tym mała litera i cyfra.</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary wide" disabled={busy || !previous || next.length < PASSWORD_MIN_LENGTH}>
          {busy ? "Zmieniam…" : "Zmień hasło"}
        </button>
      </form>
    </Sheet>
  );
}

function ProfileSheet({ onClose }: { onClose: () => void }) {
  const { me, apply } = useStore();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(me?.name ?? "");
  const [state, setState] = useState<string | null>(null);
  if (!me) return null;

  const replaceMe = (patch: Partial<typeof me>) =>
    apply(snapshot => ({ ...snapshot, members: snapshot.members.map(member => (member.id === me.id ? { ...member, ...patch } : member)) }));

  async function onPhoto(file: File | undefined) {
    if (!file || !me) return;
    setState("Wgrywam zdjęcie…");
    try {
      const blob = await squareJpeg(file);
      const { uploadUrl, photoKey } = await api.photoUpload(me.id);
      await uploadPhoto(uploadUrl, blob);
      replaceMe(await api.updateMember(me.id, { photoKey }));
      setState("Zdjęcie zmienione.");
    } catch (cause) {
      setState(errorMessage(cause));
    }
  }

  async function onName(event: FormEvent) {
    event.preventDefault();
    if (!me) return;
    try {
      replaceMe(await api.updateMember(me.id, { name: name.trim() }));
      setState("Imię zapisane.");
    } catch (cause) {
      setState(errorMessage(cause));
    }
  }

  return (
    <Sheet onClose={onClose} title="Ty w ekipie">
      <div className="stack">
        <div className="profile-photo">
          <Avatar member={me} size={72} />
          <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
            <Icon name="camera" /> Zmień zdjęcie
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={event => {
              void onPhoto(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </div>
        <form className="stack" onSubmit={onName}>
          <label className="field">
            <span>Imię lub ksywa</span>
            <input value={name} onChange={event => setName(event.target.value)} maxLength={30} required />
          </label>
          <button className="btn primary wide" disabled={!name.trim() || name.trim() === me.name}>
            Zapisz imię
          </button>
        </form>
        {state && (
          <p className="hint" role="status">
            {state}
          </p>
        )}
      </div>
    </Sheet>
  );
}

function InstallSheet({ onClose }: { onClose: () => void }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(deferredInstall);
  useEffect(() => setPrompt(deferredInstall), []);
  return (
    <Sheet onClose={onClose} title="Na ekran główny">
      <div className="stack">
        {prompt ? (
          <button
            type="button"
            className="btn primary wide"
            onClick={() => {
              void prompt.prompt().finally(onClose);
              deferredInstall = null;
            }}
          >
            <Icon name="download" /> Zainstaluj {BRAND.name}
          </button>
        ) : ios() ? (
          <ol className="steps">
            <li>Otwórz Orbit w Safari.</li>
            <li>Stuknij „Udostępnij” na dolnym pasku.</li>
            <li>Wybierz „Do ekranu początkowego” i potwierdź „Dodaj”.</li>
          </ol>
        ) : (
          <p className="muted">W menu przeglądarki wybierz „Zainstaluj aplikację” albo „Dodaj do ekranu głównego”.</p>
        )}
      </div>
    </Sheet>
  );
}
