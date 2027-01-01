// One run through the tanks: shots, pops, the ceiling and the score. No canvas
// and no services; the game reads the state and drains `events`.

import { createRng } from '@/games/shared/fx/juice';
import { levelAt, fillLevel, LEVELS, type Level } from '../content/levels';
import { pointAt, trace, type Trace } from './aim';
import {
  Board,
  isColor,
  type Color,
  type Kind,
  type Placed,
  type Shot,
  type Special,
} from './board';
import { cellX, cellY, lastSafeRow, type Cell } from './geometry';

export const SHOT_SPEED = 1150;
export const COMBO_TIME = 3;
export const IDLE_LIMIT = 15;
export const CHARGE_NEEDED = 16;
export const FROZEN_SHOTS = 5;
export const MIN_SHOTS_FOR_ACCURACY = 10;
const LOAD_TIME = 0.14;
const CLEAR_TIME = 2.6;
const OVER_TIME = 1.8;
const BUFFER_TIME = 0.15;

export const FEVER_STEPS = [0, 10, 25, 45, 70, 100] as const;
export const FEVER_MULTIPLIERS = [1, 1.25, 1.5, 2, 2.5, 3] as const;
export const FEVER_NAMES = [
  '',
  'WARM',
  'HOT',
  'BLAZING',
  'INFERNO',
  'FEVER',
] as const;

export const comboMultiplier = (combo: number): number =>
  combo <= 1
    ? 1
    : combo <= 3
      ? 1.5
      : combo <= 5
        ? 2
        : combo <= 8
          ? 2.5
          : combo <= 12
            ? 3
            : 3.5;

export const feverLevel = (meter: number): number => {
  let level = 0;
  while (level + 1 < FEVER_STEPS.length && meter >= FEVER_STEPS[level + 1]) {
    level++;
  }
  return level;
};

/** Shots that still earn three and two stars. */
export const parFor = (colored: number): [number, number] => {
  const three = Math.ceil(colored / 4) + 4;
  return [three, three + 8];
};

export type Phase = 'aim' | 'flight' | 'load' | 'cleared' | 'over';

export interface Popping {
  x: number;
  y: number;
  kind: Kind;
  delay: number;
}

export interface Falling {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: Kind;
  delay: number;
}

export type RunEvent =
  | { type: 'level'; index: number; name: string }
  | { type: 'fire'; shot: Shot }
  | { type: 'bounce'; x: number; y: number }
  | { type: 'stick'; x: number; y: number }
  /** A miss took half the combo. */
  | { type: 'slip'; combo: number; was: number }
  | { type: 'pop'; x: number; y: number; kind: Kind; order: number }
  | {
      type: 'score';
      x: number;
      y: number;
      points: number;
      popped: number;
      dropped: number;
      combo: number;
    }
  | { type: 'splash'; x: number; kind: Kind; order: number }
  | { type: 'special'; special: Special; x: number; y: number }
  | { type: 'ready'; special: Special }
  | { type: 'fever'; level: number }
  | { type: 'warn' }
  | { type: 'idle' }
  | { type: 'ceiling' }
  | { type: 'swap' }
  | { type: 'clear'; stars: number; bonus: number; shots: number }
  | { type: 'over' };

export interface Stats {
  popped: number;
  dropped: number;
  specials: number;
  shots: number;
  hits: number;
  maxCombo: number;
  maxChain: number;
  maxFever: number;
  clears: number;
}

export interface Flight {
  shot: Shot;
  path: Trace;
  travelled: number;
  bounces: number;
}

const SPECIALS: ReadonlyArray<[Special, number]> = [
  ['bomb', 0.25],
  ['rainbow', 0.2],
  ['lightning', 0.2],
  ['freeze', 0.2],
  ['star', 0.15],
];

export class BubbleRun {
  readonly board = new Board();
  private readonly rng: () => number;

  phase: Phase = 'aim';
  levelIndex = 0;
  level: Level = LEVELS[0];
  /** Rows the ceiling has come down. */
  drop = 0;
  /** Misses counted towards the next ceiling drop. */
  pressure = 0;
  frozen = 0;
  current: Shot = 'red';
  next: Shot = 'blue';
  flight: Flight | null = null;
  popping: Popping[] = [];
  falling: Falling[] = [];
  events: RunEvent[] = [];

