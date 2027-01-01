/**
 * The whole game as pure state: no drawing, sound or timers. `step` takes the
 * hop the player asked for and returns what happened.
 */
import {
  CELL,
  FAST_HOP_TIME,
  FROG_HALF,
  GOAL_ROW,
  HOP_TIME,
  PAD_REACH,
  PAD_X,
  ROAD_ROWS,
  ROW_Y,
  START_ROW,
  START_X,
  WIDTH,
  isRiver,
  isRoad,
} from '../content/layout';
import { paceForTour, placeForRound, tourForRound, type Place } from '../content/places';
import { buildPlatforms, buildVehicles, wrap, CROC_HEAD } from './lanes';
import {
  emptyStats,
  type Cove,
  type DeathKind,
  type Direction,
  type Express,
  type Frog,
  type Froglet,
  type Heron,
  type Phase,
  type Platform,
  type PowerKind,
  type PowerUp,
  type RunStats,
  type SimEvent,
  type Surge,
  type Vehicle,
} from './types';

export const TIME_LIMIT = 30;
export const START_LIVES = 3;
export const MAX_LIVES = 5;
export const BUFFER_TIME = 0.16;
export const DEATH_TIME = 1.1;
export const CLEARED_TIME = 5;
export const CLEARED_SKIP_AFTER = 0.9;

