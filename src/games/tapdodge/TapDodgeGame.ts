// ===== src/games/tapdodge/TapDodgeGame.ts =====
//
// TAP DODGE — a five-lane highway seen from above, descending. Hazards come
// down the road in ROWS that always leave a way through; the player hops
// lanes, jumps LOW beams and ducks HIGH ones. Late dodges pay.
//
// The run: READY card (first input or 2s) -> play -> a 1.4s death beat ->
// the in-canvas run report (any input after 0.5s, or 4s) -> endGame().
// Sounds are the game's own recipes (systems/sfx); a phone screen gets the
// big-type HUD and cards, and touch wording.
//
// This file owns the lifecycle, input routing, the collision pass and the
// score. Rows come from systems/PatternSpawner, difficulty from
// systems/Progression, pixels from the entity and renderer modules.

import { BaseGame } from '@/games/shared/BaseGame';
import { UI, edgeVignette, withAlpha } from '@/games/shared/hud/canvasUi';
import { OwnedBests } from '@/games/shared/save/ownedBests';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, GameScore, RunPhase } from '@/lib/types';
import { Coin } from './entities/Coin';
import { Gem } from './entities/Gem';
import { NEAR_MISS_PX, Obstacle } from './entities/Obstacle';
import { DodgeKind, Player } from './entities/Player';
import { POWERUP_CONFIG, PowerUp, PowerUpType } from './entities/PowerUp';
import { Backdrop, rgba } from './systems/Backdrop';
import { ComboSystem } from './systems/ComboSystem';
import { renderCompactPopups, renderTallBands } from './systems/CompactHud';
import { renderTallRecap } from './systems/CompactRecap';
import { Controls, Intents } from './systems/Controls';
import { isSmallScreen, isTouchScreen } from './systems/device';
import { Lesson } from './systems/Lesson';
import { FEVER_LEVELS, FeverSystem } from './systems/FeverSystem';
import { HudRenderer, HudState, Popup } from './systems/HudRenderer';
import { icon } from './systems/icons';
import {
  DECK_Y,
  Rect,
  SPAWN_Y,
  ROAD_W,
  VIEW_H,
  VIEW_W,
  intersects,
  laneCenter,
  rectGap,
} from './systems/layout';
import { GEM, HAZARD, RUSH_HOT, SHIP, ZONES } from './systems/palette';
import { ParticleSystem } from './systems/ParticleSystem';
import {
  PatternKind,
  PatternSpawner,
  RowSpec,
  SpawnContext,
} from './systems/PatternSpawner';
import {
  BASE_SPEED,
  ProgressEvent,
  Progression,
  RUSH_LENGTH,
} from './systems/Progression';
import {
  RecapRenderer,
  RunStats,
  gradeRun,
  tipFor,
} from './systems/RecapRenderer';
import { ScreenShake } from './systems/ScreenShake';
import { SFX, SfxName } from './systems/sfx';
import {
  SCALE,
  Upright,
  fade,
  lift,
  toRoadX,
  toScreen,
  uprightFor,
} from './systems/upright';

export type Phase = 'ready' | 'play' | 'dying' | 'recap' | 'done';

export const READY_SECONDS = 2;
/**
 * The key that pressed the shell's Start button can still be down on the
 * first frame; a press this early does not dismiss READY.
 */
export const READY_MIN_INPUT = 0.25;
export const DEATH_BEAT = 1.4;
export const RECAP_SECONDS = 4;
/** A press this early in the recap is still the panic press; ignore it. */
export const RECAP_MIN_INPUT = 0.5;
export const HIT_FREEZE = 0.09;
export const HIT_INVULN = 1;
export const NEAR_MISS_SLOWMO = 0.4;
export const NEAR_MISS_SCALE = 0.7;
export const SLOW_POWER_SCALE = 0.6;
export const MAX_LIVES = 3;
export const HOP_BUFFER = 3;
/**
 * Coins and gems count only this long after the last hop, jump or duck, so a
 * parked ship earns next to nothing.
 */
export const IDLE_PAYS_FOR = 10;

/** Economy: points per world second (times fever), and per event. */
export const SURVIVAL_POINTS = 20;
export const COIN_POINTS = 50;
export const GEM_POINTS = 250;
export const RUSH_POINTS = 300;
export const DRONE_KILL_POINTS = 40;

/** Longest sub-step the collision pass takes (s): nothing tunnels at 0.05. */
const MAX_STEP = 0.02;
const DODGE_BUFFER = 0.15;
const MAGNET_RANGE = 170;
const MAGNET_PULL = 420;
const DRONE_FIRE_EVERY = 0.32;
const BOLT_SPEED = 900;
const BEST_KEY = 'tapdodge_best';

interface Bolt {
  x: number;
  y: number;
}

interface ActivePower {
  type: PowerUpType;
  left: number;
  max: number;
}

export class TapDodgeGame extends BaseGame {
  manifest: GameManifest = {
    id: 'tapdodge',
    title: 'Tap Dodge',
    thumbnail: '/games/tapdodge/tapdodge-thumb.svg',
    inputSchema: ['touch', 'keyboard'],
    assetBudgetKB: 60,
    tier: 0,
    description:
      'Five lanes, a falling road. Hop, jump and duck through the gaps; late dodges score.',
  };

  protected renderBaseHud = false;

