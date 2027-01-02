// Block Puzzle: seven shapes of backlit glass in a lacquered cabinet. This
// class runs the cabinet's screens and turns input into commands; the rules
// live in logic/, the pictures in render/.

import { blink, dimScenery, screenFlash } from '@/games/shared/fx/comfort';
import { createRng } from '@/games/shared/fx/juice';
import { BaseGame } from '@/games/shared/BaseGame';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { displayFont, sansFont } from '@/games/shared/hud/canvasUi';
import type { GameManifest, RunPhase } from '@/lib/types';
import { SFX, type SfxName } from './audio/sfx';
import { AutoRepeat } from './input/autoRepeat';
import { CABINET_REACH, Gestures, type Gesture } from './input/gestures';
import { COLS, stackHeight } from './logic/board';
import {
  MODE_IDS,
  MODES,
  dailyKey,
  sprintBonus,
  type ModeId,
} from './logic/modes';
import { Round, type Command, type RoundEvent } from './logic/round';
import { Backdrop } from './render/backdrop';
import { Fx } from './render/fx';
import { clock, drawHud, drawTallHud, type HudModel } from './render/hud';
import {
  HEIGHT,
  TALL_SPRITES,
  WIDTH,
  tallLayout,
  toWell,
  type Tall,
} from './render/layout';
import {
  CHANGE_MODE,
  MODE_CARDS,
  drawMenu,
  drawReady,
  drawSummary,
  inRect,
  tallCards,
  type Rect,
  type Summary,
} from './render/screens';
import { INK, LEFT, MOODS, WELL, moodIndex } from './render/theme';
import { Tiles } from './render/tiles';
import { WellView, cellX, cellY, type WellLook } from './render/well';
import { createBlockSave, parseBlockSave, type BlockSave } from './state/save';

export type BlockState = 'menu' | 'ready' | 'playing' | 'ending' | 'over';
type Finish = 'topOut' | 'time' | 'sprint';

const READY_TIME = 0.9;
const ENDING_TIME = 1.6;
const DANGER_HEIGHT = 15;
const LEFT_KEYS = ['ArrowLeft', 'KeyA'] as const;
const RIGHT_KEYS = ['ArrowRight', 'KeyD'] as const;
const SOFT_KEYS = ['ArrowDown', 'KeyS'] as const;
const CW_KEYS = ['ArrowUp', 'KeyW', 'KeyX'] as const;
const HOLD_KEYS = ['KeyC', 'ShiftLeft', 'ShiftRight'] as const;
const MODE_KEYS = ['KeyM', 'Backspace'] as const;
const CODES = [
  ...LEFT_KEYS,
  ...RIGHT_KEYS,
  ...SOFT_KEYS,
  ...CW_KEYS,
  ...HOLD_KEYS,
  ...MODE_KEYS,
  'KeyZ',
  'Space',
  'Enter',
];
const HOLD_AREA = { x: LEFT.x, y: 16, w: LEFT.w, h: 118 };
const ROW_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'PRISM'];
const GESTURE_COMMAND: Record<Gesture, Command> = {
  left: 'left',
  right: 'right',
  soft: 'sink',
  turn: 'cw',
  drop: 'drop',
  hold: 'hold',
};

export class BlockPuzzleGame extends BaseGame {
  manifest: GameManifest = {
    id: 'puzzle',
    title: 'Block Puzzle',
    thumbnail: '/games/puzzle/puzzle-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 75,
    tier: 1,
    description:
      'Stack panes of backlit glass. Hold, twist and chain your clears across four modes.',
  };

  protected renderBaseHud = false;

  private gameState: BlockState = 'menu';
  private mode: ModeId = 'climb';
  private selected = 0;
  private round: Round | null = null;
  private readonly tracker = new PressTracker();
  private readonly repeat = new AutoRepeat();
  private readonly gestures = new Gestures();
  private readonly tiles = new Tiles();
  private readonly wellView = new WellView(this.tiles);
  private backdrop = new Backdrop();
  private readonly fx = new Fx();
  private store = createBlockSave();
  private save: BlockSave = parseBlockSave(null);
  private readonly moods = new Set<number>();
  private today = 0;
  private time = 0;
  private played = 0;
  private readyLeft = 0;
  private ending = 0;
  private finish: Finish | null = null;
  private scorePulse = 0;
  private banner = 0;
  private beat = 0;
  private touch = false;
  /** False until one frame has been sampled, so a held key is not a press. */
  private armed = false;
  private lastMouse = { x: -1, y: -1 };
  /** The upright cabinet, or null for the 4:3 one. */
  private tall: Tall | null = null;

