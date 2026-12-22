export type SaveStatus = "idle" | "saving" | "saved" | "failed";

export const AUTOSAVE_MS = 600;

export class NoteSaver {
  private saved: string;
  private text: string;
  private noteId: string | null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<boolean> | null = null;

  constructor(
    private readonly options: {
      id: string | null;
      text: string;
      create: (text: string) => Promise<string>;
      update: (id: string, text: string) => Promise<void>;
      onStatus: (status: SaveStatus) => void;
      delay?: number;
    },
  ) {
    this.noteId = options.id;
    this.saved = options.text.trim();
    this.text = options.text;
  }

  get id() {
    return this.noteId;
  }

  get empty() {
    return this.text.trim() === "";
  }

  edit(text: string) {
    this.text = text;
    clearTimeout(this.timer);
    if (this.dirty) this.timer = setTimeout(() => void this.flush(), this.options.delay ?? AUTOSAVE_MS);
  }

  flush(): Promise<boolean> {
    clearTimeout(this.timer);
    this.running ??= this.drain().finally(() => (this.running = null));
    return this.running;
  }

  private get dirty() {
    return !this.empty && this.text.trim() !== this.saved;
  }

  private async drain(): Promise<boolean> {
    if (!this.dirty) return true;
    this.options.onStatus("saving");
    while (this.dirty) {
      const text = this.text.trim();
      try {
        if (this.noteId) await this.options.update(this.noteId, text);
        else this.noteId = await this.options.create(text);
        this.saved = text;
      } catch {
        this.options.onStatus("failed");
        return false;
      }
    }
    this.options.onStatus("saved");
    return true;
  }
}
