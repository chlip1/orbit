import { useContext } from "react";
import { Icon } from "../design/Icon";
import { debtorRanking, standing, type MemberStats } from "../ledger";
import { categoryOf } from "../model";
import { formatMoney } from "../money";
import { useStore } from "../store";
import type { GroupSummary } from "../groups";
import { Amount, Avatar, BackLink, dayLabel, daysWord, peopleWord, SectionHead } from "../ui";
import { GroupHeader } from "./GroupHeader";
import { ActivityList, EditContext } from "./History";

function verdict(stats: MemberStats): string {
  if (stats.owesCents > 0 && stats.daysInDebt >= 30) return "Wisi ponad miesiąc. Czas ściągnąć.";
  if (stats.owesCents > 0 && stats.daysInDebt >= 14) return "Wisi już dwa tygodnie.";
  if (stats.owesCents > 0) return "Ma do oddania.";
  if (stats.avgDaysToRepay !== null && stats.avgDaysToRepay <= 2) return "Oddaje od ręki. Złoty człowiek.";
  if (stats.owedCents > 0) return "Kredytuje ekipę.";
  if (stats.paidCount === 0 && stats.shareCents === 0) return "Jeszcze nie w grze.";
  return "Czysty jak łza.";
}

export function People({ groups, onOpenProfile }: { groups: GroupSummary[]; onOpenProfile: (id: string) => void }) {
  const { stats, memberById, me, group, admin } = useStore();
  const { editBasket } = useContext(EditContext);
  const ranking = debtorRanking(stats);
  return (
    <div className="page">
      <GroupHeader view="people" groups={groups} meta={peopleWord(ranking.length)} />
      <ul className="list sec">
        {ranking.map(row => {
          const member = memberById.get(row.memberId);
          return (
            <li key={row.memberId}>
              <button type="button" className="list-row person" onClick={() => onOpenProfile(row.memberId)}>
                <Avatar member={member} size={40} />
                <span className="row-main">
                  <b className="row-title">{me?.id === row.memberId ? `${member?.name} (ty)` : member?.name}</b>
                  <small>{verdict(row)}</small>
                </span>
                <Amount cents={standing(row)} sign />
              </button>
            </li>
          );
        })}
      </ul>
      {group &&
        (admin ? (
          <button type="button" className="btn ghost sec" onClick={() => editBasket(group)}>
            <Icon name="users" /> Zmień nazwę lub skład
          </button>
        ) : (
          <p className="sec-foot">Skład grupy zmienia admin ekipy.</p>
        ))}
    </div>
  );
}

export function Profile({ memberId, onBack }: { memberId: string; onBack: () => void }) {
  const { memberById, stats, me } = useStore();
  const member = memberById.get(memberId);
  const row = stats.get(memberId);
  const ranking = debtorRanking(stats);
  const place = ranking.findIndex(item => item.memberId === memberId) + 1;
  if (!member || !row) return null;
  const isMe = me?.id === memberId;

  return (
    <div className="page">
      <BackLink onClick={onBack} />
      <header className="page-head profile-head">
        <Avatar member={member} size={72} />
        <div>
          <h1>{member.name}</h1>
          <p className="lead">{verdict(row)}</p>
        </div>
      </header>

      <dl className="facts sec">
        <div>
          <dt>{row.owesCents > 0 ? "Wisi innym" : "Jemu wiszą"}</dt>
          <dd>
            <Amount cents={standing(row)} sign />
          </dd>
        </div>
        <div>
          <dt>Miejsce wśród wiszących</dt>
          <dd>
            {place} z {ranking.length}
          </dd>
        </div>
        <div>
          <dt>Wisi od</dt>
          <dd>{row.debtSince ? `${dayLabel(row.debtSince)}, ${daysWord(row.daysInDebt)}` : "nie wisi"}</dd>
        </div>
        <div>
          <dt>Rekordowy dług</dt>
          <dd>{row.maxDebtCents > 0 ? `${formatMoney(row.maxDebtCents)}, ${dayLabel(row.maxDebtDate!)}` : "nigdy nie wisiał(a)"}</dd>
        </div>
        <div>
          <dt>Średnio oddaje po</dt>
          <dd>{row.avgDaysToRepay === null ? "brak danych" : daysWord(row.avgDaysToRepay)}</dd>
        </div>
        <div>
          <dt>Zapłacił(a) za ekipę</dt>
          <dd>
            {formatMoney(row.paidCents)}, {row.paidCount}×
          </dd>
        </div>
        <div>
          <dt>Jego/jej część wydatków</dt>
          <dd>{formatMoney(row.shareCents)}</dd>
        </div>
        <div>
          <dt>Oddał(a) innym</dt>
          <dd>{formatMoney(row.sentCents)}</dd>
        </div>
        <div>
          <dt>Dostał(a) zwrotów</dt>
          <dd>{formatMoney(row.receivedCents)}</dd>
        </div>
        <div>
          <dt>Najwięcej wydaje na</dt>
          <dd>{row.topCategory ? categoryOf(row.topCategory).label : "brak danych"}</dd>
        </div>
      </dl>

      {isMe && (
        <a className="btn ghost sec" href="#/ty">
          Zdjęcie, imię i hasło zmienisz w „Ty”
        </a>
      )}

      <section className="sec">
        <SectionHead title={isMe ? "Twoja historia" : `Historia: ${member.name}`} />
        <ActivityList memberId={memberId} />
      </section>
    </div>
  );
}