  private gameState: Phase = 'ready';
  /** Only a replay starts itself: a cabinet just opened waits to be asked. */
  private countIn = false;
  private phaseTime = 0;

  private player = new Player();
  private obstacles: Obstacle[] = [];
  private coins: Coin[] = [];
  private gems: Gem[] = [];
  private powerUps: PowerUp[] = [];
  private bolts: Bolt[] = [];
  private popups: Popup[] = [];
  private activePowerUps: ActivePower[] = [];

  private controls = new Controls();
  /** The taller road, while the canvas is taller than 4:3. */
  private upright: Upright | null = null;
  private progression = new Progression();
  private spawner = new PatternSpawner();
  private backdrop = new Backdrop();
  private fever = new FeverSystem();
  private combo = new ComboSystem();
  private particles = new ParticleSystem();
  private shake = new ScreenShake();
  private hud = new HudRenderer();
  private recap = new RecapRenderer();
  private lesson = new Lesson();
  /** Run time of the last hop, jump or duck. */
  private lastActed = -Infinity;

  private lives = MAX_LIVES;
  /** Seconds of live play: never the READY card, a pause or the recap. */
  private runTime = 0;
  private scoreAcc = 0;
  private gemsTaken = 0;
  private best = 0;
  private readonly bests = new OwnedBests('tapdodge');
  private bestAtStart = 0;
  private hopQueue: number[] = [];
  private steer: number | null = null;
  private pendingDodge: { kind: DodgeKind; ttl: number } | null = null;
  private freeze = 0;
  private slowMo = 0;
  private hitFlash = 0;
  private zoneFlip = 1;
  private droneTimer = 0;
  private stats: RunStats | null = null;
  private jumps = 0;
  private powersTaken = 0;
  private powerKinds = new Set<PowerUpType>();
  private soundAt = new Map<SfxName, number>();

  // ============================================================ lifecycle

  protected onInit(): void {
    // The game plays its own ending in onGameEnd.
    this.endGameSound = null;
    this.best = parseInt(this.bests.read(BEST_KEY) ?? '', 10) || 0;
    this.resetRun();
    this.fitScreen();
  }

  protected onResize(): void {
    this.fitScreen();
  }

  /** Draw and read the finger for the canvas as it is; no rule changes. */
  private fitScreen(): void {
    const height = this.canvas.height;
    if ((this.upright?.height ?? VIEW_H) === Math.max(height, VIEW_H)) return;
    const upright = uprightFor(height);
    this.upright = upright;
    this.backdrop.upright = upright;
    this.controls.roadX = upright ? x => toRoadX(upright, x) : x => x;
  }

  protected onRestart(): void {
    this.countIn = true;
    this.resetRun();
  }

  private resetRun(): void {
    this.gameState = 'ready';
    this.phaseTime = 0;
    this.player.reset();
    this.obstacles = [];
    this.coins = [];
    this.gems = [];
    this.powerUps = [];
    this.bolts = [];
    this.popups = [];
    this.activePowerUps = [];
    this.controls.reset();
    this.progression.reset();
    this.spawner.reset(Math.floor(Math.random() * 0xffffffff));
    this.backdrop.reset();
    this.fever.reset();
    this.combo.resetAll();
    this.particles.clear();
    this.shake.stop();
    this.lives = MAX_LIVES;
    this.runTime = 0;
    this.scoreAcc = 0;
    this.score = 0;
    this.pickups = 0;
    this.gemsTaken = 0;
    this.bestAtStart = this.best;
    this.hopQueue = [];
    this.steer = null;
    this.pendingDodge = null;
    this.freeze = 0;
    this.slowMo = 0;
    this.hitFlash = 0;
    this.zoneFlip = 1;
    this.droneTimer = 0;
    this.stats = null;
    this.lesson.reset();
    this.lastActed = -Infinity;
    this.jumps = 0;
    this.powersTaken = 0;
    this.powerKinds.clear();
    this.extendedGameData = null;
    this.soundAt.clear();
  }
  getClockMs(): number {
    return Math.round(this.runTime * 1000);
  }

  protected runPhase(): RunPhase {
    if (this.gameState === 'ready') return 'menu';
    return this.gameState === 'play' ? 'play' : 'decided';
  }

  protected onUpdate(dt: number): void {
    this.fitScreen();
    const intents = this.controls.update(this.services.input, dt);
    this.phaseTime += dt;
    switch (this.gameState) {
      case 'ready':
        this.updateReady(dt, intents);
        break;
      case 'play':
        this.updatePlay(dt, intents);
        break;
      case 'dying':
        this.updateDying(dt);
        break;
      case 'recap':
        this.updateRecap(dt, intents);
        break;
      case 'done':
        break;
    }
  }

  private updateReady(dt: number, intents: Intents): void {
    const dy = BASE_SPEED * 0.35 * dt;
    this.backdrop.update(dt, dy);
    this.player.update(dt, dt, dy);
    const pressed = intents.anyPress && this.phaseTime >= READY_MIN_INPUT;
    const counted = this.countIn && this.phaseTime >= READY_SECONDS;
    if (pressed || counted) this.startPlay(pressed);
  }

  private startPlay(fromPress: boolean): void {
    this.gameState = 'play';
    this.phaseTime = 0;
    // The press that started the run is spent: it does not also hop.
    if (fromPress) this.controls.consumePress();
    this.zoneFlip = 0;
    // Painted behind the lesson's crate, not under it.
    this.backdrop.paint(ZONES[0].name, ZONES[0].accent, 'ZONE 1', false, 170);
    this.openLesson();
    this.sound('start');
  }

