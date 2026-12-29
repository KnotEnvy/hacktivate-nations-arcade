// The whole run as data. No drawing, no sound, no clocks of its own: the
// caller steps it and reads `events`.
import {
  GUN,
  MONOLITH,
  POWERS,
  SHIP,
  TIMERS,
  VIEW,
  type PowerKind,
} from '../data/constants';
import {
  noUpgrades,
  UPGRADES,
  type UpgradeId,
  type UpgradeLevels,
} from '../data/upgrades';
import { loopOf, waveDef } from '../data/waves';
import { resolveCollisions } from './collisions';
import {
  createMothership,
  damageMothership,
  spawnMines,
  updateMines,
  updateMothership,
  updateWell,
} from './hazards';
import { damageRock, makeRock, spawnField, spawnMeteor } from './rocks';
import { damageSaucer, spawnSaucer, updateSaucers } from './saucers';
import { clearance, freshShip, updateShip } from './ship';
import { drift, near } from './space';
import type {
  Cause,
  Controls,
  Drop,
  FoeShot,
  GameEvent,
  Mine,
  Mothership,
  Phase,
  Rock,
  Saucer,
  Ship,
  Shot,
  Well,
} from './types';

const CLEAR_BEAT = 1.6;
const DYING_SECONDS = 2.4;
const RESPAWN_SECONDS = 1.5;
const RESPAWN_PATIENCE = 3;

const noTotals = () => ({
  kills: 0,
  rocks: 0,
  saucers: 0,
  hunters: 0,
  monoliths: 0,
  motherships: 0,
  wavesCleared: 0,
  flawless: 0,
  upgrades: 0,
  playTime: 0,
});

export class World {
  readonly events: GameEvent[] = [];
  readonly shots: Shot[] = [];
  readonly foeShots: FoeShot[] = [];
  readonly rocks: Rock[] = [];
  readonly saucers: Saucer[] = [];
  readonly mines: Mine[] = [];
  readonly drops: Drop[] = [];
  mothership: Mothership | null = null;
  well: Well | null = null;
  ship: Ship = freshShip();
  upgrades: UpgradeLevels = noUpgrades();
  offers: UpgradeId[] = [];
  phase: Phase = 'wave';
  phaseClock = 0;
  wave = 1;
  waveClock = 0;
  score = 0;
  pickups = 0;
  lives = SHIP.lives;
  combo = 0;
  comboClock = 0;
  maxCombo = 0;
  totals = noTotals();
  cause: Cause | null = null;
  private lostThisWave = false;
  private respawnClock = 0;
  private visitClock = 0;
  private meteorsLeft = 0;
  private meteorClock = 0;
  private patrol: Array<{ at: number; kind: 'drifter' | 'hunter' | 'thief' }> =
    [];
  private nextExtra = SHIP.extraLifeEvery;
  private extras = 0;
  private ids = 0;

  constructor(readonly rng: () => number) {}

  nextId(): number {
    return ++this.ids;
  }

  emit(event: GameEvent): void {
    this.events.push(event);
  }

  reset(): void {
    this.clearField();
    this.events.length = 0;
    this.ship = freshShip();
    this.upgrades = noUpgrades();
    this.offers = [];
    this.score = 0;
    this.pickups = 0;
    this.lives = SHIP.lives;
    this.combo = 0;
    this.comboClock = 0;
    this.maxCombo = 0;
    this.totals = noTotals();
    this.cause = null;
    this.respawnClock = 0;
    this.nextExtra = SHIP.extraLifeEvery;
    this.extras = 0;
    this.startWave(1);
  }

  private clearField(): void {
    this.shots.length = 0;
    this.foeShots.length = 0;
    this.rocks.length = 0;
    this.saucers.length = 0;
    this.mines.length = 0;
    this.drops.length = 0;
    this.mothership = null;
    this.well = null;
    this.patrol = [];
    this.meteorsLeft = 0;
  }

