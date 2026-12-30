// One tower, from first floor to fall. No canvas and no services: the game
// reads the state and drains `events` for sound and effects.

import { createRng } from '@/games/shared/fx/juice';
import { BIOMES, biomeIndex } from '../content/biomes';
import { BLOCKS, BLOCK_ORDER, POWERUPS } from '../content/blocks';
import { jobAt, type Job } from '../content/jobs';
import { XP_PER_JOB } from '../state/progress';
import * as C from './constants';
import type {
  Balloon,
  BlockType,
  FailReason,
  FallingBlock,
  Floor,
  Piece,
  PowerUpType,
  Quality,
  RunEvent,
  Wind,
} from './types';

export type Phase =
  | 'swing'
  | 'release'
  | 'fall'
  | 'settle'
  | 'toppling'
  | 'done';

export interface RunOptions {
  seed: number;
  /** Crew rank, 0..5. */
  rank?: number;
  jobIndex?: number;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

/** The first floor of the storm, where wind and settling begin. */
export const STORM_FLOOR = BIOMES[3].from;

/**
 * How far off plumb the top may sit before a tower of this height goes. Low
 * towers get some slack, which runs out as the storm arrives.
 */
export const leanLimit = (floors: number): number =>
  clamp(84 - floors * 1.6 + Math.max(0, STORM_FLOOR - floors), 30, 84);

/** How much of an overhang stays on at this floor. */
export const mortar = (floor: number): number =>
  C.MORTAR_KEEP * clamp(1 - (floor - 1) / (C.FOUNDATION_FLOORS - 1), 0, 1);

export class TowerRun {
  readonly rank: number;
  private readonly rng: () => number;

  phase: Phase = 'swing';
  time = 0;
  floors: Floor[] = [
    { x: C.CENTER, w: C.BASE_WIDTH, type: 'brick', perfect: false },
  ];

  trolleyX = C.CENTER - C.SWING_RANGE;
  trolleyDir: 1 | -1 = 1;
  current: BlockType = 'brick';
  next: BlockType = 'brick';
  held: BlockType | null = null;
  holdUsed = false;
  falling: FallingBlock | null = null;
  pieces: Piece[] = [];
  balloon: Balloon | null = null;
  events: RunEvent[] = [];
  failReason: FailReason | null = null;

  score = 0;
  pickups = 0;
  streak = 0;
  bestStreak = 0;
  perfects = 0;
  rescues = 0;
  jobsDone = 0;
  /** Floors landed this run, including any that later fell. */
  placed = 0;
  jobIndex: number;
  private typeCounts: Record<BlockType, number> = {
    brick: 0,
    steel: 0,
    glass: 0,
    garden: 0,
  };

  cam = 0;
  swayPhase = 0;
  swayAmp = 0;
  wobble = 0;
  inDanger = false;
  /** Past the limit with one floor left to put it right. */
  critical = false;
  wind: Wind = { state: 'calm', timer: 4, dir: 1 };
  slowTimer = 0;
  widenNext = false;
  autoNext = false;
  netLeft: number;
  /** The floor just missed is going back on the hook. */
  rehang = false;
  private retried = false;
  private timer = 0;
  private buffer = 0;
  private biome = 0;
  private introduced = new Set<BlockType>(['brick']);

  constructor(options: RunOptions) {
    this.rng = createRng(options.seed);
    this.rank = options.rank ?? 0;
    this.jobIndex = options.jobIndex ?? 0;
    this.netLeft = this.rank >= 5 ? 1 : 0;
    if (this.rank >= 2) this.held = 'steel';
  }

  /** Floors placed, not counting the foundation. */
  get height(): number {
    return this.floors.length - 1;
  }

  get job(): Job {
    return jobAt(this.jobIndex);
  }

  get jobProgress(): number {
    const { kind } = this.job;
    if (kind === 'floors') return this.height;
    if (kind === 'streak') return this.streak;
    return this.typeCounts[kind];
  }

  get perfectWindow(): number {
    return C.PERFECT_WINDOW + (this.rank >= 4 ? 1 : 0);
  }

  /** 0 = plumb, 1 = falls. */
  get instability(): number {
    const top = this.floors[this.floors.length - 1];
    return Math.abs(top.x - C.CENTER) / leanLimit(this.height);
  }

  swayAt(index: number): number {
    const n = this.floors.length - 1;
    if (n < 1) return 0;
    return (
      this.swayAmp *
      Math.sin(this.swayPhase) *
      Math.pow(Math.min(1, index / n), 1.7)
    );
  }

