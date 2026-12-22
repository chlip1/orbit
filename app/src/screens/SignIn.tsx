import { useState, type FormEvent } from "react";
import { errorMessage } from "../api";
import { isPasswordChallenge, PASSWORD_MIN_LENGTH, setFirstPassword, signIn, type PasswordChallenge } from "../auth";
import { BRAND } from "../brand";
import { Mark } from "../design/Mark";

export function SignIn({ onSignedIn, initialChallenge = null }: { onSignedIn: () => void; initialChallenge?: PasswordChallenge | null }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<PasswordChallenge | null>(initialChallenge);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await signIn(login, password);
      if (isPasswordChallenge(result)) {
        setChallenge(result);
        setPassword("");
        setBusy(false);
        return;
      }
      onSignedIn();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <main className="signin">
      <div className="signin-art">
        <Mark size={96} />
      </div>
      <h1 className="wordmark">{BRAND.name}</h1>
      {challenge ? (
        <FirstPassword
          challenge={challenge}
          onSignedIn={onSignedIn}
          onRestart={message => {
            setChallenge(null);
            setError(message);
          }}
        />
      ) : (
        <>
          <p className="signin-lead">
            Twój dzień i wspólne rachunki ekipy.
            <br />W jednym miejscu, bez kłótni o pieniądze.
          </p>
          <form onSubmit={submit}>
            <label className="field">
              <span>Login</span>
              <input value={login} onChange={event => setLogin(event.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
            </label>
            <label className="field">
              <span>Hasło</span>
              <input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn primary wide" disabled={busy}>
              {busy ? "Loguję…" : "Wejdź"}
            </button>
          </form>
          <p className="signin-foot">Konto zakłada osoba, która prowadzi ekipę.</p>
        </>
      )}
    </main>
  );
}

function FirstPassword({
  challenge,
  onSignedIn,
  onRestart,
}: {
  challenge: PasswordChallenge;
  onSignedIn: () => void;
  onRestart: (message: string | null) => void;
}) {
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mismatch = repeat.length > 0 && repeat !== next;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (next !== repeat) return;
    setBusy(true);
    setError(null);
    try {
      await setFirstPassword(challenge, next);
      onSignedIn();
    } catch (cause) {
      const text = errorMessage(cause);
      if (text.startsWith("Minęło za dużo czasu")) onRestart(text);
      else {
        setError(text);
        setBusy(false);
      }
    }
  }

  return (
    <>
      <p className="signin-lead">
        To było hasło startowe.
        <br />
        Ustaw własne, którego nikt poza Tobą nie zna.
      </p>
      <form onSubmit={submit}>
        <input type="text" value={challenge.login} autoComplete="username" readOnly hidden />
        <label className="field">
          <span>Nowe hasło</span>
          <input type="password" value={next} onChange={event => setNext(event.target.value)} autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required />
        </label>
        <label className="field">
          <span>Powtórz hasło</span>
          <input type="password" value={repeat} onChange={event => setRepeat(event.target.value)} autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required />
        </label>
        <p className="hint">Co najmniej {PASSWORD_MIN_LENGTH} znaków, w tym mała litera i cyfra.</p>
        {(error || mismatch) && (
          <p className="form-error" role="alert">
            {error ?? "Hasła się różnią."}
          </p>
        )}
        <button className="btn primary wide" disabled={busy || next.length < PASSWORD_MIN_LENGTH || next !== repeat}>
          {busy ? "Zapisuję…" : "Ustaw hasło i wejdź"}
        </button>
        <button type="button" className="btn ghost wide" onClick={() => onRestart(null)}>
          Wróć do logowania
        </button>
      </form>
    </>
  );
}