  startWave(wave: number): void {
    this.clearField();
    this.wave = wave;
    this.phase = 'wave';
    this.waveClock = 0;
    this.lostThisWave = false;
    this.visitClock = 14;
    const p = this.ship;
    p.vx = 0;
    p.vy = 0;
    p.invulnerable = Math.max(p.invulnerable, 2);
    const loop = loopOf(wave);
    const { kind } = waveDef(wave);
    switch (kind) {
      case 'field':
        spawnField(
          this,
          Math.min(3 + (wave > 1 ? 1 : 0) + loop * 2, 14),
          'large'
        );
        break;
      case 'shower':
        this.meteorsLeft = 26 + loop * 10;
        this.meteorClock = 1.8;
        break;
      case 'patrol':
        spawnField(this, 2 + loop, 'large');
        this.patrol = [
          { at: 1.5, kind: 'drifter' },
          { at: 6, kind: 'drifter' },
          { at: 11, kind: 'hunter' },
          // one more hunter joins for every lap flown
          ...Array.from({ length: Math.min(loop, 4) }, (_, i) => ({
            at: 13 + i * 2.5,
            kind: 'hunter' as const,
          })),
        ];
        break;
      case 'monolith':
        makeRock(
          this,
          'large',
          p.x < VIEW.w / 2 ? VIEW.w - MONOLITH.r : MONOLITH.r,
          MONOLITH.r + 20,
          'monolith'
        );
        break;
      case 'crystal':
        spawnField(this, 4 + loop, 'large', 'crystal');
        break;
      case 'mines':
        p.x = VIEW.w / 2;
        p.y = VIEW.h / 2;
        spawnMines(this, 9 + loop * 3);
        spawnField(this, 2, 'large');
        break;
      case 'well':
        this.well = { x: VIEW.w / 2, y: VIEW.h / 2, t: 0 };
        p.x = VIEW.w / 2;
        p.y = VIEW.h - 80;
        p.angle = 0;
        spawnField(this, 4 + loop, 'medium');
        break;
      case 'swarm':
        spawnField(this, 12 + loop * 3, 'small');
        break;
      case 'mothership':
        p.x = VIEW.w / 2;
        p.y = VIEW.h - 70;
        p.angle = -Math.PI / 2;
        this.mothership = createMothership(this);
        break;
    }
    this.emit({ type: 'wave', wave, kind });
  }

  addScore(points: number): void {
    if (this.phase === 'over' || this.phase === 'dying') return;
    this.score += points;
    while (this.score >= this.nextExtra) {
      this.extras++;
      this.nextExtra += SHIP.extraLifeEvery + this.extras * SHIP.extraLifeStep;
      this.addLife();
    }
  }

  addLife(): void {
    if (this.lives >= SHIP.maxLives) return;
    this.lives++;
    this.emit({ type: 'extraShip' });
  }

  /** A kill: the chain grows and the score is multiplied by it. */
  kill(x: number, y: number, points: number, pickups: number): void {
    this.combo++;
    this.comboClock = TIMERS.combo;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.totals.kills++;
    this.pickups += pickups;
    const total = Math.floor(points * Math.min(1 + this.combo * 0.1, 3));
    this.addScore(total);
    // small rocks speak for themselves; only the big scores are called out
    if (total >= 250) {
      this.emit({ type: 'popup', x, y, text: `${total}`, tone: 'score' });
    }
    if (this.upgrades.chain) this.arc(x, y);
  }

  private arcing = false;

  private arc(x: number, y: number): void {
    if (this.arcing) return;
    const reach = 90 + this.upgrades.chain * 40;
    const target = this.rocks.find(r => near(r.x, r.y, x, y, reach + r.r));
    if (!target) return;
    this.arcing = true;
    this.emit({ type: 'chain', x, y, to: { x: target.x, y: target.y } });
    damageRock(this, target, 1);
    this.arcing = false;
  }

  maybeDrop(x: number, y: number, chance: number): void {
    if (this.rng() >= chance) return;
    let roll = this.rng();
    const kinds = Object.keys(POWERS) as PowerKind[];
    const kind = kinds.find(k => (roll -= POWERS[k].weight) <= 0) ?? 'rapid';
    this.drop(x, y, kind);
  }

  drop(x: number, y: number, kind: PowerKind): void {
    if (this.drops.length >= 4) return;
    const a = this.rng() * Math.PI * 2;
    this.drops.push({
      id: this.nextId(),
      kind,
      x,
      y,
      vx: Math.cos(a) * 22,
      vy: Math.sin(a) * 22,
      life: TIMERS.drop,
      t: 0,
    });
    this.emit({ type: 'drop', x, y });
  }

  collect(drop: Drop): void {
    const p = this.ship;
    this.pickups++;
    this.emit({ type: 'collect', x: drop.x, y: drop.y, kind: drop.kind });
    switch (drop.kind) {
      case 'rapid':
        p.rapid = TIMERS.rapid;
        break;
      case 'spread':
        p.spread = TIMERS.spread;
        break;
      case 'shield':
        p.shield = TIMERS.shield;
        break;
      case 'life':
        this.addLife();
        break;
      case 'bomb':
        this.nova();
        break;
    }
  }

