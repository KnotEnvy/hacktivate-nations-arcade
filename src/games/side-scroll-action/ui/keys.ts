// Fresh key presses since the last read. Auto-repeat is ignored, so a key still
// held from the shell's Start button never presses anything here.

export class FreshKeys {
  private pending = new Set<string>();
  private live = false;

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.live && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) this.pending.add(e.code);
  };

  attach(): void {
    document.addEventListener('keydown', this.onKeyDown);
  }

  detach(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    this.pending.clear();
    this.live = false;
  }

  /** Forget what is queued; presses count again from the next frame. */
  clear(): void {
    this.pending.clear();
    this.live = false;
  }

  /** Call once a frame. */
  take(): ReadonlySet<string> {
    const out = this.pending;
    this.pending = new Set();
    this.live = true;
    return out;
  }
}
