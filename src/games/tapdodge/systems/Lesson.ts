// ===== src/games/tapdodge/systems/Lesson.ts =====
//
// The opening of every run: one crate coming down the player's own lane,
// with nothing behind it. "Wait for it", then "hop now"; a hop made late is
// a narrow escape and pays like any other. It cannot cost hull. A player who
// hops early, or not at all, is shown one more.

import { displayFont, UI } from '@/games/shared/hud/canvasUi';
import type { Obstacle } from '../entities/Obstacle';
import { SHIP_HITBOX } from '../entities/Player';
import { chevron, platePath } from './icons';
import { LANES, SHIP_Y, VIEW_W, laneCenter } from './layout';
import { HAZARD } from './palette';

/**
 * Road left between the crate and the ship when a hop starts to count as a
 * narrow escape. Far wider than an ordinary near miss: this one is a lesson.
 */
export const LESSON_WINDOW = 90;
export const LESSON_TRIES = 2;
const NOTE_SECONDS = 1.5;
const SHIP_TOP = SHIP_Y - SHIP_HITBOX / 2;

export class Lesson {
  /** The crate being taught with, while it is on the road. */
  crate: Obstacle | null = null;
  private tries = 0;
  private note = '';
  private noteLeft = 0;

  reset(): void {
    this.crate = null;
    this.tries = 0;
    this.note = '';
    this.noteLeft = 0;
  }

  start(crate: Obstacle): void {
    this.crate = crate;
    this.tries++;
  }

  /** How much road is left before the crate reaches the ship. */
  private ahead(crate: Obstacle): number {
    const b = crate.hitbox();
    return SHIP_TOP - (b.y + b.h);
  }

  /** The crate, if this lane change was a late escape from it. */
  claim(from: number, to: number): Obstacle | null {
    const c = this.crate;
    if (!c || c.touched || c.nearMissed) return null;
    if (from !== c.lane || to === c.lane) return null;
    if (this.ahead(c) > LESSON_WINDOW) return null;
    this.say('CLOSE!  LATE DODGES PAY');
    return c;
  }

  /** The ship flew into it. */
  bumped(): void {
    this.say('NO DAMAGE.  HOP ASIDE');
  }

  /** Once the crate is gone: send another, or get on with the road. */
  settle(): 'again' | 'done' | null {
    const c = this.crate;
    if (!c || !(c.passed || c.destroyed)) return null;
    this.crate = null;
    if (c.nearMissed || this.tries >= LESSON_TRIES) return 'done';
    if (!c.touched) this.say('SAFE.  HOP LATER FOR POINTS');
    return 'again';
  }

  update(dt: number): void {
    this.noteLeft = Math.max(0, this.noteLeft - dt);
  }

  private say(text: string): void {
    this.note = text;
    this.noteLeft = NOTE_SECONDS;
  }

  /** The words to show right now, and whether to point the way out. */
  cue(lane: number, touch: boolean): { text: string; arrows: boolean } | null {
    const c = this.crate;
    if (c && !c.touched && !c.nearMissed && c.lane === lane) {
      const ahead = this.ahead(c);
      if (ahead > LESSON_WINDOW) return { text: 'WAIT FOR IT', arrows: false };
      return { text: touch ? 'TAP A SIDE NOW' : 'HOP NOW', arrows: true };
    }
    return this.noteLeft > 0 ? { text: this.note, arrows: false } : null;
  }

  render(
    ctx: CanvasRenderingContext2D,
    ship: { x: number; lane: number },
    view: { compact: boolean; touch: boolean },
    /** The road x range on screen; the note is kept inside it. */
    seen: readonly [number, number] = [0, VIEW_W]
  ): void {
    const cue = this.cue(ship.lane, view.touch);
    if (!cue) return;
    ctx.save();
    if (cue.arrows) {
      ctx.strokeStyle = UI.ink;
      const x = laneCenter(ship.lane);
      if (ship.lane > 0) chevron(ctx, x - 66, SHIP_Y, 30, 'left', 5);
      if (ship.lane < LANES - 1) chevron(ctx, x + 66, SHIP_Y, 30, 'right', 5);
    }
    ctx.font = displayFont(view.compact ? 22 : 15, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(cue.text).width + 28;
    const h = view.compact ? 32 : 24;
    // Under the ship: the road above belongs to what is coming.
    const y = SHIP_Y + 34;
    const mid = Math.max(seen[0] + w / 2, Math.min(seen[1] - w / 2, ship.x));
    platePath(ctx, mid - w / 2, y - h / 2, w, h, 6);
    ctx.fillStyle = 'rgba(6, 9, 18, 0.92)';
    ctx.fill();
    ctx.strokeStyle = cue.arrows ? UI.ink : HAZARD.signal;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = UI.ink;
    ctx.fillText(cue.text, mid, y + 1);
    ctx.restore();
  }
}
