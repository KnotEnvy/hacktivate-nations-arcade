// ===== src/games/snake/SnakeGame.ts =====
//
// Snake, by (the imagined) Mosslight: a terrarium, a hatchling, apples.
//
// The run: READY (a card naming the controls; the first turn, a tap or
// two seconds starts it) → PLAYING → HIT (a half-second freeze, then the
// snake hatches again at the centre and waits for a turn) → DYING (the
// body pops head to tail, the bed goes red) → endGame(). The rules live in
// small modules under systems/ so tests can pin them; this file wires them
// together and owns the state machine.

import { BaseGame } from '@/games/shared/BaseGame';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { OwnedBests } from '@/games/shared/save/ownedBests';
import { UI } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, RunPhase } from '@/lib/types';
import {
  BOARD_X,
  BOARD_Y,
  CANVAS_H,
  CANVAS_W,
  CELL,
  COIN_INTERVAL,
  COIN_LIFETIME,
  COIN_POINTS,
  COLS,
  DEATH_HOLD,
  DEATH_POP_TIME,
  FOOD_POINTS,
  HIT_STOP,
  LENGTH_MILESTONE,
  MAGNET_RANGE,
  MAX_COINS,
  MAX_LIVES,
  MAX_POWERUPS,
  PAL,
  POWER_GRACE,
  POWERUP_INTERVAL,
  POWERUP_LIFETIME,
  POWERUP_POINTS,
  READY_AUTO_START,
  RESPAWN_INVULNERABILITY,
  RESPAWN_WAIT,
  ROWS,
  START_LENGTH,
} from './constants';
import { BoardRenderer, clipToBoard } from './systems/BoardRenderer';
import { ComboSystem } from './systems/ComboSystem';
import {
  drawBottomBand,
  drawReadyCard,
  drawRibbon,
  drawTallBands,
  drawTallEnd,
  drawTopHud,
  HudState,
  Ribbon,
} from './systems/HudRenderer';
import {
  boardMatrix,
  tallLayout,
  TURNED_DIR,
  type Tall,
} from './systems/Layout';
import { isSmallScreen, isTouchScreen } from './systems/device';
import { SFX } from './systems/sfx';
import {
  PACE_TIERS,
  applesToNextPace,
  paceProgress,
  paceTierFor,
  stepRate,
} from './systems/Pace';
import { ParticleSystem } from './systems/ParticleSystem';
import { drawPlayfield, PlayfieldView } from './systems/Playfield';
import {
  Cell,
  inBounds,
  layoutRespawn,
  openRoom,
  respawnFacing,
} from './systems/Respawn';
import { ScreenShake } from './systems/ScreenShake';
import { DIR_VEC, Dir, OPPOSITE, TurnQueue } from './systems/TurnQueue';
import { Coin } from './entities/Coin';
import { Food } from './entities/Food';
import {
  POWERUP_CONFIGS,
  POWERUP_TYPES,
  PowerUp,
  SnakePowerUpType,
} from './entities/PowerUp';

export type SnakeState =
  | 'ready'
  | 'playing'
  | 'hit'
  | 'respawn'
  | 'dying'
  | 'ended';

export interface ActivePowerUp {
  type: SnakePowerUpType;
  duration: number;
  maxDuration: number;
}

/**
 * A pickup the rules have already taken but the picture has not: the drawn
 * head trails the logical head by up to one step, so the apple stays on
 * screen until the mouth reaches it, and its burst, popup and sound fire
 * then rather than a cell early.
 */
export interface Morsel {
  kind: 'apple' | 'coin' | 'powerup';
  x: number;
  y: number;
  /** Where a magnet-pulled coin slides in from. */
  fromX: number;
  fromY: number;
  type: SnakePowerUpType | null;
  left: number;
  total: number;
  text: string;
  /** The feast count if this bite hit a milestone, else 0. */
  milestone: number;
}

const KEYMAP: ReadonlyArray<[Dir, readonly string[]]> = [
  ['up', ['ArrowUp', 'KeyW']],
  ['down', ['ArrowDown', 'KeyS']],
  ['left', ['ArrowLeft', 'KeyA']],
  ['right', ['ArrowRight', 'KeyD']],
];
const KEY_CODES = KEYMAP.flatMap(([, codes]) => codes);
const SWIPE_PX = 22;
/** The mouth covers a pickup about this far into the step that took it. */
const BITE_AT = 0.6;
const HUNGRY_AFTER = 8;
const RIBBON_LIFE = 1.6;
/** Seconds the snake holds still when a turned phone turns the board round. */
export const TURN_HOLD = 1;

export class SnakeGame extends BaseGame {
  /** The run plays its own sign-off (see onGameEnd). */
  protected endGameSound = null;

  manifest: GameManifest = {
    id: 'snake',
    title: 'Snake',
    thumbnail: '/games/snake/snake-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 80,
    tier: 0,
    description:
      'Classic snake action with modern flair. Eat food, collect coins, grow longer!',
  };

  // State machine.
  private gameState: SnakeState = 'ready';
  /** Only a replay starts itself: a cabinet just opened waits to be asked. */
  private countIn = false;
  private stateTime = 0;

