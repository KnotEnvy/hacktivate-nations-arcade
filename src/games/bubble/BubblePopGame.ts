// Bubble Pop: blow soap bubbles up into the tank, match three to pop them and
// let whatever was hanging from them fall, before the press reaches the line.

import { BaseGame } from '@/games/shared/BaseGame';
import { dimScenery, screenFlash } from '@/games/shared/fx/comfort';
import { HitStop, Shake } from '@/games/shared/fx/juice';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { GameSave } from '@/games/shared/save/GameSave';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, GameScore, RunPhase } from '@/lib/types';
import { SFX } from './audio/sfx';
import { LEVELS } from './content/levels';
import { angleTo, clampAngle, trace } from './core/aim';
import type { Special } from './core/board';
import { cellY, LAUNCH_X, LAUNCH_Y, WALL_L, WALL_R } from './core/geometry';
import {
  BubbleRun,
  FEVER_MULTIPLIERS,
  FEVER_NAMES,
  type RunEvent,
} from './core/run';
import { BubbleArt, TINTS } from './render/bubbles';
import { Effects } from './render/effects';
import {
  drawFeverFrame,
  drawLastBubble,
  FEVER_COLORS,
  FoamBath,
} from './render/party';
import {
  drawBoard,
  drawFlight,
  drawForecast,
  drawLoose,
  drawPreview,
  preview,
  type Jolt,
  type Preview,
} from './render/field';
import { drawHud, drawMap, drawReport, mapNodeAt } from './render/hud';
import {
  drawTallHud,
  drawTallReport,
  MAP_SCALE,
  mapOffset,
  tallLayout,
  toMap,
  toTank,
  type Tall,
} from './render/tall';
import {
  drawBolt,
  drawClearCard,
  drawLauncher,
  SPECIAL_INFO,
} from './render/launcher';
import { text, type Ctx } from './render/kit';
import { DISH, Scene } from './render/scene';
import { parseSave, withClear, type BubbleSave } from './state/progress';

const LEFT_KEYS = ['ArrowLeft', 'KeyA'] as const;
const RIGHT_KEYS = ['ArrowRight', 'KeyD'] as const;
const FIRE_KEYS = ['Space', 'ArrowUp', 'KeyW', 'Enter'] as const;
const SWAP_KEYS = ['ArrowDown', 'KeyS', 'KeyX'] as const;
const FINE_KEYS = ['ShiftLeft', 'ShiftRight'] as const;
const KEYS = [
  ...LEFT_KEYS,
  ...RIGHT_KEYS,
  ...FIRE_KEYS,
  ...SWAP_KEYS,
  ...FINE_KEYS,
];

type Screen = 'map' | 'play';

/** Seconds the how-to words stay up without a press. */
const HINT_TIME = 4;

export class BubblePopGame extends BaseGame {
  manifest: GameManifest = {
    id: 'bubble',
    title: 'Bubble Pop',
    thumbnail: '/games/bubble/bubble-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 80,
    tier: 1,
    description:
      'Blow soap bubbles into the tank, match three and drop the rest.',
  };

  private screen: Screen = 'play';
  private run!: BubbleRun;
  private readonly store = new GameSave<BubbleSave>('bubble', parseSave);
  private save: BubbleSave = parseSave(null);
  private selected = 0;
  private lastTank: number | null = null;
  private best = 0;
  private newBest = false;

  private readonly press = new PressTracker();
  private armed = false;
  private coarse = false;
  /** The upright works, or null for the 4:3 ones. */
  private tall: Tall | null = null;
  private angle = -Math.PI / 2;
  private turning = 0;
  private mouse = { x: -1, y: -1 };
  private dragging = false;

  private art!: BubbleArt;
  private scene!: Scene;
  private readonly fx = new Effects();
  private readonly foam = new FoamBath();
  private hintAge = 0;
  private hintShots = 0;
  private hintUsed = false;
  private readonly shake = new Shake(10, 0.012, 2.2);
  private readonly hitStop = new HitStop();
  private jolt: Jolt | null = null;
  private plan: Preview | null = null;
  private planKey = '';

