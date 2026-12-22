export class WriteQueue {
  private readonly tails = new Map<string, Promise<void>>();
  private count = 0;

  get stamp() {
    return this.count;
  }

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    this.count += 1;
    const next = (this.tails.get(key) ?? Promise.resolve()).then(task);
    const settle = () => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    };
    const tail: Promise<void> = next.then(settle, settle);
    this.tails.set(key, tail);
    return next;
  }

  async idle(): Promise<void> {
    while (this.tails.size > 0) await Promise.all(this.tails.values());
  }
}