  // The snake.
  private snake: Cell[] = [];
  private prevTail: Cell = { x: 0, y: 0 };
  private turns = new TurnQueue('right');
  private stepProgress = 0;
  private pendingGrowth = 0;
  private bulges: number[] = [];

  // The board.
  private food: Food = new Food(-1, -1);
  private coins: Coin[] = [];
  private powerUps: PowerUp[] = [];
  private morsels: Morsel[] = [];
  private coinTimer = 0;
  private powerUpTimer = 0;
  private activePowerUps: ActivePowerUp[] = [];
  private wrapGrace = 0;
  private ghostGrace = 0;

  // Lives.
  private lives = MAX_LIVES;
  private maxLives = MAX_LIVES;
  private invulnerableFor = 0;
  private lostAge = 99;
  private hitCell: Cell | null = null;
  private shed: Cell[] = [];
  private shedAge = 99;
  private hatchAge = 99;
  private deathPopped = 0;

  // Progress and stats.
  private foodEaten = 0;
  private paceTier = 0;
  private survivalCarry = 0;
  private sinceFood = 0;
  private nextLengthMilestone = LENGTH_MILESTONE;
  private maxLength = START_LENGTH;
  private highScore = 0;
  private readonly bests = new OwnedBests('snake');
  private powerupsUsed = 0;
  private powerupTypesUsed: Set<SnakePowerUpType> = new Set();

  // Feel.
  private squash = 0;
  private rainbowTimer = 0;
  private paceFlash = 0;
  private comboFlash = 0;
  private boardFlash = 0;
  private readyFadeAge = 99;
  private ribbons: Ribbon[] = [];
  private lastSound: Partial<Record<keyof typeof SFX, number>> = {};
  /** False until a finger or button held on the way in is let go. */
  private armed = false;

  /** Which way up the board was last frame; null before the first. */
  private wasTall: boolean | null = null;
  private holdFor = 0;

  // Systems.
  private particles = new ParticleSystem();
  private screenShake = new ScreenShake();
  private comboSystem = new ComboSystem();
  private tracker = new PressTracker();
  private board: BoardRenderer | null = null;

  // ==================================================== lifecycle ====

  protected onInit(): void {
    this.renderBaseHud = false;
    // Built here, not as a field, so its spores use the seeded Math.random
    // the capture harness installs just before init().
    this.board = new BoardRenderer();
    this.highScore = parseInt(this.bests.read('snake_best') ?? '', 10) || 0;
    this.reset();
  }

  protected onPause(): void {
    // A turn pressed just before the pause does not run after it.
    this.turns.clear();
  }

  protected onRestart(): void {
    this.countIn = true;
    this.reset();
  }

  protected runPhase(): RunPhase {
    if (this.gameState === 'ready') return 'menu';
    return this.gameState === 'dying' || this.gameState === 'ended'
      ? 'decided'
      : 'play';
  }

  /** The upright layout while the phone is held that way, else null. */
  private get tall(): Tall | null {
    const height = this.canvas.height;
    return height > CANVAS_H ? tallLayout(height) : null;
  }

  /**
   * A phone turned mid-run swings the board a quarter turn. The run is kept as
   * it is, and the snake waits a moment while the player finds it again.
   */
  private watchForTurn(dt: number): void {
    const tall = this.tall !== null;
    this.particles.turned = tall;
    if (this.wasTall !== null && tall !== this.wasTall) {
      // A finger's place on the old screen says nothing on the new one.
      this.tracker.reset();
      if (this.gameState === 'playing') {
        this.holdFor = TURN_HOLD;
        this.turns.clear();
      }
    }
    this.wasTall = tall;
    if (this.holdFor > 0) this.holdFor = Math.max(0, this.holdFor - dt);
  }

  protected onUpdate(dt: number): void {
    this.watchForTurn(dt);
    this.tracker.update(this.services.input, KEY_CODES, dt);
    this.stateTime += dt;
    this.screenShake.update(dt);
    this.particles.update(dt);
    this.food.update(dt);
    const live = this.gameState === 'playing' && this.holdFor === 0;
    for (const coin of this.coins) coin.update(dt, live);
    for (const p of this.powerUps) p.update(dt, live);
    this.updateFeel(dt);

    switch (this.gameState) {
      case 'ready':
        this.updateReady();
        break;
      case 'playing':
        this.updatePlaying(dt);
        break;
      case 'hit':
        if (this.stateTime >= HIT_STOP) this.respawn();
        break;
      case 'respawn':
        this.updateRespawn();
        break;
      case 'dying':
        this.updateDying();
        break;
      case 'ended':
        break;
    }
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const settings = getPlayerSettings();
    const off = this.screenShake.getOffset();
    const tall = this.tall;
    this.particles.turned = tall !== null;
    this.particles.textScale = tall ? 1.8 : isSmallScreen() ? 1.7 : 1;
    ctx.fillStyle = PAL.case;
    ctx.fillRect(0, 0, CANVAS_W, this.canvas.height);
    ctx.save();
    ctx.translate(off.x * settings.screenShake, off.y * settings.screenShake);
    this.drawBed(ctx, tall);
    ctx.save();
    this.enterBoard(ctx, tall);
    this.board?.drawMotes(ctx, settings.reducedMotion ? 0 : this.gameTime);
    drawPlayfield(ctx, this.playfieldView());
    this.particles.render(ctx);
    ctx.restore();
    ctx.restore();
  }