  protected onInit(): void {
    this.endGameSound = null;
    this.store = createBlockSave();
    this.save = this.store.load();
    this.today = dailyKey(new Date());
    this.touch =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    this.mode = this.save.lastMode;
    this.selected = MODE_IDS.indexOf(this.mode);
    this.fitScreen();
    this.toMenu();
  }

  /**
   * Switches cabinets when the screen is turned, mid-run or not. The shell
   * resizes the canvas; a taller one than 4:3 means the upright cabinet.
   */
  private fitScreen(): void {
    const height = this.canvas.height > HEIGHT ? this.canvas.height : null;
    if (height === (this.tall?.height ?? null)) return;
    this.tall = height ? tallLayout(height) : null;
    const cell = this.tall?.cell;
    this.gestures.cancel();
    this.gestures.reach = cell
      ? { dead: 24, column: cell, row: cell, flick: 90, hold: 90 }
      : CABINET_REACH;
    this.tiles.setDetail(cell ? TALL_SPRITES : 2);
    this.wellView.setDetail(cell ? TALL_SPRITES : 2);
  }

  private cards(): Rect[] {
    return this.tall ? tallCards(this.tall.height) : MODE_CARDS;
  }
  getClockMs(): number {
    return Math.round(this.played * 1000);
  }

  protected runPhase(): RunPhase {
    if (this.gameState === 'menu' || this.gameState === 'ready') return 'menu';
    return this.gameState === 'playing' ? 'play' : 'decided';
  }

  protected onUpdate(dt: number): void {
    this.fitScreen();
    this.tracker.update(this.services.input, CODES, dt);
    if (this.tracker.isTouch()) this.touch = true;
    this.time += dt;
    this.scorePulse = Math.max(0, this.scorePulse - dt * 4);
    this.banner = Math.max(0, this.banner - dt);
    this.backdrop.update(dt);
    this.fx.update(dt);
    if (!this.armed) {
      this.armed = true;
      return;
    }
    if (this.gameState === 'menu') this.updateMenu();
    else if (this.gameState === 'ready') this.updateReady(dt);
    else if (this.gameState === 'playing') this.updatePlaying(dt);
    else if (this.gameState === 'ending') this.updateEnding(dt);
  }

  private sfx(name: SfxName, rate = 1, volume = 1, pan = 0): void {
    this.services.audio.playSfx(SFX[name], { rate, volume, pan });
  }

  private pressed(codes: readonly string[]): boolean {
    return this.tracker.anyJustPressed(codes);
  }

  private down(codes: readonly string[]): boolean {
    return codes.some(code => this.tracker.isDown(code));
  }

  /** `tall` is given for rects that live in the 4:3 well's coordinates. */
  private tappedIn(rect: Rect, tall: Tall | null = null): boolean {
    return (
      this.tracker.pointerJustReleased() &&
      inRect(toWell(tall, this.tracker.pointerDownPosition()), rect) &&
      inRect(toWell(tall, this.tracker.pointerPosition()), rect)
    );
  }

  private toMenu(): void {
    this.gameState = 'menu';
    this.round = null;
    this.gestures.cancel();
    this.fx.reset();
    this.backdrop.set(0);
  }

  private updateMenu(): void {
    let next = this.selected;
    if (this.pressed(LEFT_KEYS) || this.pressed(RIGHT_KEYS)) next ^= 1;
    if (this.pressed(['ArrowUp', 'KeyW']) || this.pressed(SOFT_KEYS)) next ^= 2;
    const mouse = this.services.input.getMousePosition();
    const moved = mouse.x !== this.lastMouse.x || mouse.y !== this.lastMouse.y;
    this.lastMouse = mouse;
    const cards = this.cards();
    cards.forEach((card, i) => {
      if (moved && inRect(mouse, card)) next = i;
    });
    if (next !== this.selected) {
      this.selected = next;
      this.sfx('move');
    }
    const tapped = cards.findIndex(card => this.tappedIn(card));
    if (tapped >= 0) this.choose(MODE_IDS[tapped]);
    else if (this.pressed(['Space', 'Enter']))
      this.choose(MODE_IDS[this.selected]);
  }