  private nova(): void {
    this.emit({ type: 'bomb', x: this.ship.x, y: this.ship.y });
    this.foeShots.length = 0;
    for (const rock of [...this.rocks]) {
      if (rock.kind === 'monolith') damageRock(this, rock, 10);
      else damageRock(this, rock, rock.hp, false);
    }
    for (const s of [...this.saucers]) damageSaucer(this, s, s.hp);
    this.mines.length = 0;
    const m = this.mothership;
    if (!m) return;
    if (m.nodes.length) {
      for (const node of [...m.nodes]) damageMothership(this, 3, node);
    } else damageMothership(this, 10, null);
  }

  /** Something struck the ship. Gravity cannot be deflected. */
  hit(cause: Cause, final = false): void {
    const p = this.ship;
    if (!p.alive || this.phase === 'dying' || this.phase === 'over') return;
    if (!final) {
      if (p.invulnerable > 0 || p.shield > 0) return;
      if (this.upgrades.deflector && p.deflectorClock <= 0) {
        p.deflectorClock = this.upgrades.deflector > 1 ? 14 : 24;
        p.invulnerable = 1.2;
        this.emit({ type: 'deflect', x: p.x, y: p.y });
        return;
      }
    } else if (p.invulnerable > 0) {
      return;
    }
    p.alive = false;
    this.lives--;
    this.combo = 0;
    this.lostThisWave = true;
    this.cause = cause;
    this.emit({ type: 'death', x: p.x, y: p.y, cause });
    if (this.lives <= 0) {
      this.phase = 'dying';
      this.phaseClock = DYING_SECONDS;
    } else {
      this.respawnClock = RESPAWN_SECONDS;
    }
  }

  private respawn(dt: number): void {
    this.respawnClock -= dt;
    if (this.respawnClock > 0) return;
    const x = VIEW.w / 2;
    const y = this.well ? VIEW.h - 80 : VIEW.h / 2;
    // wait for a gap, but not for ever
    if (clearance(this, x, y) < 70 && this.respawnClock > -RESPAWN_PATIENCE) {
      return;
    }
    this.ship = freshShip();
    this.ship.x = x;
    this.ship.y = y;
    this.emit({ type: 'respawn', x, y });
  }

  chooseUpgrade(index: number): boolean {
    if (this.phase !== 'upgrade') return false;
    const id = this.offers[index];
    if (!id) return false;
    this.upgrades[id]++;
    this.totals.upgrades++;
    if (id === 'hull') this.addLife();
    this.startWave(this.wave + 1);
    return true;
  }

  private offer(): void {
    const pool = UPGRADES.filter(
      u =>
        this.upgrades[u.id] < u.max &&
        (u.id !== 'hull' || this.lives < SHIP.maxLives)
    ).map(u => u.id);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.offers = pool.slice(0, 3);
    // a fully fitted ship has nothing to choose and flies on
    if (this.offers.length) this.phase = 'upgrade';
    else this.startWave(this.wave + 1);
  }

  private get waveDone(): boolean {
    return (
      this.rocks.length === 0 &&
      this.saucers.length === 0 &&
      this.mines.length === 0 &&
      !this.mothership &&
      this.meteorsLeft === 0 &&
      this.patrol.length === 0
    );
  }

  private arrivals(dt: number): void {
    this.waveClock += dt;
    if (this.meteorsLeft > 0) {
      this.meteorClock -= dt;
      if (this.meteorClock <= 0) {
        // the stream changes side as it goes
        const fromLeft = Math.floor(this.meteorsLeft / 9) % 2 === 0;
        const burst = Math.min(this.meteorsLeft, 3);
        for (let i = 0; i < burst; i++) spawnMeteor(this, fromLeft);
        this.meteorsLeft -= burst;
        this.meteorClock = 1.7;
      }
    }
    while (this.patrol.length && this.patrol[0].at <= this.waveClock) {
      spawnSaucer(this, this.patrol.shift()!.kind);
    }
    const { kind } = waveDef(this.wave);
    if (this.wave < 3 || kind === 'patrol' || kind === 'mothership') return;
    this.visitClock -= dt;
    // no late visitor holds up a cleared sector
    const room = 1 + Math.min(loopOf(this.wave), 3);
    if (
      this.visitClock > 0 ||
      this.saucers.length >= room ||
      this.rocks.length < 2
    ) {
      return;
    }
    this.visitClock = Math.max(4, 17 - loopOf(this.wave) * 4);
    const roll = this.rng();
    spawnSaucer(
      this,
      this.drops.length && this.wave >= 3 && roll < 0.5
        ? 'thief'
        : this.wave >= 4 && roll < 0.75
          ? 'hunter'
          : 'drifter'
    );
  }