  private drawBed(ctx: CanvasRenderingContext2D, tall: Tall | null): void {
    if (tall) this.board?.drawTallBoard(ctx, tall);
    else this.board?.drawBoard(ctx);
  }

  /**
   * Into the board's own coordinates, clipped to the bed: the same ones
   * whichever way up it is drawn. Call inside save/restore.
   */
  private enterBoard(ctx: CanvasRenderingContext2D, tall: Tall | null): void {
    if (tall) ctx.transform(...boardMatrix(tall));
    clipToBoard(ctx);
  }

  private drawBands(ctx: CanvasRenderingContext2D, tall: Tall | null): void {
    if (tall) drawTallBands(ctx, tall);
    else this.board?.drawBands(ctx);
  }

  protected onRenderUI(ctx: CanvasRenderingContext2D): void {
    const hud = this.hudState();
    this.drawBands(ctx, hud.tall ?? null);
    drawTopHud(ctx, hud);
    drawBottomBand(ctx, hud);

    const cardFade =
      this.gameState === 'ready' ? 1 : 1 - this.readyFadeAge / 0.25;
    if (cardFade > 0) {
      // With Reduce motion the card is simply there.
      const still = getPlayerSettings().reducedMotion;
      const appear =
        this.gameState === 'ready' && !still ? this.stateTime / 0.35 : 1;
      drawReadyCard(
        ctx,
        Math.min(1, appear),
        cardFade,
        this.gameState !== 'ready'
          ? 1
          : this.countIn
            ? this.stateTime / READY_AUTO_START
            : 0,
        hud
      );
    }
    if (this.ribbons.length > 0) {
      drawRibbon(ctx, this.ribbons[0], hud.compact, hud.tall);
    }
  }

