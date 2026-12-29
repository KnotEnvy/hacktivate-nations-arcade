// Simulated shooters with human limits: they notice late, move at a finite
// speed, miss by a few pixels, misjudge wind and now and then shoot a decoy.
// They play through the same frame input a person does.

import { extents, poseOf } from '../core/pose';
import {
  bellAngle,
  impactAt,
  travelTime,
  traceRicochet,
} from '../core/ballistics';
import { idleInput, type DrillRun, type FrameInput } from '../core/drill';
import type { InputKind, Target, Vec } from '../core/types';

export interface Skill {
  name: string;
  /** Seconds before a new target is acted on. */
  reaction: number;
  /** Seconds after a shot before the eye has found the next mark. */
  recover: number;
  /** Seconds added to every movement of the sights. */
  settle: number;
  /** Standard error of the aim in pixels. */
  error: number;
  /** How much of a moving target's lead is allowed for, 0..1. */
  lead: number;
  /** How much of wind and drop is allowed for, 0..1. */
  windSense: number;
  /** Chance of taking a decoy for a target. */
  fooled: number;
  /** Chance of hitting the reload window. */
  reload: number;
  breath: boolean;
  /** Seconds a key stays down before the hands catch up with the eyes. */
  keyLag: number;
  /** Knows to use ropes, angle plates and bells. */
  clever: number;
  /** Fires as fast as the rifle allows without waiting to line up. */
  spray?: boolean;
}

export const SKILLS = {
  beginner: {
    name: 'beginner',
    recover: 0.5,
    reaction: 0.55,
    settle: 0.24,
    error: 11,
    lead: 0.45,
    windSense: 0.4,
    fooled: 0.07,
    reload: 0,
    breath: false,
    keyLag: 0.12,
    clever: 0.6,
  },
  average: {
    name: 'average',
    recover: 0.3,
    reaction: 0.36,
    settle: 0.14,
    error: 7.5,
    lead: 0.78,
    windSense: 0.72,
    fooled: 0.035,
    reload: 0.45,
    breath: false,
    keyLag: 0.085,
    clever: 0.85,
  },
  expert: {
    name: 'expert',
    recover: 0.14,
    reaction: 0.23,
    settle: 0.07,
    error: 4,
    lead: 1,
    windSense: 0.96,
    fooled: 0.004,
    reload: 0.85,
    breath: true,
    keyLag: 0.05,
    clever: 1,
  },
  spray: {
    name: 'spray',
    recover: 0,
    reaction: 0.2,
    settle: 0,
    error: 42,
    lead: 0,
    windSense: 0,
    fooled: 1,
    reload: 0,
    breath: false,
    keyLag: 0,
    clever: 0,
    spray: true,
  },
} satisfies Record<string, Skill>;

interface Plan {
  id: number;
  /** When the bot may start moving. */
  ready: number;
  arrive: number;
  from: Vec;
  noise: Vec;
  /** The wind and lead misjudgement for this shot. */
  bias: number;
}

export class Bot {
  private aim: Vec = { x: 400, y: 320 };
  private plan: Plan | null = null;
  private readonly seen = new Map<number, number>();
  private readonly fooledBy = new Map<number, boolean>();
  private readonly angles = new Map<number, { ok: boolean; until: number }>();
  private reloadRolled = false;
  private cooldown = 0;
  /** Eyes on the last shot, not yet looking for the next. */
  private looking = 0;
  private held: Vec = { x: 0, y: 0 };
  private nextPress = 0;
  private rng: () => number;

  constructor(
    readonly skill: Skill,
    readonly kind: InputKind = 'mouse',
    seed = 1
  ) {
    let a = seed >>> 0;
    this.rng = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  private gauss(): number {
    const u = Math.max(1e-6, this.rng());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.rng());
  }

  private worth(run: DrillRun, t: Target): number {
    const decoy = t.decoy;
    if (decoy) {
      let fooled = this.fooledBy.get(t.id);
      if (fooled === undefined) {
        fooled = this.rng() < this.skill.fooled;
        this.fooledBy.set(t.id, fooled);
      }
      if (!fooled) return -1;
    }
    if (t.kind === 'deflector') return -1;
    // A banking bell is the cue, never the mark.
    if (run.def.bellsBank && t.kind === 'bell') return -1;
    if (run.def.sequence && t.order >= 0 && t.order !== run.nextOrder) {
      return this.skill.clever > 0.5 ? -1 : 0.4;
    }
    let score = t.key ? 3 : 1;
    if (t.kind === 'star') score = 1.6;
    if (t.kind === 'rope' && this.skill.clever > 0.5) score = 3;
    return score;
  }

  /** Whether a screen stops a straight shot at this spot. */
  private screened(run: DrillRun, at: Vec, t: Target): boolean {
    return run.screens.some(
      s =>
        s.depth <= t.depth &&
        at.x >= s.x &&
        at.x <= s.x + s.w &&
        at.y >= s.y &&
        at.y <= s.y + s.h
    );
  }