  get topX(): number {
    const n = this.floors.length - 1;
    return this.floors[n].x + this.swayAt(n);
  }

  /** Width of the block on the hook. */
  get hookWidth(): number {
    const top = this.floors[this.floors.length - 1].w;
    return this.widenNext ? Math.min(C.BASE_WIDTH, top + C.WIDEN_AMOUNT) : top;
  }

  get swingSpeed(): number {
    let speed = Math.min(
      C.SWING_SPEED_MAX,
      C.SWING_SPEED + this.height * C.SWING_SPEED_PER_FLOOR
    );
    const high = Math.max(0, this.height - C.HIGH_ALTITUDE);
    speed = Math.min(C.HIGH_SPEED_MAX, speed + high * C.HIGH_SPEED_PER_FLOOR);
    speed *= BLOCKS[this.current].speed;
    if (this.wind.state === 'blow') {
      speed *= this.wind.dir === this.trolleyDir ? 1.3 : 0.72;
    }
    return speed;
  }

  get gravity(): number {
    // Thin air above the storm: everything floats down.
    const thin = biomeIndex(this.height) >= 4 ? 0.75 : 1;
    return C.GRAVITY * thin;
  }

  /** Height of the underside of a block hanging on the hook. */
  get hangH(): number {
    return C.GROUND_Y + this.cam - (C.HANG_Y + C.FLOOR_H);
  }

  requestDrop(): void {
    if (this.phase === 'swing') this.release();
    else if (this.phase === 'settle' || this.phase === 'fall') {
      this.buffer = C.BUFFER_TIME;
    }
  }

  requestHold(): boolean {
    if (this.phase !== 'swing' || this.holdUsed || this.autoNext) return false;
    // Stashing always shows on the card; swapping like for like would not.
    if (this.held === this.current) return false;
    const swapped = this.held ?? this.next;
    if (this.held === null) this.next = this.pickType(this.height + 2);
    this.held = this.current;
    this.current = swapped;
    this.holdUsed = true;
    this.events.push({ type: 'hold' });
    return true;
  }

  update(dt: number): void {
    if (this.phase === 'done') return;
    this.buffer = Math.max(0, this.buffer - dt);
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    // Slow motion scales time for the world once; speeds are never changed.
    const world = dt * (this.slowTimer > 0 ? C.SLOWMO_SCALE : 1);
    this.time += dt;

    this.updateWind(world);
    this.updateSway(world);
    this.updatePieces(world);
    this.updateCamera(dt);

    if (this.phase === 'toppling') {
      this.timer -= dt;
      if (this.timer <= 0) this.phase = 'done';
      return;
    }

    this.moveTrolley(world);

    if (this.phase === 'release') {
      this.timer -= world;
      if (this.timer <= 0) this.phase = 'fall';
    } else if (this.phase === 'fall') {
      this.updateFall(world);
    } else if (this.phase === 'settle') {
      this.timer -= world;
      if (this.timer <= 0) this.hoist();
    }
  }

  private moveTrolley(dt: number): void {
    this.trolleyX += this.trolleyDir * this.swingSpeed * dt;
    const lo = C.CENTER - C.SWING_RANGE;
    const hi = C.CENTER + C.SWING_RANGE;
    if (this.trolleyX >= hi) {
      this.trolleyX = hi - (this.trolleyX - hi);
      this.trolleyDir = -1;
    } else if (this.trolleyX <= lo) {
      this.trolleyX = lo + (lo - this.trolleyX);
      this.trolleyDir = 1;
    }
  }

  private release(): void {
    this.buffer = 0;
    const w = this.hookWidth;
    let x = this.trolleyX;
    if (this.autoNext) {
      x = this.topX;
      this.autoNext = false;
    }
    this.widenNext = false;
    this.falling = {
      x,
      h: this.hangH,
      vy: C.DROP_SPEED,
      w,
      type: this.current,
    };
    this.phase = 'release';
    this.timer = C.RELEASE_TIME;
    this.events.push({ type: 'drop', block: this.current });
  }

  private updateFall(dt: number): void {
    const block = this.falling;
    if (!block) return;
    block.vy += this.gravity * BLOCKS[block.type].gravity * dt;
    block.h -= block.vy * dt;
    const rest = this.floors.length * C.FLOOR_H;
    if (block.h <= rest) {
      block.h = rest;
      this.land(block);
    }
  }