  private choose(mode: ModeId): void {
    this.mode = mode;
    this.selected = MODE_IDS.indexOf(mode);
    this.save.lastMode = mode;
    this.store.store(this.save);
    this.sfx('choose');
    this.begin();
  }

  private begin(): void {
    this.today = dailyKey(new Date());
    const seed =
      this.mode === 'daily' ? this.today : Math.floor(Math.random() * 2 ** 31);
    this.round = new Round(createRng(seed));
    this.gameState = 'ready';
    this.readyLeft = READY_TIME;
    this.played = 0;
    this.ending = 0;
    this.finish = null;
    this.score = 0;
    this.pickups = 0;
    this.banner = 0;
    this.moods.clear();
    this.moods.add(0);
    this.fx.reset();
    this.backdrop.set(0);
    this.repeat.reset();
    this.gestures.cancel();
    this.sfx('tick');
  }

  private wantsMenu(): boolean {
    return this.pressed(MODE_KEYS);
  }

  private updateReady(dt: number): void {
    if (this.wantsMenu() || this.tappedIn(CHANGE_MODE, this.tall)) {
      this.toMenu();
      return;
    }
    // A direction held through the countdown arrives already charged.
    this.repeat.update(dt, this.down(LEFT_KEYS), this.down(RIGHT_KEYS));
    this.readyLeft -= dt;
    if (this.readyLeft > 0) return;
    this.gameState = 'playing';
    this.sfx('go');
    this.react(this.round!.start());
  }

  private commands(dt: number): Command[] {
    const out: Command[] = [];
    const steps = this.repeat.update(
      dt,
      this.down(LEFT_KEYS),
      this.down(RIGHT_KEYS)
    );
    for (let i = 0; i < Math.abs(steps); i++) {
      out.push(steps < 0 ? 'left' : 'right');
    }
    if (this.pressed(CW_KEYS) || this.tracker.rightJustPressed()) {
      out.push(this.tracker.rightJustPressed() ? 'ccw' : 'cw');
    }
    if (this.tracker.justPressed('KeyZ')) out.push('ccw');
    if (this.pressed(HOLD_KEYS)) out.push('hold');
    if (this.tracker.justPressed('Space')) out.push('drop');

    const at = this.tracker.pointerPosition();
    const gestures: Gesture[] = [];
    if (this.tracker.pointerJustPressed()) {
      if (inRect(at, this.tall?.hold ?? HOLD_AREA)) out.push('hold');
      else this.gestures.down(at.x, at.y, this.time);
    }
    if (this.tracker.pointerDown()) {
      gestures.push(...this.gestures.move(at.x, at.y, this.time));
    } else if (this.tracker.pointerJustReleased()) {
      gestures.push(...this.gestures.move(at.x, at.y, this.time));
      gestures.push(...this.gestures.up(this.time));
    }
    out.push(...gestures.map(g => GESTURE_COMMAND[g]));
    return out;
  }

  private updatePlaying(dt: number): void {
    const round = this.round!;
    // Changing your mind is free until the first piece has landed.
    if (round.pieces === 0 && this.wantsMenu()) {
      this.toMenu();
      return;
    }
    const commands = this.commands(dt);
    const limit = MODES[this.mode].timeLimit;
    this.played += dt;
    if (limit && this.played >= limit) {
      this.played = limit;
      this.end('time');
      return;
    }
    this.react(round.update(dt, commands, this.down(SOFT_KEYS)));
    this.sync();
    if (round.over) this.end('topOut');
    else if (round.lines >= (MODES[this.mode].lineGoal ?? Infinity)) {
      this.end('sprint');
    } else this.warn(dt);
  }

  private sync(): void {
    const round = this.round!;
    if (round.score - this.score > 90) this.scorePulse = 1;
    this.score = round.score;
    this.pickups = round.lines;
  }

  private dangerLevel(): number {
    if (!this.round || this.gameState !== 'playing') return 0;
    const height = stackHeight(this.round.board);
    if (height < DANGER_HEIGHT) return 0;
    // The lamps pulse; with flashes off they stay lit.
    return blink(0.5 + 0.5 * Math.sin(this.time * 7), 0.8);
  }

  private warn(dt: number): void {
    if (stackHeight(this.round!.board) < DANGER_HEIGHT) {
      this.beat = 0;
      return;
    }
    this.beat -= dt;
    if (this.beat <= 0) {
      this.beat = 1.1;
      this.sfx('heartbeat');
    }
  }

