// A scripted player with human-sized limits, for balance checks and full runs.

import { CELL, HOP_TIME, PAD_REACH, PAD_X, isRiver, isRoad } from '../content/layout';
import type { Crossing } from '../sim/crossing';
import type { Direction, Platform } from '../sim/types';

export interface BotSkill {
  /** Seconds between decisions. */
  think: number;
  /** How far ahead it makes sure a spot stays clear. */
  margin: number;
  /** Chance that a decision is taken without looking. */
  careless: number;
}

export const SKILLED: BotSkill = { think: 0.17, margin: 0.22, careless: 0 };
export const CASUAL: BotSkill = { think: 0.34, margin: 0.14, careless: 0.012 };

function supported(sim: Crossing, row: number, x: number, at: number, until: number): boolean {
  const flow = sim.surge && sim.surge.state !== 'calm' ? 1.9 : 1;
  return sim.platforms.some((p: Platform) => {
    if (p.row !== row) return false;
    const left = p.x + p.speed * flow * at;
    if (x < left + 2 || x > left + p.w - 2) return false;
    for (let t = at; t <= until; t += 0.08) {
      if (p.kind === 'turtle' && p.dives && (p.clock + t) % 6.2 >= 4.75) return false;
      if (p.kind === 'lily' && p.clock > 0 && p.clock + t >= 1.75 && p.clock + t < 3.65) return false;
      if (p.kind === 'croc' && (p.clock + t) % 4.2 >= 3.0) {
        const offset = x - left;
        if (p.speed > 0 ? offset > p.w - 46 : offset < 46) return false;
      }
    }
    return true;
  });
}

function clearRoad(sim: Crossing, row: number, x: number, from: number, to: number): boolean {
  const e = sim.express;
  if (e && e.row === row && e.state !== 'wait') return false;
  return sim.vehicles.every(v => {
    if (v.row !== row) return true;
    for (let t = from; t <= to; t += 0.04) {
      const left = v.x + v.speed * t;
      if (x + 16 > left && x - 16 < left + v.w) return false;
    }
    return true;
  });
}

function safe(sim: Crossing, row: number, x: number, margin: number): boolean {
  if (x < 20 || x > 780) return false;
  if (row === 0) {
    return PAD_X.some((px, i) => Math.abs(px - x) <= PAD_REACH - 6 && sim.coveOpen(i));
  }
  const h = sim.heron;
  if (h && h.state === 'lock' && Math.abs(x - h.x) < 34 && row === sim.frog.row) return false;
  if (isRoad(row)) return clearRoad(sim, row, x, HOP_TIME * 0.5, HOP_TIME + margin);
  if (isRiver(row)) return supported(sim, row, x, HOP_TIME, HOP_TIME + margin + 0.15);
  return true;
}

export class PondBot {
  private wait = 0;
  private stuck = 0;

  constructor(
    private readonly skill: BotSkill = SKILLED,
    private readonly rng: () => number = Math.random
  ) {}

  decide(sim: Crossing, dt: number): Direction | null {
    const f = sim.frog;
    if (sim.phase !== 'play' || f.hopping) return null;
    if ((this.wait -= dt) > 0) return null;
    this.wait = this.skill.think * (0.7 + this.rng() * 0.6);
    const choice = this.choose(sim);
    this.stuck = choice === 'up' ? 0 : this.stuck + this.skill.think;
    return choice;
  }

  private choose(sim: Crossing): Direction | null {
    const { row, x } = sim.frog;
    const margin = this.skill.margin;
    if (this.rng() < this.skill.careless) return 'up';
    const open = PAD_X.filter((_, i) => sim.coveOpen(i));
    // From the second row, only board a top raft that will carry it to a cove.
    const top = sim.platforms.find(p => p.row === 1 && x >= p.x - 8 && x <= p.x + p.w + 8);
    const useful = row !== 2 || !top || open.some(c => (c - x) * Math.sign(top.speed) >= -24);
    if (useful && safe(sim, row - 1, x, margin)) return 'up';

    const h = sim.heron;
    const hunted = !!h && h.state === 'lock' && Math.hypot(x - h.x, 0) < 40;
    const flow = isRiver(row)
      ? (sim.platforms.find(p => p.row === row && x >= p.x - 8 && x <= p.x + p.w + 8)?.speed ?? 0)
      : 0;
    const threatened =
      hunted ||
      (isRoad(row) && !clearRoad(sim, row, x, 0, 0.3 + margin)) ||
      (isRiver(row) && !supported(sim, row, x, 0, 0.35 + margin));
    const sides: Direction[] = [];
    const aim = [...open].sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
    if (row === 1 && aim !== undefined && Math.abs(aim - x) > 24) sides.push(aim > x ? 'right' : 'left');
    // Every open cove is behind it and the edge is coming: step back and retry.
    const missed = row === 1 && flow !== 0 && open.every(c => (c - x) * Math.sign(flow) < -30);
    if (missed && safe(sim, row + 1, x, margin)) return 'down';
    if (((flow > 0 && x > 700) || (flow < 0 && x < 100)) && safe(sim, row + 1, x, margin)) return 'down';
    if (row === 2 && !useful) sides.push(top!.speed > 0 ? 'left' : 'right');
    if ((flow < 0 && x < 170) || (flow > 0 && x > 630)) sides.push(flow < 0 ? 'right' : 'left');
    if (threatened || this.stuck > 3) {
      sides.push(...(this.rng() < 0.5 ? (['left', 'right'] as const) : (['right', 'left'] as const)));
    }
    for (const side of sides) {
      const nx = x + (side === 'left' ? -CELL : CELL);
      if (safe(sim, row, nx, margin)) return side;
    }
    if (threatened && safe(sim, row + 1, x, margin) && row < 11) return 'down';
    return null;
  }
}
