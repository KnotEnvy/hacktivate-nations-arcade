// Mini Breakout — a Floodlight court.
//
// One paddle, one wall of glass tiles, three LED rails. The run is a small
// state machine:
//
//   READY (ball rides the paddle, aim guide, auto-serve at 3s)
//     → PLAYING
//     → LOST beat (1.2s) → READY            … a serve is lost
//     → CLEAR beat (0.4s slow-mo + 1.6s) → READY on the next set
//     → GAMEOVER beat (1.6s) → endGame()    … the last serve is lost
//
// Physics lives in systems/physics.ts (substepped, so nothing tunnels at the
// loop's 0.05s dt clamp); layouts in systems/levels.ts; the chrome in
// systems/HudRenderer.ts. This file wires them together and owns the rules
// for scoring, streaks, power-ups and beats.

import { BaseGame } from '@/games/shared/BaseGame';
import { dimScenery, screenFlash } from '@/games/shared/fx/comfort';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { OwnedBests } from '@/games/shared/save/ownedBests';
import { getPlayerSettings } from '@/lib/playerSettings';
import { roundRectPath, UI } from '@/games/shared/hud/canvasUi';
import type { GameManifest, GameScore, RunPhase } from '@/lib/types';
import {
  ARENA,
  BALL_FLASH_TIME,
  BRICK_DROP_TIME,
  BRICK_PITCH_X,
  BRICK_PITCH_Y,
  BRICK_RAMP,
  BRICK_SHAKE_TIME,
  BREAK_POINTS,
  BRICKS_PER_PICKUP,
  BUILD_START,
  CAPSULE_FALL,
  CAPSULE_H,
  CAPSULE_W,
  CARD_TIME,
  CATCH_TIME,
  BRICK_TOP,
  CLEAR_BEAT,
  CLEAR_POINTS,
  CLEAR_POINTS_PER_LEVEL,
  COURT,
  CRACK_POINTS,
  DROP_CHANCE,
  GAMEOVER_BEAT,
  LOST_BEAT,
  MAX_BALLS,
  MAX_BALL_SPEED,
  MAX_LIVES,
  PADDLE_W,
  PADDLE_WIDE_W,
  RAIL_FLASH_TIME,
  RALLY_CAP,
  RALLY_GAIN,
  RETURN_ENGLISH,
  SERVE_ENGLISH,
  SERVE_TIMEOUT,
  IDLE_PAYS_FOR,
  SLOWMO_SCALE,
  SLOWMO_TIME,
  SLOW_SCALE,
  SLOW_TIME,
  SQUASH_TIME,
  START_LIVES,
  STREAK_COLORS,
  TAP_HOLD,
  TAP_SLOP,
  VIEW_H,
  VIEW_W,
  HUD_BAND,
  WIDEN_TIME,
} from './constants';
import {
  type Ball,
  type Brick,
  type Capsule,
  type Paddle,
  type PowerType,
  makeBall,
  makePaddle,
} from './entities/types';
import {
  type CollisionHandlers,
  type RailSide,
  aimBall,
  launchAngle,
  moveBall,
  paddleOffset,
} from './systems/physics';
import { levelSpeed, makeBricks, requiredLeft } from './systems/levels';
import { Streak } from './systems/streak';
import {
  type ActivePowers,
  POWER_DEFS,
  noPowers,
  pickPower,
} from './systems/powerups';
import { PaddleController } from './systems/PaddleController';
import { ParticleSystem } from './systems/ParticleSystem';
import { ScreenShake } from './systems/ScreenShake';
import { Sfx } from './systems/Sfx';
import { ArenaRenderer, type RailFlash } from './systems/ArenaRenderer';
import { BrickRenderer } from './systems/BrickRenderer';
import { EntityRenderer } from './systems/EntityRenderer';
import {
  type BannerState,
  COIN_TARGET,
  HudRenderer,
  type HudState,
} from './systems/HudRenderer';
import { isSmallScreen, isTouchScreen } from './systems/device';
import { COURT_H, isTall, tallCourt } from './systems/upright';
import type { TallCourt } from './systems/upright';
import {
  drawTallBand,
  drawTallCard,
  drawTallEnd,
  drawThumbPad,
  tallCoinTarget,
  type PadView,
} from './systems/TallHud';

export type BreakoutState = 'ready' | 'playing' | 'lost' | 'clear' | 'gameover';

const KEYS = [
  'ArrowLeft',
  'ArrowRight',
  'KeyA',
  'KeyD',
  'Space',
  'Enter',
  'ArrowUp',
  'KeyW',
] as const;
const LAUNCH_KEYS = ['Space', 'Enter', 'ArrowUp', 'KeyW'] as const;
const HIGH_SCORE_KEY = 'breakout_high_score';

function fmt(n: number): string {
  return Math.floor(n).toLocaleString('en-US');
}

export class BreakoutGame extends BaseGame {
  manifest: GameManifest = {
    id: 'breakout',
    title: 'Neon Bricks',
    thumbnail: '/games/breakout/breakout-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 60,
    tier: 0,
    description: 'Break bricks with a paddle. Clear the board!',
  };

  protected renderBaseHud = false;