const PLATFORM_GRACE = 8;
const DIVE = { warn: 3.6, under: 4.8, period: 6.2 };
const JAWS = { warn: 2.4, open: 3.1, period: 4.2 };
const LILY = { warn: 0.8, under: 1.8, period: 3.6 };
export const GUARD = { rise: 1.1, leave: 4.6 };
export const HERON = { stalk: 1.8, lock: 0.8, strike: 0.3, leave: 0.7 };
const EXPRESS_SPEED = 560;
export const EXPRESS_WARN = 1.5;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class Crossing {
  round = 1;
  lives = START_LIVES;
  score = 0;
  timer = TIME_LIMIT;
  /** The clock waits for the run's first hop. */
  begun = false;
  phase: Phase = 'play';
  phaseT = 0;
  time = 0;
  stats: RunStats = emptyStats();

  place: Place = placeForRound(1);
  frog!: Frog;
  vehicles: Vehicle[] = [];
  platforms: Platform[] = [];
  coves: Cove[] = [];
  powers: PowerUp[] = [];
  froglet: Froglet | null = null;
  express: Express | null = null;
  heron: Heron | null = null;
  surge: Surge | null = null;

  /** Stars and bonus of the round just finished. */
  lastClear = { round: 0, stars: 0, bonus: 0, extraLife: false, perfect: false };
  streak = 0;
  deathsThisRound = 0;
  treatsThisRound = 0;

  private events: SimEvent[] = [];
  private queued: Direction | null = null;
  private queuedAge = 0;
  private closeChain = 0;
  private closeChainLeft = 0;
  private powerIn = 4;
  private frogletIn = 9;
  private lastTick = 0;

  constructor(private readonly rng: () => number) {
    this.startRound(1);
    this.events.length = 0;
  }

  startRound(round: number): void {
    this.round = round;
    this.stats.maxRound = Math.max(this.stats.maxRound, round);
    this.place = placeForRound(round);
    const pace = paceForTour(tourForRound(round));
    this.vehicles = buildVehicles(this.place, pace, this.rng);
    this.platforms = buildPlatforms(this.place, pace, this.rng);
    this.coves = PAD_X.map(() => ({
      filled: false,
      fly: 0,
      nextFly: 2 + this.rng() * 10,
      guard: -1,
    }));
    this.powers = [];
    this.froglet = null;
    this.express = this.place.express
      ? { kind: this.place.express, state: 'wait', t: 6, row: ROAD_ROWS[1], dir: 1, x: 0, w: 140 }
      : null;
    this.heron =
      this.place.heron || tourForRound(round) >= 3
        ? { state: 'wait', t: 5, x: START_X, y: ROW_Y[3] }
        : null;
    this.surge = this.place.surge ? { state: 'calm', t: 7 } : null;
    this.deathsThisRound = 0;
    this.treatsThisRound = 0;
    this.powerIn = 3;
    this.frogletIn = 9;
    this.phase = 'play';
    this.phaseT = 0;
    this.resetFrog();
    this.events.push({ type: 'round', round });
  }

  private resetFrog(): void {
    this.frog = {
      x: START_X,
      row: START_ROW,
      hopping: false,
      t: 0,
      fromX: START_X,
      fromRow: START_ROW,
      toX: START_X,
      toRow: START_ROW,
      facing: 'up',
      shield: 0,
      boost: 0,
      invuln: 0,
      death: null,
      bonk: 9,
      landed: 9,
    };
    this.queued = null;
    this.timer = TIME_LIMIT;
    this.lastTick = 0;
  }

  /** Where the frog is drawn and hit, part way through a hop. */
  position(): { x: number; y: number; row: number } {
    const f = this.frog;
    if (!f.hopping) return { x: f.x, y: ROW_Y[f.row], row: f.row };
    return {
      x: f.fromX + (f.toX - f.fromX) * f.t,
      y: ROW_Y[f.fromRow] + (ROW_Y[f.toRow] - ROW_Y[f.fromRow]) * f.t,
      row: f.t < 0.5 ? f.fromRow : f.toRow,
    };
  }

  coveOpen(i: number): boolean {
    const c = this.coves[i];
    return !c.filled && !(c.guard >= GUARD.rise && c.guard < GUARD.leave);
  }

  /** Forget a hop waiting for the frog to land: its moment has passed. */
  dropQueuedHop(): void {
    this.queued = null;
  }

  skipCleared(): void {
    if (this.phase === 'cleared' && this.phaseT >= CLEARED_SKIP_AFTER) {
      this.phaseT = CLEARED_TIME;
    }
  }

  step(dt: number, hop: Direction | null): SimEvent[] {
    this.time += dt;
    this.begun ||= hop !== null;
    if (this.phase === 'over') return this.drain();

    if (this.phase === 'cleared') {
      this.phaseT += dt;
      if (this.phaseT >= CLEARED_TIME) this.startRound(this.round + 1);
      return this.drain();
    }

    const f = this.frog;
    f.bonk += dt;
    f.landed += dt;
    f.shield = Math.max(0, f.shield - dt);
    f.boost = Math.max(0, f.boost - dt);
    f.invuln = Math.max(0, f.invuln - dt);

    const alive = this.phase === 'play';
    if (alive) this.takeInput(hop, dt);

    // Find what the frog is standing on before anything moves, so it rides.
    const ride = alive && !f.hopping && isRiver(f.row) ? this.support(f.x, f.row) : null;
    this.moveWorld(dt);

    if (this.phase === 'dying') {
      this.phaseT += dt;
      if (this.phaseT >= DEATH_TIME) this.afterDeath();
      return this.drain();
    }

    if (f.hopping) this.advanceHop(dt);
    else if (isRiver(f.row)) this.rideWater(ride, dt);

    if (this.phase === 'play') this.checkHazards();
    if (this.phase === 'play') {
      this.collect();
      if (this.begun) this.tickTimer(dt);
    }
    this.closeChainLeft = Math.max(0, this.closeChainLeft - dt);
    return this.drain();
  }

  private drain(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private takeInput(hop: Direction | null, dt: number): void {
    this.queuedAge += dt;
    if (hop) {
      if (this.frog.hopping) {
        this.queued = hop;
        this.queuedAge = 0;
      } else {
        this.startHop(hop);
      }
    }
  }

  private startHop(dir: Direction): void {
    const f = this.frog;
    f.facing = dir;
    const toRow = f.row + (dir === 'up' ? -1 : dir === 'down' ? 1 : 0);
    let toX = f.x + (dir === 'left' ? -CELL : dir === 'right' ? CELL : 0);
    if (toRow > START_ROW || toX < 16 || toX > WIDTH - 16) return this.bonk();
    if (toRow === GOAL_ROW) {
      const i = PAD_X.findIndex((px, n) => Math.abs(px - toX) <= PAD_REACH && this.coveOpen(n));
      if (i < 0) return this.bonk();
      toX = PAD_X[i];
    }
    if (isRoad(f.row) && toRow !== f.row) this.closeCallsLeaving();
    f.hopping = true;
    f.t = 0;
    f.fromX = f.x;
    f.fromRow = f.row;
    f.toX = toX;
    f.toRow = toRow;
    this.events.push({ type: 'hop', fast: f.boost > 0 });
  }

  private bonk(): void {
    this.frog.bonk = 0;
    this.events.push({ type: 'bonk', x: this.frog.x, y: ROW_Y[this.frog.row] });
  }

  private advanceHop(dt: number): void {
    const f = this.frog;
    // A sideways hop on a raft keeps travelling with the raft.
    if (f.fromRow === f.toRow && isRiver(f.row)) {
      const p = this.support(f.fromX, f.row);
      if (p) {
        const drift = p.speed * this.current() * dt;
        f.fromX += drift;
        f.toX += drift;
      }
    }
    f.t += dt / (f.boost > 0 ? FAST_HOP_TIME : HOP_TIME);
    if (f.t < 1) return;
    f.hopping = false;
    f.t = 0;
    f.row = f.toRow;
    f.x = f.toX;
    f.landed = 0;
    this.land();
    if (this.phase === 'play' && this.queued && this.queuedAge <= BUFFER_TIME) {
      const next = this.queued;
      this.queued = null;
      this.startHop(next);
    }
    this.queued = null;
  }

  private land(): void {
    const f = this.frog;
    const y = ROW_Y[f.row];
    if (f.row === GOAL_ROW) return this.fillCove();
    if (!isRiver(f.row)) {
      this.events.push({ type: 'land', on: 'ground', x: f.x, y });
      return;
    }
    const p = this.support(f.x, f.row);
    if (!p) return this.die('splash');
    if (p.kind === 'lily' && p.clock === 0) p.clock = 0.001;
    this.events.push({ type: 'land', on: p.kind, x: f.x, y });
  }

  support(x: number, row: number): Platform | null {
    for (const p of this.platforms) {
      if (p.row !== row || p.state === 'under' && p.kind !== 'croc') continue;
      if (x >= p.x - PLATFORM_GRACE && x <= p.x + p.w + PLATFORM_GRACE) return p;
    }
    return null;
  }

  private current(): number {
    return this.surge?.state === 'surge' ? 1.9 : 1;
  }

  private rideWater(ride: Platform | null, dt: number): void {
    const f = this.frog;
    if (!ride || (ride.state === 'under' && ride.kind !== 'croc')) return this.die('splash');
    f.x += ride.speed * this.current() * dt;
    if (f.x < 6 || f.x > WIDTH - 6) this.die('splash');
  }

  private moveWorld(dt: number): void {
    const mul = this.current();
    for (const p of this.platforms) {
      p.x += p.speed * mul * dt;
      const moved = wrap(p.x);
      // A raft never wraps under the frog: the frog is off the picture first.
      p.x = moved;
      this.tickPlatform(p, dt);
    }
    for (const v of this.vehicles) {
      v.x = wrap(v.x + v.speed * dt);
      v.quiet = Math.max(0, v.quiet - dt);
    }
    this.tickCoves(dt);
    this.tickExpress(dt);
    this.tickSurge(dt);
    this.tickHeron(dt);
    this.tickTreats(dt);
  }

  private tickPlatform(p: Platform, dt: number): void {
    const before = p.state;
    if (p.kind === 'turtle' && p.dives) {
      p.clock = (p.clock + dt) % DIVE.period;
      p.state = p.clock >= DIVE.under ? 'under' : p.clock >= DIVE.warn ? 'warn' : 'up';
      if (p.state === 'under' && before !== 'under') {
        this.events.push({ type: 'dive', x: p.x + p.w / 2, y: ROW_Y[p.row] });
      }
    } else if (p.kind === 'croc') {
      p.clock = (p.clock + dt) % JAWS.period;
      p.state = p.clock >= JAWS.open ? 'under' : p.clock >= JAWS.warn ? 'warn' : 'up';
      if (p.state === 'under' && before !== 'under') {
        this.events.push({ type: 'jaws', x: p.x + p.w / 2, y: ROW_Y[p.row] });
      }
    } else if (p.kind === 'lily' && p.clock > 0) {
      p.clock += dt;
      p.state = p.clock >= LILY.under ? 'under' : p.clock >= LILY.warn ? 'warn' : 'up';
      if (p.clock >= LILY.period) {
        p.clock = 0;
        p.state = 'up';
      }
    }
  }

  private tickCoves(dt: number): void {
    let flies = 0;
    let guarded = 0;
    for (const c of this.coves) {
      if (c.fly > 0) flies++;
      if (c.guard >= 0) guarded++;
    }
    this.coves.forEach((c, i) => {
      if (c.filled) return;
      if (c.fly > 0) c.fly = Math.max(0, c.fly - dt);
      else if ((c.nextFly -= dt) <= 0) {
        c.nextFly = 9 + this.rng() * 12;
        if (flies === 0 && c.guard < 0) c.fly = 7;
      }
      if (c.guard >= 0) {
        c.guard += dt;
        if (c.guard > GUARD.leave) c.guard = -1;
      } else if (this.place.guards && guarded === 0 && this.rng() < dt * 0.04 * (1 + i * 0.1)) {
        guarded = 1;
        c.guard = 0;
        c.fly = 0;
        this.events.push({ type: 'warn', what: 'guard' });
      }
    });
  }

  private tickExpress(dt: number): void {
    const e = this.express;
    if (!e) return;
    if (e.state === 'wait') {
      if ((e.t -= dt) > 0) return;
      e.state = 'warn';
      e.t = EXPRESS_WARN;
      e.row = ROAD_ROWS[Math.floor(this.rng() * ROAD_ROWS.length)];
      e.dir = this.rng() < 0.5 ? 1 : -1;
      e.x = e.dir > 0 ? -e.w - 20 : WIDTH + 20;
      this.events.push({ type: 'warn', what: 'express' });
    } else if (e.state === 'warn') {
      if ((e.t -= dt) > 0) return;
      e.state = 'run';
      this.events.push({ type: 'express' });
    } else {
      e.x += e.dir * EXPRESS_SPEED * dt;
      if (e.x > WIDTH + 40 || e.x < -e.w - 40) {
        e.state = 'wait';
        e.t = 7 + this.rng() * 6;
      }
    }
  }

  private tickSurge(dt: number): void {
    const s = this.surge;
    if (!s || (s.t -= dt) > 0) return;
    if (s.state === 'calm') {
      s.state = 'warn';
      s.t = 1.3;
      this.events.push({ type: 'warn', what: 'surge' });
    } else if (s.state === 'warn') {
      s.state = 'surge';
      s.t = 2.8;
    } else {
      s.state = 'calm';
      s.t = 8 + this.rng() * 4;
    }
  }

  private tickHeron(dt: number): void {
    const h = this.heron;
    if (!h) return;
    const at = this.position();
    if (h.state === 'wait') {
      // It never hunts the start bank.
      if (this.phase !== 'play' || at.row >= START_ROW) return;
      if ((h.t -= dt) > 0) return;
      h.state = 'stalk';
      h.t = HERON.stalk;
      h.x = clamp(at.x + (this.rng() < 0.5 ? -200 : 200), 30, WIDTH - 30);
      h.y = at.y;
      this.events.push({ type: 'warn', what: 'heron' });
      return;
    }
    h.t -= dt;
    if (h.state === 'stalk') {
      const k = 1 - Math.exp(-3.4 * dt);
      h.x += (at.x - h.x) * k;
      h.y += (at.y - h.y) * k;
      if (h.t <= 0) {
        h.state = 'lock';
        h.t = HERON.lock;
      }
    } else if (h.state === 'lock') {
      if (h.t <= 0) {
        h.state = 'strike';
        h.t = HERON.strike;
        const hit =
          this.phase === 'play' && Math.abs(at.x - h.x) < 27 && Math.abs(at.y - h.y) < 25;
        this.events.push({ type: 'heronStrike', x: h.x, y: h.y, hit });
        if (hit) this.hurt('eaten');
        else if (this.phase === 'play') this.stats.heronDodges++;
      }
    } else if (h.state === 'strike') {
      if (h.t <= 0) {
        h.state = 'leave';
        h.t = HERON.leave;
      }
    } else if (h.t <= 0) {
      h.state = 'wait';
      h.t = 5 + this.rng() * 4;
    }
  }

  private tickTreats(dt: number): void {
    for (const p of this.powers) p.life -= dt;
    this.powers = this.powers.filter(p => p.life > 0);
    if ((this.powerIn -= dt) <= 0) {
      this.powerIn = 5 + this.rng() * 4;
      if (this.powers.length < 2) this.spawnPower();
    }
    if (this.froglet) {
      this.froglet.life -= dt;
      if (this.froglet.life <= 0) this.froglet = null;
    } else if ((this.frogletIn -= dt) <= 0) {
      this.frogletIn = 14 + this.rng() * 10;
      const logs = this.platforms.filter(p => p.kind === 'log');
      if (logs.length) {
        const log = logs[Math.floor(this.rng() * logs.length)];
        this.froglet = { platform: log.id, offset: 30 + this.rng() * (log.w - 60), life: 16 };
      }
    }
  }

  private spawnPower(): void {
    const roll = this.rng();
    const kind: PowerKind =
      roll < 0.55 ? 'coin' : roll < 0.75 ? 'time' : roll < 0.9 ? 'shield' : 'speed';
    const onWater = this.rng() < 0.45;
    if (onWater) {
      const hosts = this.platforms.filter(p => p.kind === 'log');
      if (!hosts.length) return;
      const host = hosts[Math.floor(this.rng() * hosts.length)];
      const offset = 24 + this.rng() * (host.w - 48);
      this.powers.push({
        kind,
        row: host.row,
        x: host.x + offset,
        platform: host.id,
        offset,
        life: 11,
      });
    } else {
      const row = ROAD_ROWS[Math.floor(this.rng() * ROAD_ROWS.length)];
      const x = 60 + this.rng() * (WIDTH - 120);
      this.powers.push({ kind, row, x, platform: null, offset: 0, life: 10 });
    }
  }

  private checkHazards(): void {
    const f = this.frog;
    const at = this.position();
    if (isRoad(at.row) && f.invuln <= 0) {
      for (const v of this.vehicles) {
        if (v.row !== at.row) continue;
        if (this.overlaps(at.x, v.x + 4, v.w - 8)) return this.hurt('splat');
      }
      const e = this.express;
      if (e?.state === 'run' && e.row === at.row && this.overlaps(at.x, e.x + 4, e.w - 8)) {
        return this.hurt('splat');
      }
      if (!f.hopping) this.closeCallsPassing();
    }
    if (!f.hopping && isRiver(f.row) && f.invuln <= 0) {
      const p = this.support(f.x, f.row);
      if (p?.kind === 'croc' && p.state === 'under') {
        const head = p.speed > 0 ? f.x >= p.x + p.w - CROC_HEAD : f.x <= p.x + CROC_HEAD;
        if (head) this.hurt('eaten');
      }
    }
  }

  private overlaps(frogX: number, left: number, width: number): boolean {
    return frogX + FROG_HALF > left && frogX - FROG_HALF < left + width;
  }

  private closeCallsPassing(): void {
    const f = this.frog;
    for (const v of this.vehicles) {
      if (v.row !== f.row || v.quiet > 0) continue;
      const gap = v.speed > 0 ? v.x - (f.x + FROG_HALF) : f.x - FROG_HALF - (v.x + v.w);
      if (gap >= -4 && gap <= 16) this.closeCall(v);
    }
  }

  private closeCallsLeaving(): void {
    const f = this.frog;
    for (const v of this.vehicles) {
      if (v.row !== f.row || v.quiet > 0) continue;
      const gap = v.speed > 0 ? f.x - FROG_HALF - (v.x + v.w) : v.x - (f.x + FROG_HALF);
      if (gap >= -4 && gap <= 20) this.closeCall(v);
    }
  }

  private closeCall(v: Vehicle): void {
    v.quiet = 2;
    this.closeChain = this.closeChainLeft > 0 ? this.closeChain + 1 : 1;
    this.closeChainLeft = 3;
    const points = 10 * Math.min(5, this.closeChain);
    this.score += points;
    this.stats.closeCallCount++;
    this.events.push({
      type: 'close',
      x: this.frog.x,
      y: ROW_Y[this.frog.row],
      points,
      chain: this.closeChain,
    });
  }

  /** A blow the shield can absorb. Water cannot be shielded against. */
  private hurt(kind: DeathKind): void {
    const f = this.frog;
    if (f.invuln > 0) return;
    if (f.shield > 0) {
      f.shield = 0;
      f.invuln = 1.3;
      const at = this.position();
      this.events.push({ type: 'shieldBreak', x: at.x, y: at.y });
      return;
    }
    this.die(kind);
  }

  private die(kind: DeathKind): void {
    const at = this.position();
    const f = this.frog;
    f.x = at.x;
    f.row = at.row;
    f.hopping = false;
    f.death = kind;
    this.queued = null;
    this.phase = 'dying';
    this.phaseT = 0;
    this.lives--;
    this.deathsThisRound++;
    this.streak = 0;
    this.closeChainLeft = 0;
    this.events.push({ type: 'death', kind, x: at.x, y: at.y });
  }

  private afterDeath(): void {
    if (this.lives <= 0) {
      this.phase = 'over';
      this.events.push({ type: 'over' });
      return;
    }
    this.phase = 'play';
    this.resetFrog();
    this.events.push({ type: 'respawn' });
  }

  private collect(): void {
    const at = this.position();
    for (const p of this.powers) {
      if (p.platform !== null) {
        const host = this.platforms[p.platform];
        p.x = host.x + p.offset;
      }
      if (p.row !== at.row || Math.abs(p.x - at.x) > 27 || p.life <= 0) continue;
      p.life = 0;
      this.take(p);
    }
    this.powers = this.powers.filter(p => p.life > 0);
    const l = this.froglet;
    if (l && !this.frog.hopping) {
      const host = this.platforms[l.platform];
      const x = host.x + l.offset;
      if (host.row === at.row && Math.abs(x - at.x) <= 28) {
        this.froglet = null;
        this.score += 500;
        this.stats.froglingsRescued++;
        this.treatsThisRound++;
        this.events.push({ type: 'froglet', x, y: at.y, points: 500 });
      }
    }
  }

  private take(p: PowerUp): void {
    const points = p.kind === 'coin' ? 25 : 50;
    this.score += points;
    if (p.kind === 'coin') this.stats.coinsCollected++;
    else this.stats.powerupsUsed++;
    if (p.kind === 'time') this.timer = Math.min(TIME_LIMIT, this.timer + 10);
    if (p.kind === 'shield') this.frog.shield = 8;
    if (p.kind === 'speed') this.frog.boost = 6;
    this.events.push({ type: 'power', kind: p.kind, x: p.x, y: ROW_Y[p.row], points });
  }

  private tickTimer(dt: number): void {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0;
      return this.die('time');
    }
    const left = Math.ceil(this.timer);
    if (left <= 7 && left !== this.lastTick) {
      this.lastTick = left;
      this.events.push({ type: 'lowTime', left });
    }
  }

  private fillCove(): void {
    const i = PAD_X.findIndex(px => Math.abs(px - this.frog.x) < 1);
    const cove = this.coves[i];
    const fly = cove.fly > 0;
    cove.filled = true;
    cove.fly = 0;
    cove.guard = -1;
    this.streak++;
    this.stats.frogsRescued++;
    this.stats.hopStreak = Math.max(this.stats.hopStreak, this.streak);
    if (fly) {
      this.stats.fliesCaught++;
      this.treatsThisRound++;
    }
    const base = 100 + this.round * 20 + Math.floor(this.timer * 10) + (fly ? 200 : 0);
    const points = Math.floor(base * (1 + Math.min(4, this.streak - 1) * 0.25));
    this.score += points;
    this.events.push({
      type: 'pad',
      x: PAD_X[i],
      y: ROW_Y[GOAL_ROW],
      points,
      fly,
      streak: this.streak,
    });
    if (this.coves.every(c => c.filled)) this.clearRound();
    else this.resetFrog();
  }

  private clearRound(): void {
    const perfect = this.deathsThisRound === 0;
    const stars = 1 + (perfect ? 1 : 0) + (this.treatsThisRound >= 2 ? 1 : 0);
    const bonus = 1000 + (perfect ? 500 : 0) + stars * 100;
    const extraLife = this.lives < MAX_LIVES;
    if (extraLife) this.lives++;
    if (perfect) this.stats.perfectRounds++;
    this.stats.roundsCompleted++;
    this.stats.starsEarned += stars;
    this.score += bonus;
    this.lastClear = { round: this.round, stars, bonus, extraLife, perfect };
    this.phase = 'cleared';
    this.phaseT = 0;
    this.events.push({ type: 'cleared', round: this.round, stars, bonus, extraLife });
  }
}
