// What the drawing remembers about each toy, so a packed column reads as a
// crowd of separate toys: which lane of the way it keeps to, which way it
// faces, and whether it was hit lately. Nothing here touches the rules.

import { ENEMIES } from '../content/enemies';
import type { Enemy } from '../sim/types';
import { FLAT, type Grid } from './grid';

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

  of(e: Enemy, time: number, grid: Grid = FLAT): Seen {
    // Three lanes, handed out by turn; a boss keeps the middle.
    const lane = ENEMIES[e.kind].boss
      ? 0
      : ((e.id % 3) - 1) * (e.kind === 'marbles' ? 11 : 9);
    // Which way it walks, and its lane, as the player sees them.
    const [dx, dy] = grid.dir(e.dx, e.dy);
    const tx = -dy * lane;
    const ty = dx * lane * 0.8;
    let s = this.seen.get(e.id);
    if (!s) {
      s = {
        ox: tx,
        oy: ty,
        facing: dx < 0 ? -1 : 1,
        hp: e.hp,
        hurtAt: e.hp < e.maxHp ? time : -Infinity,
      };
      this.seen.set(e.id, s);
      return s;
    }
    // Lanes swing round a corner rather than jumping.
    s.ox += (tx - s.ox) * 0.12;
    s.oy += (ty - s.oy) * 0.12;
    if (dx > 0.3) s.facing = 1;
    else if (dx < -0.3) s.facing = -1;
    if (e.hp < s.hp - 0.01) s.hurtAt = time;
    s.hp = e.hp;
    return s;
  }
}