  private gameState: BreakoutState = 'ready';
  /** Seconds in the current state (real time). */
  private stateTime = 0;
  private level = 1;
  private lives = START_LIVES;
  private paddle: Paddle = makePaddle();
  private balls: Ball[] = [];
  private bricks: Brick[] = [];
  private capsules: Capsule[] = [];
  private powers: ActivePowers = noPowers();
  private lastDrop: PowerType | null = null;
  private streak = new Streak();
  private highScore = 0;
  private readonly bests = new OwnedBests('breakout');

  // Beats and washes.
  private serveWait = 0;
  /** The next serve waits for the player: the first of every set. */
  private manualServe = true;
  /** When the paddle last actually moved, on the game clock. */
  private movedAt = -Infinity;
  private stillWarned = false;
  /** Which way a dead-centre serve leans (±1), rolled per serve. */
  private serveLean = 1;
  private cardOpen = false;
  private cardAlpha = 0;
  /** The thumb deck's "drag down here": read once dragged, or after 4s. */
  private hintClock = 0;
  private hintRead = false;
  private hintAlpha = 1;
  private slowmo = 0;
  private flash = 0;
  private hurt = 0;
  private dim = 0;
  private banner: BannerState | null = null;
  private clearBonus = 0;
  private clearBeatStarted = false;
  private nextLayoutBuilt = false;
  private railFlashes: RailFlash[] = [];
  private shuttleClock = 0;
  private lastBreak = { x: 400, y: 200 };

  // Run stats. The key names in onGameEnd feed achievements; keep them.
  private bricksDestroyedThisGame = 0;
  private levelsCompletedThisGame = 0;
  private powerupsCollectedThisGame = 0;

  /** False until whatever started the run has been let go. */
  private armed = false;
  /** Whether input counts on this frame (see `armed`). */
  private live = false;
  private touchScreen = false;
  private compact = false;
  private tracker = new PressTracker();
  private controller = new PaddleController();
  private particles = new ParticleSystem();
  private shake = new ScreenShake();
  private sfx = new Sfx(() => this.services?.audio);
  private arena = new ArenaRenderer();
  private brickArt = new BrickRenderer();
  private art = new EntityRenderer();
  private hud = new HudRenderer();

  /** An upright phone's tall canvas. Changes only where things are drawn. */
  private get tall(): boolean {
    return isTall(this.canvas.height);
  }

  private handlers: CollisionHandlers = {
    wall: (side, x, y) => this.onRail(side, x, y),
    paddle: ball => this.onPaddle(ball),
    brick: (ball, brick) => this.onBrick(ball, brick),
  };

  // ======================================================= lifecycle ====

  protected onInit(): void {
    this.highScore = parseInt(this.bests.read(HIGH_SCORE_KEY) ?? '', 10) || 0;
    this.touchScreen = isTouchScreen();
    this.compact = isSmallScreen();
    // Popups are read at half size on a phone.
    this.particles.textScale = this.compact ? 1.8 : 1;
    // The end is sounded from onGameEnd, in this court's own voice.
    this.endGameSound = null;
    this.arena.build();
    this.hud.build(this.compact);
    this.resetRun();
  }

  protected onRestart(): void {
    this.resetRun();
  }

  protected onResume(): void {
    // The key that resumed must be let go before it can serve.
    this.armed = false;
  }

  /** Everything back to the first serve of a fresh run. */
  private resetRun(): void {
    this.level = 1;
    this.lives = START_LIVES;
    this.powers = noPowers();
    this.lastDrop = null;
    this.streak.clear();
    this.capsules = [];
    this.particles.clear();
    this.shake.stop();
    this.sfx.reset();
    this.tracker.reset();
    this.armed = false;
    this.paddle = makePaddle();
    this.controller.reset(this.paddle);
    this.slowmo = 0;
    this.flash = 0;
    this.hurt = 0;
    this.dim = 0;
    this.banner = null;
    this.clearBonus = 0;
    this.clearBeatStarted = false;
    this.nextLayoutBuilt = false;
    this.railFlashes = [];
    this.shuttleClock = 0;
    this.manualServe = true;
    this.movedAt = -Infinity;
    this.stillWarned = false;
    this.bricksDestroyedThisGame = 0;
    this.levelsCompletedThisGame = 0;
    this.powerupsCollectedThisGame = 0;
    this.bricks = makeBricks(this.level, true);
    this.cardOpen = true;
    this.cardAlpha = 0;
    this.hintClock = 0;
    this.hintRead = false;
    this.hintAlpha = 1;
    this.enterReady();
  }

  private enterReady(): void {
    this.gameState = 'ready';
    this.stateTime = 0;
    this.serveWait = 0;
    this.stillWarned = false;
    this.serveLean = Math.random() < 0.5 ? -1 : 1;
    this.streak.reset();
    this.balls = [this.ballOnPaddle(0, levelSpeed(this.level))];
  }

  private ballOnPaddle(offset: number, speed: number): Ball {
    const p = this.paddle;
    const b = makeBall(p.cx, p.y);
    b.stuck = true;
    b.stuckOffset = offset;
    b.speed = speed;
    b.x = p.cx + (offset * p.w) / 2;
    b.y = p.y - b.r - 0.5;
    return b;
  }

  // ========================================================== update ====

  protected runPhase(): RunPhase {
    return this.gameState === 'gameover' ? 'decided' : 'play';
  }

