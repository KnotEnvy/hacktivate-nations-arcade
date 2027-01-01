// The last couple of seconds, kept so a goal can be seen again.

import type { Goalie, Match, Puck, Skater } from '../../sim/types';

interface Frame {
  skaters: Skater[];
  goalies: [Goalie, Goalie];
  puck: Puck;
}

export const REPLAY_RATE = 30;
const KEEP = Math.round(REPLAY_RATE * 2);

export class Replay {
  private readonly frames: Frame[] = [];
  private since = 0;

  record(m: Match, dt: number): void {
    this.since += dt;
    if (this.since < 1 / REPLAY_RATE) return;
    this.since %= 1 / REPLAY_RATE;
    this.frames.push({
      skaters: m.skaters.map(s => ({ ...s })),
      goalies: [{ ...m.goalies[0] }, { ...m.goalies[1] }],
      puck: { ...m.puck },
    });
    if (this.frames.length > KEEP) this.frames.shift();
  }

  get length(): number {
    return this.frames.length;
  }

  clear(): void {
    this.frames.length = 0;
  }

  /** The match as it looked `index` frames into the clip. */
  at(m: Match, index: number): Match {
    const frame =
      this.frames[
        Math.max(0, Math.min(this.frames.length - 1, Math.floor(index)))
      ];
    return frame ? { ...m, ...frame, phase: 'play', controlled: -1 } : m;
  }
}