  private hoist(): void {
    this.phase = 'swing';
    if (this.rehang) this.rehang = false;
    else {
      this.current = this.next;
      this.next = this.pickType(this.height + 1);
    }
    this.holdUsed = false;
    if (this.buffer > 0) this.release();
  }

  private pickType(atHeight: number): BlockType {
    // Each new kind is guaranteed once, the first time it can appear.
    for (const type of BLOCK_ORDER) {
      if (!this.introduced.has(type) && atHeight >= BLOCKS[type].from) {
        this.introduced.add(type);
        return type;
      }
    }
    const open = BLOCK_ORDER.filter(type => atHeight >= BLOCKS[type].from);
    const total = open.reduce((sum, type) => sum + BLOCKS[type].weight, 0);
    let roll = this.rng() * total;
    for (const type of open) {
      roll -= BLOCKS[type].weight;
      if (roll <= 0) return type;
    }
    return 'brick';
  }

  private land(block: FallingBlock): void {
    const index = this.floors.length - 1;
    const top = this.floors[index];
    const off = block.x - this.topX;
    const left = Math.max(off - block.w / 2, -top.w / 2);
    const right = Math.min(off + block.w / 2, top.w / 2);
    const overlap = right - left;

    if (overlap < C.MIN_OVERLAP) {
      this.miss(block);
      return;
    }

    const perfect = Math.abs(off) <= this.perfectWindow;
    const quality: Quality = perfect
      ? 'perfect'
      : Math.abs(off) <= C.GOOD_WINDOW
        ? 'good'
        : 'rough';
    const precision = clamp(overlap / block.w, 0, 1);

    const floor = index + 1;
    const windy = floor >= STORM_FLOOR;
    const lean = top.x - C.CENTER;
    // A floor set on the light side drags the whole top back with it.
    const counter = windy && !perfect && off * lean < 0 && Math.abs(lean) > 4;

    let x: number;
    let w: number;
    if (perfect) {
      w = Math.max(top.w, block.w);
      // A clean floor also pulls the tower back towards plumb.
      x = top.x + clamp(-lean, -C.PERFECT_STRAIGHTEN, C.PERFECT_STRAIGHTEN);
      this.streak++;
      this.perfects++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.wobble *= 0.45;
    } else {
      // While the mortar is wet, the floor holds on to some of its overhang
      // and settles nearly square.
      const wet = mortar(floor);
      w = overlap + (block.w - overlap) * wet;
      const centre = counter ? off : ((left + right) / 2) * (1 - wet);
      x = top.x + centre;
      this.streak = 0;
      this.wobble = Math.min(1, this.wobble + (Math.abs(off) / block.w) * 1.4);
      this.trim(block, off, centre - w / 2, centre + w / 2, floor);
      if (windy && !counter) {
        x +=
          Math.sign(lean) *
          Math.min(C.SETTLE_MAX, Math.abs(lean) * C.SETTLE_RATE);
      }
    }
    if (this.wind.state === 'blow') x += this.wind.dir * C.GUST_PUSH;

    if (block.type === 'glass' && !perfect) {
      w = Math.max(C.MIN_OVERLAP, w - C.GLASS_SHATTER);
      this.events.push({ type: 'shatter', x: this.topX + off, h: block.h });
    }

    let grown = 0;
    if (perfect && this.streak >= 3 && this.streak % 2 === 1) {
      grown += C.STREAK_GROWTH;
    }
    if (block.type === 'garden' && quality !== 'rough')
      grown += C.GARDEN_GROWTH;
    if (this.height >= C.GROWTH_END) grown = 0;
    else if (this.height >= C.GROWTH_HALF_FROM) grown /= 2;
    grown = Math.max(0, Math.min(grown, C.BASE_WIDTH - w));
    w += grown;

    if (block.type === 'steel') {
      x += clamp(C.CENTER - x, -C.STEEL_STRAIGHTEN, C.STEEL_STRAIGHTEN);
      this.wobble *= 0.2;
    }

    this.floors.push({ x, w, type: block.type, perfect });
    this.falling = null;
    this.typeCounts[block.type] += quality === 'rough' ? 0 : 1;

    const base = perfect
      ? 100 + Math.min(this.streak, 10) * 50
      : quality === 'good'
        ? 50
        : Math.max(1, Math.floor(20 * precision));
    const points = block.type === 'glass' ? base * 2 : base;
    this.score += points;
    const coins = perfect
      ? Math.min(C.COINS_PER_PERFECT, Math.floor(points / 100))
      : quality === 'good'
        ? 1
        : 0;
    this.pickups = Math.min(C.MAX_PICKUPS, this.pickups + coins);
    this.placed++;

    const h = (this.floors.length - 1) * C.FLOOR_H;
    const shownX = this.topX;
    this.events.push({
      type: 'land',
      quality,
      streak: this.streak,
      points,
      x: shownX,
      w,
      h,
      block: block.type,
      precision,
      sliver: quality === 'rough' && precision < C.SLIVER,
    });
    if (grown > 0) {
      this.events.push({ type: 'grow', amount: grown, x: shownX, w, h });
    }

    if (this.instability < 1) this.critical = false;
    else if (windy && !this.critical) {
      // From the storm up the tower always groans once before it goes.
      this.critical = true;
      this.events.push({ type: 'creak' });
    } else {
      this.collapse();
      return;
    }
    this.checkBalance();
    this.checkBalloon(shownX, h);
    this.checkJob();
    this.checkBiome();

    this.phase = 'settle';
    this.timer = C.SETTLE_TIME;
  }