  private learn(key: keyof BlockSave['learned']): void {
    if (this.save.learned[key]) return;
    this.save.learned[key] = true;
    this.store.store(this.save);
  }

  private pan(): number {
    const piece = this.round?.piece;
    return piece ? ((piece.x + 1 - COLS / 2) / COLS) * 1.2 : 0;
  }

  private react(events: RoundEvent[]): void {
    const jitter = () => 0.96 + Math.random() * 0.08;
    for (const e of events) {
      if (e.type === 'move') {
        this.learn('move');
        this.sfx('move', jitter(), 1, this.pan());
      } else if (e.type === 'rotate') {
        this.learn('turn');
        this.sfx('turn', (e.kicked ? 1.12 : 1) * jitter(), 1, this.pan());
      } else if (e.type === 'soft') {
        this.sfx('soft', jitter());
      } else if (e.type === 'denied') {
        this.sfx('deny');
      } else if (e.type === 'hold') {
        this.learn('hold');
        this.sfx('hold');
      } else if (e.type === 'hardDrop') {
        this.learn('drop');
        this.fx.hardDrop(e.cells, e.distance, e.kind);
        this.sfx('slam', jitter(), 0.9);
      } else if (e.type === 'lock') {
        this.fx.lock(e.cells);
        this.sfx('lock', jitter());
      } else if (e.type === 'clear') {
        this.celebrate(e);
      } else if (e.type === 'twist') {
        this.fx.say('TWIST', `+${e.points.toLocaleString('en-US')}`, '#dcc0ff');
        this.sfx('twist');
      } else if (e.type === 'levelUp') {
        this.moods.add(moodIndex(e.level));
        this.backdrop.set(moodIndex(e.level));
        this.fx.levelUp(MOODS[moodIndex(e.level)].lamp);
        this.banner = 1.3;
        this.sfx('levelUp');
      } else if (e.type === 'spawn') {
        this.gestures.pieceChanged();
      }
    }
  }

  private celebrate(e: Extract<RoundEvent, { type: 'clear' }>): void {
    const lines = e.rows.length;
    const { award } = e;
    this.fx.clear(
      e.rows,
      e.contents,
      MOODS[moodIndex(this.round?.level ?? 1)].lamp
    );

    let title = e.twist ? `TWIST ${ROW_NAMES[lines]}` : ROW_NAMES[lines];
    let color = e.twist ? '#dcc0ff' : lines === 4 ? '#ffe4d2' : '#ffffff';
    if (e.perfect) {
      title = 'CLEAN GLASS';
      color = '#baffea';
    }
    const extra =
      award.afterglow > 1
        ? '  AFTERGLOW'
        : award.combo > 1
          ? `  COMBO x${award.combo}`
          : '';
    const loud = e.perfect || lines === 4 || !!e.twist;
    // The word grows with the clear: one row speaks, four shout.
    this.fx.say(
      title,
      `+${award.points.toLocaleString('en-US')}${extra}`,
      color,
      loud ? 42 : [26, 30, 35][lines - 1]
    );
    if (loud) {
      this.fx.blaze();
      this.fx.sparkle(WELL.x + WELL.w / 2, cellY(e.rows[0]), color, 46, 360);
    }
    for (const row of e.rows) {
      this.fx.sparkle(cellX(0), cellY(row) + 14, '#ffffff', 6, 160);
      this.fx.sparkle(cellX(COLS), cellY(row) + 14, '#ffffff', 6, 160);
    }

    const rate = 1 + Math.min(award.combo - 1, 8) * 0.06;
    if (lines === 4) this.sfx('prism', rate);
    else this.sfx(lines === 1 ? 'row1' : lines === 2 ? 'row2' : 'row3', rate);
    if (e.twist) this.sfx('twist');
    if (award.afterglow > 1) this.sfx('afterglow');
    if (e.perfect) this.sfx('perfect');
  }

  private end(finish: Finish): void {
    const round = this.round!;
    this.gameState = 'ending';
    this.finish = finish;
    this.ending = 0;
    this.gestures.cancel();
    this.endGameOutcome = finish === 'topOut' ? 'died' : 'completed';
    if (finish === 'sprint') {
      const bonus = sprintBonus(this.played);
      round.score += bonus;
      this.fx.say(
        '40 ROWS',
        `+${bonus.toLocaleString('en-US')} time`,
        '#baffea',
        true
      );
      this.fx.blaze();
    } else if (finish === 'time') {
      this.fx.say('TIME', '', '#ffffff', true);
    } else {
      this.fx.say('STACKED OUT', '', '#ff8a8e', true);
      this.fx.shake.add(0.6);
    }
    this.sfx(finish === 'topOut' ? 'topOut' : 'finish');
    this.sync();
  }