  protected onUpdate(dt: number): void {
    // Upright, the canvas shows smaller still, and the phone can turn mid-run.
    this.particles.textScale = this.tall ? 2.6 : this.compact ? 1.8 : 1;
    this.particles.coinScale = this.tall ? 2.4 : 1;
    this.particles.size = this.tall ? 1.7 : this.compact ? 1.3 : 1;
    this.tracker.update(this.services.input, KEYS, dt);
    // A key or finger still down from the Start button is not an input, and
    // neither is letting it go.
    this.live = this.armed;
    this.armed ||= !this.anythingHeld();
    const sim = this.slowmo > 0 ? dt * SLOWMO_SCALE : dt;

    if (this.gameState !== 'gameover') {
      this.movePaddle(dt);
      this.moveShuttles(sim);
    }

    switch (this.gameState) {
      case 'ready':
        this.updateReady(dt);
        break;
      case 'playing':
        this.updatePlaying(dt, sim);
        break;
      case 'lost':
        this.stateTime += dt;
        if (this.stateTime >= LOST_BEAT) {
          // Mid-set the court keeps moving: this serve counts itself down.
          this.manualServe = false;
          this.enterReady();
        }
        break;
      case 'clear':
        this.updateClear(dt, sim);
        break;
      case 'gameover':
        this.stateTime += dt;
        this.dim = Math.min(1, this.stateTime / GAMEOVER_BEAT);
        if (this.stateTime >= GAMEOVER_BEAT) this.endGame();
        break;
    }

    this.updateEffects(dt, sim);
  }

  private anythingHeld(): boolean {
    const input = this.services.input;
    return (
      KEYS.some(code => input.isKeyPressed(code)) ||
      input.isMousePressed(0) ||
      input.getTouches().length > 0
    );
  }

  private launchPressed(): boolean {
    if (!this.live) return false;
    const t = this.tracker;
    return (
      t.anyJustPressed(LAUNCH_KEYS) ||
      (t.pointerJustPressed() && !t.isTouch()) ||
      // A tap serves; a finger that dragged the paddle does not.
      (t.isTouch() && t.tapped(TAP_HOLD, TAP_SLOP) && !this.controller.dragged)
    );
  }

  private movePaddle(dt: number): void {
    const p = this.paddle;
    const target = this.powers.widen > 0 ? PADDLE_WIDE_W : PADDLE_W;
    p.targetW = target;
    p.w += (target - p.w) * Math.min(1, dt * 10);
    if (this.live) {
      const from = p.cx;
      this.controller.update(
        p,
        this.services.input,
        this.tracker,
        dt,
        ARENA.left,
        ARENA.right
      );
      if (Math.abs(p.cx - from) > 0.5) this.movedAt = this.gameTime;
    }
    for (const b of this.balls) {
      if (!b.stuck) continue;
      b.x = p.cx + (b.stuckOffset * p.w) / 2;
      b.y = p.y - b.r - 0.5;
    }
  }

  /**
   * The shuttle row slides BEFORE the balls move, so a brick that slides
   * onto a ball is resolved by this frame's collision pass instead of being
   * left overlapping it.
   */
  private moveShuttles(sim: number): void {
    this.shuttleClock += sim;
    for (const b of this.bricks) {
      if (b.drift > 0) {
        b.x = b.baseX + Math.sin(this.shuttleClock * 0.9) * b.drift;
      }
    }
  }

  private updateReady(dt: number): void {
    this.stateTime += dt;
    // A finger or button on the court is still aiming: the count starts again
    // when it lifts, so letting go of a drag never serves by itself.
    const input = this.services.input;
    const aiming = input.isMousePressed(0) || input.getTouches().length > 0;
    this.serveWait = aiming ? 0 : this.serveWait + dt;
    const launch = this.launchPressed();
    if (
      this.cardOpen &&
      (launch || this.controller.moved || this.stateTime >= CARD_TIME)
    ) {
      this.cardOpen = false;
    }
    if (launch || (!this.manualServe && this.serveWait >= SERVE_TIMEOUT)) {
      this.releaseStuck();
      this.gameState = 'playing';
      this.stateTime = 0;
    }
  }

  /** Send every riding ball off along its aim. */
  private releaseStuck(): void {
    const p = this.paddle;
    let any = false;
    for (const b of this.balls) {
      if (!b.stuck) continue;
      any = true;
      b.stuck = false;
      b.stuckTime = 0;
      aimBall(
        b,
        launchAngle(b.stuckOffset, p.vx, SERVE_ENGLISH, this.serveLean),
        b.speed
      );
      b.y = p.y - b.r - 1;
      b.trail = [];
      this.particles.ring(b.x, b.y, 4, 26, COURT.mint, 0.25);
    }
    if (any) this.sfx.play('serve', this.gameTime, 0.1);
  }

