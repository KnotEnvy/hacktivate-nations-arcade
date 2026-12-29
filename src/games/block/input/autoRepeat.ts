/** Seconds a direction is held before it starts repeating. */
export const DAS = 0.14;
/** Seconds between repeated steps. */
export const ARR = 0.033;
const MAX_STEPS = 10;

type Dir = -1 | 1;

/**
 * Left/right auto-repeat. A press steps at once, a hold repeats after DAS, the
 * latest press wins, and the charge carries over from one piece to the next.
 */
export class AutoRepeat {
  private held: Record<Dir, number> = { [-1]: -1, [1]: -1 };
  private active: Dir | 0 = 0;
  private repeats = 0;

  /** Returns the signed number of cells to move this frame. */
  update(dt: number, left: boolean, right: boolean): number {
    const down: Record<Dir, boolean> = { [-1]: left, [1]: right };
    let steps = 0;
    let pressed: Dir | 0 = 0;
    for (const dir of [-1, 1] as const) {
      if (!down[dir]) this.held[dir] = -1;
      else if (this.held[dir] < 0) {
        this.held[dir] = 0;
        pressed = dir;
      } else this.held[dir] += dt;
    }
    if (pressed) {
      this.active = pressed;
      this.repeats = 0;
      steps = 1;
    } else if (this.active && !down[this.active]) {
      const other = -this.active as Dir;
      this.active = down[other] ? other : 0;
      // Resume the key still held without a burst of owed steps.
      this.repeats = this.active ? this.due(this.held[this.active]) : 0;
    }
    if (!this.active) return 0;
    const due = this.due(this.held[this.active]);
    steps += Math.max(0, due - this.repeats);
    this.repeats = Math.max(this.repeats, due);
    return this.active * Math.min(MAX_STEPS, steps);
  }

  private due(held: number): number {
    return held < DAS ? 0 : Math.floor((held - DAS) / ARR + 1e-6) + 1;
  }

  reset(): void {
    this.held = { [-1]: -1, [1]: -1 };
    this.active = 0;
    this.repeats = 0;
  }
}
