export const REMOVAL_DELAY_MS = 8000;

type Pending = { timer: ReturnType<typeof setTimeout>; commit: () => void };

export class Removals {
  private readonly pending = new Map<string, Pending>();

  constructor(
    private readonly onChange: (hidden: ReadonlySet<string>) => void,
    private readonly delay = REMOVAL_DELAY_MS,
  ) {}

  schedule(id: string, commit: () => void): () => boolean {
    this.cancel(id);
    this.pending.set(id, { timer: setTimeout(() => this.settle(id), this.delay), commit });
    this.emit();
    return () => {
      const undone = this.cancel(id);
      if (undone) this.emit();
      return undone;
    };
  }

  flush() {
    for (const id of [...this.pending.keys()]) this.settle(id);
  }

  private cancel(id: string): boolean {
    const entry = this.pending.get(id);
    if (!entry) return false;
    clearTimeout(entry.timer);
    return this.pending.delete(id);
  }

  private settle(id: string) {
    const entry = this.pending.get(id);
    if (!entry) return;
    this.cancel(id);
    entry.commit();
    this.emit();
  }

  private emit() {
    this.onChange(new Set(this.pending.keys()));
  }
}