  private updatePlaying(dt: number, sim: number): void {
    this.stateTime += dt;

    let stuck = false;
    let overdue = false;
    for (const b of this.balls) {
      if (!b.stuck) continue;
      stuck = true;
      b.stuckTime += dt;
      if (b.stuckTime >= SERVE_TIMEOUT) overdue = true;
    }
    if (stuck && (this.launchPressed() || overdue || this.powers.catch <= 0)) {
      this.releaseStuck();
    }

    const ballDt = sim * (this.powers.slow > 0 ? SLOW_SCALE : 1);
    for (const b of this.balls) {
      moveBall(b, ballDt, ARENA, this.paddle, this.bricks, this.handlers);
    }

    if (requiredLeft(this.bricks) === 0) {
      this.startClear();
      return;
    }

    const before = this.balls.length;
    let lastOut: Ball | null = null;
    this.balls = this.balls.filter(b => {
      if (b.y - b.r <= VIEW_H) return true;
      lastOut = b;
      return false;
    });
    if (this.balls.length === 0 && before > 0) {
      this.loseServe(lastOut);
      return;
    }
    if (this.balls.length < before) {
      this.sfx.play('drain', this.gameTime, 0.1, 0.7);
    }

    this.updateCapsules(sim);
    this.powers.widen = Math.max(0, this.powers.widen - sim);
    this.powers.slow = Math.max(0, this.powers.slow - sim);
    this.powers.catch = Math.max(0, this.powers.catch - sim);
  }

  // ======================================================= collisions ====

  private onRail(side: RailSide, x: number, y: number): void {
    const pos = side === 'top' ? x : y;
    this.railFlashes.push({ side, pos, t: RAIL_FLASH_TIME });
    if (this.railFlashes.length > 8) this.railFlashes.shift();
    const dx = side === 'left' ? 1 : side === 'right' ? -1 : 0;
    const dy = side === 'top' ? 1 : 0;
    this.particles.sparks(x, y, COURT.mintBright, 3, dx, dy);
    this.sfx.play('bounce', this.gameTime, 0.06, 0.55);
  }

  private rallyCeiling(): number {
    return Math.min(MAX_BALL_SPEED, levelSpeed(this.level) * RALLY_CAP);
  }

  private onPaddle(ball: Ball): void {
    const p = this.paddle;
    const speed = Math.min(
      this.rallyCeiling(),
      Math.hypot(ball.vx, ball.vy) * (1 + RALLY_GAIN)
    );
    this.streak.reset();
    p.squash = SQUASH_TIME;
    ball.flash = BALL_FLASH_TIME;
    this.quake(1 + (2.5 * speed) / MAX_BALL_SPEED, 0.08);
    this.particles.sparks(ball.x, p.y, COURT.mint, 4, 0, -1);
    this.sfx.play('bounce', this.gameTime, 0.04);

    if (this.powers.catch > 0) {
      ball.stuck = true;
      ball.stuckOffset = paddleOffset(ball, p) * 0.9;
      ball.stuckTime = 0;
      ball.speed = speed;
      ball.vx = 0;
      ball.vy = 0;
      ball.y = p.y - ball.r - 0.5;
      ball.trail = [];
      return;
    }
    // A centre hit keeps travelling the way it came rather than going dead
    // vertical (see MIN_OFF_VERTICAL).
    const lean = ball.vx < 0 ? -1 : 1;
    aimBall(
      ball,
      launchAngle(paddleOffset(ball, p), p.vx, RETURN_ENGLISH, lean),
      speed
    );
    ball.y = p.y - ball.r - 0.01;
  }

  private onBrick(ball: Ball, b: Brick): void {
    if (this.streak.hit()) {
      const m = this.streak.mult;
      this.particles.popup(
        ball.x,
        ball.y - 18,
        `STREAK x${m}`,
        STREAK_COLORS[m - 1],
        16
      );
    }
    b.shake = BRICK_SHAKE_TIME;
    b.flash = 0.1;

    if (this.powers.blast) {
      this.powers.blast = false;
      this.detonate(b);
      return;
    }
    if (b.armored && this.streak.mult < 3) {
      // Steel shrugs off anything below a x3 streak.
      this.particles.sparks(ball.x, ball.y, '#e3e8f3', 7);
      this.sfx.play('steel', this.gameTime, 0.05);
      return;
    }
    b.hp -= 1;
    if (b.hp > 0) {
      this.score += CRACK_POINTS;
      this.particles.sparks(ball.x, ball.y, b.color, 5);
      this.particles.popup(
        b.x + b.w / 2,
        b.y,
        `+${CRACK_POINTS}`,
        UI.inkMuted,
        11
      );
      this.sfx.play('crack', this.gameTime, 0.04);
      return;
    }
    this.breakBrick(b);
  }

  private breakBrick(b: Brick): void {
    b.alive = false;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    this.lastBreak = { x: cx, y: cy };
    this.bricksDestroyedThisGame += 1;
    const mult = this.streak.mult;
    const points = BREAK_POINTS * mult;
    this.score += points;
    if (this.bricksDestroyedThisGame % BRICKS_PER_PICKUP === 0) {
      // Standing still earns nothing: a parked paddle would otherwise bank
      // whatever the ball happens to do on its own.
      if (this.gameTime - this.movedAt <= IDLE_PAYS_FOR) {
        this.pickups += 1;
        const to = this.coinTarget();
        this.particles.coin(cx, cy, to.x, to.y);
      } else if (!this.stillWarned) {
        this.stillWarned = true;
        this.particles.popup(
          this.paddle.cx,
          this.paddle.y - 24,
          'MOVE TO EARN COINS',
          UI.inkMuted,
          this.compact && !this.tall ? 22 : 13
        );
      }
    }
    this.particles.shards(cx, cy, b.w, b.h, b.color);
    this.particles.popup(
      cx,
      b.y - 2,
      `+${points}`,
      mult > 1 ? STREAK_COLORS[mult - 1] : '#ffffff',
      mult > 1 ? 14 : 12
    );
    this.sfx.play('brick', this.gameTime, 0.05);
    this.quake(3, 0.12);
    this.maybeDrop(b);
    this.services?.analytics?.trackFeatureUsage?.('breakout_brick_break', {
      level: this.level,
    });
  }