  /**
   * Where to point to strike `t`: at it, or at the angle plate or bell that
   * reaches it. Null when there is no way right now.
   */
  private solve(
    run: DrillRun,
    t: Target,
    when: number
  ): { at: Vec; on: Target } | null {
    const pose = poseOf(t, run.movers, when);
    if (!pose.visible) return null;
    const banksOnly = run.def.banksOnly;
    if (!banksOnly && !this.screened(run, pose, t)) {
      return { at: { x: pose.x, y: pose.y }, on: t };
    }
    // A shooter either sees the angle or doesn't, and looks again shortly.
    if (!banksOnly) {
      let seen = this.angles.get(t.id);
      if (!seen || run.time > seen.until) {
        seen = { ok: this.rng() < this.skill.clever, until: run.time + 3 };
        this.angles.set(t.id, seen);
      }
      if (!seen.ok) return null;
    }
    // Angle plates that point at the mark.
    for (const plate of run.targets) {
      if (plate.kind !== 'deflector' || plate.gone) continue;
      const at = poseOf(plate, run.movers, when);
      const hit = traceRicochet(
        at,
        plate.angle,
        run.time,
        run.targets,
        run.movers,
        plate
      ).contact;
      if (hit?.target === t) return { at: { x: at.x, y: at.y }, on: plate };
    }
    if (!run.def.bellsBank) return null;
    // Or strike a bell on the side away from the mark.
    for (const bell of run.targets) {
      if (bell.kind !== 'bell' || bell.gone || bell.decoy || bell === t) {
        continue;
      }
      const at = poseOf(bell, run.movers, when);
      const angle = bellAngle(pose, at);
      const hit = traceRicochet(
        at,
        angle,
        run.time,
        run.targets,
        run.movers,
        bell
      ).contact;
      if (hit?.target !== t) continue;
      const off = extents(bell).rx * 0.55;
      return {
        at: {
          x: at.x - Math.cos(angle) * off,
          y: at.y - Math.sin(angle) * off,
        },
        on: bell,
      };
    }
    return null;
  }

  private choose(run: DrillRun): { t: Target; at: Vec; on: Target } | null {
    let best: { t: Target; at: Vec; on: Target } | null = null;
    let bestValue = -Infinity;
    for (const t of run.targets) {
      if (t.gone) continue;
      const first = this.seen.get(t.id) ?? run.time;
      this.seen.set(t.id, first);
      if (run.time - first < this.skill.reaction) continue;
      const value = this.worth(run, t);
      if (value < 0) continue;
      const way = this.solve(run, t, run.time + 0.3);
      if (!way) continue;
      // Leave things about to disappear.
      if (t.dies - run.time < 0.3) continue;
      if (way.at.x < 70 || way.at.x > 730 || way.at.y > 462) continue;
      const distance = Math.hypot(way.at.x - this.aim.x, way.at.y - this.aim.y);
      let score = value * 260 - distance;
      if (this.plan?.id === t.id) score += 140;
      // Keep clear of decoys standing in front of the mark.
      const blocked = run.targets.some(d => {
        if (!d.decoy || d.gone || d.depth >= t.depth) return false;
        if (this.skill.fooled >= 1) return false;
        const p = poseOf(d, run.movers, run.time + 0.15);
        return (
          p.visible && Math.hypot(p.x - way.at.x, p.y - way.at.y) < d.r + 10
        );
      });
      if (blocked) score -= 2000;
      if (score > bestValue && score > -1500) {
        bestValue = score;
        best = { t, ...way };
      }
    }
    return best;
  }

