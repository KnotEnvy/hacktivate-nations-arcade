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
  cutText,
  INK,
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
          if (event.streak >= 3) this.sound('cheer', 0.7);
        } else if (event.quality === 'good') {
          this.sound('good', 0.8);
          this.shake.add(0.25);
          this.fx.popup('GOOD', event.x, event.h + 30, '#cdeeb4', 22);
        } else {
          this.shake.add(event.precision < 0.7 ? 0.6 : 0.35);
          this.sound('rip', 0.8);
          if (!this.mortarTold && this.run.height < C.FOUNDATION_FLOORS) {
            this.mortarTold = true;
            this.fx.stamp('WET MORTAR', 'it saves part of a slip', CREAM, 262);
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
        this.fx.stamp('ONE MORE TRY', 'first floor only', CREAM, 252, 1.6);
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
        this.fx.stamp('CAUGHT!', 'safety net used', '#d5b8ff');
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
          252,
          2.2
        );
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
          262,
          1.1
        );
        break;
      case 'hold':
        this.heldAt = this.clock;
        this.sound('hold', 0.9);
        break;
      case 'job':
        this.sound('job');
        this.fx.stamp('JOB DONE', `+${event.bonus}`, '#b6f09a', 330, 1.5);
        this.save = { ...this.save, job: this.run.jobIndex };
        this.store.store(this.save);
        break;
      case 'rescue':
        this.sound('rescue');
        this.fx.stamp('SAVED IT!', '+300', '#b6f09a');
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
          252,
          1.8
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
    this.fx.stamp(
      `${BLOCKS[type].name} FLOOR`,
      BLOCKS[type].rule,
      CREAM,
      266,
      1.8
    );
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
      !calm && since < 0.18
        ? Math.abs(Math.cos((since / 0.18) * Math.PI))
        : 1;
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
    if (this.run.height === 0 && this.run.phase === 'swing') {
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
    this.fx.drawStamps(ctx);
    ctx.restore();
  }

  protected onRenderEnded(ctx: Ctx): void {
    this.drawScene(ctx);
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