  private openLesson(): void {
    this.placeRow(this.spawner.open(this.player.lane), SPAWN_Y);
    this.lesson.start(this.obstacles[this.obstacles.length - 1]);
  }

  // ================================================================= play

  private updatePlay(dt: number, intents: Intents): void {
    // Input is buffered first, so a press during a hit-freeze still lands.
    for (const d of intents.hops) {
      if (this.hopQueue.length < HOP_BUFFER) this.hopQueue.push(d);
    }
    if (intents.steer !== null) {
      this.steer = intents.steer;
      this.hopQueue = [];
    }
    if (intents.dodge) {
      this.pendingDodge = { kind: intents.dodge, ttl: DODGE_BUFFER };
    }

    this.particles.update(dt);
    this.shake.update(dt);
    this.updatePopups(dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.zoneFlip = Math.min(1, this.zoneFlip + dt / 0.35);

    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt);
      return;
    }

    this.applyControls();
    if (this.pendingDodge) {
      this.pendingDodge.ttl -= dt;
      if (this.pendingDodge.ttl <= 0) this.pendingDodge = null;
    }

    this.runTime += dt;
    if (this.fever.update(dt)) this.sound('level', 0.2);
    this.combo.update(dt);
    this.slowMo = Math.max(0, this.slowMo - dt);
    this.updateActivePowerUps(dt);

    const wdt = dt * this.timeScale();
    for (const ev of this.progression.update(wdt)) this.onProgress(ev);

    const n = Math.max(1, Math.ceil(dt / MAX_STEP));
    for (let i = 0; i < n && this.gameState === 'play'; i++) {
      this.step(dt / n, wdt / n);
    }