  /** The coin readout, in the court's own coordinates. */
  private coinTarget(): { x: number; y: number } {
    if (!this.tall) return COIN_TARGET;
    const court = tallCourt(this.canvas.height);
    const at = tallCoinTarget(court);
    return { x: at.x, y: (at.y - court.shift) / court.stretch };
  }

  /** BLAST: the brick that was hit and everything touching it goes. */
  private detonate(center: Brick): void {
    const cx = center.x + center.w / 2;
    const cy = center.y + center.h / 2;
    this.particles.ring(cx, cy, 8, 120, COURT.pink, 0.45);
    this.particles.ring(cx, cy, 4, 70, '#ffffff', 0.3);
    this.particles.sparks(cx, cy, COURT.pink, 16);
    this.sfx.play('blast', this.gameTime, 0.05);
    this.quake(6, 0.22);
    for (const b of this.bricks) {
      if (!b.alive) continue;
      const dx = Math.abs(b.x + b.w / 2 - cx);
      const dy = Math.abs(b.y + b.h / 2 - cy);
      if (dx <= BRICK_PITCH_X * 1.2 && dy <= BRICK_PITCH_Y * 1.2) {
        this.breakBrick(b);
      }
    }
  }

  // ======================================================== power-ups ====

  private maybeDrop(b: Brick): void {
    if (this.gameState !== 'playing' || this.capsules.length >= 3) return;
    if (requiredLeft(this.bricks) === 0) return;
    if (Math.random() >= DROP_CHANCE) return;
    const type = pickPower(this.lastDrop, Math.random);
    this.lastDrop = type;
    this.capsules.push({
      x: b.x + b.w / 2,
      y: b.y + b.h / 2,
      vy: CAPSULE_FALL,
      type,
      age: 0,
    });
  }

  private updateCapsules(sim: number): void {
    const p = this.paddle;
    const left = p.cx - p.w / 2;
    this.capsules = this.capsules.filter(c => {
      c.age += sim;
      c.y += c.vy * sim;
      if (c.y - CAPSULE_H / 2 > VIEW_H) return false;
      const caught =
        c.y + CAPSULE_H / 2 >= p.y &&
        c.y - CAPSULE_H / 2 <= p.y + p.h &&
        c.x + CAPSULE_W / 2 >= left &&
        c.x - CAPSULE_W / 2 <= left + p.w;
      if (caught) this.collect(c);
      return !caught;
    });
  }

  private collect(c: Capsule): void {
    const def = POWER_DEFS[c.type];
    this.powerupsCollectedThisGame += 1;
    this.sfx.play('powerup', this.gameTime, 0.05);
    this.particles.ring(c.x, this.paddle.y, 6, 48, def.color, 0.35);
    this.particles.ring(this.paddle.cx, this.paddle.y, 10, 96, def.color, 0.45);
    this.particles.spray(c.x, this.paddle.y, def.color, 10);
    this.particles.popup(c.x, this.paddle.y - 26, def.label, def.color, 18);
    switch (c.type) {
      case 'widen':
        this.powers.widen = WIDEN_TIME;
        break;
      case 'slow':
        this.powers.slow = SLOW_TIME;
        break;
      case 'catch':
        this.powers.catch = CATCH_TIME;
        break;
      case 'blast':
        this.powers.blast = true;
        break;
      case 'life':
        this.lives = Math.min(MAX_LIVES, this.lives + 1);
        break;
      case 'multi':
        this.splitBalls();
        break;
    }
  }

  /** MULTI: two more balls fan out of the first one in play. */
  private splitBalls(): void {
    const src = this.balls.find(b => !b.stuck) ?? this.balls[0];
    if (!src) return;
    const speed = Math.max(src.speed, Math.hypot(src.vx, src.vy));
    const base = src.stuck ? 0 : Math.atan2(src.vx, -src.vy);
    for (const spread of [-0.4, 0.4]) {
      if (this.balls.length >= MAX_BALLS) break;
      const b = makeBall(src.x, src.y);
      aimBall(b, base + spread, speed);
      if (src.vy > 0 && !src.stuck) b.vy = Math.abs(b.vy);
      b.speed = speed;
      this.balls.push(b);
    }
  }

  // ============================================================ beats ====

