// One drill being played: the range, the rifle, the rules and the score. Pure
// state driven by an input per frame, so a bot, a test and a player all run
// exactly the same thing.

import type { Loadout } from '../content/rifles';
import {
  ACCURACY_BONUS,
  BONUS_CAP,
  DECOY_PENALTY,
  DEPTH_PAY,
  INPUT_ALLOWANCE,
  PAR_BONUS,
  STRIKES,
  TIME_BONUS,
  type Difficulty,
} from '../content/rules';
import type { DrillDef, Phase } from '../content/streams';
import {
  bellAngle,
  impactAt,
  precisionFor,
  traceRicochet,
  traceShot,
  type Ballistics,
  type Contact,
} from './ballistics';
import { poseOf, type Movers } from './pose';
import { Rifle } from './rifle';
import {
  startStream,
  updateStream,
  type SpawnContext,
  type StreamState,
} from './spawner';
import type {
  DrillEvent,
  InputKind,
  LoseReason,
  Precision,
  Screen,
  Target,
  Vec,
} from './types';

export interface FrameInput {
  kind: InputKind;
  /** Absolute aim asked by a pointer, or null to leave the sights alone. */
  point: Vec | null;
  /** -1..1 on each axis from keys or a pad. */
  move: Vec;
  fire: boolean;
  reload: boolean;
  breath: boolean;
}

export const idleInput = (kind: InputKind = 'mouse'): FrameInput => ({
  kind,
  point: null,
  move: { x: 0, y: 0 },
  fire: false,
  reload: false,
  breath: false,
});

/** Where the sights may be pointed. */
export const AIM_BOUNDS = { left: 62, right: 738, top: 92, bottom: 468 };

/** Seconds between a boss phase falling and the next one rising. */
const PHASE_BREAK = 1.3;

export interface Modifiers {
  wind: number;
  speed: number;
  size: number;
  decoys: number;
}

export const NO_MODIFIERS: Modifiers = {
  wind: 0,
  speed: 1,
  size: 1,
  decoys: 0,
};

export interface DrillOptions {
  load: Loadout;
  difficulty: Difficulty;
  seed: number;
  assist: boolean;
  modifiers?: Modifiers;
  /** An endless wave carries the rifle and combo over. */
  carry?: { rifle: Rifle; combo: number };
  /** Decoys that end the drill; the Midnight Run charges time instead. */
  strikeLimit?: number;
}

export interface DrillSummary {
  won: boolean;
  score: number;
  hitScore: number;
  timeBonus: number;
  accuracyBonus: number;
  /** Seconds, scaled to what a mouse would have been allowed. */
  time: number;
  accuracy: number;
  bulls: number;
  bestCombo: number;
  hits: number;
  shots: number;
  strikes: number;
  perfectReloads: number;
  banks: number;
  kind: InputKind;
  reason: LoseReason | null;
}

const PRECISION_PAY: Record<Precision, number> = {
  bull: 1.5,
  inner: 1.2,
  edge: 1,
};