  /** The finished run: the board and its shed skin, dimmed, under the HUD. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    const tall = this.tall;
    ctx.fillStyle = PAL.case;
    ctx.fillRect(0, 0, CANVAS_W, this.canvas.height);
    this.drawBed(ctx, tall);
    ctx.save();
    this.enterBoard(ctx, tall);
    drawPlayfield(ctx, { ...this.playfieldView(), ended: true });
    ctx.restore();
    this.drawBands(ctx, tall);
    const hud = this.hudState();
    if (tall) {
      drawTallEnd(ctx, tall, hud);
      return;
    }
    drawTopHud(ctx, hud);
    drawBottomBand(ctx, hud);
  }

  protected onGameEnd(): void {
    // Leaving the cabinet (destroy) is not a defeat: no sting.
    if (this.endGameOutcome !== 'abandoned') this.play('over');
    try {
      if (this.score > this.highScore) {
        this.highScore = this.score;
        this.bests.write('snake_best', String(this.highScore));
      }
    } catch {
      /* storage can be unavailable; the run still counts */
    }

    this.extendedGameData = {
      snake_length: this.snake.length,
      final_speed: stepRate(this.paceTier, false),
      food_eaten: this.foodEaten,
      max_length: this.maxLength,
      powerupsUsed: this.powerupsUsed,
      powerupTypesUsed: [...this.powerupTypesUsed],
      maxCombo: this.comboSystem.getMaxCombo(),
      // The name achievements and challenges read.
      max_combo: this.comboSystem.getMaxCombo(),
      livesRemaining: this.lives,
      pace_tier: this.paceTier,
    };

    const analytics = this.services?.analytics;
    analytics?.trackGameSpecificStat?.(
      'snake',
      'snake_length',
      this.snake.length
    );
    analytics?.trackGameSpecificStat?.(
      'snake',
      'max_combo',
      this.comboSystem.getMaxCombo()
    );
    analytics?.trackGameSpecificStat?.('snake', 'food_eaten', this.foodEaten);
  }

  // ======================================================= states ====

  private reset(): void {
    const cx = Math.floor(COLS / 2);
    const cy = Math.floor(ROWS / 2);
    this.snake = [];
    for (let i = 0; i < START_LENGTH; i++) {
      this.snake.push({ x: cx - i, y: cy });
    }
    this.prevTail = { ...this.snake[this.snake.length - 1] };
    this.turns.reset('right');
    this.stepProgress = 0;
    this.pendingGrowth = 0;
    this.bulges = [];

    // The first apple sits straight ahead, so the first input is optional.
    this.food = new Food(-1, -1);
    this.food.setPosition(cx + 6, cy);
    this.coins = [];
    this.powerUps = [];
    this.morsels = [];
    this.coinTimer = 0;
    this.powerUpTimer = 0;
    this.activePowerUps = [];
    this.wrapGrace = 0;
    this.ghostGrace = 0;

    this.lives = this.maxLives;
    this.invulnerableFor = 0;
    this.lostAge = 99;
    this.hitCell = null;
    this.shed = [];
    this.shedAge = 99;
    this.hatchAge = 99;
    this.deathPopped = 0;

    this.score = 0;
    this.pickups = 0;
    this.foodEaten = 0;
    this.paceTier = 0;
    this.survivalCarry = 0;
    this.sinceFood = 0;
    this.nextLengthMilestone = LENGTH_MILESTONE;
    this.maxLength = this.snake.length;
    this.powerupsUsed = 0;
    this.powerupTypesUsed.clear();
    this.extendedGameData = null;

    this.squash = 0;
    this.rainbowTimer = 0;
    this.paceFlash = 0;
    this.comboFlash = 0;
    this.boardFlash = 0;
    this.readyFadeAge = 99;
    this.ribbons = [];
    this.lastSound = {};
    this.armed = false;
    this.wasTall = null;
    this.holdFor = 0;

    this.particles.clear();
    this.screenShake.stop();
    this.comboSystem.reset();
    this.tracker.reset();
    this.setState('ready');
  }

  private setState(next: SnakeState): void {
    this.gameState = next;
    this.stateTime = 0;
  }

  private updateReady(): void {
    // A finger or mouse button still resting where it pressed Start says
    // nothing until it is lifted. Keys get no such wait: the shell hands over
    // only presses made once the run is live, so an arrow that lands on the
    // very first frame is the player's first turn, not a leftover.
    if (!this.armed) this.armed = !this.pointerHeld();
    const dirs = this.readDirections();
    // Pressing back over the body is not a turn: it must not start the snake
    // moving the other way from the key.
    const turned = dirs.some(d => d !== OPPOSITE[this.turns.heading]);
    const tapped = this.armed && this.tracker.pointerJustPressed();
    const counted = this.countIn && this.stateTime >= READY_AUTO_START;
    if (turned || tapped || counted) {
      this.turns.pushAll(dirs);
      this.readyFadeAge = 0;
      this.play('start');
      this.startMoving();
    }
  }

  /** PLAYING, taking the first step at once so the glide never jumps. */
  private startMoving(): void {
    this.setState('playing');
    this.stepProgress = 1;
  }

  private updatePlaying(dt: number): void {
    const waiting = this.turns.queued().length;
    this.turns.pushAll(this.readDirections());
    // A turn that registered is heard at once, before the snake takes it.
    if (this.turns.queued().length > waiting) this.play('turn', 0.03, 0.55);
    // Turns are still taken in; nothing on the board moves or ages.
    if (this.holdFor > 0) return;
    this.comboSystem.update(dt);
    this.tickPowerUps(dt);
    this.invulnerableFor = Math.max(0, this.invulnerableFor - dt);
    this.sinceFood += dt;

    // Pace pays: points per second = pace tier + 1, accrued as a float so
    // the total does not depend on the frame rate.
    this.survivalCarry += dt * (this.paceTier + 1);
    const whole = Math.floor(this.survivalCarry);
    if (whole > 0) {
      this.score += whole;
      this.survivalCarry -= whole;
    }

    this.stepProgress += dt * this.currentStepRate();
    let guard = 0;
    while (this.stepProgress >= 1 && this.gameState === 'playing') {
      this.stepProgress -= 1;
      this.step();
      if (++guard >= 4) {
        this.stepProgress = 0;
        break;
      }
    }
    if (this.gameState !== 'playing') return;

    this.coinTimer += dt;
    if (this.coinTimer >= COIN_INTERVAL) {
      this.coinTimer = 0;
      if (this.coins.length < MAX_COINS) this.spawnCoin();
    }
    this.powerUpTimer += dt;
    if (this.powerUpTimer >= POWERUP_INTERVAL) {
      this.powerUpTimer = 0;
      if (this.powerUps.length < MAX_POWERUPS) this.spawnPowerUp();
    }
    this.coins = this.coins.filter(c => !c.isExpired());
    this.powerUps = this.powerUps.filter(p => !p.isExpired());
  }

  private updateRespawn(): void {
    const dirs = this.readDirections();
    const heading = this.turns.heading;
    const go = dirs.find(d => d !== OPPOSITE[heading]);
    const tapped = this.tracker.pointerJustPressed();
    if (go || tapped || this.stateTime >= RESPAWN_WAIT) {
      if (go) this.turns.push(go);
      this.invulnerableFor = RESPAWN_INVULNERABILITY;
      this.startMoving();
    }
  }

  private updateDying(): void {
    const total = this.snake.length;
    const target = Math.min(
      total,
      (this.stateTime / DEATH_POP_TIME) * (total + 0.5)
    );
    const per = Math.max(2, Math.min(6, Math.floor(180 / total)));
    while (this.deathPopped < target) {
      const i = Math.floor(this.deathPopped);
      const c = this.snake[Math.min(i, total - 1)];
      const px = BOARD_X + (c.x + 0.5) * CELL;
      const py = BOARD_Y + (c.y + 0.5) * CELL;
      const colors = [PAL.snakeBody, PAL.snakeStripe, PAL.snakeHead];
      this.particles.burst(px, py, i === 0 ? 10 : per, 'chunk', colors, 110, 4);
      this.play('pop', 0.09, 0.6, 1.2 - 0.55 * (i / Math.max(1, total)));
      this.deathPopped += 1;
    }
    if (this.stateTime >= DEATH_POP_TIME + DEATH_HOLD) {
      this.setState('ended');
      this.endGame();
    }
  }

  // ======================================================== rules ====

  private currentStepRate(): number {
    return stepRate(this.paceTier, this.hasPowerUp('slow'));
  }

  private step(): void {
    const dir = this.turns.next();
    let next = this.ahead(this.snake[0], dir);

    if (!inBounds(next.x, next.y)) {
      if (this.canWrap()) {
        next = { x: (next.x + COLS) % COLS, y: (next.y + ROWS) % ROWS };
      } else if (this.invulnerableFor > 0) {
        // A fresh hatchling is steered off the glass rather than hurt.
        const steer = this.steerFromWall(dir);
        if (!steer) return this.collide(this.snake[0]);
        this.turns.force(steer);
        next = this.ahead(this.snake[0], steer);
      } else {
        return this.collide(this.snake[0]);
      }
    }

    // The tail cell is free to enter unless the snake is about to grow.
    const eats = this.food.x === next.x && this.food.y === next.y;
    const grows = this.pendingGrowth > 0 || eats;
    const body = grows ? this.snake : this.snake.slice(0, -1);
    const bites = body.some(c => c.x === next.x && c.y === next.y);
    if (bites && !this.canPassBody()) return this.collide(next);

    this.snake.unshift(next);
    if (eats) this.eatFood();
    if (this.pendingGrowth > 0) {
      this.pendingGrowth--;
      this.prevTail = { ...this.snake[this.snake.length - 1] };
    } else {
      this.prevTail = this.snake.pop()!;
    }

    const ci = this.coins.findIndex(c => c.x === next.x && c.y === next.y);
    if (ci >= 0) this.collectCoin(ci, null);
    const pi = this.powerUps.findIndex(p => p.x === next.x && p.y === next.y);
    if (pi >= 0) this.collectPowerUp(pi);
    if (this.hasPowerUp('magnet')) this.applyMagnet();

    this.maxLength = Math.max(this.maxLength, this.snake.length);
    if (this.snake.length >= this.nextLengthMilestone) {
      this.announce(
        'GROWING',
        `LENGTH ${this.nextLengthMilestone}`,
        PAL.sprout
      );
      this.play('grow', 0.5);
      this.nextLengthMilestone += LENGTH_MILESTONE;
    }
  }

  private ahead(from: Cell, dir: Dir): Cell {
    const v = DIR_VEC[dir];
    return { x: from.x + v.x, y: from.y + v.y };
  }

  private steerFromWall(dir: Dir): Dir | null {
    const head = this.snake[0];
    const options: Dir[] =
      dir === 'left' || dir === 'right' ? ['up', 'down'] : ['left', 'right'];
    options.sort((a, b) => openRoom(head, b) - openRoom(head, a));
    for (const d of options) {
      const n = this.ahead(head, d);
      if (inBounds(n.x, n.y)) return d;
    }
    return null;
  }

  private canWrap(): boolean {
    return this.hasPowerUp('wrap') || this.wrapGrace > 0;
  }

  private canPassBody(): boolean {
    return (
      this.hasPowerUp('ghost') ||
      this.ghostGrace > 0 ||
      this.invulnerableFor > 0
    );
  }

  private collide(cell: Cell): void {
    this.hitCell = { ...cell };
    // Whatever was being announced no longer matters.
    this.ribbons = [];
    this.lives--;
    this.lostAge = 0;
    this.comboSystem.breakCombo();
    this.stepProgress = 0;
    if (this.lives <= 0) {
      this.setState('dying');
      this.deathPopped = 0;
      this.screenShake.shake(6, 0.45);
      this.play('crash');
      return;
    }
    this.setState('hit');
    this.screenShake.shake(5, 0.35);
    this.play('bump');
  }

  /** Hatch again at the centre: half the length, facing open room. */
  private respawn(): void {
    this.shed = this.snake.map(c => ({ ...c }));
    this.shedAge = 0;
    const length = Math.max(START_LENGTH, Math.floor(this.snake.length / 2));
    const facing = respawnFacing(this.hitCell);
    this.snake = layoutRespawn(length, facing);
    this.prevTail = { ...this.snake[this.snake.length - 1] };
    this.turns.force(facing);
    this.pendingGrowth = 0;
    this.bulges = [];
    this.stepProgress = 0;
    this.hatchAge = 0;
    this.relocateCovered();
    this.setState('respawn');

    const head = this.cellCentre(this.snake[0]);
    this.particles.burst(
      head.x,
      head.y,
      9,
      'shard',
      [PAL.egg, PAL.eggShade],
      120,
      4
    );
    this.particles.ring(head.x, head.y, 6, 30, PAL.egg, 0.45, 2);
    this.play('hatch');
    const left = this.lives === 1 ? '1 LIFE LEFT' : `${this.lives} LIVES LEFT`;
    this.announce('HATCHED', left, this.lives === 1 ? UI.bad : PAL.sprout);
  }

  /** Anything the hatchling was laid over moves somewhere free. */
  private relocateCovered(): void {
    const onSnake = (x: number, y: number) =>
      this.snake.some(c => c.x === x && c.y === y);
    if (onSnake(this.food.x, this.food.y)) this.spawnFood();
    for (const c of this.coins) {
      if (!onSnake(c.x, c.y)) continue;
      const cell = this.randomFreeCell();
      if (cell) c.moveTo(cell.x, cell.y);
    }
    this.powerUps = this.powerUps.filter(p => {
      if (!onSnake(p.x, p.y)) return true;
      const cell = this.randomFreeCell();
      if (!cell) return false;
      p.x = cell.x;
      p.y = cell.y;
      return true;
    });
  }

  private eatFood(): void {
    this.foodEaten++;
    this.sinceFood = 0;
    const hit = this.comboSystem.addHit();
    const gain = Math.floor(FOOD_POINTS * hit.multiplier);
    this.score += gain;
    this.pendingGrowth += this.hasPowerUp('double') ? 2 : 1;
    this.addMorsel('apple', this.food.x, this.food.y, null, `+${gain}`, hit);
    this.spawnFood();

    const tier = paceTierFor(this.foodEaten);
    if (tier > this.paceTier) {
      this.paceTier = tier;
      this.paceFlash = 1;
      this.boardFlash = 1;
      this.announce('SPEED UP', PACE_TIERS[tier].name, PAL.tide);
      this.play('tier');
    }
  }

  /** `into` is set when a magnet pulls the coin into the mouth. */
  private collectCoin(index: number, into: Cell | null): void {
    const coin = this.coins[index];
    const hit = this.comboSystem.addHit();
    const gain = Math.floor(COIN_POINTS * hit.multiplier);
    this.score += gain;
    this.pickups++;
    const at = into ?? coin;
    const m = this.addMorsel('coin', at.x, at.y, null, `+${gain}`, hit);
    // A pulled coin slides from where it sat into the head.
    m.fromX = coin.x;
    m.fromY = coin.y;
    this.coins.splice(index, 1);
  }

  private collectPowerUp(index: number): void {
    const p = this.powerUps[index];
    const cfg = POWERUP_CONFIGS[p.type];
    const existing = this.activePowerUps.find(a => a.type === p.type);
    if (existing) {
      existing.duration += cfg.duration;
      existing.maxDuration = existing.duration;
    } else {
      this.activePowerUps.push({
        type: p.type,
        duration: cfg.duration,
        maxDuration: cfg.duration,
      });
    }
    if (p.type === 'wrap') this.wrapGrace = 0;
    if (p.type === 'ghost') this.ghostGrace = 0;
    this.powerupsUsed++;
    this.powerupTypesUsed.add(p.type);
    this.score += POWERUP_POINTS;
    this.addMorsel('powerup', p.x, p.y, p.type, cfg.label, null);
    this.powerUps.splice(index, 1);
  }

  /**
   * Coins within range slide one cell toward the head per step. A coin
   * never lands on an occupied cell: if both ways toward the head are
   * blocked it waits, and a coin pulled into the head is eaten, not parked
   * under the neck (the old pull could hide it beneath the body).
   */
  private applyMagnet(): void {
    const head = this.snake[0];
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      const dx = head.x - coin.x;
      const dy = head.y - coin.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= MAGNET_RANGE) continue;
      const moves: Cell[] = [];
      const alongX = { x: Math.sign(dx), y: 0 };
      const alongY = { x: 0, y: Math.sign(dy) };
      if (Math.abs(dx) >= Math.abs(dy)) moves.push(alongX, alongY);
      else moves.push(alongY, alongX);
      for (const m of moves) {
        if (m.x === 0 && m.y === 0) continue;
        const tx = coin.x + m.x;
        const ty = coin.y + m.y;
        if (tx === head.x && ty === head.y) {
          this.collectCoin(i, { x: head.x, y: head.y });
          break;
        }
        if (this.isOccupied(tx, ty)) continue;
        coin.moveTo(tx, ty);
        break;
      }
    }
  }

  private tickPowerUps(dt: number): void {
    this.wrapGrace = Math.max(0, this.wrapGrace - dt);
    this.ghostGrace = Math.max(0, this.ghostGrace - dt);
    for (const p of this.activePowerUps) {
      const before = p.duration;
      p.duration -= dt;
      for (const mark of [2, 1.5, 1, 0.5]) {
        if (before > mark && p.duration <= mark) this.play('tick', 0.2, 0.6);
      }
      if (p.duration <= 0) {
        if (p.type === 'wrap') this.wrapGrace = POWER_GRACE;
        if (p.type === 'ghost') this.ghostGrace = POWER_GRACE;
      }
    }
    this.activePowerUps = this.activePowerUps.filter(p => p.duration > 0);
  }

  private hasPowerUp(type: SnakePowerUpType): boolean {
    return this.activePowerUps.some(p => p.type === type);
  }

  // ===================================================== spawning ====

  private isOccupied(x: number, y: number): boolean {
    return (
      this.snake.some(c => c.x === x && c.y === y) ||
      (this.food.x === x && this.food.y === y) ||
      this.coins.some(c => c.x === x && c.y === y) ||
      this.powerUps.some(p => p.x === x && p.y === y)
    );
  }

  /**
   * A random cell nothing occupies, preferring cells not touching the
   * head. Null when the board is full (the old version gave up after 100
   * tries and returned an occupied cell).
   */
  private randomFreeCell(): Cell | null {
    const head = this.snake[0];
    const free: Cell[] = [];
    const clear: Cell[] = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (this.isOccupied(x, y)) continue;
        free.push({ x, y });
        const near =
          head && Math.abs(head.x - x) <= 1 && Math.abs(head.y - y) <= 1;
        if (!near) clear.push({ x, y });
      }
    }
    const pool = clear.length > 0 ? clear : free;
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private spawnFood(): void {
    this.food.setPosition(-1, -1);
    const cell = this.randomFreeCell();
    if (cell) this.food.setPosition(cell.x, cell.y);
  }

  private spawnCoin(): void {
    const cell = this.randomFreeCell();
    if (cell) this.coins.push(new Coin(cell.x, cell.y, COIN_LIFETIME, 1));
  }

  private spawnPowerUp(type?: SnakePowerUpType): void {
    const cell = this.randomFreeCell();
    if (!cell) return;
    const pick =
      type ?? POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
    this.powerUps.push(new PowerUp(cell.x, cell.y, pick, POWERUP_LIFETIME));
  }

  // ======================================================== input ====

  private pointerHeld(): boolean {
    const input = this.services.input;
    return input.isMousePressed(0) || input.getTouches().length > 0;
  }

  /** Directions pressed this frame: key edges, then a swipe (re-armed). */
  private readDirections(): Dir[] {
    const out: Dir[] = [];
    for (const [dir, codes] of KEYMAP) {
      if (codes.some(c => this.tracker.justPressed(c))) out.push(dir);
    }
    const swipe = this.tracker.swipe(SWIPE_PX);
    if (swipe) {
      out.push(swipe);
      this.tracker.rearmSwipe();
    }
    // Arrows and swipes mean what they point at on the screen.
    return this.tall ? out.map(d => TURNED_DIR[d]) : out;
  }

  // ========================================================= feel ====

  private updateFeel(dt: number): void {
    this.squash = Math.max(0, this.squash - dt / 0.2);
    this.rainbowTimer = Math.max(0, this.rainbowTimer - dt);
    this.paceFlash = Math.max(0, this.paceFlash - dt / 0.7);
    this.comboFlash = Math.max(0, this.comboFlash - dt / 0.5);
    this.boardFlash = Math.max(0, this.boardFlash - dt / 0.4);
    this.lostAge += dt;
    this.shedAge += dt;
    this.hatchAge += dt;
    this.readyFadeAge += dt;

    if (this.ribbons.length > 0) {
      this.ribbons[0].age += dt;
      if (this.ribbons[0].age >= this.ribbons[0].life) this.ribbons.shift();
    }

    if (this.gameState === 'playing') {
      const travel = dt * this.currentStepRate() * 1.4;
      this.bulges = this.bulges
        .map(b => b + travel)
        .filter(b => b < this.snake.length + 1);
    }

    for (let i = this.morsels.length - 1; i >= 0; i--) {
      const m = this.morsels[i];
      m.left -= dt;
      if (m.left <= 0) {
        this.morsels.splice(i, 1);
        this.biteFx(m);
      }
    }
  }

  private addMorsel(
    kind: Morsel['kind'],
    x: number,
    y: number,
    type: SnakePowerUpType | null,
    text: string,
    hit: { combo: number; isMilestone: boolean } | null
  ): Morsel {
    const total = BITE_AT / this.currentStepRate();
    const m: Morsel = {
      kind,
      x,
      y,
      fromX: x,
      fromY: y,
      type,
      left: total,
      total,
      text,
      milestone: hit?.isMilestone ? hit.combo : 0,
    };
    this.morsels.push(m);
    return m;
  }

  /** The mouth reached a pickup: burst, popup, sound. */
  private biteFx(m: Morsel): void {
    const { x, y } = this.cellCentre(m);
    if (m.kind === 'apple') {
      this.particles.burst(
        x,
        y,
        9,
        'dot',
        [PAL.apple, PAL.appleLight],
        120,
        2.6
      );
      this.particles.burst(x, y, 3, 'leaf', [PAL.leaf], 90, 4);
      this.popupAbove(x, y, 14, m.text, PAL.bone);
      this.squash = 1;
      this.bulges.push(0);
      this.screenShake.shake(1.5, 0.12);
      this.play('apple', 0.05, 1, this.feastPitch());
    } else if (m.kind === 'coin') {
      this.particles.burst(x, y, 8, 'spark', [UI.coin, '#fff4d6'], 110, 4.5);
      this.popupAbove(x, y, 14, `COIN ${m.text}`, UI.coin);
      this.rainbowTimer = 1.2;
      this.screenShake.shake(1.2, 0.1);
      this.play('coin', 0.05, 1, this.feastPitch());
    } else if (m.type) {
      const color = POWERUP_CONFIGS[m.type].color;
      this.particles.ring(x, y, 8, 40, color, 0.5, 3);
      this.particles.burst(x, y, 12, 'dot', [color], 130, 2.4);
      // Its name, large and a little longer: this was a good thing to eat.
      this.popupAbove(x, y, 18, `${m.text}!`, color, 16, 1.3);
      this.screenShake.shake(2.5, 0.16);
      this.play('power');
    }
    if (m.milestone > 0) {
      this.comboFlash = 1;
      const head = this.headCentre();
      this.particles.ring(head.x, head.y, 10, 64, PAL.sprout, 0.6, 3);
      this.popupAbove(
        head.x,
        head.y,
        30,
        `FEAST x${m.milestone}`,
        PAL.sprout,
        15,
        1.1
      );
      this.play('feast', 0.3);
    }
  }

  /** A popup `lift` above a point, as the player sees it. */
  private popupAbove(
    x: number,
    y: number,
    lift: number,
    text: string,
    color: string,
    size?: number,
    life?: number
  ): void {
    if (this.tall) this.particles.popup(x + lift, y, text, color, size, life);
    else this.particles.popup(x, y - lift, text, color, size, life);
  }

  private announce(eyebrow: string, title: string, accent: string): void {
    this.ribbons.push({ eyebrow, title, accent, age: 0, life: RIBBON_LIFE });
    if (this.ribbons.length > 3) this.ribbons.splice(1, 1);
  }

  private play(
    name: keyof typeof SFX,
    minGap = 0,
    volume = 1,
    rate = 1
  ): void {
    const last = this.lastSound[name];
    if (last !== undefined && this.gameTime - last < minGap) return;
    this.lastSound[name] = this.gameTime;
    // Pitch is named only when it is bent.
    this.services?.audio?.playSfx?.(
      SFX[name],
      rate === 1 ? { volume } : { volume, rate }
    );
  }

  /** A feast climbs the scale: each bite in a run rings a step higher. */
  private feastPitch(): number {
    return 1 + 0.045 * Math.min(8, Math.max(0, this.comboSystem.getCombo() - 1));
  }

  // ======================================================= render ====

  private cellCentre(c: { x: number; y: number }): { x: number; y: number } {
    return {
      x: BOARD_X + (c.x + 0.5) * CELL,
      y: BOARD_Y + (c.y + 0.5) * CELL,
    };
  }

  private headCentre(): { x: number; y: number } {
    return this.cellCentre(this.snake[0]);
  }

  /** Everything the in-board painter needs, read-only. */
  private playfieldView(): PlayfieldView {
    const { flashes } = getPlayerSettings();
    const protectedNow = this.invulnerableFor > 0;
    const moving = this.gameState === 'playing';
    const hunger =
      moving && this.sinceFood > HUNGRY_AFTER
        ? Math.min(1, (this.sinceFood - HUNGRY_AFTER) / 3)
        : 0;
    return {
      state: this.gameState,
      stateTime: this.stateTime,
      time: this.gameTime,
      snake: this.snake,
      prevTail: this.prevTail,
      t: moving ? Math.min(1, this.stepProgress) : 1,
      bulges: this.bulges,
      heading: this.turns.heading,
      queued: this.turns.queued(),
      food: this.food,
      coins: this.coins,
      powerUps: this.powerUps,
      morsels: this.morsels,
      hunger,
      // A protected hatchling blinks; with flashes off it wears a ring.
      flash:
        protectedNow && flashes && Math.floor(this.gameTime * 16) % 2 === 0,
      shielded: protectedNow && !flashes,
      rainbow: this.rainbowTimer / 1.2,
      squash: this.squash,
      hatch: Math.min(1, this.hatchAge / 0.3),
      popped:
        this.gameState === 'dying' || this.gameState === 'ended'
          ? this.deathPopped
          : 0,
      hitCell: this.hitCell,
      shed: this.shed,
      shedAge: this.shedAge,
      boardFlash: this.boardFlash,
      powers: this.activePowerUps.map(p => p.type),
      ended: false,
      turned: this.tall !== null,
    };
  }

  /** Whole seconds until a replay starts itself; null when it is waiting. */
  private countdown(): number | null {
    if (!this.countIn) return null;
    const waited =
      this.gameState === 'ready' ? this.stateTime : READY_AUTO_START;
    return Math.max(1, Math.ceil(READY_AUTO_START - waited));
  }

  private hudState(): HudState {
    // The bursts on the HUD are both a flash and a pop.
    const { flashes, reducedMotion } = getPlayerSettings();
    const hudBursts = flashes && !reducedMotion;
    return {
      countdown: this.countdown(),
      score: this.score,
      best: this.highScore,
      coins: this.coinsSoFar(),
      length: this.snake.length,
      paceTier: this.paceTier,
      paceProgress: paceProgress(this.foodEaten),
      paceFlash: hudBursts ? this.paceFlash : 0,
      applesToNext: applesToNextPace(this.foodEaten),
      combo: this.comboSystem.getCombo(),
      comboMultiplier: this.comboSystem.getMultiplier(),
      comboLeft: this.comboSystem.getComboProgress(),
      comboFlash: hudBursts ? this.comboFlash : 0,
      lives: this.lives,
      maxLives: this.maxLives,
      lostAge: this.lostAge,
      powerUps: this.activePowerUps.map(p => ({
        type: p.type,
        left: Math.max(0, p.duration),
        max: p.maxDuration,
      })),
      state: this.gameState,
      stateTime: this.stateTime,
      time: this.gameTime,
      compact: isSmallScreen(),
      touch: isTouchScreen(),
      tall: this.tall,
    };
  }
}
