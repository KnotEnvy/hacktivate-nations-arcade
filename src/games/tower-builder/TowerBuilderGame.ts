// Tower Builder: swing, drop, keep what overlaps, and build a paper city from
// the street to the stars.

import { BaseGame } from '@/games/shared/BaseGame';
import {
  dimScenery,
  idleTime,
  markBox,
  screenFlash,
} from '@/games/shared/fx/comfort';
import { HitStop, Shake } from '@/games/shared/fx/juice';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { GameSave } from '@/games/shared/save/GameSave';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, GameScore, RunPhase } from '@/lib/types';
import { SFX, type SfxName } from './audio/sfx';
import { BIOMES } from './content/biomes';
import { BLOCKS, POWERUPS } from './content/blocks';
import * as C from './core/constants';
import { STORM_FLOOR, TowerRun } from './core/run';
import type { BlockType, RunEvent } from './core/types';
import {
  craneLayer,
  drawCrowd,
  drawHoist,
  drawMastFoot,
  drawOperator,
  drawSupplyBalloon,
  drawWindsock,
  makeCrowd,
  type Mood,
} from './render/actors';
import { Backdrop } from './render/backdrop';
import { Effects } from './render/effects';
import { drawFloor } from './render/floors';
import {
  drawHud,
  drawReport,
  drawTallHud,
  drawTallReport,
  HOLD_RECT,
  inRect,
} from './render/hud';
import {
  blit,
  box,
  CREAM,
  cutOut,
  cutText,
  INK,
  label,
  poly,
  type Ctx,
  type Layer,
} from './render/paper';
import { tallLayout, viewOf, type Tall } from './render/tall';
import { parseSave, rankFor, type TowerSave } from './state/progress';

const DROP_KEYS = ['Space', 'Enter', 'ArrowUp', 'KeyW'] as const;
const HOLD_KEYS = [
  'KeyX',
  'ArrowDown',
  'KeyS',
  'ShiftLeft',
  'ShiftRight',
] as const;
const KEYS = [...DROP_KEYS, ...HOLD_KEYS];
/** How long the opening hint stays if nothing is pressed. */
const HINT_TIME = 4;
/** A perfect floor sends light down the tower for this long. */
const WAVE_TIME = 0.6;
/** The pennant hung on the tower where each district begins. */
const PENNANTS: Record<string, string> = {
  ROOFTOPS: '#c4553f',
  CLOUDS: '#2466b8',
  STORM: '#3f4668',
  STRATOSPHERE: '#5a4bb0',
  STARS: '#2b2560',
};

export class TowerBuilderGame extends BaseGame {
  manifest: GameManifest = {
    id: 'tower-builder',
    title: 'Tower Builder',
    thumbnail: '/games/tower-builder/tower-builder-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 80,
    tier: 1,
    description:
      'Swing, drop and stack a paper city from the street to the stars.',
  };

  private run!: TowerRun;
  private readonly store = new GameSave<TowerSave>('tower-builder', parseSave);
  private save: TowerSave = parseSave(null);
  private xpBefore = 0;
  private newBest = false;

  private readonly press = new PressTracker();
  private armed = false;
  private coarse = false;
  /** The upright cabinet, while the canvas is taller than 4:3. */
  private tall: Tall | null = null;

  private backdrop!: Backdrop;
  private crane!: Layer;
  private readonly crowd = makeCrowd();
  private readonly fx = new Effects();
  private readonly shake = new Shake(9, 0.012, 2);
  private readonly hitStop = new HitStop();

  private mood: Mood = 'idle';
  private moodLeft = 0;
  private clock = 0;
  private flash = 0;
  private landedAt = -9;
  private heldAt = -9;
  private shownScore = 0;
  private seen = new Set<BlockType>(['brick']);
  private creakAt = 0;
  private lag = 0;
  private mortarTold = false;
  private perfectAt = -9;
  private fellAt = -9;
  private crumbAt = 0;
  private dustAt = 0;

