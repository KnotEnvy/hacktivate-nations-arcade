/** Distances in canvas units, which differ between the two cabinets. */
export interface Reach {
  /** Movement before a touch is read as a drag. */
  dead: number;
  /** Sideways travel per column. */
  column: number;
  /** Downward travel per soft-drop row. */
  row: number;
  flick: number;
  hold: number;
}

export const CABINET_REACH: Reach = {
  dead: 20,
  column: 30,
  row: 28,
  flick: 70,
  hold: 60,
};

const TAP_TIME = 0.3;
const FLICK_TIME = 0.35;
/** A flick leaves the glass moving: this far, as a share of the flick... */
const LIFT_TRAVEL = 0.15;
/** ...within this long of lifting. A finger that stopped to aim did not flick. */
const LIFT_TIME = 0.08;
/** A drag younger than this may still be a flick, so it does not soft drop yet. */
const SOFT_AFTER = 0.14;

export type Gesture = 'left' | 'right' | 'soft' | 'turn' | 'drop' | 'hold';

/**
 * One finger, one intent. A drag is locked to sideways or vertical when it
 * leaves the dead zone, so sliding a piece can never drop it, and a gesture
 * that outlives its piece can no longer drop or turn the next one.
 */
export class Gestures {
  reach: Reach = CABINET_REACH;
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
  private trail: { y: number; t: number }[] = [];

  down(x: number, y: number, t: number): void {
    this.active = true;
    this.axis = null;
    this.spent = false;
    this.moved = false;
    this.startX = this.anchorX = this.x = x;
    this.startY = this.anchorY = this.y = y;
    this.startT = t;
    this.trail = [{ y, t }];
  }

  move(x: number, y: number, t: number): Gesture[] {
    const out: Gesture[] = [];
    if (!this.active) return out;
    this.x = x;
    this.y = y;
    this.trail.push({ y, t });
    // Keep one point from before the lift window to measure against.
    while (this.trail.length > 1 && this.trail[1].t <= t - LIFT_TIME) {
      this.trail.shift();
    }
    const dx = x - this.startX;
    const dy = y - this.startY;
    if (!this.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < this.reach.dead) return out;
      this.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      this.moved = true;
    }
    const { column, row, hold } = this.reach;
    if (this.axis === 'x') {
      while (x - this.anchorX >= column) {
        out.push('right');
        this.anchorX += column;
      }
      while (this.anchorX - x >= column) {
        out.push('left');
        this.anchorX -= column;
      }
    } else if (!this.spent) {
      if (dy <= -hold) {
        out.push('hold');
        this.spent = true;
      } else if (t - this.startT >= SOFT_AFTER) {
        while (y - this.anchorY >= row) {
          out.push('soft');
          this.anchorY += row;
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
      dy >= this.reach.flick &&
      dx < dy * 0.6 &&
      this.y - this.trail[0].y >= this.reach.flick * LIFT_TRAVEL;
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
