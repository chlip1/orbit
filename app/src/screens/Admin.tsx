import { useContext, useState, type FormEvent } from "react";
import { BRAND } from "../brand";
import { Icon } from "../design/Icon";
import { api, errorMessage } from "../api";
import { ConfirmSheet } from "../day/Confirm";
import { useStore } from "../store";
import { Avatar } from "../ui";
import { EditContext } from "./EditContext";

/** Dane do logowania do wysłania znajomemu. Hasło jest startowe, pokazujemy je tylko raz, serwer go nie przechowuje. */
function Credentials({ name, login, password }: { name: string; login: string; password: string }) {
  const text = `${BRAND.name}: ${window.location.origin}\nlogin: ${login}\nhasło startowe: ${password}\nPrzy pierwszym logowaniu apka poprosi o własne hasło. Hasło startowe działa 7 dni.`;
  const [copied, setCopied] = useState(false);
  return (
    <div className="credentials" role="status">
      <p className="credentials-title">Dane dla: {name}</p>
      <pre className="credentials-text">{text}</pre>
      <div className="inline">
        <button
          type="button"
          className="btn small primary"
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => setCopied(true));
          }}
        >
          {copied ? "Skopiowane" : "Kopiuj"}
        </button>
        {"share" in navigator && (
          <button type="button" className="btn small" onClick={() => void navigator.share({ text }).catch(() => {})}>
            Wyślij
          </button>
        )}
      </div>
      <p className="hint">Hasło widzisz tylko teraz. Jeśli zginie albo minie 7 dni, wygeneruj nowe.</p>
    </div>
  );
}

export function Admin() {
  const { full, admin, memberById, apply } = useStore();
  const { editBasket } = useContext(EditContext);
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ id: string; name: string; login: string; password: string } | null>(null);
  const [resetting, setResetting] = useState<string | null>(null);

  if (!admin) {
    return (
      <div className="page">
        <p className="list-empty">Panel admina jest tylko dla admina.</p>
        <a className="link" href="#/ty">
          Wróć
        </a>
      </div>
    );
  }

  async function addPerson(event: FormEvent) {
    event.preventDefault();
    setBusy("new");
    setError(null);
    try {
      const { member, password } = await api.createUser(login.trim().toLowerCase(), name.trim());
      apply(current => ({ ...current, members: [...current.members, member] }));
      setIssued({ id: member.id, name: member.name, login: member.login ?? login, password });
      setName("");
      setLogin("");
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(null);
  }

  async function reset(id: string) {
    const member = memberById.get(id);
    if (!member) return;
    setBusy(id);
    setError(null);
    try {
      const { password } = await api.resetPassword(id);
      setIssued({ id, name: member.name, login: member.login ?? "", password });
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(null);
  }

  return (
    <div className="page">
      <header className="page-head">
        <a href="#/ty" className="back">
          <Icon name="left" />
          Ty
        </a>
        <h1>Panel admina</h1>
      </header>

      <section className="sec">
        <div className="sec-head">
          <h2>Grupy</h2>
          <button type="button" className="link" onClick={() => editBasket(null)}>
            Nowa grupa
          </button>
        </div>
        {full.baskets.length === 0 ? (
          <p className="list-empty">Nie ma jeszcze grup.</p>
        ) : (
          <ul className="list">
            {full.baskets.map(basket => (
              <li key={basket.id}>
                <button type="button" className="list-row" onClick={() => editBasket(basket)}>
                  <span className="faces">
                    {basket.memberIds.slice(0, 3).map(id => (
                      <Avatar key={id} member={memberById.get(id)} size={22} />
                    ))}
                  </span>
                  <span className="row-main">
                    <span className="row-title">{basket.name}</span>
                    <span className="row-meta">{basket.memberIds.map(id => memberById.get(id)?.name).join(", ")}</span>
                  </span>
                  <span className="row-end">Edytuj</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="sec">
        <div className="sec-head">
          <h2>Dodaj osobę</h2>
        </div>
        <form className="sec panel stack" onSubmit={addPerson}>
          <label className="field">
            <span>Imię lub ksywa</span>
            <input value={name} onChange={event => setName(event.target.value)} maxLength={30} required />
          </label>
          <label className="field">
            <span>Login</span>
            <input
              value={login}
              onChange={event => setLogin(event.target.value.toLowerCase())}
              pattern="[a-z0-9._\-]{2,30}"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="małe litery, bez spacji"
              required
            />
          </label>
          <button className="btn primary" disabled={busy === "new" || !name.trim() || login.trim().length < 2}>
            {busy === "new" ? "Zakładam…" : "Załóż konto"}
          </button>
        </form>
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {issued && <Credentials name={issued.name} login={issued.login} password={issued.password} />}

      <section className="sec">
        <div className="sec-head">
          <h2>Konta</h2>
          <span className="sec-meta">{full.members.length} osób</span>
        </div>
        <ul className="list">
          {full.members.map(member => (
            <li key={member.id}>
              <div className="list-row">
                <Avatar member={member} size={32} />
                <span className="row-main">
                  <span className="row-title">{member.name}</span>
                  <span className="row-meta">login: {member.login ?? "brak danych"}</span>
                </span>
                <button type="button" className="btn small" disabled={busy === member.id || !member.login} onClick={() => setResetting(member.id)}>
                  Nowe hasło
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
      {resetting && (
        <ConfirmSheet
          title="Nowe hasło"
          message={`Osoba „${memberById.get(resetting)?.name ?? "bez imienia"}” zostanie wylogowana ze wszystkich urządzeń, a przy następnym logowaniu ustawi własne hasło. Reset zobaczy cała ekipa w historii zmian. Hasło startowe daje dostęp do całego konta, także do prywatnego dziennika, więc wysyłaj je tylko tej osobie.`}
          confirmLabel="Resetuj hasło"
          onCancel={() => setResetting(null)}
          onConfirm={() => {
            const id = resetting;
            setResetting(null);
            void reset(id);
          }}
        />
      )}
    </div>
  );
}