  /** One frame of play. */
  act(run: DrillRun, dt: number): FrameInput {
    const input = idleInput(this.kind);
    const skill = this.skill;
    this.cooldown -= dt;

    const reload = run.rifle.reload;
    if (reload) {
      const at = reload.t / reload.duration;
      if (!this.reloadRolled) {
        if (this.rng() < skill.reload) this.reloadRolled = true;
        else if (at > 0.2) this.reloadRolled = true;
      }
      const centre = (reload.from + reload.to) / 2;
      if (skill.reload > 0 && !reload.tried && at >= centre - 0.03) {
        if (this.rng() < skill.reload) input.reload = true;
        else reload.tried = true;
      }
    } else {
      this.reloadRolled = false;
    }

    if (skill.spray) return this.sprayAct(run, input);

    this.looking -= dt;
    if (this.looking > 0) return this.pointed(run, input, this.aim, 0);

    const choice = this.choose(run);
    if (!choice) return this.pointed(run, input, this.aim, dt);

    const { t, on } = choice;
    if (!this.plan || this.plan.id !== t.id) {
      const distance = Math.hypot(
        choice.at.x - this.aim.x,
        choice.at.y - this.aim.y
      );
      // Fitts: farther and smaller takes longer.
      const travel =
        (this.kind === 'mouse' ? 0.1 : this.kind === 'touch' ? 0.13 : 0.12) *
        Math.log2(distance / (t.r * 2) + 1);
      this.plan = {
        id: t.id,
        ready: run.time,
        arrive: run.time + travel + skill.settle,
        from: { ...this.aim },
        noise: {
          x: this.gauss() * skill.error,
          y: this.gauss() * skill.error,
        },
        bias: skill.windSense + this.gauss() * 0.1 * (1 - skill.windSense),
      };
    }
    const plan = this.plan;

    // Where the mark will be when the round gets there.
    const arrival = travelTime(on.depth, run.rifle.load.velocity) * skill.lead;
    const future = poseOf(on, run.movers, run.time + arrival);
    const offset = {
      x: choice.at.x - poseOf(on, run.movers, run.time + 0.3).x,
      y: choice.at.y - poseOf(on, run.movers, run.time + 0.3).y,
    };
    const b = run.ballistics;
    const drifted = impactAt({ x: 0, y: 0 }, on.depth, b);
    // Deflectors and bells add their own lead: the plate is still.
    const goal = {
      x: future.x + offset.x - drifted.x * plan.bias + plan.noise.x,
      y: future.y + offset.y - drifted.y * plan.bias + plan.noise.y,
    };

    if (this.kind === 'keys') return this.steer(run, input, goal, plan, t);

    const k = Math.min(
      1,
      (run.time - plan.ready) / Math.max(0.001, plan.arrive - plan.ready)
    );
    const eased = 1 - (1 - k) ** 2;
    this.aim = {
      x: plan.from.x + (goal.x - plan.from.x) * eased,
      y: plan.from.y + (goal.y - plan.from.y) * eased,
    };
    input.point = this.aim;
    input.breath = skill.breath && t.r < 24 && k > 0.5;

    // A person does not fire at a shutter that has already closed.
    const open = poseOf(t, run.movers, run.time + arrival).visible;
    if (k >= 1 && open && run.rifle.canFire && this.cooldown <= 0) {
      const kick = Math.hypot(run.rifle.kick.x, run.rifle.kick.y);
      if (kick < (skill.name === 'beginner' ? 9 : 5)) {
        input.fire = true;
        this.cooldown = 0.08;
        this.looking = skill.recover;
        this.plan = null;
      }
    }
    return input;
  }

  private pointed(
    run: DrillRun,
    input: FrameInput,
    at: Vec,
    dt: number
  ): FrameInput {
    if (this.kind !== 'keys') input.point = at;
    else {
      // Drift back toward the middle of the range while waiting.
      const dx = 400 - run.aim.x;
      const dy = 300 - run.aim.y;
      if (Math.hypot(dx, dy) > 90 && dt > 0) {
        input.move = { x: Math.sign(dx), y: Math.sign(dy) };
      }
    }
    return input;
  }

  /** Keyboard or pad: eight directions, pressed until near enough. */
  private steer(
    run: DrillRun,
    input: FrameInput,
    goal: Vec,
    plan: Plan,
    t: Target
  ): FrameInput {
    this.aim = { ...run.aim };
    const dx = goal.x - run.aim.x;
    const dy = goal.y - run.aim.y;
    const close = Math.max(5, extents(t).rx * 0.35);
    if (run.time >= this.nextPress) {
      const want = {
        x: Math.abs(dx) > close ? Math.sign(dx) : 0,
        y: Math.abs(dy) > close ? Math.sign(dy) : 0,
      };
      // Nobody rolls straight from one arrow to its opposite.
      const back = want.x * this.held.x < 0 || want.y * this.held.y < 0;
      this.held = back ? { x: 0, y: 0 } : want;
      this.nextPress = run.time + this.skill.keyLag;
    }
    input.move = this.held;
    input.breath = this.skill.breath && t.r < 24 && Math.hypot(dx, dy) < 40;
    const near = Math.hypot(dx, dy) < extents(t).rx * 0.8;
    if (
      near &&
      poseOf(t, run.movers, run.time).visible &&
      run.time >= plan.ready + this.skill.settle + 0.1 &&
      run.rifle.canFire &&
      this.cooldown <= 0
    ) {
      input.fire = true;
      this.cooldown = 0.08;
      this.looking = this.skill.recover;
      this.plan = null;
    }
    return input;
  }

  private sprayAct(run: DrillRun, input: FrameInput): FrameInput {
    let nearest: Vec | null = null;
    let best = Infinity;
    for (const t of run.targets) {
      if (t.gone) continue;
      const p = poseOf(t, run.movers, run.time);
      if (!p.visible) continue;
      const d = Math.hypot(p.x - this.aim.x, p.y - this.aim.y);
      if (d < best) {
        best = d;
        nearest = p;
      }
    }
    if (nearest && this.cooldown <= 0) {
      this.aim = {
        x: nearest.x + this.gauss() * this.skill.error,
        y: nearest.y + this.gauss() * this.skill.error,
      };
    }
    if (this.kind === 'keys') {
      input.move = {
        x: Math.sign(this.aim.x - run.aim.x),
        y: Math.sign(this.aim.y - run.aim.y),
      };
    } else {
      input.point = this.aim;
    }
    if (run.rifle.canFire && this.cooldown <= 0) {
      input.fire = true;
      this.cooldown = 0.05;
    }
    return input;
  }
}