  private loseServe(last: Ball | null): void {
    this.lives -= 1;
    this.streak.reset();
    this.powers = noPowers();
    this.capsules = [];
    this.hurt = 1;
    this.quake(8, 0.35);
    const x = last ? last.x : this.paddle.cx;
    this.particles.sparks(x, VIEW_H - 6, UI.bad, 14, 0, -1);
    this.particles.ring(x, VIEW_H - 6, 6, 70, UI.bad, 0.4);
    this.sfx.play('lost', this.gameTime, 0);
    this.stateTime = 0;
    if (this.lives > 0) {
      this.gameState = 'lost';
      this.banner = {
        title: 'BALL OUT',
        // The next ball comes out of the spares.
        sub:
          this.lives === 1
            ? 'LAST BALL'
            : `${this.lives - 1} SPARE${this.lives === 2 ? '' : 'S'} LEFT`,
        accent: UI.bad,
        t: 0,
        dur: LOST_BEAT,
      };
    } else {
      this.gameState = 'gameover';
      this.banner = {
        title: 'MATCH OVER',
        sub: `FINAL ${fmt(this.score)} · SET ${this.level}`,
        accent: UI.bad,
        t: 0,
        dur: GAMEOVER_BEAT,
      };
    }
  }

  private startClear(): void {
    this.gameState = 'clear';
    this.stateTime = 0;
    this.slowmo = SLOWMO_TIME;
    this.flash = 1;
    this.clearBeatStarted = false;
    this.nextLayoutBuilt = false;
    this.levelsCompletedThisGame += 1;
    this.clearBonus = CLEAR_POINTS + CLEAR_POINTS_PER_LEVEL * this.level;
    this.score += this.clearBonus;
    this.particles.ring(
      this.lastBreak.x,
      this.lastBreak.y,
      10,
      260,
      '#ffffff',
      0.5
    );
    this.particles.ring(
      this.lastBreak.x,
      this.lastBreak.y,
      6,
      150,
      COURT.mint,
      0.42
    );
    this.particles.firework(this.lastBreak.x, this.lastBreak.y, COURT.mint);
    this.services?.analytics?.trackFeatureUsage?.('breakout_level_clear', {
      level: this.level,
      score: this.score,
    });
  }

  private updateClear(dt: number, sim: number): void {
    this.stateTime += dt;
    if (!this.clearBeatStarted) {
      // The slow-mo tail: the ball keeps flying, but nothing can be lost.
      const ballDt = sim * (this.powers.slow > 0 ? SLOW_SCALE : 1);
      for (const b of this.balls) {
        moveBall(b, ballDt, ARENA, this.paddle, this.bricks, this.handlers);
      }
      this.balls = this.balls.filter(b => b.y - b.r <= VIEW_H);
      if (this.stateTime >= SLOWMO_TIME) this.beginClearBeat();
      return;
    }
    const beat = this.stateTime - SLOWMO_TIME;
    if (!this.nextLayoutBuilt && beat >= BUILD_START) {
      this.level += 1;
      this.bricks = makeBricks(this.level, true);
      this.streak.newLevel();
      this.nextLayoutBuilt = true;
    }
    if (beat >= CLEAR_BEAT) {
      this.manualServe = true;
      this.enterReady();
    }
  }

  private beginClearBeat(): void {
    this.clearBeatStarted = true;
    this.balls = [];
    this.capsules = [];
    this.powers = noPowers();
    // Steel left standing goes with the set; it does not count as broken.
    for (const b of this.bricks) {
      if (!b.alive) continue;
      b.alive = false;
      this.particles.shards(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h, b.color);
    }
    this.banner = {
      title: `SET ${this.level} CLEAR`,
      sub: `+${fmt(this.clearBonus)} BONUS · ${fmt(this.score)} · BEST STREAK ${this.streak.levelBest}`,
      accent: COURT.mint,
      t: 0,
      dur: CLEAR_BEAT,
    };
    if (!getPlayerSettings().reducedMotion) {
      this.particles.confetti(
        [...BRICK_RAMP, COURT.mint, '#ffffff'],
        ARENA.left + 20,
        ARENA.right - 20,
        140
      );
      this.particles.celebrate(
        [BRICK_RAMP[0], BRICK_RAMP[4], BRICK_RAMP[7], COURT.mint],
        ARENA.left + 40,
        ARENA.right - 40,
        BRICK_TOP + 10,
        BRICK_TOP + 170
      );
    }
    this.sfx.play('clear', this.gameTime, 0);
  }

  /** Screen shake at the player's chosen strength. */
  private quake(intensity: number, duration: number): void {
    const scale = getPlayerSettings().screenShake;
    if (scale > 0) this.shake.shake(intensity * scale, duration);
  }