  /** Drop whatever hangs outside `from`..`to`, both relative to the top. */
  private trim(
    block: FallingBlock,
    off: number,
    from: number,
    to: number,
    floor: number
  ): void {
    const h = block.h;
    for (const [a, b, side] of [
      [off - block.w / 2, from, -1],
      [to, off + block.w / 2, 1],
    ]) {
      if (b - a <= 0.5) continue;
      const x = this.topX + (a + b) / 2;
      this.addPiece({
        x,
        h,
        w: b - a,
        vx: side * (60 + this.rng() * 60),
        vy: 60 + this.rng() * 50,
        spin: side * (2 + this.rng() * 3),
        type: block.type,
        index: floor,
      });
      this.events.push({ type: 'cut', width: b - a, x, h });
    }
  }

  private checkBalance(): void {
    const s = this.instability;
    if (!this.inDanger && s >= 0.6) {
      this.inDanger = true;
      this.events.push({ type: 'danger' });
    } else if (this.inDanger && s <= 0.3) {
      this.inDanger = false;
      this.rescues++;
      this.score += 300;
      this.events.push({ type: 'rescue' });
    }
  }

  private checkBalloon(x: number, h: number): void {
    const floor = this.height;
    if (this.balloon && floor >= this.balloon.floor - 1) {
      const power = this.balloon.type;
      this.balloon = null;
      if (power === 'slowmo') {
        this.slowTimer = C.SLOWMO_TIME + (this.rank >= 3 ? 2 : 0);
      } else if (power === 'widen') this.widenNext = true;
      else this.autoNext = true;
      this.events.push({ type: 'power', power, x, h });
    }
    const chance = this.rank >= 1 ? 0.22 : C.BALLOON_CHANCE;
    if (!this.balloon && floor > 2 && this.rng() < chance) {
      const types = Object.keys(POWERUPS) as PowerUpType[];
      const type = types[Math.floor(this.rng() * types.length)];
      this.balloon = {
        type,
        floor: floor + 3,
        x: C.CENTER + (this.rng() < 0.5 ? -1 : 1) * (135 + this.rng() * 25),
      };
      this.events.push({ type: 'balloon', power: type });
    }
  }

  private checkJob(): void {
    const job = this.job;
    if (this.jobProgress < job.target) return;
    this.jobIndex++;
    this.jobsDone++;
    this.score += job.bonus;
    this.typeCounts = { brick: 0, steel: 0, glass: 0, garden: 0 };
    this.events.push({ type: 'job', text: job.text, bonus: job.bonus });
  }

  private checkBiome(): void {
    const now = biomeIndex(this.height);
    if (now <= this.biome) return;
    this.biome = now;
    const bonus = 250 * now;
    this.score += bonus;
    this.events.push({
      type: 'biome',
      index: Math.min(now, BIOMES.length - 1),
      bonus,
    });
  }

  private miss(block: FallingBlock): void {
    this.streak = 0;
    // The very first floor gets one more go, and keeps the safety net.
    if (this.height === 0 && !this.retried) {
      this.retried = true;
      this.spill(block);
      this.falling = null;
      this.rehang = true;
      this.events.push({ type: 'retry' });
      this.phase = 'settle';
      this.timer = C.RETRY_TIME;
      return;
    }
    if (this.netLeft > 0) {
      this.netLeft--;
      this.falling = null;
      this.events.push({ type: 'net' });
      this.phase = 'settle';
      this.timer = 0.6;
      // The caught block goes back on the hook.
      this.next = this.current;
      return;
    }
    this.spill(block);
    this.falling = null;
    this.fail('miss', 1.6);
  }