  private moveThings(dt: number): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if (this.upgrades.seeker) this.seek(s, dt);
      drift(s, dt);
      s.life -= dt;
      if (s.life <= 0) this.shots.splice(i, 1);
    }
    for (let i = this.foeShots.length - 1; i >= 0; i--) {
      const s = this.foeShots[i];
      drift(s, dt);
      s.life -= dt;
      if (s.life <= 0) this.foeShots.splice(i, 1);
    }
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const r = this.rocks[i];
      r.angle += r.spin * dt;
      r.flash = Math.max(0, r.flash - dt);
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      if (!r.meteor) {
        if (r.x < -r.r) r.x += VIEW.w + r.r * 2;
        if (r.x > VIEW.w + r.r) r.x -= VIEW.w + r.r * 2;
        if (r.y < -r.r) r.y += VIEW.h + r.r * 2;
        if (r.y > VIEW.h + r.r) r.y -= VIEW.h + r.r * 2;
      } else if (
        (r.x > VIEW.w + r.r + 4 && r.vx > 0) ||
        (r.x < -r.r - 4 && r.vx < 0)
      ) {
        this.rocks.splice(i, 1);
      }
    }
    const reach = this.upgrades.magnet * 130;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      d.life -= dt;
      const p = this.ship;
      if (reach && p.alive && near(p.x, p.y, d.x, d.y, reach)) {
        const a = Math.atan2(p.y - d.y, p.x - d.x);
        d.vx = Math.cos(a) * 150;
        d.vy = Math.sin(a) * 150;
      }
      drift(d, dt, 14);
      if (d.life <= 0) this.drops.splice(i, 1);
    }
  }

  /** Seeker shots lean toward the nearest target ahead of them. */
  private seek(shot: Shot, dt: number): void {
    const heading = Math.atan2(shot.vy, shot.vx);
    let best = 0;
    let nearest = 190;
    const targets = [...this.rocks, ...this.saucers];
    for (const t of targets) {
      const d = Math.hypot(t.x - shot.x, t.y - shot.y);
      if (d >= nearest) continue;
      let turn = Math.atan2(t.y - shot.y, t.x - shot.x) - heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      if (Math.abs(turn) > 0.9) continue;
      nearest = d;
      best = turn;
    }
    if (!best) return;
    const speed = Math.hypot(shot.vx, shot.vy) || GUN.speed;
    const next = heading + Math.sign(best) * Math.min(Math.abs(best), dt * 4);
    shot.vx = Math.cos(next) * speed;
    shot.vy = Math.sin(next) * speed;
  }

  step(dt: number, c: Controls): void {
    if (this.phase === 'over' || this.phase === 'upgrade') return;
    if (this.phase === 'dying') {
      this.phaseClock -= dt;
      this.moveThings(dt * 0.5);
      if (this.phaseClock <= 0) this.phase = 'over';
      return;
    }

    this.totals.playTime += dt;
    if (this.comboClock > 0) {
      this.comboClock -= dt;
      if (this.comboClock <= 0) this.combo = 0;
    }

    if (this.ship.alive) updateShip(this, dt, c);
    else this.respawn(dt);
    this.moveThings(dt);
    updateSaucers(this, dt);
    updateMothership(this, dt);
    updateMines(this, dt);
    updateWell(this, dt);
    resolveCollisions(this);
    // `hit` may have ended the run while resolving.
    if ((this.phase as Phase) === 'dying') return;

    if (this.phase === 'wave') {
      this.arrivals(dt);
      if (this.waveDone && this.ship.alive) this.clearWave();
    } else if (this.phase === 'clear') {
      this.phaseClock -= dt;
      if (this.phaseClock <= 0 && this.ship.alive) this.offer();
    }
  }

  private clearWave(): void {
    const flawless = !this.lostThisWave;
    const bonus = this.wave * 500;
    this.addScore(bonus);
    this.pickups += this.wave;
    this.totals.wavesCleared++;
    if (flawless) this.totals.flawless++;
    this.foeShots.length = 0;
    this.phase = 'clear';
    this.phaseClock = CLEAR_BEAT;
    this.emit({ type: 'clear', wave: this.wave, bonus, flawless });
  }
}
