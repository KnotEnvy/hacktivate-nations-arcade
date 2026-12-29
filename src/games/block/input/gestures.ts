/** Movement, in canvas units, before a touch is read as a drag. */
const DEAD = 20;
/** Sideways travel per column. */
const COLUMN = 30;
/** Downward travel per soft-drop row. */
const ROW = 28;
const TAP_TIME = 0.3;
const FLICK_TIME = 0.25;
const FLICK_TRAVEL = 70;
const HOLD_TRAVEL = 60;
/** A drag younger than this may still be a flick, so it does not soft drop yet. */
const SOFT_AFTER = 0.14;

export type Gesture = 'left' | 'right' | 'soft' | 'turn' | 'drop' | 'hold';

/**
 * One finger, one intent. A drag is locked to sideways or vertical when it
 * leaves the dead zone, so sliding a piece can never drop it, and a gesture
 * that outlives its piece can no longer drop or turn the next one.
 */
export class Gestures {
  private active = false;
  private axis: 'x' | 'y' | null = null;
  private startX = 0;
  private startY = 0;
  private startT = 0;
  private anchorX = 0;
  private anchorY = 0;
  private x = 0;
  private y = 0;
  private spent = false;
  private moved = false;

  down(x: number, y: number, t: number): void {
    this.active = true;
    this.axis = null;
    this.spent = false;
    this.moved = false;
    this.startX = this.anchorX = this.x = x;
    this.startY = this.anchorY = this.y = y;
    this.startT = t;
  }

  move(x: number, y: number, t: number): Gesture[] {
    const out: Gesture[] = [];
    if (!this.active) return out;
    this.x = x;
    this.y = y;
    const dx = x - this.startX;
    const dy = y - this.startY;
    if (!this.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < DEAD) return out;
      this.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      this.moved = true;
    }
    if (this.axis === 'x') {
      while (x - this.anchorX >= COLUMN) {
        out.push('right');
        this.anchorX += COLUMN;
      }
      while (this.anchorX - x >= COLUMN) {
        out.push('left');
        this.anchorX -= COLUMN;
      }
    } else if (!this.spent) {
      if (dy <= -HOLD_TRAVEL) {
        out.push('hold');
        this.spent = true;
      } else if (t - this.startT >= SOFT_AFTER) {
        while (y - this.anchorY >= ROW) {
          out.push('soft');
          this.anchorY += ROW;
        }
      }
    }
    return out;
  }

  up(t: number): Gesture[] {
    if (!this.active) return [];
    this.active = false;
    if (this.spent) return [];
    const age = t - this.startT;
    if (!this.moved) return age <= TAP_TIME ? ['turn'] : [];
    const dx = Math.abs(this.x - this.startX);
    const dy = this.y - this.startY;
    const flick =
      this.axis === 'y' &&
      age <= FLICK_TIME &&
      dy >= FLICK_TRAVEL &&
      dx < dy * 0.6;
    return flick ? ['drop'] : [];
  }

  /** The piece under the finger changed: what is left of the drag only slides. */
  pieceChanged(): void {
    if (!this.active) return;
    this.spent = true;
    this.moved = true;
    this.anchorX = this.x;
  }

  cancel(): void {
    this.active = false;
  }
}
