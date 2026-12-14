export type SaveState = "saved" | "unsaved" | "saving" | "error" | "conflict";
export type SaveResult = { ok: true; revision: number } | { ok: false; conflict: boolean; message: string }
  /** Newer server changes were merged into the draft; save again on top of them. */
  | { ok: false; rebased: number };

/**
 * Serialized autosave. At most one request is in flight; edits made meanwhile
 * are saved next, against the revision the server just returned.
 */
export class Autosave<T> {
  private generation = 0;
  private acknowledged = 0;
  private latest?: T;
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<boolean>;
  state: SaveState = "saved";

  constructor(private options: {
    revision: number;
    save: (snapshot: T, expectedRevision: number) => Promise<SaveResult>;
    onState?: (state: SaveState, message?: string) => void;
    delay?: number;
  }) {}

  get revision() { return this.options.revision; }
  get saving() { return !!this.running; }
  /** Adopts a newer server revision that the draft already includes. */
  rebase(revision: number) { this.options.revision = revision; }

  get dirty() { return this.generation !== this.acknowledged; }

  change(snapshot: T) {
    this.latest = snapshot;
    this.generation++;
    if (this.state === "conflict") return; // keep the draft, never overwrite
    if (!this.running) this.set("unsaved");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.options.delay ?? 700);
  }

  /** Saves everything outstanding. Resolves false if anything remains unsaved. */
  flush(): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.state === "conflict") return Promise.resolve(false);
    this.running ??= this.drain().finally(() => { this.running = undefined; });
    return this.running;
  }

  private async drain() {
    let merges = 0;
    while (this.dirty) {
      const generation = this.generation;
      this.set("saving");
      let result: SaveResult;
      try {
        result = await this.options.save(this.latest as T, this.options.revision);
      } catch {
        result = { ok: false, conflict: false, message: "Could not reach the server. Your changes are still here." };
      }
      if ("rebased" in result) {
        if (++merges <= 5) { this.options.revision = result.rebased; continue; }
        result = { ok: false, conflict: false, message: "This document is very busy. Your changes are still here." };
      }
      if (!result.ok) {
        clearTimeout(this.timer); // no blind retries; the next edit or Retry tries again
        this.set(result.conflict ? "conflict" : "error", result.message);
        return false;
      }
      this.options.revision = result.revision;
      this.acknowledged = generation;
    }
    clearTimeout(this.timer);
    this.set("saved");
    return true;
  }

  private set(state: SaveState, message?: string) {
    this.state = state;
    this.options.onState?.(state, message);
  }
}