  score = 0;
  combo = 0;
  comboLeft = 0;
  chain = 0;
  meter = 0;
  charge = 0;
  levelShots = 0;
  par: [number, number] = [8, 16];
  startColored = 0;
  stars = 0;
  stats: Stats = {
    popped: 0,
    dropped: 0,
    specials: 0,
    shots: 0,
    hits: 0,
    maxCombo: 0,
    maxChain: 0,
    maxFever: 0,
    clears: 0,
  };

  private idle = 0;
  private decay = 0;
  private timer = 0;
  private buffered: number | null = null;
  private bufferLeft = 0;

  constructor(
    private readonly seed: number,
    startLevel = 0
  ) {
    this.rng = createRng(seed);
    this.startLevel(startLevel);
  }

  startLevel(index: number): void {
    this.levelIndex = index;
    this.level = levelAt(index, this.seed);
    fillLevel(this.board, this.level);
    this.drop = 0;
    this.pressure = 0;
    this.frozen = 0;
    this.levelShots = 0;
    this.stars = 0;
    this.idle = 0;
    this.flight = null;
    this.popping = [];
    this.startColored = this.board.colored;
    this.par = this.level.par ? [...this.level.par] : parFor(this.startColored);
    this.current = this.randomColor();
    // A special still in the dish carries over to the next tank.
    this.next = isColor(this.next) ? this.randomColor() : this.next;
    this.phase = 'aim';
    this.events.push({ type: 'level', index, name: this.level.name });
  }

  /** How close the ceiling is to coming down, 0..1. */
  get tension(): number {
    const lowest = this.board.lowestRow;
    const room = lastSafeRow(this.drop) - lowest;
    return Math.max(0, Math.min(1, 1 - room / 4));
  }

  get feverLevel(): number {
    return feverLevel(this.meter);
  }

  /** Seconds of waiting left before the press creeps on its own. */
  get idleLeft(): number {
    return Math.max(0, IDLE_LIMIT - this.idle);
  }

  fire(angle: number): boolean {
    if (this.phase !== 'aim') {
      if (this.phase === 'flight' || this.phase === 'load') {
        this.buffered = angle;
        this.bufferLeft = BUFFER_TIME;
      }
      return false;
    }
    const path = trace(this.board, angle, this.drop);
    this.flight = { shot: this.current, path, travelled: 0, bounces: 0 };
    this.phase = 'flight';
    this.idle = 0;
    this.buffered = null;
    this.events.push({ type: 'fire', shot: this.current });
    return true;
  }

  /** Forget a shot asked for while the last one was still in the air. */
  dropBuffered(): void {
    this.buffered = null;
  }

  swap(): boolean {
    if (this.phase !== 'aim' && this.phase !== 'load') return false;
    if (this.current === this.next) return false;
    [this.current, this.next] = [this.next, this.current];
    this.events.push({ type: 'swap' });
    return true;
  }

