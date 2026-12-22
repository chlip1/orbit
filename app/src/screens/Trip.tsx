import { useEffect, useState } from "react";
import { Icon, type IconName } from "../design/Icon";
import { api, errorMessage, type Trip as TripPlan, type TripItem } from "../api";

/** Plan wyjazdu grupy: dzień po dniu, z trasami od noclegu, cenami, budżetem i źródłami. Widzą go tylko członkowie grupy. */

const ICON: Record<string, IconName> = {
  travel: "car",
  fun: "ticket",
  food: "food",
  ski: "mountain",
  hike: "mountain",
  thermal: "drink",
  party: "users",
  chill: "bed",
};

const zl = (value: number) => `${value.toLocaleString("pl-PL")} zł`;
const priceLabel = (price?: { low: number; high: number }) =>
  !price ? null : price.high === 0 ? "za darmo" : price.low === price.high ? `ok. ${zl(price.low)}/os.` : `${zl(price.low)}–${zl(price.high)}/os.`;

function routeUrl(origin: string, item: TripItem) {
  const params = new URLSearchParams({ api: "1", origin, destination: item.dest ?? item.place ?? "", travelmode: item.mode ?? "driving" });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function Trip({ basketId, onBack }: { basketId: string; onBack: () => void }) {
  const [trip, setTrip] = useState<TripPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api
      .trip(basketId)
      .then(plan => {
        setTrip(plan);
        const today = new Date().toISOString().slice(0, 10);
        setOpen(plan.days.find(day => day.date >= today)?.date ?? plan.days[0]?.date ?? null);
      })
      .catch(cause => setError(errorMessage(cause)));
  }, [basketId]);

  if (error) return <p className="empty">{error}</p>;
  if (!trip) return <p className="empty">Wczytuję plan…</p>;

  const low = trip.budget.reduce((sum, row) => sum + row.low, 0);
  const high = trip.budget.reduce((sum, row) => sum + row.high, 0);
  const daysLeft = Math.ceil((Date.parse(`${trip.from}T12:00:00`) - Date.now()) / 86_400_000);
  const dateLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pl-PL", { day: "numeric", month: "long" });

  return (
    <div className="page page-game trip">
      <button type="button" className="back" onClick={onBack}>
        <Icon name="left" />
        Grupa
      </button>

      <section className="board-panel trip-hero">
        <p className="trip-dates">
          {dateLabel(trip.from)} – {dateLabel(trip.to)}
        </p>
        <h1 className="trip-title">{trip.title}</h1>
        {daysLeft > 0 && (
          <p className="led-wrap trip-countdown" style={{ "--led": "var(--led-amber)" } as React.CSSProperties}>
            <span className="led">{daysLeft}</span>
            <span className="trip-countdown-label">{daysLeft === 1 ? "dzień do wyjazdu" : "dni do wyjazdu"}</span>
          </p>
        )}
        <a className="trip-lodging" href={trip.lodging.maps} target="_blank" rel="noreferrer">
          <Icon name="bed" />
          <span>
            <strong>{trip.lodging.label}</strong>
            <small>{trip.lodging.address}</small>
          </span>
          <span className="trip-go">Mapa</span>
        </a>
        <p className="trip-intro">{trip.intro}</p>
      </section>

      <section className="trip-map">
        <iframe title="Mapa okolicy Zakopanego" src={trip.map.embed} loading="lazy" />
        <a href={trip.map.full} target="_blank" rel="noreferrer" className="link">
          Otwórz dużą mapę
        </a>
      </section>

      <section className="sec">
        <div className="sec-head">
          <h2>Dzień po dniu</h2>
        </div>
        <ol className="trip-days">
          {trip.days.map(day => {
            const isOpen = open === day.date;
            const dayCost = day.items.reduce((sum, item) => sum + (item.time === "alternatywa" ? 0 : item.price?.low ?? 0), 0);
            return (
              <li key={day.date} className={isOpen ? "trip-day trip-day-open" : "trip-day"}>
                <button type="button" className="trip-day-head" onClick={() => setOpen(isOpen ? null : day.date)} aria-expanded={isOpen}>
                  <span className="trip-day-date">
                    <strong>{new Date(`${day.date}T12:00:00`).getDate()}</strong>
                    <small>{day.label.slice(0, 3)}</small>
                  </span>
                  <span className="trip-day-theme">
                    <strong>{day.theme}</strong>
                    <small>
                      {day.items.length} {day.items.length === 1 ? "punkt" : day.items.length < 5 ? "punkty" : "punktów"}
                      {dayCost ? `, od ok. ${zl(dayCost)}/os.` : ""}
                    </small>
                  </span>
                  <span className="trip-chevron" aria-hidden="true">
                    ⌄
                  </span>
                </button>
                {isOpen && (
                  <ul className="trip-items">
                    {day.items.map(item => (
                      <li key={item.title} className={item.time === "alternatywa" ? "trip-item trip-item-alt" : "trip-item"}>
                        <span className="trip-item-icon" aria-hidden="true">
                          <Icon name={ICON[item.kind] ?? "pin"} />
                        </span>
                        <div className="trip-item-body">
                          <p className="trip-item-time">{item.time}</p>
                          <p className="trip-item-title">{item.title}</p>
                          {item.place && <p className="trip-item-place">{item.place}</p>}
                          {item.note && <p className="trip-item-note">{item.note}</p>}
                          <div className="trip-item-foot">
                            {priceLabel(item.price) && <span className="trip-price">{priceLabel(item.price)}</span>}
                            {item.dest && (
                              <a href={routeUrl(trip.lodging.address, item)} target="_blank" rel="noreferrer" className="trip-route">
                                Trasa z noclegu
                              </a>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="board-panel">
        <div className="panel-head">
          <h2>Budżet na osobę</h2>
        </div>
        <p className="led-wrap trip-budget-total" style={{ "--led": "var(--led-amber)" } as React.CSSProperties}>
          <span className="led">
            {zl(low)} – {zl(high)}
          </span>
        </p>
        <ul className="trip-budget">
          {trip.budget.map(row => (
            <li key={row.name}>
              <span>{row.name}</span>
              <strong>{row.low === row.high ? zl(row.low) : `${zl(row.low)}–${zl(row.high)}`}</strong>
            </li>
          ))}
        </ul>
        <p className="hint hint-small">{trip.budgetNote}</p>
      </section>

      <section className="sec">
        <div className="sec-head">
          <h2>Warto wiedzieć</h2>
        </div>
        <ul className="trip-tips">
          {trip.tips.map(tip => (
            <li key={tip.title}>
              <strong>{tip.title}</strong>
              <span>{tip.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="sec">
        <div className="sec-head">
          <h2>Źródła</h2>
        </div>
        <ul className="trip-sources">
          {trip.sources.map(source => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
