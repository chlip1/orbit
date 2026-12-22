import { useStore } from "@/store";
import { Empty } from "@/ui";

export function NoCrew() {
  return (
    <div className="page">
      <header className="page-head">
        <h1>Ekipa</h1>
      </header>
      <Empty title="Nie jesteś w żadnej grupie">
        Wspólne wydatki pojawią się tu, gdy admin doda cię do grupy.
      </Empty>
    </div>
  );
}

export function CrewSkeleton({ title }: { title?: string }) {
  return (
    <div className="page" aria-busy="true" aria-label="Wczytywanie">
      <header className="page-head">
        {title ? <h1>{title}</h1> : <i className="sk w50 sk-title" />}
        <i className="sk w30" />
      </header>
      <section className="balance balance-skeleton">
        <i className="sk w30" />
        <i className="sk w60 sk-tall" />
        <i className="sk w80" />
      </section>
      <section className="sec">
        <ul className="list">
          {[1, 2, 3].map(key => (
            <li key={key} className="list-row">
              <i className="sk sk-dot" />
              <span className="sk-lines">
                <i className="sk w70" />
                <i className="sk w40" />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function CrewError() {
  const { reload, offline } = useStore();
  return (
    <div className="page">
      <Empty
        title={offline ? "Bez sieci" : "Nie udało się wczytać ekipy"}
        actions={
          <button type="button" className="btn primary" onClick={() => void reload()}>
            Spróbuj ponownie
          </button>
        }
      >
        {offline ? "Gdy wróci zasięg, saldo i wydatki wczytają się same." : "Serwer nie odpowiedział. Dziennik działa dalej."}
      </Empty>
    </div>
  );
}