  /** A missed floor tumbles off the side it came down on. */
  private spill(block: FallingBlock): void {
    const side = block.x < this.topX ? -1 : 1;
    this.addPiece({
      x: block.x,
      h: block.h,
      w: block.w,
      vx: side * 90,
      vy: 0,
      spin: side * 3,
      type: block.type,
      index: this.floors.length,
    });
  }

  private collapse(): void {
    const side = this.floors[this.floors.length - 1].x < C.CENTER ? -1 : 1;
    const n = this.floors.length - 1;
    // Everything above the lower quarter goes over.
    const keep = Math.max(1, Math.floor(this.floors.length / 4));
    for (let i = this.floors.length - 1; i >= keep; i--) {
      const floor = this.floors[i];
      const up = i / n;
      this.addPiece({
        x: floor.x + this.swayAt(i),
        h: i * C.FLOOR_H,
        w: floor.w,
        vx: side * (50 + up * up * 260 + this.rng() * 60),
        vy: this.rng() * 140,
        spin: side * (up * 3 + this.rng() * 1.5),
        type: floor.type,
        index: i,
      });
    }
    this.floors.length = keep;
    this.balloon = null;
    this.fail('lean', 2.4);
  }

  private fail(reason: FailReason, seconds: number): void {
    this.failReason = reason;
    this.phase = 'toppling';
    this.timer = seconds;
    this.events.push({ type: 'fail', reason });
  }

  private addPiece(piece: Omit<Piece, 'angle' | 'life'>): void {
    this.pieces.push({ ...piece, angle: 0, life: 3 });
  }

  private updatePieces(dt: number): void {
    for (const p of this.pieces) {
      p.vy -= 900 * dt;
      p.x += p.vx * dt;
      p.h += p.vy * dt;
      p.angle += p.spin * dt;
      p.life -= dt;
      if (p.h < 0) {
        p.h = 0;
        p.vy = Math.abs(p.vy) * 0.25;
        p.vx *= 0.7;
        p.spin *= 0.6;
      }
    }
    this.pieces = this.pieces.filter(p => p.life > 0);
  }

  private updateWind(dt: number): void {
    const stormy = this.height >= STORM_FLOOR;
    const wind = this.wind;
    if (!stormy && wind.state === 'calm') {
      wind.timer = 2;
      return;
    }
    wind.timer -= dt;
    if (wind.timer > 0) return;
    if (wind.state === 'calm') {
      wind.state = 'warn';
      wind.timer = 1.2;
      wind.dir = this.rng() < 0.5 ? -1 : 1;
      this.events.push({ type: 'gustWarn', dir: wind.dir });
    } else if (wind.state === 'warn') {
      wind.state = 'blow';
      wind.timer = 2;
      this.events.push({ type: 'gust', dir: wind.dir });
    } else {
      wind.state = 'calm';
      // Gusts are rarer in the thin air above the storm.
      wind.timer = biomeIndex(this.height) > 3 ? 6 : 4;
    }
  }

  private updateSway(dt: number): void {
    const ramp = clamp((this.height - 4) / 12, 0, 1);
    const s = Math.min(1, this.instability);
    const gust = this.wind.state === 'blow' ? 9 : 0;
    const target = ramp * (3 + 22 * s * s + 16 * this.wobble + gust);
    this.swayAmp += (target - this.swayAmp) * Math.min(1, dt * 3);
    this.swayPhase += (dt * Math.PI * 2) / C.SWAY_PERIOD;
    this.wobble *= Math.exp(-0.16 * dt);
  }

  private updateCamera(dt: number): void {
    // Hold the shot while the fall begins, then ride down with it.
    if (this.phase === 'toppling' && this.timer > 1.7) return;
    const top = this.floors.length * C.FLOOR_H;
    const target = Math.max(0, top - C.CAMERA_LEAD);
    const rate = this.phase === 'toppling' ? 1.5 : 6;
    this.cam += (target - this.cam) * Math.min(1, rate * dt);
  }

  /** Crew experience this run has earned. */
  get xpEarned(): number {
    return this.placed + this.jobsDone * XP_PER_JOB;
  }

  metrics(): Record<string, number> {
    return {
      height_reached: this.placed,
      perfect_streak: this.bestStreak,
      total_perfects: this.perfects,
      blocks_placed: this.placed,
      tb_jobs: this.jobsDone,
      tb_rescues: this.rescues,
    };
  }
}