    if (this.gameState === 'play') {
      this.addPoints(SURVIVAL_POINTS * this.fever.multiplier() * wdt);
      this.lesson.update(dt);
      const next = this.lesson.settle();
      if (next === 'again') this.openLesson();
      else if (next === 'done') this.spawner.resume();
    }
  }

  private applyControls(): void {
    let hopped = 0;
    const lane = this.player.lane;
    if (this.steer !== null) {
      const from = this.player.lane;
      if (this.player.steerTo(this.steer)) hopped = this.player.lane - from;
      this.steer = null;
    }
    while (this.hopQueue.length > 0) {
      const dir = this.hopQueue.shift() ?? 0;
      if (this.player.hop(dir)) hopped = dir;
    }
    if (this.player.lane !== lane) {
      this.lastActed = this.runTime;
      const escaped = this.lesson.claim(lane, this.player.lane);
      if (escaped) this.nearMiss(escaped, this.player.hitbox());
    }
    if (hopped !== 0) {
      this.particles.puff(
        this.player.x,
        this.player.y,
        Math.sign(hopped),
        SHIP.flame
      );
      this.sound('hop', 0.06, hopped > 0 ? 1.06 : 0.94, this.panAt(this.player.x));
    }
    if (this.pendingDodge && this.player.startDodge(this.pendingDodge.kind)) {
      const jumped = this.pendingDodge.kind === 'jump';
      if (jumped) this.jumps++;
      this.lastActed = this.runTime;
      this.sound(jumped ? 'jump' : 'duck');
      this.pendingDodge = null;
    }
  }

  private timeScale(): number {
    let k = 1;
    if (this.hasPower('slow')) k = Math.min(k, SLOW_POWER_SCALE);
    if (this.slowMo > 0) k = Math.min(k, NEAR_MISS_SCALE);
    return k;
  }

  /** One sub-step: move everything by the road's single speed, then collide. */
  private step(dt: number, wdt: number): void {
    const dy = this.progression.speed() * wdt;
    this.player.update(dt, wdt, dy);
    for (const o of this.obstacles) o.update(dy, wdt);
    for (const c of this.coins) c.update(dy, wdt);
    for (const g of this.gems) g.update(dy, wdt);
    for (const p of this.powerUps) p.update(dy, wdt);
    for (const b of this.bolts) b.y -= BOLT_SPEED * dt;
    this.backdrop.update(dt, dy);

    if (this.hasPower('magnet')) {
      const pull = MAGNET_PULL * wdt;
      for (const c of [...this.coins, ...this.gems]) {
        const dx = this.player.x - c.x;
        const dyy = this.player.y - c.y;
        if (dx * dx + dyy * dyy < MAGNET_RANGE * MAGNET_RANGE) {
          c.attract(this.player.x, this.player.y, pull);
        }
      }
    }

    for (const { row, overshoot } of this.spawner.advance(
      dy,
      this.spawnContext()
    )) {
      this.placeRow(row, SPAWN_Y + overshoot);
    }

    this.collide();
    this.cull();
  }

  private spawnContext(): SpawnContext {
    return {
      zone: this.progression.zoneIndex,
      worldTime: this.progression.worldTime,
      speed: this.progression.speed(),
      rush: this.progression.rushPhase === 'active',
    };
  }

  private placeRow(row: RowSpec, bottomY: number): void {
    for (const h of row.hazards) {
      this.obstacles.push(
        new Obstacle(h.kind, h.lane, row.id, bottomY, h.band ?? null, row.id)
      );
    }
    for (const p of row.pickups) {
      const x = laneCenter(p.lane);
      const y = bottomY - p.dy;
      if (p.kind === 'coin') this.coins.push(new Coin(x, y, p.dy * 0.05));
      else if (p.kind === 'gem') this.gems.push(new Gem(x, y, row.id));
      else if (p.power) this.powerUps.push(new PowerUp(x, y, p.power, row.id));
    }
  }

  /** Scenes and tests: put one row of a given pattern at the far end now. */
  spawnPattern(kind: PatternKind): RowSpec {
    const row = this.spawner.next(this.spawnContext(), kind);
    this.placeRow(row, SPAWN_Y);
    return row;
  }

  private cull(): void {
    const floor = DECK_Y + 40;
    this.obstacles = this.obstacles.filter(o => !o.destroyed && o.y < floor);
    this.coins = this.coins.filter(c => !c.collected && c.y < floor);
    this.gems = this.gems.filter(g => !g.collected && g.y < floor);
    this.powerUps = this.powerUps.filter(p => !p.collected && p.y < floor);
    this.bolts = this.bolts.filter(b => b.y > 0);
  }

  // ============================================================ collisions

  private collide(): void {
    const ship = this.player.hitbox();
    const ghost = this.hasPower('ghost');

    for (const o of this.obstacles) {
      if (o.destroyed || o.passed) continue;
      const box = o.hitbox();
      if (o.kind === 'laser') {
        this.collideLaser(o, box, ship, ghost);
      } else if (intersects(ship, box)) {
        if (!o.touched) {
          o.touched = true;
          if (o === this.lesson.crate) this.lessonBump(o);
          else if (!ghost) this.takeHit();
        }
      } else if (!o.touched) {
        o.closest = Math.min(o.closest, rectGap(ship, box));
      }
      if (this.gameState !== 'play') return;
      // A close pass is judged as the hazard draws level with the ship, so
      // the reward lands on the move that earned it; slipping in right
      // behind a hazard is caught when it has fully passed.
      const level = box.y + box.h >= this.player.y;
      const past = box.y > ship.y + ship.h;
      if (
        o.kind !== 'laser' &&
        (level || past) &&
        !o.nearMissed &&
        !o.touched &&
        o.closest <= NEAR_MISS_PX
      ) {
        this.nearMiss(o, ship);
      }
      if (past) {
        o.passed = true;
        if (o.kind === 'laser' && o.dodged && !o.touched) this.laserClear(o);
      }
    }

    this.collectPickups(ship);
    this.collideBolts();
  }

  private collideLaser(
    o: Obstacle,
    box: Rect,
    ship: Rect,
    ghost: boolean
  ): void {
    const overlap = box.y < ship.y + ship.h && box.y + box.h > ship.y;
    if (!overlap || o.touched) return;
    const right =
      (o.band === 'high' && this.player.isDucking()) ||
      (o.band === 'low' && this.player.isJumping());
    if (ghost) {
      o.touched = true;
    } else if (right) {
      o.dodged = true;
    } else {
      o.touched = true;
      this.takeHit();
    }
  }

  /** Flying into the lesson's crate breaks the crate, not the hull. */
  private lessonBump(o: Obstacle): void {
    o.destroyed = true;
    this.lesson.bumped();
    this.player.setInvulnerable(0.6);
    this.particles.sparks(this.player.x, this.player.y, HAZARD.signal, 8);
    this.particles.debris(o.x + o.w / 2, o.y + o.h / 2, HAZARD.signal);
    this.shake.shake(5, 0.2);
    this.sound('shield');
  }

  private takeHit(): void {
    if (this.player.isInvulnerable()) return;
    const shield = this.activePowerUps.find(p => p.type === 'shield');
    if (shield) {
      this.activePowerUps = this.activePowerUps.filter(p => p !== shield);
      this.player.setInvulnerable(0.6);
      this.particles.ring(
        this.player.x,
        this.player.y,
        POWERUP_CONFIG.shield.color,
        34
      );
      this.shake.shake(4, 0.2);
      this.popup(
        this.player.x,
        this.player.y - 40,
        'SHIELD',
        'HELD',
        POWERUP_CONFIG.shield.color
      );
      this.sound('shield');
      return;
    }
    this.lives--;
    this.player.setInvulnerable(HIT_INVULN);
    this.freeze = HIT_FREEZE;
    this.shake.shake(10, 0.35);
    this.hitFlash = 0.5;
    this.fever.onDamage();
    this.combo.breakChain();
    this.particles.sparks(this.player.x, this.player.y, HAZARD.signal, 10);
    this.particles.debris(this.player.x, this.player.y, SHIP.hullShade, 5);
    this.sound('hit', 0.05, 1, this.panAt(this.player.x));
    if (this.lives <= 0) {
      this.die();
    } else {
      // A popup that will not rise starts clear of the ring round the ship.
      const lift = getPlayerSettings().reducedMotion ? 66 : 40;
      this.popup(this.player.x, this.player.y - lift, 'HULL', '-1', UI.bad);
    }
  }

  private nearMiss(o: Obstacle, ship: Rect): void {
    o.nearMissed = true;
    const pts = this.combo.addNearMiss();
    this.addPoints(pts);
    const b = o.hitbox();
    o.flash = 0.25;
    // Flash the edge that faced the ship.
    if (ship.x >= b.x + b.w) o.flashSide = 'right';
    else if (ship.x + ship.w <= b.x) o.flashSide = 'left';
    else o.flashSide = ship.y >= b.y + b.h ? 'bottom' : 'top';
    this.slowMo = NEAR_MISS_SLOWMO;
    this.popup(
      this.player.x,
      this.player.y - 44,
      'CLOSE',
      `+${pts}`,
      this.accentHex()
    );
    // Sparks off the wing that nearly touched; each pass in a chain rings
    // a step higher.
    const side = o.flashSide === 'right' ? -1 : o.flashSide === 'left' ? 1 : 0;
    if (side !== 0) {
      this.particles.scrape(this.player.x, this.player.y, side, '#ffffff');
    }
    const chain = Math.min(8, this.combo.getChain());
    this.sound('close', 0.05, 1 + 0.05 * Math.max(0, chain - 1), side * 0.4);
    this.services?.analytics?.trackFeatureUsage?.('tapdodge_near_miss');
  }

  private laserClear(o: Obstacle): void {
    const pts = this.combo.addClear();
    this.addPoints(pts);
    this.popup(
      this.player.x,
      this.player.y - 44,
      o.band === 'high' ? 'UNDER' : 'OVER',
      `+${pts}`,
      this.accentHex()
    );
    this.sound(o.band === 'high' ? 'under' : 'over_beam');
  }

  private collectPickups(ship: Rect): void {
    const banks = this.runTime - this.lastActed <= IDLE_PAYS_FOR;
    for (const c of this.coins) {
      if (c.collected || !intersects(ship, c.hitbox())) continue;
      c.collected = true;
      if (!banks) {
        this.unbanked(c.x, c.y);
        continue;
      }
      this.pickups++;
      this.combo.addCoin();
      this.addPoints(COIN_POINTS);
      this.particles.sparkle(c.x, c.y, UI.coin);
      this.popup(c.x, c.y - 16, '', `+${COIN_POINTS}`, UI.ink);
      const run = Math.min(10, this.combo.getCoinCombo());
      this.sound('coin', 0.04, 1 + 0.04 * Math.max(0, run - 1), this.panAt(c.x));
    }
    for (const g of this.gems) {
      if (g.collected || !intersects(ship, g.hitbox())) continue;
      g.collected = true;
      if (!banks) {
        this.unbanked(g.x, g.y);
        continue;
      }
      this.gemsTaken++;
      this.pickups++;
      this.addPoints(GEM_POINTS);
      this.particles.burst(g.x, g.y, GEM.light);
      this.popup(g.x, g.y - 18, 'GEM', `+${GEM_POINTS}`, GEM.light);
      this.sound('gem');
      this.services?.analytics?.trackFeatureUsage?.('tapdodge_gem_collected');
    }
    for (const p of this.powerUps) {
      if (p.collected || !intersects(ship, p.hitbox())) continue;
      p.collected = true;
      this.powersTaken++;
      this.powerKinds.add(p.type);
      this.activatePowerUp(p.type);
      const style = POWERUP_CONFIG[p.type];
      this.particles.ring(p.x, p.y, style.color, 26);
      this.popup(p.x, p.y - 22, style.label, '', style.color);
      this.sound('power');
      this.services?.analytics?.trackFeatureUsage?.('tapdodge_power', {
        type: p.type,
      });
    }
  }

  /** A pickup that drifted into a parked ship. */
  private unbanked(x: number, y: number): void {
    this.popup(x, y - 16, 'MOVE TO EARN', '', UI.inkMuted);
  }

  private collideBolts(): void {
    for (const b of this.bolts) {
      for (const o of this.obstacles) {
        if (o.destroyed || !o.isDestructible()) continue;
        const box = o.hitbox();
        if (
          b.x > box.x &&
          b.x < box.x + box.w &&
          b.y > box.y &&
          b.y < box.y + box.h
        ) {
          o.destroyed = true;
          b.y = -100;
          this.addPoints(DRONE_KILL_POINTS);
          // Sparks far up the road go where the hazard is drawn.
          const up = this.upright;
          const sparkY = o.y + o.h / 2 + (up ? lift(up, o.y + o.h) : 0);
          this.particles.sparks(o.x + o.w / 2, sparkY, HAZARD.signal, 8);
          this.particles.debris(o.x + o.w / 2, sparkY, HAZARD.signal);
          this.sound('zap', 0.05, 1, this.panAt(o.x + o.w / 2));
          break;
        }
      }
    }
  }

  // ============================================================= power-ups

  private activatePowerUp(type: PowerUpType): void {
    const duration = POWERUP_CONFIG[type].duration;
    const existing = this.activePowerUps.find(p => p.type === type);
    if (existing) {
      existing.left = duration;
      existing.max = duration;
    } else {
      this.activePowerUps.push({ type, left: duration, max: duration });
    }
    if (type === 'drone') this.droneTimer = 0;
  }

  private updateActivePowerUps(dt: number): void {
    for (const p of this.activePowerUps) {
      p.left -= dt;
      // Coming out of ghost inside a hazard must not be an instant hit.
      if (p.left <= 0 && p.type === 'ghost') this.player.setInvulnerable(0.4);
    }
    this.activePowerUps = this.activePowerUps.filter(p => p.left > 0);
    if (this.hasPower('drone')) {
      this.droneTimer -= dt;
      if (this.droneTimer <= 0) {
        this.droneTimer = DRONE_FIRE_EVERY;
        this.bolts.push({ x: this.player.x + 30, y: this.player.y - 24 });
      }
    }
  }

  private hasPower(type: PowerUpType): boolean {
    return this.activePowerUps.some(p => p.type === type);
  }

  // ============================================================ progression

  private onProgress(ev: ProgressEvent): void {
    switch (ev.type) {
      case 'zone': {
        const zone = ZONES[ev.zone];
        this.backdrop.setZone(ev.zone);
        this.zoneFlip = 0;
        this.backdrop.paint(zone.name, zone.accent, `ZONE ${ev.zone + 1}`);
        this.sound('zone');
        break;
      }
      case 'rush-warning':
        this.backdrop.paint('RUSH', RUSH_HOT, '', true);
        this.sound('warn');
        break;
      case 'rush-start':
        this.shake.shake(5, 0.3);
        this.sound('rush');
        break;
      case 'rush-clear':
        this.addPoints(RUSH_POINTS);
        this.backdrop.paint('CLEAR', this.accentHex(), `+${RUSH_POINTS}`);
        this.popup(
          this.player.x,
          this.player.y - 60,
          'RUSH',
          `+${RUSH_POINTS}`,
          RUSH_HOT
        );
        this.sound('clear');
        break;
    }
  }

  // ================================================================== end

  private die(): void {
    this.gameState = 'dying';
    this.phaseTime = 0;
    this.freeze = 0;
    this.particles.explode(
      this.player.x,
      this.player.y,
      SHIP.hull,
      SHIP.glow,
      getPlayerSettings().flashes
    );
    this.shake.shake(14, 0.6);
    this.hitFlash = 0.9;
    this.progression.abandonRush();
    this.sound('crash');
    this.stopRunClock();
    this.stats = this.buildStats();
    this.services?.analytics?.trackFeatureUsage?.('tapdodge_game_over', {
      score: this.score,
      zone: this.progression.zoneIndex,
    });
  }

  private updateDying(dt: number): void {
    this.particles.update(dt);
    this.shake.update(dt);
    this.updatePopups(dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    // The road coasts to a stop under the wreck.
    const k = Math.max(0, 1 - this.phaseTime / DEATH_BEAT);
    const dy = this.progression.speed() * dt * k * k;
    for (const o of this.obstacles) o.update(dy, dt * k);
    for (const c of this.coins) c.update(dy, dt * k);
    for (const g of this.gems) g.update(dy, dt * k);
    for (const p of this.powerUps) p.update(dy, dt * k);
    this.backdrop.update(dt, dy);
    if (this.phaseTime >= DEATH_BEAT) {
      this.gameState = 'recap';
      this.phaseTime = 0;
    }
  }

  private updateRecap(dt: number, intents: Intents): void {
    this.particles.update(dt);
    const skip = intents.anyPress && this.phaseTime >= RECAP_MIN_INPUT;
    if (skip || this.phaseTime >= RECAP_SECONDS) {
      if (skip) this.sound('tap');
      this.finish();
    }
  }

  private buildStats(): RunStats {
    const zone = this.progression.zoneIndex;
    return {
      score: this.score,
      best: this.bestAtStart,
      newBest: this.score > this.bestAtStart,
      survival: this.runTime,
      nearMisses: this.combo.getNearMisses(),
      maxChain: this.combo.getMaxChain(),
      coins: this.coinsSoFar(),
      gems: this.gemsTaken,
      maxFever: this.fever.maxLevelReached,
      maxFeverName: FEVER_LEVELS[this.fever.maxLevelReached].name,
      zone,
      zoneName: ZONES[zone].name,
      rushes: this.progression.rushesCleared,
    };
  }

  private finish(): void {
    this.gameState = 'done';
    this.endGame();
  }

  /**
   * Built on demand, so a run ended from the pause menu or by leaving
   * reports the same numbers as one that ran out of hull.
   */
  private runData() {
    return {
      survival_time: this.runTime,
      near_misses: this.combo.getNearMisses(),
      max_near_chain: this.combo.getMaxChain(),
      coins_collected: this.pickups,
      gems_collected: this.gemsTaken,
      max_combo: this.combo.getMaxCoinCombo(),
      zone_reached: this.progression.zoneIndex,
      max_fever_level: this.fever.maxLevelReached,
      rushes_cleared: this.progression.rushesCleared,
      jumps: this.jumps,
      powerupsUsed: this.powersTaken,
      powerupTypesUsed: this.powerKinds.size,
      powerup_types: this.powerKinds.size,
    };
  }

  getScore(): GameScore {
    return { ...super.getScore(), ...this.runData() };
  }

  protected onGameEnd(finalScore: GameScore): void {
    const prev = parseInt(this.bests.read(BEST_KEY) ?? '', 10) || 0;
    if (finalScore.score > prev) {
      this.bests.write(BEST_KEY, String(finalScore.score));
    }
    this.best = Math.max(this.best, finalScore.score);
    // Leaving the cabinet is not a defeat: no sting then.
    if (this.endGameOutcome !== 'abandoned') this.sound('over', 0);

    const track = (key: string, value: number) =>
      this.services?.analytics?.trackGameSpecificStat?.('tapdodge', key, value);
    track('survival_time', this.runTime);
    track('near_misses', this.combo.getNearMisses());
    track('coins_collected', this.pickups);
    track('gems_collected', this.gemsTaken);
    track('max_combo', this.combo.getMaxCoinCombo());
    track('max_fever', this.fever.maxLevelReached);
  }

  // ============================================================== helpers

  private addPoints(points: number): void {
    this.scoreAcc += points;
    this.score = Math.floor(this.scoreAcc);
  }

  private popup(
    x: number,
    y: number,
    label: string,
    value: string,
    color: string
  ): void {
    if (this.popups.length >= 8) this.popups.shift();
    this.popups.push({ x, y, label, value, color, life: 0.7, max: 0.7 });
  }

  private updatePopups(dt: number): void {
    for (const p of this.popups) p.life -= dt;
    this.popups = this.popups.filter(p => p.life > 0);
  }

  /**
   * Play a sound at most once per `gap` seconds of game time. `rate` bends
   * its pitch (a chain climbs) and `pan` puts it on the side it happened.
   */
  private sound(name: SfxName, gap = 0.05, rate = 1, pan = 0): void {
    const last = this.soundAt.get(name);
    if (last !== undefined && this.gameTime - last < gap) return;
    this.soundAt.set(name, this.gameTime);
    this.services?.audio?.playSfx?.(SFX[name], { rate, pan });
  }

  /** Where across the road something happened, for the stereo field. */
  private panAt(x: number): number {
    return Math.max(-0.6, Math.min(0.6, ((x - VIEW_W / 2) / (ROAD_W / 2)) * 0.6));
  }

  private accentHex(): string {
    return ZONES[this.progression.zoneIndex].accent;
  }

  // ================================================================ render

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.renderWorld(ctx);
  }

  /**
   * Draw something whose front edge is at `front` on the road: where it is on
   * the 4:3 highway, or its place on the taller one.
   */
  private onRoad(
    ctx: CanvasRenderingContext2D,
    front: number,
    y: number,
    draw: () => void
  ): void {
    const up = this.upright;
    if (!up) {
      draw();
      return;
    }
    const alpha = fade(y);
    if (alpha <= 0) return;
    ctx.save();
    ctx.translate(0, lift(up, front));
    ctx.globalAlpha = alpha;
    draw();
    ctx.restore();
  }

  private renderWorld(ctx: CanvasRenderingContext2D): void {
    this.fitScreen();
    const offset = this.shake.getOffset();
    const { screenShake, flashes } = getPlayerSettings();
    const compact = isSmallScreen();
    const up = this.upright;
    const height = up?.height ?? VIEW_H;
    this.backdrop.bigType = compact;
    this.backdrop.steady = !flashes;
    ctx.save();
    ctx.translate(offset.x * screenShake, offset.y * screenShake);
    this.backdrop.render(ctx, this.gameTime, this.progression.rushBlend);

    if (this.fever.level > 0) {
      // Fever warms the air: 1% a level, 4% at the top (the cap is 6%).
      ctx.fillStyle = withAlpha(
        this.fever.info().color,
        0.01 * this.fever.level
      );
      ctx.fillRect(0, 0, VIEW_W, height);
    }

    if (up) {
      ctx.translate(up.dx, up.dy);
      ctx.scale(SCALE, SCALE);
    }
    for (const c of this.coins) {
      this.onRoad(ctx, c.y + c.hitbox().h / 2, c.y, () => c.render(ctx));
    }
    for (const g of this.gems) {
      this.onRoad(ctx, g.y + g.hitbox().h / 2, g.y, () => g.render(ctx));
    }
    for (const p of this.powerUps) {
      this.onRoad(ctx, p.y + p.hitbox().h / 2, p.y, () => p.render(ctx));
    }
    const hazard = (o: Obstacle) => {
      const box = o.hitbox();
      this.onRoad(ctx, box.y + box.h, o.y, () =>
        o.render(ctx, compact, up !== null)
      );
    };
    // HIGH beams hang above the road, so they draw over the ship (a duck
    // reads as passing under); everything else sits on the road beneath it.
    for (const o of this.obstacles) {
      if (o.band !== 'high') hazard(o);
    }

    if (this.bolts.length > 0) {
      ctx.fillStyle = POWERUP_CONFIG.drone.color;
      for (const b of this.bolts) {
        const y = b.y + (up ? lift(up, b.y) : 0);
        ctx.fillRect(b.x - 1.5, y - 8, 3, 12);
      }
    }

    const alive = this.gameState === 'ready' || this.gameState === 'play';
    if (alive) {
      if (this.hasPower('drone')) {
        icon(
          ctx,
          'drone',
          this.player.x + 30,
          this.player.y - 16,
          16,
          POWERUP_CONFIG.drone.color
        );
      }
      this.player.render(ctx, {
        speedFactor: this.progression.speedFactor(),
        shield: this.hasPower('shield'),
        ghost: this.hasPower('ghost'),
        time: this.gameTime,
      });
    }
    for (const o of this.obstacles) {
      if (o.band === 'high') hazard(o);
    }
    this.particles.render(ctx);
    // With flashes off a hit is a ring round the ship, not a red screen.
    if (this.hitFlash > 0 && !flashes) {
      ctx.strokeStyle = UI.bad;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, 40, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // A near miss tints the edges; with flashes off only the power-up does.
    const nearMiss = flashes ? this.slowMo / NEAR_MISS_SLOWMO : 0;
    const slow = this.hasPower('slow') ? 0.6 : nearMiss;
    if (slow > 0)
      edgeVignette(ctx, VIEW_W, height, this.accentHex(), slow * 0.5);
    if (this.hitFlash > 0 && flashes) {
      edgeVignette(
        ctx,
        VIEW_W,
        height,
        UI.bad,
        Math.min(1, this.hitFlash * 1.8)
      );
    }
    if (this.lives === 1 && this.gameState === 'play') {
      edgeVignette(
        ctx,
        VIEW_W,
        height,
        UI.bad,
        0.3 + (flashes ? 0.12 * Math.sin(this.gameTime * 5) : 0)
      );
    }
  }

  private renderBands(ctx: CanvasRenderingContext2D): void {
    if (this.upright) {
      renderTallBands(ctx, this.hudState(), this.upright.height);
    } else this.hud.renderBands(ctx, this.hudState());
  }

  protected onRenderUI(ctx: CanvasRenderingContext2D): void {
    const up = this.upright;
    // With Reduce motion the score words sit where they were earned.
    const popups = getPlayerSettings().reducedMotion
      ? this.popups.map(p => ({ ...p, life: p.max }))
      : this.popups;
    if (up) {
      const placed = popups.map(p => ({
        ...p,
        ...toScreen(up, p.x, p.y),
      }));
      renderCompactPopups(ctx, placed, 30);
    } else this.hud.renderPopups(ctx, popups, isSmallScreen());
    this.renderBands(ctx);
    if (this.gameState === 'play') {
      if (up) {
        ctx.save();
        ctx.translate(up.dx, up.dy);
        ctx.scale(SCALE, SCALE);
        this.lesson.render(ctx, this.player, this.view(), [
          toRoadX(up, 4),
          toRoadX(up, VIEW_W - 4),
        ]);
        ctx.restore();
      } else this.lesson.render(ctx, this.player, this.view());
    }
    if (this.gameState === 'ready') {
      ctx.save();
      if (up) {
        // The same card, larger, in the open road above the ship.
        ctx.translate(VIEW_W / 2, up.height * 0.4);
        ctx.scale(1.2, 1.2);
        ctx.translate(-VIEW_W / 2, -287);
      }
      this.hud.renderReady(
        ctx,
        this.accentHex(),
        // While waiting, the card fades in and its bar then stays put.
        Math.min(this.countIn ? 1 : 0.125, this.phaseTime / READY_SECONDS),
        this.view()
      );
      ctx.restore();
    } else if (this.gameState === 'recap' && this.stats) {
      // The stopped road sinks right back: the report stands on its own.
      this.dimPlayfield(ctx, Math.min(0.72, this.phaseTime * 3));
      this.renderRecap(
        ctx,
        this.stats,
        this.phaseTime,
        this.phaseTime / RECAP_SECONDS,
        false
      );
    }
  }

  private renderRecap(
    ctx: CanvasRenderingContext2D,
    stats: RunStats,
    time: number,
    hold: number,
    settled: boolean
  ): void {
    const grade = gradeRun(stats);
    const accent = this.accentHex();
    if (this.upright) {
      renderTallRecap(
        ctx,
        stats,
        grade,
        tipFor(stats),
        accent,
        settled ? 10 : time,
        hold,
        this.view(),
        settled,
        this.upright.height
      );
      return;
    }
    this.recap.render(
      ctx,
      stats,
      grade,
      accent,
      time,
      hold,
      this.view(),
      settled
    );
  }

  /** The finished run, still and dimmed, under the shell's summary. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.renderWorld(ctx);
    this.renderBands(ctx);
    if (this.stats) {
      this.dimPlayfield(ctx, 0.72);
      this.renderRecap(ctx, this.stats, 0, 1, true);
    }
    // A light wash only: the run shell dims behind its summary too.
    ctx.fillStyle = 'rgba(4, 6, 12, 0.2)';
    ctx.fillRect(0, 0, VIEW_W, this.upright?.height ?? VIEW_H);
  }

  private view() {
    return {
      compact: isSmallScreen(),
      touch: isTouchScreen(),
      still: getPlayerSettings().reducedMotion,
    };
  }

  private dimPlayfield(ctx: CanvasRenderingContext2D, alpha: number): void {
    ctx.fillStyle = `rgba(4, 6, 12, ${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, this.upright?.height ?? VIEW_H);
  }

  private hudState(): HudState {
    const p = this.progression;
    const info = this.fever.info();
    return {
      score: this.score,
      best: this.bestAtStart,
      zone: p.zoneIndex,
      zoneCount: ZONES.length,
      zoneName: ZONES[p.zoneIndex].name,
      zoneProgress: p.zoneProgress(),
      nextZoneIn: p.secondsToNextZone(),
      accent: rgba(this.backdrop.accentRgb(), 1),
      rushPhase: p.rushPhase,
      rushTimer: p.rushTimer,
      rushLength: RUSH_LENGTH,
      feverName: info.name,
      feverMult: info.multiplier,
      feverColor: info.color,
      feverProgress: this.fever.progress(),
      feverFlash: this.fever.flash,
      chain: this.combo.getChain(),
      combo: this.combo.getCoinCombo(),
      lives: Math.max(0, this.lives),
      maxLives: MAX_LIVES,
      powerUps: this.activePowerUps,
      zoneFlip: getPlayerSettings().reducedMotion ? 1 : this.zoneFlip,
      time: this.gameTime,
      compact: isSmallScreen(),
      flashes: getPlayerSettings().flashes,
    };
  }
}