const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class DrillRun {
  time = 0;
  /** Time that counts against par and limit: not the breaks between phases. */
  clock = 0;
  status: 'live' | 'won' | 'lost' = 'live';
  reason: LoseReason | null = null;
  phase = 0;
  /** Seconds left of the break before the next phase. */
  breakLeft = 0;
  targets: Target[] = [];
  screens: readonly Screen[] = [];
  readonly movers: Movers = { rails: [], spinners: [], now: 0 };
  aim: Vec = { x: 400, y: 320 };
  readonly rifle: Rifle;

  hits = 0;
  shots = 0;
  shotsOnTarget = 0;
  strikes = 0;
  combo = 0;
  bestCombo = 0;
  bulls = 0;
  banks = 0;
  perfectReloads = 0;
  hitScore = 0;
  private bonusPaid = 0;
  /** The bell that is lit, in a ringing drill. */
  nextOrder = 0;

  private streams: StreamState[] = [];
  private readonly rng: () => number;
  private readonly modifiers: Modifiers;
  private readonly events: DrillEvent[] = [];
  private ids = 0;
  private moveHeld = 0;
  private windSign = 1;
  private windScale = 1;
  private lastAim: Vec = { x: 400, y: 320 };
  private kindShots: Record<InputKind, number> = {
    mouse: 0,
    touch: 0,
    keys: 0,
  };
  kind: InputKind = 'mouse';

  constructor(
    readonly def: DrillDef,
    readonly options: DrillOptions
  ) {
    this.rng = seeded(options.seed);
    this.modifiers = options.modifiers ?? NO_MODIFIERS;
    if (options.carry) {
      this.rifle = options.carry.rifle;
      this.combo = options.carry.combo;
    } else {
      this.rifle = new Rifle(
        options.load,
        def.shells,
        seeded(options.seed + 7)
      );
    }
    this.startPhase(0);
  }

  // ------------------------------------------------------------ reading --

  get wind(): number {
    const w = this.def.wind;
    let value = this.modifiers.wind;
    if (w) {
      value += w.base;
      if (w.gust && w.period) {
        value += w.gust * Math.sin((this.time / w.period) * Math.PI * 2);
      }
    }
    return (
      value * this.windSign * this.windScale * this.options.difficulty.wind
    );
  }

  /** Where a shot fired now would be pointed. */
  get reticle(): Vec {
    const sway = this.rifle.sway(this.options.difficulty.sway);
    return {
      x: this.aim.x + sway.x + this.rifle.kick.x,
      y: this.aim.y + sway.y + this.rifle.kick.y,
    };
  }

  get goal(): number {
    if (!this.def.boss) return this.def.goal;
    return this.def.phases.reduce((n, p) => n + keyCount(p), 0);
  }

  /** Progress toward the goal: hits, or boss parts broken. */
  get progress(): number {
    if (!this.def.boss) return Math.min(this.hits, this.def.goal);
    let done = 0;
    for (let i = 0; i < this.phase; i++) done += keyCount(this.def.phases[i]);
    const standing = this.targets.filter(t => t.key && !t.gone).length;
    return done + Math.max(0, keyCount(this.def.phases[this.phase]) - standing);
  }

  get banner(): string {
    return this.def.phases[this.phase].banner;
  }

  /** Accuracy of shots that struck something worth striking. */
  get accuracy(): number {
    return this.shots ? this.shotsOnTarget / this.shots : 0;
  }

  get ballistics(): Ballistics {
    const load = this.rifle.load;
    return {
      wind: this.wind,
      drift: load.drift,
      drop: load.drop,
      velocity: load.velocity,
      falls: Boolean(this.def.falls),
      spread: load.spread,
      pierce: load.pierce,
    };
  }

  /** The time factor allowed for how the player has been aiming. */
  get timeFactor(): number {
    return INPUT_ALLOWANCE[this.kind].time;
  }

  get timeLeft(): number {
    return Math.max(0, this.def.limit * this.timeFactor - this.clock);
  }

  // ------------------------------------------------------------ running --

  step(dt: number, input: FrameInput): DrillEvent[] {
    this.events.length = 0;
    if (this.status !== 'live') return this.events;

    this.time += dt;
    const windBefore = Math.round(this.wind);
    this.lastAim = { ...this.aim };
    this.kind = this.shots === 0 ? input.kind : this.kind;
    this.moveAim(dt, input);
    const moved = Math.hypot(
      this.aim.x - this.lastAim.x,
      this.aim.y - this.lastAim.y
    );
    this.rifle.update(dt, input.breath, moved, this.events);

    if (this.breakLeft > 0) {
      this.breakLeft -= dt;
      if (this.breakLeft <= 0) this.startPhase(this.phase + 1);
    } else {
      this.clock += dt;
    }

    const ctx = this.spawnContext();
    for (const state of this.streams) updateStream(ctx, state, dt);
    this.movers.now = this.time;
    this.prune();

    if (input.reload) this.rifle.pressReload(this.events);
    for (const e of this.events) {
      if (e.type === 'reload-done' && e.quality !== 'plain') {
        this.perfectReloads += 1;
      }
    }
    if (input.fire && this.breakLeft <= 0) this.shoot(input.kind);

    if (Math.round(this.wind) !== windBefore) {
      this.events.push({ type: 'wind', value: this.wind });
    }
    this.judge();
    return this.events;
  }

  summary(): DrillSummary {
    const won = this.status === 'won';
    const pay = this.options.difficulty.score;
    const effective = this.clock / this.timeFactor;
    const timeBonus = won
      ? Math.round(
          (Math.max(0, this.def.par * 2 - effective) * TIME_BONUS +
            (effective <= this.def.par ? PAR_BONUS : 0)) *
            pay
        )
      : 0;
    const accuracyBonus = won
      ? Math.round(ACCURACY_BONUS * this.accuracy ** 3 * pay)
      : 0;
    const hitScore = Math.max(0, Math.round(this.hitScore));
    return {
      won,
      score: hitScore + timeBonus + accuracyBonus,
      hitScore,
      timeBonus,
      accuracyBonus,
      time: effective,
      accuracy: this.accuracy,
      bulls: this.bulls,
      bestCombo: this.bestCombo,
      hits: this.hits,
      shots: this.shots,
      strikes: this.strikes,
      perfectReloads: this.perfectReloads,
      banks: this.banks,
      kind: this.kind,
      reason: this.reason,
    };
  }

  private spawnContext(): SpawnContext {
    return {
      time: this.time,
      targets: this.targets,
      movers: this.movers,
      difficulty: this.options.difficulty,
      events: this.events,
      rng: this.rng,
      nextId: () => ++this.ids,
      size: this.modifiers.size,
      speed: this.options.difficulty.speed * this.modifiers.speed,
      extraDecoys: this.modifiers.decoys,
    };
  }

  private startPhase(index: number): void {
    this.phase = index;
    this.breakLeft = 0;
    const phase = this.def.phases[index];
    this.targets = [];
    this.movers.rails.length = 0;
    this.movers.spinners.length = 0;
    this.movers.now = this.time;
    this.screens = phase.screens ?? [];
    const ctx = this.spawnContext();
    this.streams = phase.streams.map((s, i) => startStream(ctx, s, i));
    if (phase.banner) {
      this.events.push({ type: 'phase', index, banner: phase.banner });
    }
  }

  private prune(): void {
    let write = 0;
    for (const t of this.targets) {
      let keep = !t.gone && this.time < t.dies;
      if (keep && t.motion.type === 'rail') {
        const rail = this.movers.rails[t.motion.rail];
        keep = rail.travelled - t.motion.d0 < 890;
      }
      if (keep && t.motion.type === 'arc') {
        const age = this.time - t.born;
        keep =
          t.motion.y0 + t.motion.vy * age + 0.5 * t.motion.g * age * age < 510;
      }
      if (keep) this.targets[write++] = t;
      else t.gone = true;
    }
    this.targets.length = write;
  }

  private moveAim(dt: number, input: FrameInput): void {
    if (input.kind === 'keys') {
      this.moveByKeys(dt, input.move);
    } else if (input.point) {
      this.aim = { x: input.point.x, y: input.point.y };
    }
    this.aim.x = clamp(this.aim.x, AIM_BOUNDS.left, AIM_BOUNDS.right);
    this.aim.y = clamp(this.aim.y, AIM_BOUNDS.top, AIM_BOUNDS.bottom);
  }

  /**
   * The mark whose centre a shot pointed at `at` would pass closest to,
   * within `reach`. `miss` is how far the round would be from that centre,
   * wind and drop included, so help never undoes a correct allowance.
   */
  private nearest(
    at: Vec,
    reach: number
  ): { target: Target; x: number; y: number; miss: Vec } | null {
    const b = this.ballistics;
    let best: { target: Target; x: number; y: number; miss: Vec } | null = null;
    let closest = reach;
    for (const t of this.targets) {
      if (t.gone || t.decoy || t.kind === 'deflector') continue;
      if (this.def.sequence && t.order >= 0 && t.order !== this.nextOrder) {
        continue;
      }
      const pose = poseOf(t, this.movers, this.time);
      if (!pose.visible) continue;
      const hit = impactAt(at, t.depth, b);
      const miss = { x: pose.x - hit.x, y: pose.y - hit.y };
      const d = Math.hypot(miss.x, miss.y);
      if (d < closest) {
        closest = d;
        best = { target: t, x: pose.x, y: pose.y, miss };
      }
    }
    return best;
  }

  private moveByKeys(dt: number, move: Vec): void {
    const length = Math.hypot(move.x, move.y);
    this.moveHeld = length > 0 ? this.moveHeld + dt : 0;
    let speed = 210 + Math.min(1, this.moveHeld / 0.42) * 390;
    const help = this.options.assist ? this.nearest(this.aim, 62) : null;
    if (help) {
      // Gentle assist: slow down over a mark and ride along with it.
      speed *= 0.58;
      const next = poseOf(help.target, this.movers, this.time + 0.05);
      if (next.visible) {
        this.aim.x += ((next.x - help.x) / 0.05) * dt * 0.75;
        this.aim.y += ((next.y - help.y) / 0.05) * dt * 0.75;
      }
      // Allowing for wind and drop stays the shooter's job, so the sights
      // are only drawn in where neither matters.
      const carry = impactAt(this.aim, help.target.depth, this.ballistics);
      const allowance = Math.hypot(carry.x - this.aim.x, carry.y - this.aim.y);
      if (length === 0 && allowance < 9) {
        const pull = Math.min(1, 2.4 * dt);
        this.aim.x += help.miss.x * pull;
        this.aim.y += help.miss.y * pull;
      }
    }
    if (length > 0) {
      this.aim.x += (move.x / length) * speed * dt;
      this.aim.y += (move.y / length) * speed * dt;
    }
  }

  private shoot(kind: InputKind): void {
    let at = this.reticle;
    // A finger is blunter than a mouse: lean a near miss onto the mark.
    if (kind === 'touch' && this.options.assist) {
      const help = this.nearest(at, 24);
      if (help) {
        at = { x: at.x + help.miss.x * 0.3, y: at.y + help.miss.y * 0.3 };
      }
    }
    if (!this.rifle.fire(this.events)) return;
    this.shots += 1;
    this.kindShots[kind] += 1;
    this.kind = dominantKind(this.kindShots, this.shots);
    this.events.push({ type: 'fire', x: at.x, y: at.y });

    const b = this.ballistics;
    const shot = traceShot(
      at,
      this.time,
      this.targets,
      this.screens,
      this.movers,
      b
    );
    const onTarget = { value: false };
    for (const contact of shot.contacts) this.strike(contact, onTarget);

    if (!shot.contacts.length) {
      const p = shot.blocked ? shot.end : impactAt(at, 3, b);
      this.events.push(
        shot.blocked
          ? { type: 'block', x: p.x, y: p.y }
          : { type: 'miss', x: p.x, y: p.y, depth: shot.endDepth }
      );
      this.combo = 0;
    }
    if (onTarget.value) this.shotsOnTarget += 1;
  }

  /** Apply one contact of a shot. */
  private strike(contact: Contact, onTarget: { value: boolean }): void {
    const { target } = contact;
    if (target.gone) return;
    target.struck = this.time;

    if (target.kind === 'deflector') {
      if (this.bounce(contact, target.angle)) onTarget.value = true;
      else this.combo = 0;
      return;
    }
    if (target.decoy) {
      this.penalise(target, contact.x, contact.y);
      return;
    }
    if (
      this.def.sequence &&
      target.order >= 0 &&
      target.order !== this.nextOrder
    ) {
      this.combo = 0;
      this.events.push({ type: 'wrong', x: contact.x, y: contact.y });
      return;
    }

    const precision = precisionFor(contact.off, this.rifle.load.bullRadius);
    this.wound(target, contact.x, contact.y, precision, false);
    onTarget.value = true;

    if (this.def.bellsBank && target.kind === 'bell' && contact.off > 0.16) {
      // The shot glances off the far side of where it struck.
      this.bounce(contact, bellAngle(contact.pose, contact));
    }
  }

  private bounce(contact: Contact, angle: number): boolean {
    const from = { x: contact.pose.x, y: contact.pose.y };
    const { contact: next, end } = traceRicochet(
      from,
      angle,
      this.time,
      this.targets,
      this.movers,
      contact.target
    );
    this.events.push({ type: 'ricochet', from, to: end });
    if (!next) return false;
    next.target.struck = this.time;
    if (next.target.decoy) {
      this.penalise(next.target, next.x, next.y);
      return false;
    }
    this.wound(next.target, next.x, next.y, 'inner', true);
    return true;
  }

  private penalise(target: Target, x: number, y: number): void {
    target.gone = true;
    this.strikes += 1;
    this.combo = 0;
    const points = -Math.round(DECOY_PENALTY * this.options.difficulty.score);
    this.hitScore += points;
    this.events.push({ type: 'decoy', target, x, y, points });
  }

  private wound(
    target: Target,
    x: number,
    y: number,
    precision: Precision,
    bank: boolean,
    counts = true
  ): void {
    target.hp -= 1;
    target.struck = this.time;
    const destroyed = target.hp <= 0;
    if (target.kind === 'vane') {
      this.windSign *= -1;
      this.windScale = 0.55;
    }
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (precision === 'bull') this.bulls += 1;
    if (bank) this.banks += 1;

    // A bell that throws shots stays on its hook for the next one.
    const stays = Boolean(this.def.bellsBank && target.kind === 'bell');
    const load = this.rifle.load;
    const bull =
      precision === 'bull' ? 1 + 0.5 * load.bull : PRECISION_PAY[precision];
    let points = Math.round(
      target.points *
        bull *
        comboPay(this.combo) *
        DEPTH_PAY[target.depth] *
        load.score *
        this.options.difficulty.score *
        (bank ? 2 : 1) *
        (this.rifle.primed > 0 ? 1.1 : 1) *
        (stays ? 0 : destroyed ? 1 : 0.4)
    );
    // Stars, and anything in a boss fight that is not part of the machine, can
    // be shot for as long as the player likes, so together they pay only so much.
    if (target.kind === 'star' || (this.def.boss && !target.key)) {
      points = Math.min(points, BONUS_CAP - this.bonusPaid);
      this.bonusPaid += points;
    }
    this.hitScore += points;

    if (destroyed) {
      if (stays) target.hp = target.maxHp;
      else target.gone = true;
      if (
        counts &&
        !stays &&
        target.kind !== 'star' &&
        (!this.def.banksOnly || bank)
      ) {
        this.hits += 1;
      }
      if (this.def.sequence && target.order >= 0) {
        const bells = this.def.phases[this.phase].streams.reduce(
          (n, s) =>
            n +
            (s.type === 'swing' || s.type === 'fixed'
              ? s.items.filter(item => (item.order ?? -1) >= 0).length
              : 0),
          0
        );
        this.nextOrder = (this.nextOrder + 1) % Math.max(1, bells);
      }
    }
    this.events.push({
      type: 'hit',
      target,
      x,
      y,
      points,
      precision,
      combo: this.combo,
      destroyed,
      bank,
    });

    if (destroyed && target.kind === 'rope') this.dropGroup(target, x, y);
  }

  private dropGroup(rope: Target, x: number, y: number): void {
    this.events.push({ type: 'drop', group: rope.group, x, y });
    for (const t of this.targets) {
      if (t.gone || t.group !== rope.group || t.kind === 'rope') continue;
      const pose = poseOf(t, this.movers, this.time);
      t.hp = 1;
      this.wound(t, pose.x, pose.y, 'inner', false);
    }
  }

  private judge(): void {
    if (this.status !== 'live') return;
    if (this.strikes >= (this.options.strikeLimit ?? STRIKES)) {
      this.lose('strikes');
      return;
    }
    if (this.def.boss) {
      const standing = this.targets.some(t => t.key && !t.gone);
      if (!standing && this.breakLeft <= 0) {
        if (this.phase >= this.def.phases.length - 1) {
          this.win();
          return;
        }
        this.breakLeft = PHASE_BREAK;
        // What is left of the old machine falls away.
        for (const t of this.targets) t.gone = true;
      }
    } else if (this.hits >= this.def.goal) {
      this.win();
      return;
    }
    if (this.rifle.shells <= 0) this.lose('shells');
    else if (this.timeLeft <= 0) this.lose('time');
  }

  private win(): void {
    this.status = 'won';
    this.events.push({ type: 'win' });
  }

  private lose(reason: LoseReason): void {
    this.status = 'lost';
    this.reason = reason;
    this.events.push({ type: 'lose', reason });
  }
}

export const comboPay = (combo: number): number =>
  1 + 0.05 * Math.min(Math.max(0, combo - 1), 20);

export const keyCount = (phase: Phase): number =>
  phase.streams.reduce(
    (n, s) =>
      n +
      (s.type === 'fixed' ||
      s.type === 'swing' ||
      s.type === 'drift' ||
      s.type === 'orbit'
        ? s.items.filter(item => item.key).length
        : 0),
    0
  );

function dominantKind(
  shots: Record<InputKind, number>,
  total: number
): InputKind {
  // The most precise way of aiming used for a real share of the shots, so a
  // single key press cannot buy the easier medals.
  if (shots.mouse > total * 0.15) return 'mouse';
  if (shots.touch > total * 0.15) return 'touch';
  return 'keys';
}
