/**
 * Wspólne zasady startu rundy we wszystkich grach.
 *
 * - Runda rusza od razu, gdy każdy obecny przy stole postawił i kliknął „Gotowy”.
 * - Pierwsze „Gotowy” włącza odliczanie (LOBBY_WAIT_MS). Po jego końcu runda rusza z gotowymi zakładami,
 *   niezależnie od tego, na kogo jeszcze czekamy. Nikt nie zablokuje gry dłużej niż odliczanie.
 * - Nieobecni (zamknięta apka, inny ekran) nie są brani pod uwagę.
 * - Zakłady bez „Gotowy” w chwili startu nie grają: żetony wracają do właściciela (refund).
 */

export const LOBBY_WAIT_MS = 15_000;

export type LobbyDecision = {
  start: boolean;
  launchAt: number | null;
  /** obecni, na których czekamy: bez zakładu albo bez „Gotowy” */
  waitingFor: string[];
  /** przy starcie: czyje zakłady wracają, bo nie kliknęli „Gotowy” */
  refund: string[];
};

export function decide(
  bettors: { memberId: string; ready: boolean }[],
  present: string[],
  launchAt: number | null,
  now = Date.now(),
): LobbyDecision {
  const ready = new Set(bettors.filter(bet => bet.ready).map(bet => bet.memberId));
  const waitingFor = [...new Set(present)].filter(id => !ready.has(id));
  const refund = bettors.filter(bet => !bet.ready).map(bet => bet.memberId);
  if (!ready.size) return { start: false, launchAt: null, waitingFor, refund: [] };
  if (!waitingFor.length) return { start: true, launchAt: null, waitingFor, refund };
  if (launchAt !== null && now >= launchAt) return { start: true, launchAt: null, waitingFor, refund };
  return { start: false, launchAt: launchAt ?? now + LOBBY_WAIT_MS, waitingFor, refund: [] };
}