  private clock = 0;
  private shownDrop = 0;
  private shownScore = 0;
  private flash = 0;
  private kick = 0;
  private swapAge = 9;
  private slipAge = 9;
  private clearAge = 0;
  private bolt: { y: number; life: number } | null = null;
  private lastClear: { stars: number; bonus: number; shots: number } | null =
    null;

  protected onInit(): void {
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.coarse =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)')?.matches === true;
    this.art = new BubbleArt();
    this.scene = new Scene();
    this.fitScreen();
    this.begin();
  }

  /**
   * Switches layouts when the screen is turned, mid-run or not. The shell
   * resizes the canvas; a taller one than 4:3 means the upright works.
   */
  private fitScreen(): void {
    const height = this.canvas.height > 600 ? this.canvas.height : null;
    if (height === (this.tall?.height ?? null)) return;
    this.tall = height ? tallLayout(height) : null;
    // A drag under way was measured on the old picture.
    this.dragging = false;
    this.armed = false;
  }

  protected onResize(): void {
    this.fitScreen();
  }

  private get dish(): { x: number; y: number; r: number } {
    return this.tall?.dish ?? DISH;
  }

  protected onRestart(): void {
    this.begin();
  }

  protected onPause(): void {
    // A drag that was interrupted must not fire when the game comes back.
    this.armed = false;
    this.dragging = false;
    this.run?.dropBuffered();
  }

  private begin(): void {
    this.save = this.store.load();
    this.best = this.save.best;
    this.newBest = false;
    this.selected =
      this.lastTank ?? Math.min(this.save.unlocked, LEVELS.length);
    this.endGameOutcome = 'died';
    this.clock = 0;
    this.newRun(this.selected);
    // Someone who has never cleared a tank has nothing to choose between.
    this.screen = this.save.unlocked > 0 ? 'map' : 'play';
  }

  private newRun(tank: number): void {
    this.run = new BubbleRun(Math.floor(Math.random() * 0x7fffffff), tank);
    this.fx.clear();
    this.foam.clear();
    this.hintAge = 0;
    this.hintShots = 0;
    this.hintUsed = false;
    this.shake.reset();
    this.hitStop.reset();
    this.press.reset();
    this.armed = false;
    this.angle = -Math.PI / 2;
    this.turning = 0;
    this.mouse = { x: -1, y: -1 };
    this.dragging = false;
    this.jolt = null;
    this.plan = null;
    this.planKey = '';
    this.shownDrop = 0;
    this.shownScore = 0;
    this.flash = 0;
    this.kick = 0;
    this.swapAge = 9;
    this.slipAge = 9;
    this.bolt = null;
    this.lastClear = null;
    this.extendedGameData = this.run.metrics();
  }

  private openTank(tank: number): void {
    this.lastTank = tank;
    this.newRun(tank);
    this.screen = 'play';
    this.sound('confirm');
  }

  // ----------------------------------------------------------------- update

  protected runPhase(): RunPhase {
    if (this.screen === 'map') return 'menu';
    return this.run.phase === 'over' ? 'decided' : 'play';
  }

  protected onUpdate(dt: number): void {
    this.fitScreen();
    this.clock += dt;
    this.press.update(this.services.input, KEYS, dt);
    if (this.press.isTouch()) this.coarse = true;
    if (!this.armed) {
      // Whatever pressed Start, or picked a tank, must be let go first.
      this.armed =
        !this.press.pointerDown() && !KEYS.some(k => this.press.isDown(k));
      this.mouse = toTank(this.tall, this.services.input.getMousePosition());
    } else if (this.screen === 'map') this.mapInput();
    else this.playInput(dt);

    if (this.screen !== 'play') return;

    const run = this.run;
    const step = this.hitStop.filter(dt);
    if (run.phase === 'over') run.tickOver(step);
    else run.update(step);
    this.consume();
    this.updateShow(dt);
    if (run.finished) this.endGame();
  }

  private updateShow(dt: number): void {
    const run = this.run;
    this.fx.update(dt);
    this.shake.update(dt);
    this.flash = Math.max(0, this.flash - dt * 2.8);
    this.kick = Math.max(0, this.kick - dt * 7);
    this.swapAge += dt;
    this.slipAge += dt;
    if (run.stats.shots !== this.hintShots) {
      this.hintShots = run.stats.shots;
      this.hintAge = 0;
      this.hintUsed = false;
    } else this.hintAge += dt;
    this.clearAge = run.phase === 'cleared' ? this.clearAge + dt : 0;
    if (this.jolt) this.jolt.age += dt;
    if (this.bolt) {
      this.bolt.life -= dt;
      if (this.bolt.life <= 0) this.bolt = null;
    }
    this.shownDrop += (run.drop - this.shownDrop) * Math.min(1, dt * 11);
    const gap = run.score - this.shownScore;
    this.shownScore =
      Math.abs(gap) < 5
        ? run.score
        : Math.round(this.shownScore + gap * Math.min(1, dt * 11));
    this.score = run.score;
    this.updatePlan();
  }

  private updatePlan(): void {
    const run = this.run;
    if (run.phase !== 'aim' && run.phase !== 'load') {
      this.plan = null;
      this.planKey = '';
      return;
    }
    const path = trace(run.board, this.angle, run.drop);
    const end = path.path[path.path.length - 1];
    const id = [
      this.angle.toFixed(3),
      path.cell.r,
      path.cell.c,
      Math.round(end.x),
      run.current,
      run.stats.shots,
      run.drop,
      run.levelIndex,
    ].join();
    if (id === this.planKey) return;
    this.planKey = id;
    this.plan = preview(run.board, run.current, path, run.drop);
  }

  private mapInput(): void {
    const move = this.press.anyJustPressed(LEFT_KEYS)
      ? -1
      : this.press.anyJustPressed(RIGHT_KEYS)
        ? 1
        : this.press.justPressed('ArrowUp')
          ? -4
          : this.press.anyJustPressed(['ArrowDown', 'KeyS'])
            ? 4
            : 0;
    if (move) {
      const next = Math.max(
        0,
        Math.min(this.save.unlocked, this.selected + move)
      );
      if (next !== this.selected) {
        this.selected = next;
        this.sound('move');
      }
    }
    if (this.press.anyJustPressed(['Space', 'Enter', 'KeyW'])) {
      this.openTank(this.selected);
      return;
    }
    if (this.press.pointerJustReleased()) {
      const p = toMap(this.tall, this.press.pointerPosition());
      // The endless button is slim: the upright map gives it a taller target.
      const node = mapNodeAt(p.x, p.y, this.tall ? 38 : undefined);
      if (node !== null && node <= this.save.unlocked) this.openTank(node);
    }
  }

  private playInput(dt: number): void {
    const run = this.run;
    const held = (codes: readonly string[]) =>
      codes.some(code => this.press.isDown(code));
    const turn = (held(RIGHT_KEYS) ? 1 : 0) - (held(LEFT_KEYS) ? 1 : 0);
    if (turn) {
      // A tap nudges; holding speeds up.
      this.turning = Math.min(1, this.turning + dt / 0.55);
      const speed = held(FINE_KEYS) ? 0.22 : 0.45 + this.turning ** 2 * 1.75;
      this.angle = clampAngle(this.angle + turn * speed * dt);
    } else this.turning = 0;
    if (
      turn ||
      this.press.pointerJustPressed() ||
      this.press.anyJustPressed(FIRE_KEYS) ||
      this.press.anyJustPressed(SWAP_KEYS)
    ) {
      this.hintUsed = true;
    }

    const mouse = toTank(this.tall, this.services.input.getMousePosition());
    const touch = this.press.isTouch();
    if (
      !touch &&
      Math.hypot(mouse.x - this.mouse.x, mouse.y - this.mouse.y) > 1
    ) {
      this.angle = angleTo(mouse.x, mouse.y);
    }
    this.mouse = mouse;

    if (this.press.anyJustPressed(SWAP_KEYS) || this.press.rightJustPressed()) {
      this.swap();
    }
    if (this.press.anyJustPressed(FIRE_KEYS)) run.fire(this.angle);

    const p = toTank(this.tall, this.press.pointerPosition());
    if (this.press.pointerJustPressed()) {
      const { dish } = this;
      const onDish = Math.hypot(p.x - dish.x, p.y - dish.y) < dish.r + 14;
      const onWand = Math.hypot(p.x - LAUNCH_X, p.y - LAUNCH_Y) < 34;
      if (onDish || onWand) this.swap();
      else this.dragging = true;
    }
    if (!this.dragging) return;
    // Pulling below the wand calls the shot off.
    const cancelled = p.y > LAUNCH_Y - 6;
    if (this.press.pointerDown()) {
      if (!cancelled) this.angle = angleTo(p.x, p.y);
    } else {
      this.dragging = false;
      if (!cancelled) {
        this.angle = angleTo(p.x, p.y);
        run.fire(this.angle);
      }
    }
  }

  private swap(): void {
    if (this.run.swap()) {
      this.swapAge = 0;
      this.planKey = '';
    }
  }

  // ----------------------------------------------------------------- events

  private sound(name: keyof typeof SFX, volume = 1, rate = 1, delay = 0): void {
    const audio = this.services.audio;
    audio.playSfx?.(SFX[name], {
      volume,
      rate: rate * (0.97 + Math.random() * 0.06),
      when: delay ? (audio.getAudioTime?.() ?? 0) + delay : undefined,
    });
  }

  private consume(): void {
    const events = this.run.events;
    if (!events.length) return;
    for (const event of events) this.react(event);
    events.length = 0;
    this.extendedGameData = this.run.metrics();
  }

  private react(event: RunEvent): void {
    const run = this.run;
    switch (event.type) {
      case 'level': {
        this.shownDrop = 0;
        this.lastClear = null;
        this.foam.clear();
        const { creep, name } = run.level;
        const task = creep
          ? `the press drops every ${creep} shots`
          : 'free every bubble';
        this.fx.announce(
          name,
          event.index < LEVELS.length
            ? `Tank ${event.index + 1}: ${task}`
            : `Endless: ${task}`,
          '#7fe0e8',
          creep ? 2.4 : 1.7
        );
        break;
      }
      case 'fire':
        this.kick = 1;
        this.sound('fire', 0.8);
        break;
      case 'bounce':
        this.sound('bounce', 0.8);
        this.fx.burst(event.x, event.y, '#bfe4ff');
        break;
      case 'stick':
        this.sound('stick', 0.9);
        this.jolt = { x: event.x, y: event.y, age: 0 };
        break;
      case 'slip':
        // Losing the only link of a combo costs nothing worth announcing.
        if (event.was < 2) break;
        this.slipAge = 0;
        this.sound('slip', 0.8);
        break;
      case 'pop':
        if (event.order < 6) {
          this.sound('pop', 0.8, 1 + Math.min(event.order, 8) * 0.05);
        }
        this.fx.burst(event.x, event.y, TINTS[event.kind].body);
        this.foam.add(event.kind);
        break;
      case 'score':
        this.scored(event);
        break;
      case 'splash':
        if (event.order < 2) this.sound('splash', 0.55, 1 + event.order * 0.2);
        this.fx.splash(event.x, TINTS[event.kind].body);
        this.foam.add(event.kind);
        break;
      case 'special':
        this.special(event.special, event.x, event.y);
        break;
      case 'ready':
        this.sound('ready');
        this.fx.popup(
          `${SPECIAL_INFO[event.special].name} NEXT`,
          this.tall ? this.dish.x + 30 : DISH.x - 40,
          this.dish.y - (this.tall ? 58 : 46),
          20,
          '#ffe2a0'
        );
        break;
      case 'fever':
        this.sound('fever', 0.9, 1 + event.level * 0.06);
        this.fx.say(
          `${FEVER_NAMES[event.level]} ×${FEVER_MULTIPLIERS[event.level]}`,
          FEVER_COLORS[event.level],
          38
        );
        // Two big bubbles burst against the glass.
        if (!getPlayerSettings().reducedMotion) {
          for (const x of [WALL_L + 20, WALL_R - 20]) {
            this.fx.burst(x, 300, FEVER_COLORS[event.level]);
          }
        }
        break;
      case 'idle':
        this.sound('warn', 0.7);
        this.fx.say('Too slow: the press creeps', '#ff9aa6', 24);
        break;
      case 'warn':
        this.sound('warn');
        this.fx.say('A miss drops the press', '#ff9aa6', 24);
        break;
      case 'ceiling':
        this.sound('ceiling');
        this.shake.add(0.55);
        break;
      case 'swap':
        this.sound('swap', 0.8);
        break;
      case 'clear':
        this.cleared(event);
        break;
      case 'over':
        this.endGameOutcome = 'died';
        this.sound('over');
        this.shake.add(1);
        this.fx.announce('OVER THE LINE', '', '#ff8c99', 1.8);
        break;
    }
  }

  private scored(event: Extract<RunEvent, { type: 'score' }>): void {
    const total = event.popped + event.dropped;
    this.jolt = { x: event.x, y: event.y, age: 0 };
    this.fx.popup(
      `+${event.points}`,
      event.x,
      event.y + 8,
      total > 7 ? 30 : 23
    );
    this.shake.add(Math.min(0.6, total * 0.04));
    if (total >= 7) {
      this.hitStop.trigger(0.08);
      this.flash = Math.min(1, total / 16);
    }
    if (event.dropped >= 10) {
      this.fx.announce('CASCADE!', `${event.dropped} fell`, '#ffe2a0', 1.2);
    } else if (event.dropped >= 4) {
      this.fx.say(`${event.dropped} DROPPED!`, '#7fe0e8', 32);
    }
  }

  private special(type: Special, x: number, y: number): void {
    this.sound(type);
    this.shake.add(type === 'bomb' ? 0.8 : 0.45);
    this.flash = 0.8;
    const color = {
      bomb: '#ff9b4a',
      rainbow: '#ff9ff3',
      lightning: '#ffe14d',
      freeze: '#a8e6ff',
      star: '#ffd23d',
    }[type];
    this.fx.sparks(x, y, color, type === 'bomb' ? 30 : 18);
    if (type === 'lightning') this.bolt = { y, life: 0.3 };
    this.fx.popup(SPECIAL_INFO[type].name, x, y - 54, 26, color);
  }

  private cleared(event: Extract<RunEvent, { type: 'clear' }>): void {
    const tank = this.run.levelIndex;
    this.lastClear = event;
    this.endGameOutcome = 'completed';
    this.save = withClear(this.save, tank, event.stars);
    this.store.store(this.save);
    this.lastTank = Math.min(tank + 1, LEVELS.length);
    this.flash = 1;
    this.sound('clear');
    for (let i = 0; i < event.stars; i++) {
      this.sound('star1', 0.9, 1 + i * 0.19, 0.5 + i * 0.3);
    }
    for (let i = 0; i < 6; i++) {
      this.fx.burst(180 + i * 88, 120 + (i % 2) * 120, '#ffd86a');
    }
    this.fx.sparks(400, 248, '#ffd23d', 28);
    if (tank === LEVELS.length - 1) {
      this.fx.announce('EVERY TANK CLEAR!', 'open water next', '#ffe2a0', 2.4);
    }
  }

  protected onGameEnd(finalScore: GameScore): void {
    if (finalScore.timePlayedMs <= 0 || finalScore.score <= 0) return;
    this.newBest = finalScore.score > this.save.best && this.save.best > 0;
    this.save = {
      ...this.save,
      best: Math.max(this.save.best, finalScore.score),
    };
    this.best = this.save.best;
    this.store.store(this.save);
  }

  // ---------------------------------------------------------------- drawing

  /** Draws in tank coordinates on whichever layout is up. */
  private inTank(ctx: Ctx, draw: () => void): void {
    const { tall } = this;
    if (!tall) {
      draw();
      return;
    }
    ctx.save();
    ctx.translate(tall.dx, tall.dy);
    ctx.scale(tall.scale, tall.scale);
    draw();
    ctx.restore();
  }

  private drawScene(ctx: Ctx, live: boolean): void {
    const run = this.run;
    const time = this.clock;
    const { tall } = this;
    const height = tall?.height ?? 600;
    /** The canvas's foot, in tank coordinates. */
    const floor = tall ? (height - tall.dy) / tall.scale : 600;
    const lean = -Math.cos(this.angle);
    if (tall) this.scene.drawTallWall(ctx, height);
    this.inTank(ctx, () => {
      ctx.save();
      this.shake.apply(ctx);
      if (tall) {
        this.scene.drawDepth(ctx, time, lean);
        this.scene.drawAlarm(
          ctx,
          time,
          run.tension,
          -tall.dy / tall.scale,
          floor
        );
      } else this.scene.drawBack(ctx, time, run.tension, lean);
      // High contrast: the water and wall sink behind everything in play.
      const scale = tall?.scale ?? 1;
      const left = -(tall?.dx ?? 0) / scale;
      const top = -(tall?.dy ?? 0) / scale;
      dimScenery(ctx, left - 20, top - 20, 800 / scale + 40, floor - top + 40);
      this.scene.drawPress(ctx, this.shownDrop);
      drawBoard(ctx, this.art, run, this.shownDrop, time, this.jolt);
      this.scene.drawLine(ctx, time, run.tension);
      if (live && this.plan) {
        drawForecast(ctx, this.plan, this.shownDrop, time, run.levelIndex < 2);
        drawPreview(ctx, this.art, this.plan, run.current, time);
      }
      drawFlight(ctx, this.art, run);
      this.scene.drawFront(ctx);
      if (live) drawFeverFrame(ctx, run.feverLevel, time);
      const launcher = () =>
        drawLauncher(ctx, this.art, this.scene, {
          run,
          angle: this.angle,
          kick: this.kick,
          swapAge: this.swapAge,
          time,
          coarse: this.coarse,
          live,
          dish: this.dish,
          upright: !!tall,
          hint: !this.hintUsed && this.hintAge < HINT_TIME,
        });
      // Sideways the wand stands in the trough; upright the swap dish sits
      // lower, so it floats in front of the water.
      if (!tall) launcher();
      drawLoose(ctx, this.art, run, time);
      this.scene.drawWater(ctx, time, floor);
      if (tall) {
        // The foam bath is laid out on the canvas, under the wand's handle.
        ctx.save();
        ctx.scale(1 / tall.scale, 1 / tall.scale);
        ctx.translate(-tall.dx, -tall.dy);
        const top = tall.dy + (LAUNCH_Y + 72) * tall.scale;
        this.foam.draw(ctx, this.art, top, height, time);
        ctx.restore();
        launcher();
      }
      if (live) {
        if (this.bolt) drawBolt(ctx, this.bolt.y, this.bolt.life);
        this.fx.draw(ctx);
      }
      ctx.restore();
    });
    if (live && this.flash > 0) {
      ctx.fillStyle = `rgba(220, 245, 255, ${screenFlash(0.2 * this.flash)})`;
      ctx.fillRect(0, 0, 800, height);
    }
  }

  private drawMapScreen(ctx: Ctx): void {
    const { tall } = this;
    if (!tall) {
      drawMap(ctx, this.save, this.selected, this.clock, this.coarse);
      return;
    }
    const at = mapOffset(tall);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(MAP_SCALE, MAP_SCALE);
    drawMap(ctx, this.save, this.selected, this.clock, this.coarse);
    ctx.restore();
  }

  protected onRender(ctx: Ctx): void {
    this.fitScreen();
    if (this.screen !== 'map') {
      this.drawScene(ctx, true);
      return;
    }
    if (this.tall) {
      this.scene.drawTallWall(ctx, this.tall.height);
      // The trough runs along the foot of the taller wall.
      ctx.save();
      ctx.translate(0, this.tall.height - 600);
      this.scene.drawWater(ctx, this.clock);
      ctx.restore();
      return;
    }
    this.scene.drawBack(ctx, this.clock, 0);
    this.scene.drawWater(ctx, this.clock);
  }

  protected onRenderUI(ctx: Ctx): void {
    if (this.screen === 'map') {
      this.drawMapScreen(ctx);
      return;
    }
    const run = this.run;
    if (this.tall) {
      drawTallHud(
        ctx,
        run,
        this.tall,
        this.shownScore,
        this.clock,
        this.slipAge < 1.2
      );
    } else drawHud(ctx, run, this.shownScore, this.clock, this.slipAge);
    this.inTank(ctx, () => {
      // Banners sit in the open water under the lowest bubble, or under the
      // card once the tank is empty.
      const floor = cellY(run.board.lowestRow, run.drop);
      const open =
        run.phase === 'cleared'
          ? 414
          : Math.max(300, Math.min(430, floor + 80));
      this.fx.drawBanner(ctx, open);
      // Upright the news has the water between the dish and the special card.
      this.fx.drawMessages(ctx, this.newsLine(open), this.tall ? 250 : 420);
      if (this.lastClear && run.phase === 'cleared') {
        drawLastBubble(ctx, this.art, this.clearAge);
        this.drawCheer(ctx, this.clearAge);
        drawClearCard(ctx, this.lastClear, this.clearAge);
      }
    });
  }

  /**
   * Where news is written. Upright it goes in the water under the dish, which
   * nothing in play crosses; sideways low in the tank, where only a falling
   * bubble passes, and fast.
   */
  private newsLine(open: number): number {
    const { tall } = this;
    if (!tall) return Math.max(436, this.fx.announcing ? open + 70 : 0);
    return Math.min(
      tall.dish.y + 112 / tall.scale,
      (tall.height - 72 - tall.dy) / tall.scale
    );
  }

  /** A word over the card as the last bubble goes. */
  private drawCheer(ctx: Ctx, age: number): void {
    const calm = getPlayerSettings().reducedMotion;
    const pop = calm || age >= 0.22 ? 1 : 1.6 - (age / 0.22) * 0.6;
    ctx.save();
    ctx.translate(400, 134);
    ctx.scale(pop, pop);
    text(ctx, 'SPARKLING!', 0, 0, {
      size: 46,
      color: '#ffe27a',
      align: 'center',
      display: true,
      weight: 900,
      outline: true,
    });
    ctx.restore();
  }

  protected onRenderEnded(ctx: Ctx): void {
    if (this.screen === 'map') {
      this.onRender(ctx);
      this.drawMapScreen(ctx);
      return;
    }
    this.fitScreen();
    this.drawScene(ctx, false);
    if (this.tall) {
      drawTallReport(ctx, this.run, this.best, this.newBest);
      return;
    }
    drawHud(ctx, this.run, this.run.score, this.clock, this.slipAge);
    drawReport(ctx, this.run, this.best, this.newBest);
  }
}