  /** Timers, animations and washes: all of it advances here, never in render. */
  private updateEffects(dt: number, sim: number): void {
    this.particles.update(sim);
    this.shake.update(dt);
    this.streak.update(dt);

    for (const f of this.railFlashes) f.t -= dt;
    this.railFlashes = this.railFlashes.filter(f => f.t > 0);

    for (const b of this.bricks) {
      if (b.shake > 0) b.shake = Math.max(0, b.shake - dt);
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
      if (b.enter < 1) {
        if (b.enterDelay > 0) {
          b.enterDelay -= dt;
          if (b.enterDelay <= 0) {
            b.enter = Math.min(1, -b.enterDelay / BRICK_DROP_TIME);
            b.enterDelay = 0;
          }
        } else {
          b.enter = Math.min(1, b.enter + dt / BRICK_DROP_TIME);
        }
      }
    }

    const p = this.paddle;
    if (p.squash > 0) p.squash = Math.max(0, p.squash - dt);

    const trailLen = 9 + 4 * (this.streak.mult - 1);
    for (const b of this.balls) {
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
      if (b.stuck) {
        b.trail = [];
        continue;
      }
      const last = b.trail[b.trail.length - 1];
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) > 3) {
        b.trail.push({ x: b.x, y: b.y });
      }
      while (b.trail.length > trailLen) b.trail.shift();
    }

    if (this.slowmo > 0) this.slowmo = Math.max(0, this.slowmo - dt);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.hurt = Math.max(0, this.hurt - dt * 1.1);
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t >= this.banner.dur) this.banner = null;
    }
    const cardTarget = this.cardOpen && this.gameState === 'ready' ? 1 : 0;
    this.cardAlpha += (cardTarget - this.cardAlpha) * Math.min(1, dt * 12);
    if (this.cardAlpha < 0.01 && cardTarget === 0) this.cardAlpha = 0;
    // Help leaves once it has been used, or after four seconds on show.
    if (!this.cardOpen) this.hintClock += dt;
    this.hintRead ||= this.controller.dragged || this.hintClock >= 4;
    this.hintAlpha = this.hintRead ? Math.max(0, this.hintAlpha - dt * 3) : 1;
  }

  // ========================================================== render ====

  private hudState(): HudState {
    return {
      compact: this.compact,
      blink: getPlayerSettings().flashes,
      score: this.score,
      best: Math.max(this.highScore, this.score),
      coins: this.getScore().coinsEarned,
      level: this.level,
      ballsInPlay: this.gameState === 'ready' ? 1 : this.balls.length,
      lives: this.lives,
      maxLives: MAX_LIVES,
      streak: this.streak.count,
      streakMult: this.streak.mult,
      streakPulse: this.streak.pulse,
      powers: this.powers,
      time: this.gameTime,
    };
  }

  /** Hand every renderer the stretch the court is drawn at this frame. */
  private stretchTo(court: TallCourt | null): number {
    const sy = court?.stretch ?? 1;
    this.arena.sy = sy;
    this.arena.level = this.level;
    this.brickArt.sy = sy;
    this.art.sy = sy;
    this.art.labelSize = court ? 28 : this.compact ? 18 : 11;
    this.particles.sy = sy;
    return sy;
  }

  /** How strongly the rails run their lights for a cleared set, 0..1. */
  private lapStrength(): number {
    if (this.gameState !== 'clear' || !this.clearBeatStarted) return 0;
    const t = this.stateTime - SLOWMO_TIME;
    return Math.max(0, Math.min(1, t / 0.15, (CLEAR_BEAT - t) / 0.3));
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const o = this.shake.getOffset();
    const court = this.tall ? tallCourt(this.canvas.height) : null;
    const sy = this.stretchTo(court);
    if (court) {
      ctx.fillStyle = COURT.void;
      ctx.fillRect(0, 0, VIEW_W, court.height);
    }
    ctx.save();
    ctx.translate(o.x, o.y + (court?.shift ?? 0));
    if (court) {
      ctx.beginPath();
      ctx.rect(0, HUD_BAND * sy, VIEW_W, COURT_H * sy);
      ctx.clip();
    }
    this.arena.drawFloor(ctx);
    dimScenery(ctx, 0, 0, VIEW_W, VIEW_H * sy, 0.5);
    if (getPlayerSettings().flashes) {
      this.arena.drawFlashes(ctx, this.railFlashes);
    }
    this.arena.drawLap(ctx, this.stateTime - SLOWMO_TIME, this.lapStrength());
    if (this.lives === 1 && this.gameState !== 'gameover') {
      this.arena.drawLastBall(ctx, this.gameTime);
    }
    // Clip to the court so a set dropping in comes from behind the far rail
    // and never crosses into the band.
    ctx.save();
    ctx.beginPath();
    ctx.rect(ARENA.left, ARENA.top * sy, ARENA.right - ARENA.left, VIEW_H * sy);
    ctx.clip();
    this.brickArt.draw(ctx, this.bricks);
    if (this.gameState === 'playing' && requiredLeft(this.bricks) <= 3) {
      this.brickArt.beacon(ctx, this.bricks, this.gameTime);
    }
    ctx.restore();
    this.particles.render(ctx);
    for (const c of this.capsules) this.art.capsule(ctx, c);
    this.art.paddle(ctx, this.paddle, this.powers.catch > 0, this.gameTime);
    this.drawHurtOutline(ctx, sy);

    const look = {
      color: STREAK_COLORS[this.streak.mult - 1],
      blastArmed: this.powers.blast,
      time: this.gameTime,
    };
    for (const b of this.balls) this.art.ball(ctx, b, look);
    for (const b of this.balls) {
      if (!b.stuck) continue;
      // No countdown ring on a serve that waits for the player.
      const waited =
        this.gameState !== 'ready'
          ? b.stuckTime
          : this.manualServe
            ? null
            : this.serveWait;
      const angle = launchAngle(
        b.stuckOffset,
        this.paddle.vx,
        SERVE_ENGLISH,
        this.serveLean
      );
      this.art.aim(ctx, b, angle, waited, COURT.mint);
    }
    ctx.restore();
  }

  /** With flashes off a lost ball is a red box round the paddle, not a wash. */
  private drawHurtOutline(ctx: CanvasRenderingContext2D, sy: number): void {
    if (this.hurt <= 0 || getPlayerSettings().flashes) return;
    const p = this.paddle;
    ctx.save();
    ctx.strokeStyle = UI.bad;
    ctx.lineWidth = 4;
    roundRectPath(
      ctx,
      p.cx - p.w / 2 - 8,
      p.y * sy - 8,
      p.w + 16,
      p.h * sy + 16,
      10
    );
    ctx.stroke();
    ctx.restore();
  }

  protected onRenderUI(ctx: CanvasRenderingContext2D): void {
    const words = { compact: this.compact, touch: this.touchScreen };
    const court = this.tall ? tallCourt(this.canvas.height) : null;
    const sy = this.stretchTo(court);
    // Upright, the washes belong to the court, drawn as tall as it is.
    ctx.save();
    if (court) {
      ctx.beginPath();
      ctx.rect(0, court.courtY, VIEW_W, court.thumbY - court.courtY);
      ctx.clip();
      ctx.translate(0, court.shift);
      ctx.scale(1, sy);
    }
    this.hud.overlays(ctx, {
      hurt: screenFlash(this.hurt),
      flash: screenFlash(this.flash),
      slowmo: screenFlash(this.slowmo / SLOWMO_TIME),
      dim: this.dim,
    });
    ctx.restore();
    if (this.banner) {
      // The strip keeps its own shape and sits where the court's middle is.
      ctx.save();
      if (court) ctx.translate(0, court.shift + 366 * (sy - 1));
      this.hud.banner(ctx, this.banner, this.compact, this.tall);
      ctx.restore();
    }
    if (court) {
      const stuck = this.balls.some(b => b.stuck);
      const pad: PadView = {
        paddleX: this.paddle.cx,
        paddleW: this.paddle.w,
        verb: stuck ? (this.gameState === 'ready' ? 'SERVE' : 'RELEASE') : null,
        card: this.cardAlpha,
        hint: this.hintAlpha,
        level: this.level,
        touch: this.touchScreen,
      };
      drawTallBand(ctx, this.hudState(), court);
      drawThumbPad(ctx, court, pad);
      drawTallCard(ctx, court, pad);
      ctx.save();
      ctx.translate(0, court.shift);
      this.particles.renderOverlay(ctx);
      ctx.restore();
      return;
    }
    if (this.cardAlpha > 0) {
      this.hud.serveCard(ctx, this.cardAlpha, this.level, words);
    } else if (this.balls.some(b => b.stuck)) {
      const verb = this.gameState === 'ready' ? 'SERVE' : 'RELEASE';
      this.hud.servePrompt(
        ctx,
        this.paddle.cx,
        this.paddle.y + 36,
        1,
        verb,
        words
      );
    }
    this.hud.band(ctx, this.hudState());
    this.particles.renderOverlay(ctx);
  }

  /** The court as it stood at the final whistle, dimmed under the summary. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    // Upright, the court stands where it was played, behind one large card.
    const court = this.tall ? tallCourt(this.canvas.height) : null;
    const sy = this.stretchTo(court);
    ctx.save();
    if (court) {
      ctx.fillStyle = COURT.void;
      ctx.fillRect(0, 0, VIEW_W, this.canvas.height);
      ctx.translate(0, court.shift);
      ctx.beginPath();
      ctx.rect(0, HUD_BAND * sy, VIEW_W, COURT_H * sy);
      ctx.clip();
    }
    this.arena.drawFloor(ctx);
    this.brickArt.draw(ctx, this.bricks, false);
    this.art.paddle(ctx, this.paddle, false, this.gameTime);
    ctx.scale(1, sy);
    this.hud.overlays(ctx, { hurt: 0, flash: 0, slowmo: 0, dim: 1 });
    ctx.restore();
    if (court) {
      drawTallEnd(
        ctx,
        court.courtY + (court.thumbY - court.courtY) / 2,
        this.level,
        this.bricksDestroyedThisGame
      );
    } else {
      this.hud.band(ctx, this.hudState());
    }
  }

  // ============================================================= end ====

  protected onGameEnd(finalScore: GameScore): void {
    // Leaving the cabinet (destroy) is not a defeat: no sting.
    if (this.endGameOutcome !== 'abandoned') {
      this.sfx.play('over', this.gameTime, 0);
    }
    const prev = parseInt(this.bests.read(HIGH_SCORE_KEY) ?? '', 10) || 0;
    if (finalScore.score > prev) {
      this.bests.write(HIGH_SCORE_KEY, String(finalScore.score));
    }
    this.highScore = Math.max(this.highScore, finalScore.score);

    this.extendedGameData = {
      bricks_broken: this.bricksDestroyedThisGame,
      levels_cleared: this.levelsCompletedThisGame,
      powerups_collected: this.powerupsCollectedThisGame,
      total_bricks_broken: this.bricksDestroyedThisGame,
      max_level: this.level,
      final_lives: this.lives,
    };

    const track = (key: string, value: number) =>
      this.services?.analytics?.trackGameSpecificStat?.('breakout', key, value);
    track('bricks_broken', this.bricksDestroyedThisGame);
    track('levels_cleared', this.levelsCompletedThisGame);
    track('powerups_collected', this.powerupsCollectedThisGame);
    track('total_bricks_broken', this.bricksDestroyedThisGame);
    track('max_level', this.level);
  }
}