  private updateEnding(dt: number): void {
    this.ending += dt;
    if (this.ending < ENDING_TIME) return;
    this.gameState = 'over';
    this.endGame();
  }

  /** Keeps the best results; runs once for every run that ends. */
  private record(): void {
    const round = this.round;
    if (!round) return;
    if (this.mode === 'climb') {
      this.save.bestClimb = Math.max(this.save.bestClimb, round.score);
    } else if (this.mode === 'dash') {
      this.save.bestDash = Math.max(this.save.bestDash, round.score);
    } else if (this.mode === 'daily') {
      if (this.save.dailyKey !== this.today) this.save.dailyBest = 0;
      this.save.dailyKey = this.today;
      this.save.dailyBest = Math.max(this.save.dailyBest, round.score);
    } else if (this.finish === 'sprint') {
      this.save.bestSprint = this.save.bestSprint
        ? Math.min(this.save.bestSprint, this.played)
        : this.played;
    }
    this.store.store(this.save);
  }

  protected onGameEnd(): void {
    this.record();
    const round = this.round;
    const sprinted = this.finish === 'sprint';
    // Metric names are matched by achievements and challenges.
    this.extendedGameData = {
      lines_cleared: round?.lines ?? 0,
      puzzle_level: round?.level ?? 0,
      tetris_count: round?.quads ?? 0,
      unique_themes: round ? this.moods.size : 0,
      max_combo: round?.scorer.maxCombo ?? 0,
      twists: round?.twists ?? 0,
      perfect_clears: round?.perfects ?? 0,
      afterglow_best: round?.scorer.bestAfterglow ?? 0,
      sprint_finished: sprinted ? 1 : 0,
      daily_lines: this.mode === 'daily' ? (round?.lines ?? 0) : 0,
    };
  }

  private look(): WellLook {
    const round = this.round;
    const dark =
      this.finish === 'topOut' ? Math.floor((this.ending / 1.2) * 22) : 0;
    return {
      mood: moodIndex(round?.level ?? 1),
      slide: this.fx.slide,
      slideT: this.fx.slideT,
      danger: this.dangerLevel(),
      time: this.time,
      darkRows: Math.max(0, Math.min(20, dark)),
      flare: screenFlash(this.fx.flare),
      wipeY: this.fx.wipeY,
    };
  }

