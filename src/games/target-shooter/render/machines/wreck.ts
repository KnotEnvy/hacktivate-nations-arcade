// Takes a machine apart as the fight goes: ornaments shaken loose, sails and
// pipes knocked off, steam from the holes, the whole lot coming down at the end.

import { getPlayerSettings } from '@/lib/playerSettings';
import { createRng } from '@/games/shared/fx/juice';
import type { DrillRun } from '../../core/drill';
import type { Target, Vec } from '../../core/types';
import type { Effects } from '../effects';
import type { Ctx } from '../kit';
import type { Machine, MachineState, Part } from './types';

interface Debris {
  draw: (ctx: Ctx) => void;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  life: number;
}

const LIFE = 1.8;
const MOST = 28;

/** Health of the key parts still standing, against what the phase began with. */
export function phaseDamage(run: DrillRun): number {
  if (run.status === 'won' || run.breakLeft > 0) return 1;
  let total = 0;
  for (const stream of run.def.phases[run.phase].streams) {
    if (!('items' in stream)) continue;
    for (const item of stream.items) if (item.key) total += item.hp ?? 1;
  }
  let standing = 0;
  for (const t of run.targets) if (t.key && !t.gone) standing += t.hp;
  return total ? Math.max(0, Math.min(1, 1 - standing / total)) : 0;
}

export class MachineShow {
  private readonly debris: Debris[] = [];
  private readonly loose = new Set<Part>();
  private readonly rng = createRng(31);
  private phase = 0;
  private damage = 0;
  private since = 9;
  private puff = 0;
  private time = 0;
  private aim: Vec = { x: 400, y: 320 };

  constructor(
    readonly machine: Machine,
    private readonly run: DrillRun
  ) {}

  /** Call when one of its targets is struck. */
  struck(): void {
    this.since = 0;
  }

  /** A target of its own destroyed: perhaps something goes with it. */
  lost(target: Target, x: number, y: number): void {
    const draw = this.machine.shed?.(target, this.run.phase);
    if (draw) this.drop(draw, x, y, 0);
  }

  state(still: boolean): MachineState {
    const phases = this.run.def.phases.length;
    return {
      phase: this.run.phase,
      t: still ? 0 : this.time,
      damage: this.damage,
      ruin:
        this.run.status === 'won'
          ? 1
          : Math.min(0.99, (this.run.phase + this.damage) / phases),
      since: this.since,
      aim: this.aim,
      run: this.run,
    };
  }

  private drop(
    draw: (ctx: Ctx) => void,
    x: number,
    y: number,
    angle: number
  ): void {
    if (this.debris.length >= MOST) this.debris.shift();
    this.debris.push({
      draw,
      x,
      y,
      vx: (x - 400) * 0.45 + (this.rng() - 0.5) * 90,
      vy: -90 - this.rng() * 150,
      angle,
      spin: (this.rng() - 0.5) * 9,
      life: LIFE,
    });
  }

  private shake(part: Part, effects: Effects): void {
    this.loose.add(part);
    const [x, y, angle = 0] = part.place(this.state(false));
    this.drop(part.draw, x, y, angle);
    effects.smoke(x, y, 3, 9);
    effects.burst('spark', x, y, 7, '#ffe7a3', 180, 3);
  }

  /** Advance, and say how many ornaments came loose this frame. */
  update(dt: number, effects: Effects): number {
    const { run, machine } = this;
    this.time += dt;
    this.since += dt;
    this.aim = run.aim;
    let broke = 0;
    if (run.phase !== this.phase) {
      this.phase = run.phase;
      this.loose.clear();
      this.damage = 0;
    }
    this.damage = phaseDamage(run);
    for (const part of machine.parts(run.phase)) {
      if (this.loose.has(part) || this.damage < part.at) continue;
      // A phase that falls all at once takes what is left with it.
      this.shake(part, effects);
      broke += 1;
    }
    if (this.damage >= 1) {
      for (const part of machine.parts(run.phase)) {
        if (!this.loose.has(part)) {
          this.shake(part, effects);
          broke += 1;
        }
      }
    }

    // Steam leaks harder the more it is hurt.
    const hurt = this.state(false).ruin;
    this.puff += dt * hurt * 14;
    const vents = machine.vents(run.phase);
    while (this.puff >= 1 && vents.length) {
      this.puff -= 1;
      const [x, y] = vents[Math.floor(this.rng() * vents.length)];
      effects.smoke(x, y, 1, 8 + hurt * 6);
    }

    for (const d of this.debris) {
      d.life -= dt;
      d.vy += 620 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.angle += d.spin * dt;
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      if (this.debris[i].life <= 0) this.debris.splice(i, 1);
    }
    return broke;
  }

  draw(ctx: Ctx, still: boolean): void {
    const s = this.state(still);
    this.machine.draw(ctx, s);
    for (const part of this.machine.parts(s.phase)) {
      if (this.loose.has(part)) continue;
      const [x, y, angle = 0] = part.place(s);
      // About to go: it rattles.
      const rattle =
        !still && part.at - this.damage < 0.14
          ? Math.sin(this.time * 47) * 0.09
          : 0;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + rattle);
      part.draw(ctx);
      ctx.restore();
    }
  }

  drawDebris(ctx: Ctx): void {
    if (getPlayerSettings().reducedMotion) return;
    for (const d of this.debris) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, d.life * 2);
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);
      d.draw(ctx);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