  protected onInit(): void {
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.coarse =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)')?.matches === true;
    this.backdrop = new Backdrop();
    this.crane = craneLayer();
    this.begin();
    this.fitScreen();
  }

  protected onResize(): void {
    this.fitScreen();
  }

  /** Lay out for the canvas as it is now. The run is not touched. */
  private fitScreen(): void {
    const height = this.canvas.height;
    if (height <= C.HEIGHT) this.tall = null;
    else if (this.tall?.height !== height) this.tall = tallLayout(height);
    this.fx.textScale = this.tall ? 1.4 : 1;
  }

  protected onRestart(): void {
    this.begin();
  }

  private begin(seed = Math.floor(Math.random() * 0x7fffffff)): void {
    this.save = this.store.load();
    this.xpBefore = this.save.xp;
    this.newBest = false;
    this.run = new TowerRun({
      seed,
      rank: rankFor(this.save.xp),
      jobIndex: this.save.job,
    });
    this.fx.clear();
    this.shake.reset();
    this.hitStop.reset();
    this.press.reset();
    this.armed = false;
    this.mood = 'idle';
    this.moodLeft = 0;
    this.clock = 0;
    this.flash = 0;
    this.landedAt = -9;
    this.heldAt = -9;
    this.shownScore = 0;
    this.seen = new Set<BlockType>(['brick']);
    this.creakAt = 0;
    this.lag = 0;
    this.mortarTold = false;
    this.perfectAt = -9;
    this.fellAt = -9;
    this.crumbAt = 0;
    this.dustAt = 0;
    this.endGameOutcome = 'died';
    this.extendedGameData = this.run.metrics();
  }

  protected runPhase(): RunPhase {
    const { phase } = this.run;
    return phase === 'toppling' || phase === 'done' ? 'decided' : 'play';
  }

  protected onUpdate(dt: number): void {
    this.fitScreen();
    this.clock += dt;
    this.handleInput(dt);
    const step = this.hitStop.filter(dt);
    this.run.update(step);
    this.consume();
    this.announceNewBlock();

    this.moodLeft -= dt;
    if (this.moodLeft <= 0) {
      this.mood = this.run.instability > 0.65 ? 'panic' : 'idle';
    }
    if (this.mood === 'panic' && this.clock > this.creakAt) {
      this.creakAt = this.clock + 1.3;
      this.sound('creak', 0.7);
    }
    this.strain();
    this.fx.update(step);
    this.shake.update(dt);
    this.flash = Math.max(0, this.flash - dt * 2.6);
    this.lag += (-this.run.trolleyDir * 9 - this.lag) * Math.min(1, dt * 5);
    const gap = this.run.score - this.shownScore;
    this.shownScore =
      Math.abs(gap) < 3
        ? this.run.score
        : Math.round(this.shownScore + gap * Math.min(1, dt * 12));
    this.score = this.run.score;
    this.pickups = this.run.pickups;

    if (this.run.phase === 'done') this.endGame();
  }

  private handleInput(dt: number): void {
    const input = this.services.input;
    this.press.update(input, KEYS, dt);
    if (!this.armed) {
      // A key still down from the Start button must not drop a floor.
      const held =
        this.press.pointerDown() || KEYS.some(k => this.press.isDown(k));
      if (!held) this.armed = true;
      return;
    }
    if (this.press.isTouch()) this.coarse = true;
    if (this.press.anyJustPressed(HOLD_KEYS) || this.press.rightJustPressed()) {
      this.run.requestHold();
    }
    if (this.press.anyJustPressed(DROP_KEYS)) this.run.requestDrop();
    if (this.press.pointerJustPressed()) {
      const p = this.press.pointerPosition();
      const hold = this.tall?.hold ?? HOLD_RECT;
      if (inRect(hold, p.x, p.y)) this.run.requestHold();
      else this.run.requestDrop();
    }
  }

  /** Crumbs off a groaning tower, and dust off the pieces as it comes down. */
  private strain(): void {
    const { run } = this;
    const last = run.floors.length - 1;
    if (run.phase === 'toppling') {
      if (this.clock - this.fellAt > 0.8 || this.clock < this.dustAt) return;
      this.dustAt = this.clock + 0.09;
      const piece = run.pieces[Math.floor(Math.random() * run.pieces.length)];
      if (piece) this.fx.cloud(piece.x, piece.h, 3);
      return;
    }
    if (run.instability <= 0.65 || this.clock < this.crumbAt) return;
    this.crumbAt = this.clock + 0.2;
    const i = Math.max(1, last - Math.floor(Math.random() * 6));
    const floor = run.floors[i];
    if (!floor) return;
    const side = Math.random() < 0.5 ? -1 : 1;
    this.fx.crumbs(
      floor.x + run.swayAt(i) + (side * floor.w) / 2,
      i * C.FLOOR_H
    );
  }

  /** Paper fireworks in the sky either side of the tower. */
  private salute(count: number): void {
    const ground = C.GROUND_Y + this.run.cam;
    for (let i = 0; i < count; i++) {
      const left = (this.run.placed + i) % 2 === 0;
      const x = (left ? 170 : 520) + Math.random() * 110;
      const y = this.tall
        ? -60 + Math.random() * 220
        : 170 + Math.random() * 130;
      this.fx.firework(x, ground - y, this.run.placed + i * 2);
    }
  }

  private sound(name: SfxName, volume = 1, rate = 1): void {
    this.services.audio.playSfx?.(SFX[name], {
      volume,
      rate: rate * (0.97 + Math.random() * 0.06),
    });
  }

  private feel(mood: Mood, seconds: number): void {
    this.mood = mood;
    this.moodLeft = seconds;
  }

  private consume(): void {
    const events = this.run.events;
    if (!events.length) return;
    for (const event of events) this.react(event);
    events.length = 0;
    this.extendedGameData = this.run.metrics();
  }

  private react(event: RunEvent): void {
    const calm = getPlayerSettings().reducedMotion;
    switch (event.type) {
      case 'drop':
        this.sound('release', 0.8);
        break;
      case 'land': {
        this.landedAt = this.clock;
        const heavy = event.block === 'steel';
        this.sound(heavy ? 'heavy' : 'thud', 0.8);
        this.fx.dust(event.x, event.h - C.FLOOR_H, event.w, '#f4e3c1');
        // A sliver is named over the floor, where the eye already is.
        if (event.sliver) {
          const text = `SLIVER +${event.points}`;
          this.fx.popup(text, event.x, event.h + 30, '#ffd966', 26);
        } else {
          this.fx.popup(
            `+${event.points}`,
            event.x + event.w / 2 + 44,
            event.h - 8,
            event.quality === 'perfect' ? '#ffd966' : CREAM
          );
        }
        if (event.quality === 'perfect') {
          this.sound('perfect', 1, 1 + Math.min(event.streak - 1, 8) * 0.06);
          this.hitStop.trigger(0.07);
          this.shake.add(0.3);
          this.flash = 1;
          this.fx.ring(event.x, event.h, event.w);
          this.fx.confetti(
            event.x,
            event.h,
            event.w,
            18 + Math.min(event.streak, 8) * 5
          );
          this.fx.popup('PERFECT!', event.x, event.h + 34, '#ffd966', 28);
          this.feel('cheer', 1);
          this.perfectAt = this.clock;
          if (event.streak >= 3) {
            this.sound('cheer', 0.7);
            this.salute(event.streak >= 8 ? 3 : event.streak >= 5 ? 2 : 1);
          }
        } else if (event.quality === 'good') {
          this.sound('good', 0.8);
          this.shake.add(0.25);
          this.fx.popup('GOOD', event.x, event.h + 30, '#cdeeb4', 22);
        } else {
          this.shake.add(event.precision < 0.7 ? 0.6 : 0.35);
          this.sound('rip', 0.8);
          if (!this.mortarTold && this.run.height < C.FOUNDATION_FLOORS) {
            this.mortarTold = true;
            this.fx.stamp('WET MORTAR', 'it saves part of a slip', CREAM);
          }
          if (event.precision < 0.7) {
            this.feel('wince', 0.9);
            this.sound('gasp', 0.6);
          }
        }
        break;
      }
      case 'retry':
        this.shake.add(0.5);
        this.sound('miss', 0.8);
        this.feel('wince', 1.2);
        this.fx.stamp('ONE MORE TRY', 'first floor only', CREAM, 1.6, true);
        break;
      case 'cut':
        this.fx.dust(event.x, event.h, event.width, '#fff4dd', 6);
        break;
      case 'shatter':
        this.sound('shatter');
        this.fx.burst(event.x, event.h, '#dff6ff');
        break;
      case 'grow':
        this.sound('grow', 0.9);
        this.fx.popup('WIDER', event.x - event.w / 2 - 46, event.h, '#b6f09a');
        this.fx.ring(event.x, event.h, event.w);
        break;
      case 'net':
        this.sound('net');
        this.fx.stamp('CAUGHT!', 'safety net used', '#d5b8ff', 1.4, true);
        this.feel('wince', 1.2);
        break;
      case 'fail':
        this.shake.add(1);
        this.sound(event.reason === 'lean' ? 'collapse' : 'miss');
        this.feel('sad', 9);
        this.fx.stamp(
          event.reason === 'lean' ? 'TIMBER!' : 'MISSED!',
          '',
          '#ff8a75',
          2.2,
          true
        );
        this.fellAt = this.clock;
        if (event.reason === 'lean') {
          const last = this.run.floors.length - 1;
          for (let i = last; i > Math.max(0, last - 10); i -= 2) {
            this.fx.cloud(this.run.floors[i].x, i * C.FLOOR_H, 9);
          }
        }
        break;
      case 'biome': {
        const biome = BIOMES[event.index];
        const extra =
          biome.name === 'STORM'
            ? ' · now the lean matters'
            : biome.name === 'STRATOSPHERE'
              ? ' · thin air'
              : '';
        this.sound('biome');
        this.fx.stamp(biome.name, `+${event.bonus}${extra}`);
        this.salute(3);
        break;
      }
      case 'balloon':
        this.sound('balloon', 0.7);
        break;
      case 'power':
        this.sound('power');
        this.fx.burst(event.x, event.h, '#fff4dd');
        this.fx.stamp(
          {
            slowmo: 'SLOW-MOTION',
            widen: 'WIDE FLOOR',
            perfect: 'AUTO DROP',
          }[event.power],
          'supply balloon',
          POWERUPS[event.power].color,
          1.1
        );
        break;
      case 'hold':
        this.heldAt = this.clock;
        this.sound('hold', 0.9);
        break;
      case 'job':
        this.sound('job');
        this.fx.stamp('JOB DONE', `+${event.bonus}`, '#b6f09a', 1.5);
        this.save = { ...this.save, job: this.run.jobIndex };
        this.store.store(this.save);
        break;
      case 'rescue':
        this.sound('rescue');
        this.fx.stamp('SAVED IT!', '+300', '#b6f09a', 1.4, true);
        this.feel('cheer', 1.4);
        break;
      case 'danger':
        this.sound('creak');
        break;
      case 'creak': {
        const top = this.run.floors[this.run.floors.length - 1];
        this.sound('groan');
        this.sound('gasp', 0.8);
        this.shake.add(0.7);
        this.feel('wince', 1.6);
        this.fx.stamp(
          'LAST CHANCE',
          `build to the ${top.x < C.CENTER ? 'right' : 'left'}`,
          '#ff8a75',
          1.8,
          true
        );
        break;
      }
      case 'gustWarn':
        this.sound('gustWarn');
        break;
      case 'gust':
        this.sound('gust');
        if (!calm) this.shake.add(0.2);
        break;
    }
  }

  private announceNewBlock(): void {
    const type = this.run.current;
    if (this.run.phase !== 'swing' || this.seen.has(type)) return;
    this.seen.add(type);
    this.fx.stamp(`${BLOCKS[type].name} FLOOR`, BLOCKS[type].rule, CREAM, 1.8);
  }

  protected onGameEnd(finalScore: GameScore): void {
    if (finalScore.timePlayedMs <= 0) return;
    const height = this.run.placed;
    this.newBest = height > this.save.best && this.save.best > 0;
    this.save = {
      v: 1,
      xp: this.xpBefore + this.run.xpEarned,
      best: Math.max(this.save.best, height),
      job: this.run.jobIndex,
    };
    this.store.store(this.save);
  }

  // ---------------------------------------------------------------- drawing

  private drawScene(ctx: Ctx): void {
    this.fitScreen();
    const run = this.run;
    const time = this.clock;
    const view = viewOf(this.tall);
    ctx.save();
    ctx.translate(0, -view.top);
    this.shake.apply(ctx);
    this.backdrop.draw(
      ctx,
      run.cam,
      time,
      run.wind.state === 'blow' ? run.wind.dir : 0.15,
      view
    );
    const ground = C.GROUND_Y + run.cam;
    drawCrowd(ctx, this.crowd, ground, this.mood, time, view.bottom);
    // High contrast: sky, city and crowd sink behind the crane and tower.
    const seen = view.bottom - view.top;
    dimScenery(ctx, -20, view.top - 20, C.WIDTH + 40, seen + 40, 0.5);
    blit(ctx, this.crane, 0, 0);
    drawMastFoot(ctx, this.crane, view.bottom);
    drawOperator(ctx, this.mood, time, run.trolleyX);
    drawWindsock(ctx, run.wind, time);
    this.drawPlumb(ctx, ground);
    this.drawTower(ctx, ground);
    this.drawCounterweight(ctx, ground);

    if (run.balloon && run.phase !== 'toppling') {
      const y = ground - run.balloon.floor * C.FLOOR_H;
      drawSupplyBalloon(
        ctx,
        run.balloon.type,
        run.balloon.x,
        Math.max(250, y),
        time
      );
    }

    for (const p of run.pieces) {
      ctx.save();
      ctx.translate(p.x, ground - p.h - C.FLOOR_H / 2);
      ctx.rotate(p.angle);
      ctx.globalAlpha = Math.min(1, p.life);
      drawFloor(ctx, p.type, 0, -C.FLOOR_H / 2, p.w, C.FLOOR_H, {
        index: p.index,
      });
      ctx.restore();
    }

    this.drawCrane(ctx, ground);
    this.fx.drawWorld(ctx, run.cam);
    this.backdrop.drawGrain(ctx);
    ctx.restore();

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 230, 150, ${screenFlash(0.22 * this.flash)})`;
      ctx.fillRect(0, 0, C.WIDTH, view.bottom - view.top);
    }
  }

  /** The builder's plumb line: where the tower ought to stand. */
  private drawPlumb(ctx: Ctx, ground: number): void {
    if (this.run.height < 3) return;
    ctx.save();
    const sharp = getPlayerSettings().highContrast;
    ctx.strokeStyle = sharp ? CREAM : 'rgba(255, 244, 221, 0.55)';
    ctx.lineWidth = sharp ? 3 : 1.5;
    ctx.setLineDash([3, 7]);
    ctx.beginPath();
    ctx.moveTo(C.CENTER, 200);
    ctx.lineTo(C.CENTER, Math.min(viewOf(this.tall).bottom, ground));
    ctx.stroke();
    ctx.restore();
  }

  private drawTower(ctx: Ctx, ground: number): void {
    const run = this.run;
    const lit = run.height >= 22 ? 1 : 0;
    // Stone footing.
    box(ctx, C.CENTER - 112, ground - 8, 224, 14, '#a89a8c', 3, 3);
    this.drawRunGlow(ctx, ground);
    const age = this.clock - this.landedAt;
    const last = run.floors.length - 1;
    const view = viewOf(this.tall);
    for (let i = 0; i <= last; i++) {
      const floor = run.floors[i];
      const y = ground - (i + 1) * C.FLOOR_H;
      if (y > view.bottom + 40 || y < view.top - 40) continue;
      const x = floor.x + run.swayAt(i);
      // The newest floor squashes as it beds in.
      let squash = 0;
      if (i === last && age < 0.35 && !getPlayerSettings().reducedMotion) {
        squash = Math.cos(age * 28) * Math.exp(-age * 11) * 0.22;
      }
      const h = C.FLOOR_H * (1 - squash);
      drawFloor(
        ctx,
        floor.type,
        x,
        y + C.FLOOR_H - h,
        floor.w * (1 + squash * 0.25),
        h,
        { index: i, lit, perfect: floor.perfect }
      );
      // The floor to build on.
      if (i === last) {
        markBox(ctx, 'pickup', x - floor.w / 2, y, floor.w, C.FLOOR_H, 3);
      }
    }
    this.drawWave(ctx, ground);
    this.drawPennants(ctx, ground);
    this.drawStrain(ctx, ground);
  }

  /** A run of perfects lights the floors that made it. */
  private drawRunGlow(ctx: Ctx, ground: number): void {
    const { run } = this;
    if (run.streak < 3 || run.phase === 'toppling') return;
    const last = run.floors.length - 1;
    const top = run.floors[last];
    const tall = Math.min(run.streak, 8, last) * C.FLOOR_H;
    const x = run.topX - top.w / 2;
    const y = ground - (last + 1) * C.FLOOR_H;
    ctx.fillStyle = 'rgba(255, 221, 92, 0.3)';
    ctx.fillRect(x - 12, y - 6, top.w + 24, tall + 10);
    ctx.fillStyle = 'rgba(255, 221, 92, 0.22)';
    ctx.fillRect(x - 24, y - 2, top.w + 48, tall + 2);
  }

  /** Light from a perfect landing, running down the tower. */
  private drawWave(ctx: Ctx, ground: number): void {
    const k = (this.clock - this.perfectAt) / WAVE_TIME;
    const { flashes, reducedMotion } = getPlayerSettings();
    if (k < 0 || k >= 1 || !flashes || reducedMotion) return;
    const { run } = this;
    const last = run.floors.length - 1;
    const front = last - k * 14;
    for (let i = Math.ceil(front) + 2; i >= Math.floor(front) - 2; i--) {
      const near = 1 - Math.abs(i - front) / 2.5;
      if (i < 0 || i > last || near <= 0) continue;
      const floor = run.floors[i];
      ctx.fillStyle = `rgba(255, 250, 200, ${0.75 * near * (1 - k * 0.5)})`;
      ctx.fillRect(
        floor.x + run.swayAt(i) - floor.w / 2 - 3,
        ground - (i + 1) * C.FLOOR_H,
        floor.w + 6,
        C.FLOOR_H
      );
    }
  }

  /** A flag where each district begins, so the climb leaves its marks. */
  private drawPennants(ctx: Ctx, ground: number): void {
    const { run } = this;
    const view = viewOf(this.tall);
    const size = this.tall ? 26 : 18;
    for (const { name, from } of BIOMES) {
      const color = PENNANTS[name];
      const floor = run.floors[from];
      if (!color || !floor) continue;
      const y = ground - (from + 1) * C.FLOOR_H + 2;
      if (y > view.bottom || y < view.top - 40) continue;
      // Out of the way of the shudder marks when the tower is straining.
      const gap = run.instability > 0.65 ? 34 : 2;
      const right = floor.x + run.swayAt(from) - floor.w / 2 - gap;
      const length = name.length * size * 0.68 + 30;
      const h = size + 10;
      cutOut(
        ctx,
        () =>
          poly(ctx, [
            [right, y],
            [right - length, y],
            [right - length + 12, y + h / 2],
            [right - length, y + h],
            [right, y + h],
          ]),
        color
      );
      label(
        ctx,
        name,
        right - length / 2 + 6,
        y + h / 2 + size * 0.36,
        size,
        CREAM,
        'center',
        900
      );
    }
  }

  /** A tower about to go shudders: marks beside the floors that are working. */
  private drawStrain(ctx: Ctx, ground: number): void {
    const { run } = this;
    if (run.instability <= 0.65 || run.phase === 'toppling') return;
    const last = run.floors.length - 1;
    const calm = getPlayerSettings().reducedMotion;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const i = last - k * 2;
      if (i < 1) break;
      const floor = run.floors[i];
      const y = ground - i * C.FLOOR_H - C.FLOOR_H / 2;
      const jitter = calm ? 0 : Math.sin(this.clock * 30 + k * 2) * 4;
      for (const side of [-1, 1]) {
        const x = floor.x + run.swayAt(i) + side * (floor.w / 2 + 12) + jitter;
        const face = side < 0 ? Math.PI : 0;
        for (const r of [8, 18]) {
          const cx = x - side * 8;
          ctx.moveTo(
            cx + Math.cos(face - 0.8) * r,
            y + Math.sin(face - 0.8) * r
          );
          ctx.arc(cx, y, r, face - 0.8, face + 0.8);
        }
      }
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  /** From the storm up: a dashed floor showing where to take the lean off. */
  private drawCounterweight(ctx: Ctx, ground: number): void {
    const run = this.run;
    if (run.phase !== 'swing' || run.height < STORM_FLOOR) return;
    if (!run.critical && run.instability <= C.COUNTER_FROM) return;
    const lean = run.floors[run.floors.length - 1].x - C.CENTER;
    const way = lean < 0 ? 1 : -1;
    const x = run.topX + way * C.COUNTER_AIM;
    const y = ground - (run.floors.length + 1) * C.FLOOR_H;
    const w = run.hookWidth;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.setLineDash([9, 6]);
    for (const [color, width] of [
      [INK, 5],
      [CREAM, 2.5],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(x - w / 2, y + 2, w, C.FLOOR_H - 4);
    }
    ctx.setLineDash([]);
    // An arrow on the side to build towards.
    const tip = x + way * (w / 2 + 34);
    const mid = y + C.FLOOR_H / 2;
    ctx.beginPath();
    ctx.moveTo(tip, mid);
    ctx.lineTo(tip - way * 20, mid - 13);
    ctx.lineTo(tip - way * 20, mid + 13);
    ctx.closePath();
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawCrane(ctx: Ctx, ground: number): void {
    const run = this.run;
    const hanging = run.phase === 'swing';
    const w = run.hookWidth;
    const since = this.clock - this.heldAt;
    const calm = getPlayerSettings().reducedMotion;
    const flip =
      !calm && since < 0.18 ? Math.abs(Math.cos((since / 0.18) * Math.PI)) : 1;
    drawHoist(ctx, run.trolleyX, this.lag, C.HANG_Y, hanging, w);
    if (hanging) {
      // Plumb line down to the top floor, to judge the drop.
      const top = ground - run.floors.length * C.FLOOR_H;
      ctx.save();
      ctx.strokeStyle = 'rgba(42, 30, 44, 0.4)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 8]);
      ctx.beginPath();
      ctx.moveTo(run.trolleyX, C.HANG_Y + C.FLOOR_H + 6);
      ctx.lineTo(run.trolleyX, top - 4);
      ctx.stroke();
      ctx.restore();
      drawFloor(ctx, run.current, run.trolleyX, C.HANG_Y, w * flip, C.FLOOR_H, {
        index: run.floors.length,
      });
      const left = run.trolleyX - w / 2;
      markBox(ctx, 'player', left, C.HANG_Y, w, C.FLOOR_H, 3);
      if (run.autoNext) {
        const size = this.tall ? 30 : 18;
        cutText(ctx, 'AUTO', run.trolleyX, C.HANG_Y - 8, size, '#ffd966');
      }
    }
    const falling = run.falling;
    if (falling) {
      const lift = run.phase === 'release' ? 4 : 0;
      const stretch = calm ? 0 : Math.min(0.12, falling.vy / 6000);
      const h = C.FLOOR_H * (1 + stretch);
      const y = ground - falling.h - h - lift;
      if (run.phase === 'fall') {
        ctx.fillStyle = 'rgba(255, 244, 221, 0.3)';
        ctx.fillRect(falling.x - falling.w / 2 + 8, y - 34, 4, 30);
        ctx.fillRect(falling.x + falling.w / 2 - 12, y - 34, 4, 30);
      }
      drawFloor(
        ctx,
        falling.type,
        falling.x,
        y,
        falling.w * (1 - stretch * 0.3),
        h,
        { index: run.floors.length }
      );
      markBox(ctx, 'player', falling.x - falling.w / 2, y, falling.w, h, 3);
    }
  }

  protected onRender(ctx: Ctx): void {
    this.drawScene(ctx);
  }

  protected onRenderUI(ctx: Ctx): void {
    const hud = {
      run: this.run,
      time: this.clock,
      coarse: this.coarse,
      shownScore: this.shownScore,
    };
    const tall = this.tall;
    if (tall) drawTallHud(ctx, hud, tall);
    else drawHud(ctx, hud);
    ctx.save();
    ctx.translate(0, tall?.dy ?? 0);
    if (
      this.run.height === 0 &&
      this.run.phase === 'swing' &&
      this.clock < HINT_TIME
    ) {
      const bob = Math.sin(idleTime(this.clock) * 4) * 3;
      const [w, h, size] = tall ? [390, 74, 40] : [300, 62, 30];
      box(ctx, C.CENTER - w / 2, 244 + bob, w, h, CREAM, 10, 5);
      cutText(
        ctx,
        this.coarse ? 'TAP TO DROP' : 'SPACE TO DROP',
        C.CENTER,
        244 + bob + h / 2 + size / 3,
        size,
        '#e2534a'
      );
    }
    // Upright the banner is in clear sky; sideways it is over the floors.
    this.fx.drawStamps(ctx, this.bannerY(), !tall);
    ctx.restore();
  }

  /**
   * Where news goes: the open sky over the crane on a tall sheet, and on a
   * desktop the floors already built, never the drop or the floor it lands on.
   */
  private bannerY(): number {
    if (this.tall) return -64;
    const { run } = this;
    const top = C.GROUND_Y + run.cam - run.floors.length * C.FLOOR_H;
    return Math.max(486, Math.min(548, top + 134));
  }

  /**
   * The shell shrinks a tall picture to fit its results under it. The edges
   * melt into its backdrop, so no hard black strips stand either side.
   */
  private fadeEdges(ctx: Ctx, height: number): void {
    const fade = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      rect: [number, number, number, number]
    ) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, '#06070a');
      g.addColorStop(1, 'rgba(6, 7, 10, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(...rect);
    };
    fade(0, 0, 130, 0, [0, 0, 130, height]);
    fade(C.WIDTH, 0, C.WIDTH - 130, 0, [C.WIDTH - 130, 0, 130, height]);
    fade(0, 0, 0, 180, [0, 0, C.WIDTH, 180]);
    fade(0, height, 0, height - 220, [0, height - 220, C.WIDTH, 220]);
  }

  protected onRenderEnded(ctx: Ctx): void {
    this.drawScene(ctx);
    if (this.tall) this.fadeEdges(ctx, this.tall.height);
    const report = {
      run: this.run,
      xpBefore: this.xpBefore,
      best: this.save.best,
      newBest: this.newBest,
    };
    if (this.tall) drawTallReport(ctx, report, this.tall.height);
    else drawReport(ctx, report);
  }
}
