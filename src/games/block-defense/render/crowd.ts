// What the drawing remembers about each toy, so a packed column reads as a
// crowd of separate toys: which lane of the way it keeps to, which way it
// faces, and whether it was hit lately. Nothing here touches the rules.

import { ENEMIES } from '../content/enemies';
import type { Enemy } from '../sim/types';

export interface Seen {
  /** Offset from the middle of the way, in pixels. */
  ox: number;
  oy: number;
  facing: 1 | -1;
  hp: number;
  hurtAt: number;
}

/** How long a health bar stays after the last hit. */
export const BAR_SECONDS = 1.4;

export class Crowd {
  private readonly seen = new Map<number, Seen>();

  reset(): void {
    this.seen.clear();
  }

  of(e: Enemy, time: number): Seen {
    // Three lanes, handed out by turn; a boss keeps the middle.
    const lane = ENEMIES[e.kind].boss
      ? 0
      : ((e.id % 3) - 1) * (e.kind === 'marbles' ? 11 : 9);
    const tx = -e.dy * lane;
    const ty = e.dx * lane * 0.8;
    let s = this.seen.get(e.id);
    if (!s) {
      s = {
        ox: tx,
        oy: ty,
        facing: e.dx < 0 ? -1 : 1,
        hp: e.hp,
        hurtAt: e.hp < e.maxHp ? time : -Infinity,
      };
      this.seen.set(e.id, s);
      return s;
    }
    // Lanes swing round a corner rather than jumping.
    s.ox += (tx - s.ox) * 0.12;
    s.oy += (ty - s.oy) * 0.12;
    if (e.dx > 0.3) s.facing = 1;
    else if (e.dx < -0.3) s.facing = -1;
    if (e.hp < s.hp - 0.01) s.hurtAt = time;
    s.hp = e.hp;
    return s;
  }
}