  private drawBoard(ctx: CanvasRenderingContext2D): void {
    const round = this.round!;
    const look = this.look();
    ctx.save();
    this.onGlass(ctx);
    this.fx.shake.apply(ctx);
    this.wellView.drawCase(ctx, look);
    // A landing's weight: everything behind the glass dips and springs back.
    const dip = this.fx.dip;
    if (dip) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(WELL.x, WELL.y, WELL.w, WELL.h);
      ctx.clip();
      ctx.translate(0, dip);
    }
    this.fx.drawUnder(ctx);
    this.wellView.drawStack(ctx, round.board, look);
    if (this.gameState === 'playing') {
      this.wellView.drawFalling(ctx, round, look);
    }
    this.fx.drawOver(ctx);
    if (dip) ctx.restore();
    this.drawBanner(ctx);
    this.fx.drawPopup(ctx);
    if (this.gameState === 'ready') {
      drawReady(ctx, this.mode, this.readyLeft, this.touch);
    }
    ctx.restore();
  }

  /** Outline text only, below the pieces' entry, so it never hides a fall. */
  private drawBanner(ctx: CanvasRenderingContext2D): void {
    if (this.banner <= 0 || !this.round) return;
    const mood = MOODS[moodIndex(this.round.level)];
    const x = WELL.x + WELL.w / 2;
    const y = WELL.y + 270;
    ctx.save();
    ctx.globalAlpha = Math.min(0.92, this.banner * 1.5);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(8, 5, 14, 0.85)';
    ctx.font = displayFont(30, 800);
    ctx.strokeText(`LEVEL ${this.round.level}`, x, y);
    ctx.fillStyle = INK;
    ctx.fillText(`LEVEL ${this.round.level}`, x, y);
    ctx.font = sansFont(19, 700);
    ctx.strokeText(mood.name, x, y + 28);
    ctx.fillStyle = mood.lamp;
    ctx.fillText(mood.name, x, y + 28);
    ctx.restore();
  }

  /** Maps the 4:3 well's coordinates onto whichever cabinet is up. */
  private onGlass(ctx: CanvasRenderingContext2D): void {
    if (!this.tall) return;
    ctx.translate(this.tall.dx, this.tall.dy);
    ctx.scale(this.tall.scale, this.tall.scale);
  }

  private drawWall(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    if (this.tall) {
      const cover = this.tall.height / HEIGHT;
      ctx.translate((WIDTH / 2) * (1 - cover), 0);
      ctx.scale(cover, cover);
    }
    this.backdrop.draw(ctx);
    // High contrast: the room behind the well and cards is darkened.
    dimScenery(ctx, 0, 0, WIDTH, HEIGHT, 0.55);
    ctx.restore();
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.fitScreen();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    this.drawWall(ctx);
    if (this.gameState === 'menu' || !this.round) {
      drawMenu(ctx, this.tiles, {
        selected: this.selected,
        save: this.save,
        today: this.today,
        touch: this.touch,
        time: this.time,
        height: this.tall?.height ?? HEIGHT,
      });
      return;
    }
    this.drawBoard(ctx);
    const limit = MODES[this.mode].timeLimit;
    const model: HudModel = {
      round: this.round,
      mode: this.mode,
      seconds: this.played,
      timeLeft: limit ? limit - this.played : null,
      save: this.save,
      touch: this.touch,
      scorePulse: this.scorePulse,
    };
    if (this.tall) {
      drawTallHud(ctx, this.tiles, model, this.today, this.tall);
    } else drawHud(ctx, this.tiles, model, this.today);
  }

  private summary(): Summary {
    const round = this.round;
    if (!round) {
      return {
        title: 'BLOCK PUZZLE',
        color: INK,
        stats: [],
        next: 'Pick a mode to play',
      };
    }
    const finish = this.finish;
    const title =
      finish === 'sprint'
        ? 'SPRINT COMPLETE'
        : finish === 'time'
          ? 'TIME'
          : finish === 'topOut'
            ? 'STACKED OUT'
            : 'RUN ENDED';
    const num = (n: number) => n.toLocaleString('en-US');
    const stats: [string, string][] = [
      ['ROWS', num(round.lines)],
      finish === 'sprint'
        ? ['TIME', clock(this.played)]
        : ['LEVEL', num(round.level)],
      ['BEST COMBO', `x${round.scorer.maxCombo}`],
      ['PRISMS', num(round.quads)],
      ['TWISTS', num(round.twists)],
      ['MODE', MODES[this.mode].name],
    ];
    const best =
      this.mode === 'climb'
        ? this.save.bestClimb
        : this.mode === 'dash'
          ? this.save.bestDash
          : this.save.dailyBest;
    const next =
      this.mode === 'sprint'
        ? finish === 'sprint'
          ? `Best ${clock(this.save.bestSprint)}. Next: shave a second.`
          : `${Math.max(0, 40 - round.lines)} rows short of the flag. Go again.`
        : this.mode === 'climb'
          ? `Next: level ${round.level + 1} at ${round.level * 10} rows`
          : round.score >= best && round.score > 0
            ? 'New best! Now beat it.'
            : `Best to beat: ${num(best)}`;
    return {
      title,
      color: finish === 'topOut' ? '#ff8a8e' : '#baffea',
      stats,
      next,
    };
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.fitScreen();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    this.drawWall(ctx);
    if (this.round) {
      ctx.save();
      this.onGlass(ctx);
      // The stack stays lit under the summary so the last well can be read.
      const look = { ...this.look(), danger: 0, darkRows: 0 };
      this.wellView.drawCase(ctx, look);
      this.wellView.drawStack(ctx, this.round.board, look);
      ctx.restore();
    }
    drawSummary(ctx, this.summary(), this.tall?.height);
  }

  protected onPause(): void {
    this.gestures.cancel();
  }

  protected onResume(): void {
    this.armed = false;
    this.repeat.reset();
    this.tracker.reset();
  }

  protected onRestart(): void {
    this.extendedGameData = null;
    this.armed = false;
    this.tracker.reset();
    this.backdrop = new Backdrop();
    this.endGameOutcome = 'died';
    this.begin();
  }
}
