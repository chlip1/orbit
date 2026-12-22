const clock = new URLSearchParams(location.search).get("clock");

if (clock && /^\d{2}:\d{2}$/.test(clock)) {
  const Real = Date;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Real());
  const fixed = new Real(`${today}T${clock}:00+01:00`).getTime();
  const started = Real.now();
  const now = () => fixed + (Real.now() - started);
  class Frozen extends Real {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(now());
      else super(...(args as [string]));
    }
    static override now() {
      return now();
    }
  }
  globalThis.Date = Frozen as DateConstructor;
}