  update(dt: number): void {
    this.updatePopping(dt);
    this.updateFalling(dt);
    this.bufferLeft -= dt;

    if (this.phase === 'aim') this.updateAim(dt);
    else if (this.phase === 'flight') this.updateFlight(dt);
    else if (this.phase === 'load') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.phase = 'aim';
        if (this.buffered !== null && this.bufferLeft > 0) {
          this.fire(this.buffered);
        }
      }
    } else if (this.phase === 'cleared') {
      this.timer -= dt;
      if (this.timer <= 0) this.startLevel(this.levelIndex + 1);
    }
  }

  /** True once a lost run has finished falling apart. */
  get finished(): boolean {
    return this.phase === 'over' && this.timer <= 0;
  }

  tickOver(dt: number): void {
    this.timer -= dt;
    this.updatePopping(dt);
    this.updateFalling(dt);
  }

  private updateAim(dt: number): void {
    // Timers only run while the player is the one holding things up.
    if (this.comboLeft > 0) {
      this.comboLeft -= dt;
      if (this.comboLeft <= 0) this.combo = 0;
    }
    this.decay += dt;
    if (this.decay >= 5) {
      this.decay = 0;
      this.meter = Math.max(0, this.meter - 5);
    }
    this.idle += dt;
    if (this.idle >= IDLE_LIMIT) {
      this.idle = 0;
      if (!this.frozen) {
        this.events.push({ type: 'idle' });
        this.press();
        this.checkLoss();
      }
    }
  }

  private updateFlight(dt: number): void {
    const flight = this.flight;
    if (!flight) return;
    flight.travelled += SHOT_SPEED * dt;
    // Wall bounces are the inner points of the path.
    let walked = 0;
    for (let i = 1; i < flight.path.path.length - 1; i++) {
      const a = flight.path.path[i - 1];
      const b = flight.path.path[i];
      walked += Math.hypot(b.x - a.x, b.y - a.y);
      if (walked <= flight.travelled && i > flight.bounces) {
        flight.bounces = i;
        this.events.push({ type: 'bounce', x: b.x, y: b.y });
      }
    }
    if (flight.travelled >= flight.path.length) this.resolve(flight);
  }

  /** Where the flying bubble is now. */
  get flightPoint(): { x: number; y: number } | null {
    return this.flight
      ? pointAt(this.flight.path.path, this.flight.travelled)
      : null;
  }

  private resolve(flight: Flight): void {
    const { shot, path } = flight;
    const { cell } = path;
    this.flight = null;
    this.stats.shots++;
    this.levelShots++;
    const at = this.point(cell);
    const special = isColor(shot) ? null : shot;
    const outcome = this.board.land(shot, cell, path.struck);
    if (special) {
      this.stats.specials++;
      this.events.push({ type: 'special', special, ...at });
    }

    const popped = outcome.popped.length - (special ? 1 : 0);
    const dropped = outcome.dropped.length;
    if (outcome.popped.length) {
      this.stats.hits++;
      this.scoreShot(at, outcome.popped, outcome.dropped, popped, dropped);
    } else {
      this.chain = 0;
      this.events.push({ type: 'stick', ...at });
      this.slip();
    }

    if (special === 'freeze') {
      this.frozen = FROZEN_SHOTS;
      this.pressure = 0;
    } else if (!outcome.popped.length) {
      if (this.frozen > 0) this.frozen--;
      else this.press();
    } else if (this.frozen > 0) this.frozen--;

    const { creep } = this.level;
    if (creep && !this.frozen && this.levelShots % creep === 0) {
      this.drop++;
      this.events.push({ type: 'ceiling' });
    }

    if (this.board.colored === 0) this.clearLevel();
    else if (!this.checkLoss()) this.loadNext();
  }

  /** A miss costs half the combo, never all of a long one. */
  private slip(): void {
    const was = this.combo;
    if (!was) return;
    this.combo = Math.floor(was / 2);
    if (!this.combo) this.comboLeft = 0;
    this.events.push({ type: 'slip', combo: this.combo, was });
  }

  private scoreShot(
    at: { x: number; y: number },
    popped: Array<Placed & { dist: number }>,
    dropped: Placed[],
    poppedCount: number,
    droppedCount: number
  ): void {
    this.combo++;
    this.comboLeft = COMBO_TIME;
    this.chain++;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    this.stats.maxChain = Math.max(this.stats.maxChain, this.chain);

    const before = this.feverLevel;
    this.meter = Math.min(130, this.meter + poppedCount + droppedCount);
    this.decay = 0;
    const level = this.feverLevel;
    if (level > before) this.events.push({ type: 'fever', level });
    this.stats.maxFever = Math.max(this.stats.maxFever, level);

    const fever = FEVER_MULTIPLIERS[level];
    const points = Math.floor(
      poppedCount * 100 * comboMultiplier(this.combo) * fever +
        droppedCount * (50 + 5 * Math.min(droppedCount, 20)) * fever
    );
    this.score += points;
    this.stats.popped += poppedCount + droppedCount;
    this.stats.dropped += droppedCount;

    let order = 0;
    for (const b of popped) {
      this.popping.push({
        ...this.point(b),
        kind: b.kind,
        delay: b.dist * 0.045 + order * 0.006,
      });
      order++;
    }
    const after = popped.length * 0.012 + 0.08;
    dropped.forEach((b, i) => this.release(b, after + i * 0.018));
    this.events.push({
      type: 'score',
      ...at,
      points,
      popped: poppedCount,
      dropped: droppedCount,
      combo: this.combo,
    });

    const hadSpecial = !isColor(this.next) || !isColor(this.current);
    this.charge += poppedCount + droppedCount;
    if (this.charge >= CHARGE_NEEDED && !hadSpecial) {
      this.charge = 0;
      const special = this.randomSpecial();
      this.next = special;
      this.events.push({ type: 'ready', special });
    } else this.charge = Math.min(this.charge, CHARGE_NEEDED);
  }

  private release(b: Placed, delay: number): void {
    const { x, y } = this.point(b);
    this.falling.push({
      x,
      y,
      vx: (this.rng() - 0.5) * 120,
      vy: -90 - this.rng() * 90,
      kind: b.kind,
      delay,
    });
  }

  private point(cell: Cell): { x: number; y: number } {
    return { x: cellX(cell.r, cell.c), y: cellY(cell.r, this.drop) };
  }

  private press(): void {
    this.pressure++;
    if (this.pressure >= this.level.patience) {
      this.pressure = 0;
      this.drop++;
      this.events.push({ type: 'ceiling' });
    } else if (this.pressure === this.level.patience - 1) {
      this.events.push({ type: 'warn' });
    }
  }

  private checkLoss(): boolean {
    if (this.board.lowestRow <= lastSafeRow(this.drop)) return false;
    this.phase = 'over';
    this.timer = OVER_TIME;
    this.flight = null;
    this.events.push({ type: 'over' });
    return true;
  }

  private loadNext(): void {
    this.current = this.stillUseful(this.next);
    this.next = this.randomColor();
    this.phase = 'load';
    this.timer = LOAD_TIME;
  }

  /** A colour that has left the tank is traded for one that has not. */
  private stillUseful(shot: Shot): Shot {
    if (!isColor(shot)) return shot;
    return this.board.colors().includes(shot) ? shot : this.randomColor();
  }

  private randomColor(): Color {
    const colors = this.board.colors();
    if (!colors.length) return 'red';
    return colors[Math.floor(this.rng() * colors.length)];
  }

  private randomSpecial(): Special {
    let roll = this.rng();
    for (const [special, weight] of SPECIALS) {
      roll -= weight;
      if (roll <= 0) return special;
    }
    return 'bomb';
  }

  private clearLevel(): void {
    // Whatever stone is left goes down with the celebration.
    this.board.all().forEach((b, i) => this.release(b, i * 0.02));
    this.board.clear();
    this.stats.clears++;
    this.stars =
      this.levelShots <= this.par[0]
        ? 3
        : this.levelShots <= this.par[1]
          ? 2
          : 1;
    const bonus =
      1000 + 200 * Math.min(this.levelIndex + 1, 20) + this.stars * 500;
    this.score += bonus;
    this.phase = 'cleared';
    this.timer = CLEAR_TIME;
    this.events.push({
      type: 'clear',
      stars: this.stars,
      bonus,
      shots: this.levelShots,
    });
  }

  private updatePopping(dt: number): void {
    let order = 0;
    for (const p of this.popping) {
      p.delay -= dt;
      if (p.delay <= 0) {
        this.events.push({
          type: 'pop',
          x: p.x,
          y: p.y,
          kind: p.kind,
          order: order++,
        });
      }
    }
    if (order) this.popping = this.popping.filter(p => p.delay > 0);
  }

  private updateFalling(dt: number): void {
    let gone = 0;
    for (const f of this.falling) {
      if (f.delay > 0) {
        f.delay -= dt;
        continue;
      }
      f.vy += 1300 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.y >= 584) {
        this.events.push({
          type: 'splash',
          x: f.x,
          kind: f.kind,
          order: gone++,
        });
      }
    }
    if (gone) this.falling = this.falling.filter(f => f.y < 584);
  }

  metrics(): Record<string, number> {
    const s = this.stats;
    return {
      bubbles_popped: s.popped,
      cascade_pops: s.dropped,
      powerups_used: s.specials,
      shots_total: s.shots,
      shots_hit: s.hits,
      // A single lucky shot is not an 80% game.
      accuracy:
        s.shots >= MIN_SHOTS_FOR_ACCURACY
          ? Math.round((s.hits / s.shots) * 100)
          : 0,
      max_combo: s.maxCombo,
      max_chain: s.maxChain,
      max_fever: s.maxFever,
      perfect_clears: s.clears,
    };
  }
}
