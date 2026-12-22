const warsawDayFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Warsaw",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function today(): string {
  return warsawDayFormatter.format(new Date());
}
