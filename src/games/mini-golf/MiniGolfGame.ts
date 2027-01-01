// Nine tabletop holes: title, aim, roll, scorecard, round card.

import { BaseGame } from '@/games/shared/BaseGame';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { HitStop, ParticlePool, Shake, createRng } from '@/games/shared/fx/juice';
import { dimScenery, mark, screenFlash } from '@/games/shared/fx/comfort';
import { monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, RunPhase } from '@/lib/types';
import { play, ROLL, type SfxName } from './audio/sfx';
import { BALL_SKINS, type BallSkin } from './content/balls';
import { HOLES, TOTAL_PAR } from './content/holes';
import {
  CUP_R,
  STEP,
  compileCourse,
  forecastJump,
  newBall,
  stepBall,
  strike,
  type Ball,
  type Course,
  type SimEvent,
} from './logic/physics';
import { golfSave, recordHole, recordRound, savedMedalPoints, type GolfSave } from './logic/save';
import {
  STROKE_LIMIT,
  holeName,
  holePickups,
  medalFor,
  relative,
  roundScore,
  totals,
  underParPickups,
} from './logic/scoring';
import type { Hole, Vec } from './logic/types';
import { paintCourse } from './render/course';
import {
  drawHazardEdges,
  drawAim,
  drawBall,
  drawBumpers,
  drawCup,
  drawForecast,
  drawForecastLabel,
  drawMechanisms,
  drawPowerTag,
  drawSlopeFlow,
  drawTunnels,
  drawWater,
  type AimState,
} from './render/scene';
import { THEMES } from './render/themes';
import {
  ageTrail,
  backswing,
  drawCallout,
  drawGlint,
  drawPutter,
  drawTrail,
  glintAt,
  type Crumb,
  type Glint,
} from './render/juice';
import {
  boxesFor,
  drawDeck,
  drawTallCard,
  drawTallHud,
  drawTallRoundEnd,
  drawTallTitle,
  signHeight,
  tallBanner,
  tipFor,
} from './render/tallUi';
import {
  banner,
  button,
  drawHud,
  drawRoundEnd,
  drawTitle,
  inBox,
  medal,
  paper,
  scoreTable,
  text,
  type Box,
} from './render/ui';
import { viewFor, type GolfView } from './render/view';

export type GolfState = 'title' | 'aim' | 'roll' | 'water' | 'holed' | 'card' | 'end';

const CODES = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyA',
  'KeyD',
  'KeyW',
  'KeyS',
  'Space',
  'Enter',
  'KeyC',
  'ShiftLeft',
  'ShiftRight',
] as const;
const CONFIRM = ['Space', 'Enter'] as const;
const DRAG_DEAD = 14;
const DRAG_FULL = 170;
/** Upright, the canvas is shown small: a longer pull is the same thumb's travel. */
const TALL_DRAG_DEAD = 22;
const TALL_DRAG_FULL = 230;
/** A ball resting this near the cup was very nearly in. */
const SO_CLOSE = CUP_R + 24;
/** The putter's follow-through, seconds. */
const SWING = 0.22;
const BUFFER = 0.12;

export class MiniGolfGame extends BaseGame {
  manifest: GameManifest = {
    id: 'mini-golf',
    title: 'Mini Golf',
    thumbnail: '/games/mini-golf/mini-golf-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 90,
    tier: 1,
    description: 'Master 9 holes of challenging mini golf! Avoid hazards, beat par, and sink that hole-in-one!',
  };

  protected renderBaseHud = false;

  private readonly press = new PressTracker();
  private readonly coarse =
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches === true;
  private readonly shake = new Shake(7, 0.008);
  private readonly hitStop = new HitStop();
  private readonly particles = new ParticlePool(220);
  private rng = createRng(1);

  private state: GolfState = 'title';
  private stateTime = 0;
  private clock = 0;
  private armed = false;
  private save!: GolfSave;
  private focusBall = 0;

  private hole = 0;
  private course!: Course;
  private layer: HTMLCanvasElement | null = null;
  private layerKey = '';
  private holeTime = 0;
  private accumulator = 0;
  private ball!: Ball;
  private strokes = 0;
  private card: number[] = [];
  private waterBalls = 0;
  private lastSpot: Vec = { x: 0, y: 0 };
  private heading = 0;

  private angle = 0;
  private power = 0.5;
  private lastPower: number | null = null;
  private keyHeld = 0;
  private dragAnchor: Vec | null = null;
  private dragPointer: Vec | null = null;
  private dragRestore = { angle: 0, power: 0.5 };
  private bufferedPutt = -1;
  private peeking = false;

  private bumperFlash: number[] = [];
  private flagLift = 0;
  private sink = 0;
  private flash = 0;
  private message = { title: '', sub: '', time: 0 };
  private bestLabel = false;
  private newBestRound = false;
  private unlocked: string | null = null;
  private pointsAtStart = 0;

  // Picture only: none of these touch how the ball runs.
  private shape = 600;
  private trail: Crumb[] = [];
  private glint: Glint | null = null;
  private jiggle = 0;
  private swing = { time: SWING, x: 0, y: 0, angle: 0, power: 0 };
  /** Rails and bumpers met during the stroke in play. */
  private bounces = 0;
  private callout = { words: '', at: { x: 0, y: 0 }, time: 0 };
  private wetSpot: Vec = { x: 0, y: 0 };

  protected onInit(): void {
    this.endGameSound = null;
    this.save = golfSave.load();
    this.resetRun();
  }

  private resetRun(): void {
    this.rng = createRng(Math.floor(Math.random() * 0x7fffffff));
    this.card = [];
    this.waterBalls = 0;
    this.score = 0;
    this.pickups = 0;
    this.extendedGameData = null;
    this.armed = false;
    this.press.reset();
    this.particles.clear();
    this.shake.reset();
    this.hitStop.reset();
    this.endGameOutcome = 'abandoned';
    this.newBestRound = false;
    this.unlocked = null;
    this.peeking = false;
    this.shape = this.canvas.height;
    this.focusBall = Math.max(0, BALL_SKINS.findIndex(s => s.id === this.save.ball));
    this.loadHole(0);
    this.setState('title');
    this.message.time = 0;
  }

  private get skin(): BallSkin {
    return BALL_SKINS.find(s => s.id === this.save.ball) ?? BALL_SKINS[0];
  }

  private get geometry(): Hole {
    return HOLES[this.hole];
  }

  private setState(state: GolfState): void {
    this.state = state;
    this.stateTime = 0;
  }

  private loadHole(index: number): void {
    this.hole = index;
    const hole = HOLES[index];
    this.course = compileCourse(hole);
    this.ball = newBall(hole.tee);
    this.lastSpot = { ...hole.tee };
    this.strokes = 0;
    this.holeTime = 0;
    this.accumulator = 0;
    this.sink = 0;
    this.flagLift = 0;
    this.lastPower = null;
    this.power = 0.5;
    this.angle = Math.atan2(hole.cup.y - hole.tee.y, hole.cup.x - hole.tee.x);
    this.heading = this.angle;
    this.bumperFlash = (hole.bumpers ?? []).map(() => 0);
    this.dragAnchor = null;
    this.dragPointer = null;
    this.bufferedPutt = -1;
    this.clearJuice();
    this.message = { title: `Hole ${index + 1}: ${hole.name}`, sub: `Par ${hole.par}, ${hole.gold === 1 ? 'ace for gold' : `gold in ${hole.gold}`}. ${tipFor(hole, this.view.tall)}`, time: 3.2 };
  }

  private clearJuice(): void {
    this.trail = [];
    this.glint = null;
    this.jiggle = 0;
    this.swing.time = SWING;
    this.bounces = 0;
    this.callout.time = 0;
  }

  /** How the hole in play is laid on this canvas. */
  private get view(): GolfView {
    return viewFor(this.geometry, this.canvas.height);
  }

  /** `x` is a course position; the stereo follows where it shows. */
  private sound(name: SfxName, volume = 1, x?: number, y?: number, pitch = 1): void {
    const across = x === undefined ? 400 : this.view.at(x, y ?? 300).x;
    play(this.services, name, volume, (across - 400) / 600, pitch);
  }

  // ------------------------------------------------------------ update --

  protected runPhase(): RunPhase {
    if (this.state === 'title') return 'menu';
    return this.state === 'end' ? 'decided' : 'play';
  }

  protected onUpdate(dt: number): void {
    // The phone turned: the run carries on, but a pull in progress was measured
    // against the old picture, and loose bits were thrown across it.
    if (this.canvas.height !== this.shape) {
      this.shape = this.canvas.height;
      if (this.dragAnchor) this.cancelDrag();
      this.particles.clear();
    }
    this.clock += dt;
    this.stateTime += dt;
    this.press.update(this.services.input, CODES, dt);
    // Nothing held on the way in counts, so the Start button cannot tee off.
    if (!this.armed) {
      if (!this.press.pointerDown() && !CODES.some(c => this.press.isDown(c))) this.armed = true;
    }
    if (this.message.time > 0) this.message.time -= dt;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.jiggle = Math.max(0, this.jiggle - dt * 1.5);
    this.swing.time += dt;
    if (this.glint) this.glint.age += dt;
    if (this.callout.time > 0) this.callout.time -= dt;
    ageTrail(this.trail, dt);
    this.shake.update(dt);
    this.particles.update(dt);
    for (let i = 0; i < this.bumperFlash.length; i++) this.bumperFlash[i] = Math.max(0, this.bumperFlash[i] - dt * 5);

    switch (this.state) {
      case 'title':
        this.updateTitle();
        this.advance(dt);
        break;
      case 'aim':
        this.updateAim(dt);
        break;
      case 'roll':
        if (this.armed && this.press.anyJustPressed(CONFIRM)) this.bufferedPutt = this.clock;
        this.advance(this.hitStop.filter(dt));
        break;
      case 'water':
        this.advance(dt);
        if (this.stateTime > 0.9) this.dropBall();
        break;
      case 'holed':
        this.advance(dt);
        this.sink = Math.min(1, this.sink + dt * 1.7);
        if (this.stateTime > 1.7 || (this.stateTime > 0.7 && this.confirmed())) this.openCard();
        break;
      case 'card':
        this.updateCard();
        break;
      case 'end':
        if (this.stateTime > 1 && this.confirmed(boxesFor(this.view).finish)) {
          this.sound('tap');
          this.endGameOutcome = 'completed';
          this.finishRun();
        }
        break;
    }

    const near = Math.hypot(this.ball.x - this.geometry.cup.x, this.ball.y - this.geometry.cup.y) < 70 || this.ball.sunk;
    this.flagLift += ((near ? 1 : 0) - this.flagLift) * Math.min(1, dt * 8);
  }

  /** Space, Enter, or a press on `box` (anywhere when no box is given). */
  private confirmed(box?: Box): boolean {
    if (!this.armed) return false;
    if (this.press.anyJustPressed(CONFIRM)) return true;
    return this.press.pointerJustPressed() && (!box || inBox(this.press.pointerPosition(), box));
  }

  private updateTitle(): void {
    if (!this.armed) return;
    const points = savedMedalPoints(this.save);
    const move =
      (this.press.anyJustPressed(['ArrowRight', 'KeyD']) ? 1 : 0) -
      (this.press.anyJustPressed(['ArrowLeft', 'KeyA']) ? 1 : 0);
    if (move) {
      this.focusBall = (this.focusBall + move + BALL_SKINS.length) % BALL_SKINS.length;
      this.chooseBall(this.focusBall, points);
    }
    if (this.press.pointerJustPressed()) {
      const at = this.press.pointerPosition();
      const { skins, teeOff } = boxesFor(this.view);
      const picked = skins.findIndex(b => inBox(at, b));
      if (picked >= 0) {
        this.focusBall = picked;
        this.chooseBall(picked, points);
        return;
      }
      if (inBox(at, teeOff)) this.teeOff();
      return;
    }
    if (this.press.anyJustPressed(CONFIRM)) this.teeOff();
  }

  private chooseBall(index: number, points: number): void {
    const skin = BALL_SKINS[index];
    if (points >= skin.needs) {
      this.save.ball = skin.id;
      golfSave.store(this.save);
      this.sound('tap');
    } else {
      this.sound('oh', 0.6);
    }
  }

  private teeOff(): void {
    this.pointsAtStart = savedMedalPoints(this.save);
    this.sound('great', 0.8);
    this.loadHole(0);
    this.setState('aim');
    this.armed = false;
  }

  private updateAim(dt: number): void {
    this.advance(dt);
    // A moving part knocked the resting ball: watch it go, no stroke counted.
    if (!this.ball.rest) {
      this.dragAnchor = this.dragPointer = null;
      this.setState('roll');
      return;
    }
    if (!this.armed) return;
    const p = this.press;
    if (p.justPressed('KeyC')) this.togglePeek();
    if (this.peeking) {
      if (p.pointerJustPressed() || p.anyJustPressed(CONFIRM)) this.togglePeek();
      return;
    }

    const view = this.view;
    if (p.pointerJustPressed()) {
      const at = p.pointerPosition();
      if (inBox(at, boxesFor(view).hudCard)) {
        this.togglePeek();
        return;
      }
      // Press near the ball to pull from it, or anywhere to drag from there.
      const ball = view.at(this.ball.x, this.ball.y);
      const nearBall = Math.hypot(at.x - ball.x, at.y - ball.y) < (view.tall ? Math.max(56, 34 * view.s) : 34);
      this.dragAnchor = nearBall ? ball : at;
      this.dragPointer = at;
      this.dragRestore = { angle: this.angle, power: this.power };
      this.message.time = Math.min(this.message.time, 0.3);
    }
    if (this.dragAnchor) {
      const at = p.pointerPosition();
      this.dragPointer = at;
      const dx = this.dragAnchor.x - at.x;
      const dy = this.dragAnchor.y - at.y;
      const len = Math.hypot(dx, dy);
      const dead = view.tall ? TALL_DRAG_DEAD : DRAG_DEAD;
      if (p.rightJustPressed()) {
        this.cancelDrag();
        return;
      }
      if (len > dead) {
        // Once the pull starts, the hole's sign is out of the way at once.
        this.message.time = Math.min(this.message.time, 0.12);
        // The ball goes opposite the pull as it is seen, however the hole lies.
        this.angle = view.tall ? Math.atan2(dx, -dy) : Math.atan2(dy, dx);
        this.setPower(Math.min(1, 0.04 + ((len - dead) / (view.tall ? TALL_DRAG_FULL : DRAG_FULL)) * 0.96));
      }
      if (!p.pointerDown()) {
        if (len > dead) this.putt();
        else this.cancelDrag();
      }
      return;
    }

    // Left and right turn the aim clockwise as seen, which is the same either way up.
    const turn = (p.isDown('ArrowRight') || p.isDown('KeyD') ? 1 : 0) - (p.isDown('ArrowLeft') || p.isDown('KeyA') ? 1 : 0);
    const push = (p.isDown('ArrowUp') || p.isDown('KeyW') ? 1 : 0) - (p.isDown('ArrowDown') || p.isDown('KeyS') ? 1 : 0);
    const fine = p.isDown('ShiftLeft') || p.isDown('ShiftRight') ? 0.25 : 1;
    const tapped = p.anyJustPressed(['ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA', 'ArrowUp', 'KeyW', 'ArrowDown', 'KeyS']);
    if (turn || push) {
      this.message.time = Math.min(this.message.time, 0.3);
      // A tap is one small step; holding speeds up.
      this.keyHeld = tapped ? 0 : this.keyHeld + dt;
      const ramp = Math.max(0, Math.min(1, (this.keyHeld - 0.2) / 0.8));
      if (turn) {
        this.angle += turn * fine * (tapped ? Math.PI / 180 : this.keyHeld > 0.2 ? (0.35 + ramp * 1.6) * dt : 0);
      }
      if (push) {
        this.setPower(this.power + push * fine * (tapped ? 0.01 : this.keyHeld > 0.2 ? (0.2 + ramp * 0.3) * dt : 0));
      }
    }
    const buffered = this.bufferedPutt >= 0 && this.clock - this.bufferedPutt <= BUFFER;
    this.bufferedPutt = -1;
    if (p.anyJustPressed(CONFIRM) || buffered) this.putt();
  }

  private togglePeek(): void {
    this.peeking = !this.peeking;
    this.sound('tap');
  }

  private setPower(value: number): void {
    const next = Math.max(0.04, Math.min(1, value));
    if (Math.floor(next * 10) !== Math.floor(this.power * 10)) this.sound('tick', 0.5 + next * 0.5);
    this.power = next;
  }

  private cancelDrag(): void {
    this.angle = this.dragRestore.angle;
    this.power = this.dragRestore.power;
    this.dragAnchor = this.dragPointer = null;
  }

  private putt(): void {
    this.dragAnchor = this.dragPointer = null;
    this.lastSpot = { x: this.ball.x, y: this.ball.y };
    this.lastPower = this.power;
    this.heading = this.angle;
    this.swing = { time: 0, x: this.ball.x, y: this.ball.y, angle: this.angle, power: this.power };
    this.bounces = 0;
    this.callout.time = 0;
    strike(this.ball, this.angle, this.power);
    this.strokes++;
    this.message.time = 0;
    this.sound('putt', 0.5 + this.power * 0.5, this.ball.x, this.ball.y);
    if (this.power > 0.55) this.sound('thump', this.power - 0.4, this.ball.x, this.ball.y);
    this.burst(this.ball.x, this.ball.y, 8, 4, ['#ffffff', '#e9ffd8'], 90);
    if (this.power > 0.8) this.shake.add(0.18);
    this.setState('roll');
  }

  /** Fixed-step simulation, so play matches the solver exactly. */
  private advance(dt: number): void {
    this.accumulator += dt;
    const events: SimEvent[] = [];
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP;
      stepBall(this.course, this.ball, this.holeTime, events);
      this.holeTime += STEP;
      if (events.length) {
        for (const e of events) this.onEvent(e);
        const ended = events.some(e => e.kind === 'water' || e.kind === 'sink');
        events.length = 0;
        if (ended) break;
      }
    }
    if (this.state === 'roll') {
      const speed = Math.hypot(this.ball.vx, this.ball.vy);
      if (speed > 30) this.heading = Math.atan2(this.ball.vy, this.ball.vx);
      if (speed > 130 && this.ball.air <= 0 && this.ball.pipe < 0 && !this.ball.sunk) {
        this.trail.push({ x: this.ball.x, y: this.ball.y, age: 0 });
      }
      if (speed > 12 && this.ball.air <= 0 && this.ball.pipe < 0 && !this.ball.rest) {
        this.services.audio?.playLoop?.(ROLL, {
          // Dies away softly at the very end of the roll.
          volume: Math.min(1, speed / 45) * Math.min(0.6, 0.27 + speed / 1400),
          rate: 0.7 + speed / 620,
          pan: (this.view.at(this.ball.x, this.ball.y).x - 400) / 600,
        });
      }
      if (this.ball.rest && !this.ball.sunk) this.onRest();
    }
  }

  private onEvent(e: SimEvent): void {
    const hard = Math.min(1, e.power / 500);
    switch (e.kind) {
      case 'wall':
        // A hard knock rings higher.
        this.sound('wall', 0.25 + hard * 0.75, e.x, e.y, 0.88 + hard * 0.3);
        this.burst(e.x, e.y, Math.round(2 + hard * 6), 3, ['#fff6d8'], 70);
        if (e.power > 45) this.bounces++;
        if (e.power > 110) {
          this.glint = glintAt(this.course.walls, e.x, e.y);
          const theme = THEMES[this.geometry.theme];
          this.burst(e.x, e.y, Math.round(hard * 7), 2, [theme.rail, theme.railLight], 120);
        }
        break;
      case 'bumper':
        if (e.index !== undefined) this.bumperFlash[e.index] = 1;
        this.bounces++;
        this.ring(e.x, e.y, 38, 0.3, '#fff3b0');
        this.sound('bumper', 0.4 + hard * 0.6, e.x, e.y);
        this.burst(e.x, e.y, 10, 3, ['#ffe066', '#ffffff', THEMES[this.geometry.theme].accent], 150);
        this.shake.add(0.2);
        if (e.power > 260) this.hitStop.trigger(0.03);
        break;
      case 'mechanism':
        this.sound('mechanism', 0.4 + hard * 0.6, e.x, e.y);
        this.burst(e.x, e.y, 6, 3, ['#fff0c0'], 110);
        this.shake.add(0.15);
        break;
      case 'sand':
        this.sound('sand', 0.9, e.x, e.y);
        this.burst(e.x, e.y, 16, 2, ['#f2d28c', '#d9b263', '#fff0c4'], 110);
        break;
      case 'jump':
        this.sound('jump', 1, e.x, e.y);
        break;
      case 'land':
        this.sound('land', 0.8, e.x, e.y);
        this.ring(e.x, e.y, 30, 0.35, '#ffffff');
        this.burst(e.x, e.y, 10, 2, ['#cde9b0', '#ffffff'], 80);
        this.shake.add(0.2);
        break;
      case 'lip':
        this.sound('lip', 1, e.x, e.y);
        this.message.time = 0;
        this.say('Lipped out!', this.geometry.cup, 1.2);
        this.ring(this.geometry.cup.x, this.geometry.cup.y, 40, 0.45, '#ffd23f');
        this.jiggle = 0.8;
        this.shake.add(0.15);
        break;
      case 'hop':
        // Too fast to drop: it raps the flagstick on its way over.
        this.sound('stick', 0.75, e.x, e.y);
        break;
      case 'tunnelIn':
        this.trail = [];
        this.sound('tunnelIn', 1, e.x, e.y);
        break;
      case 'tunnelOut':
        this.sound('tunnelOut', 1, e.x, e.y);
        this.burst(e.x, e.y, 8, 3, ['#ffffff'], 100);
        break;
      case 'water':
        this.splash(e.x, e.y);
        break;
      case 'sink':
        if (e.power > 70) this.sound('stick', 0.25 + e.power / 600, e.x, e.y);
        this.holeOut();
        break;
      case 'rest':
        break;
    }
  }

  private splash(x: number, y: number): void {
    this.wetSpot = { x, y };
    this.sound('splash', 1, x, y);
    this.burst(x, y, 36, 1, ['#bfeaff', '#ffffff', '#5fc0ec'], 185);
    // Three rings spreading, one after another.
    this.ring(x, y, 22, 0.45, '#ffffff');
    this.ring(x, y, 36, 0.8, '#e6f8ff');
    this.ring(x, y, 52, 1.2, '#bfeaff');
    this.trail = [];
    this.shake.add(0.35);
    this.strokes++;
    this.waterBalls++;
    this.message = { title: 'Splash!', sub: 'One stroke penalty, play it again', time: 1.8 };
    this.ball.x = -100;
    this.ball.y = -100;
    this.ball.rest = true;
    this.setState('water');
  }

  private dropBall(): void {
    const rolled = this.ball.travel;
    this.ball = newBall(this.lastSpot);
    this.ball.travel = rolled;
    if (this.strokes >= STROKE_LIMIT) this.holeOut(true);
    else this.setState('aim');
  }

  private onRest(): void {
    this.sound('tick', 0.3, this.ball.x, this.ball.y);
    if (this.strokes >= STROKE_LIMIT) {
      this.holeOut(true);
      return;
    }
    // Aim at where the cup lies; how to get there is the player's puzzle.
    const cup = this.geometry.cup;
    if (Math.hypot(cup.x - this.ball.x, cup.y - this.ball.y) < SO_CLOSE && this.callout.time <= 0) {
      // Written under whichever of the two sits lower on the screen.
      const lower = this.view.at(this.ball.x, this.ball.y).y > this.view.at(cup.x, cup.y).y;
      this.say('So close!', lower ? this.ball : cup, 1.2);
      this.sound('near', 0.9, cup.x, cup.y);
    }
    this.angle = Math.atan2(cup.y - this.ball.y, cup.x - this.ball.x);
    this.setState('aim');
  }

  private holeOut(pickedUp = false): void {
    const par = this.geometry.par;
    const strokes = pickedUp ? STROKE_LIMIT : this.strokes;
    this.strokes = strokes;
    this.card.push(strokes);
    this.pickups += holePickups(strokes, par);
    const better = recordHole(this.save, this.hole, strokes);
    golfSave.store(this.save);
    this.bestLabel = better;
    this.sink = pickedUp ? 1 : 0;
    this.score = roundScore(this.card, HOLES, this.pickups);
    this.report(false);
    this.setState('holed');
    const title = pickedUp ? 'Picked up' : holeName(strokes, par);
    const banked = this.bounces > 0 ? ', banked in' : '';
    this.message = {
      title,
      sub: pickedUp
        ? `Stroke limit: ${STROKE_LIMIT}`
        : `${strokes} ${strokes === 1 ? 'stroke' : 'strokes'}${banked}${better ? ', your best here' : ''}`,
      time: 1.7,
    };
    this.callout.time = 0;
    this.trail = [];
    if (pickedUp) {
      this.sound('oh');
      return;
    }
    const cup = this.geometry.cup;
    this.sound('cup', 1, cup.x, cup.y);
    this.jiggle = 1;
    this.ring(cup.x, cup.y, 34, 0.35, '#ffffff');
    this.ring(cup.x, cup.y, 58, 0.6, '#fff3b0');
    const diff = strokes - par;
    if (strokes === 1 || diff <= -2) {
      this.sound('ace', 1, cup.x, cup.y);
      this.burst(cup.x, cup.y, 110, 0, CONFETTI, 330);
      this.flash = 1;
      this.shake.add(0.5);
    } else if (diff === -1) {
      this.sound('great', 1, cup.x, cup.y);
      this.burst(cup.x, cup.y, 60, 0, CONFETTI, 260);
      this.shake.add(0.25);
    } else if (diff === 0) {
      this.sound('nice', 1, cup.x, cup.y);
      this.burst(cup.x, cup.y, 24, 0, CONFETTI, 180);
    } else {
      this.sound('oh', 0.7);
    }
  }

  private openCard(): void {
    this.message.time = 0;
    this.setState('card');
    this.sound('stamp');
    this.armed = false;
  }

  private updateCard(): void {
    if (this.stateTime < 0.45 || !this.confirmed()) return;
    this.sound('tap');
    this.armed = false;
    if (this.card.length >= HOLES.length) {
      this.finishRound();
      return;
    }
    this.loadHole(this.hole + 1);
    this.setState('aim');
  }

  private finishRound(): void {
    const t = totals(this.card, HOLES);
    this.pickups += underParPickups(t.strokes, TOTAL_PAR);
    this.score = roundScore(this.card, HOLES, this.pickups);
    this.newBestRound = recordRound(this.save, t.strokes);
    golfSave.store(this.save);
    const after = savedMedalPoints(this.save);
    this.unlocked = [...BALL_SKINS].reverse().find(s => s.needs > this.pointsAtStart && s.needs <= after)?.name ?? null;
    this.report(true);
    this.endGameOutcome = 'completed';
    this.stopRunClock();
    this.setState('end');
    this.sound(t.strokes <= t.par ? 'ace' : 'great');
    if (t.strokes <= t.par) this.throwBits(400, this.canvas.height / 6, 1, 120, 0, CONFETTI, 360);
  }

  /** Metrics for achievements; kept current so an early exit still counts. */
  private report(complete: boolean): void {
    const t = totals(this.card, HOLES);
    this.extendedGameData = {
      holesCompleted: t.holes,
      totalStrokes: t.strokes,
      scoreVsPar: t.strokes - t.par,
      strokesPerHole: [...this.card],
      holeInOnes: t.holeInOnes,
      golfBirdies: t.birdies,
      golfGolds: t.golds,
      golfMedalPoints: t.medalPoints,
      golfRounds: complete ? 1 : 0,
      golfUnderPar: complete ? Math.max(0, t.par - t.strokes) : 0,
      golfDryRounds: complete && this.waterBalls === 0 ? 1 : 0,
    };
  }

  private say(words: string, at: Vec, time: number): void {
    this.callout = { words, at: { x: at.x, y: at.y }, time };
  }

  /** A ring spreading from a course point. */
  private ring(x: number, y: number, size: number, life: number, color: string): void {
    const view = this.view;
    const at = view.at(x, y);
    this.particles.spawn({ x: at.x, y: at.y, life, size: size * view.s, kind: 5, color });
  }

  /** Bits thrown from a course point. They live on the canvas, so they fall down it. */
  private burst(x: number, y: number, n: number, kind: number, colors: readonly string[], speed: number): void {
    const view = this.view;
    const at = view.at(x, y);
    this.throwBits(at.x, at.y, view.s, n, kind, colors, speed);
  }

  private throwBits(
    x: number,
    y: number,
    grow: number,
    n: number,
    kind: number,
    colors: readonly string[],
    speed: number
  ): void {
    const calm = getPlayerSettings().reducedMotion;
    const count = calm ? Math.ceil(n / 3) : n;
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = speed * grow * (0.25 + this.rng() * 0.75);
      this.particles.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - (kind === 0 ? 120 * grow : 0),
        life: kind === 0 ? 0.9 + this.rng() * 0.8 : 0.3 + this.rng() * 0.4,
        size: (kind === 0 ? 4 + this.rng() * 4 : 1.5 + this.rng() * 2.5) * grow,
        rotation: this.rng() * 6,
        spin: (this.rng() - 0.5) * 14,
        gravity: (kind === 0 ? 300 : kind === 1 ? 260 : 0) * grow,
        drag: kind === 0 ? 1.6 : 3,
        color: colors[Math.floor(this.rng() * colors.length)],
        kind,
      });
    }
  }

  // ------------------------------------------------------------ render --

  private ensureLayer(view: GolfView): void {
    // Painted at the pixels it is shown at, so each frame copies it 1:1.
    const scale = backingScale(this.ctx);
    const key = `${this.hole}:${view.height}:${scale}`;
    if (this.layerKey === key) return;
    this.layerKey = key;
    this.layer = paintCourse(this.geometry, this.hole, scale, view);
  }

  /** The same picture, with nothing left in it that asks for a press. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.onRender(ctx);
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const over = !this.isRunning;
    const view = this.view;
    const { tall, height } = view;
    this.ensureLayer(view);
    const hole = this.geometry;
    const theme = THEMES[hole.theme];
    const calm = getPlayerSettings().reducedMotion;
    const t = calm ? 0 : this.clock;
    const aiming = this.state === 'aim' && !this.peeking && !over;
    const aim: AimState = {
      angle: this.angle,
      power: this.power,
      last: this.lastPower,
      dragging: this.dragAnchor !== null,
      pointer: this.dragPointer && view.from(this.dragPointer.x, this.dragPointer.y),
    };
    const forecast = aiming
      ? forecastJump(this.course, this.ball, this.angle, this.power, this.holeTime)
      : null;

    ctx.save();
    this.shake.apply(ctx);
    if (this.layer) ctx.drawImage(this.layer, 0, 0, 800, height);
    else {
      ctx.fillStyle = theme.ground;
      ctx.fillRect(0, 0, 800, height);
    }
    // The course drops back so the ball, the cup and the toys stand off it.
    dimScenery(ctx, 0, 0, 800, height, 0.35);

    // Everything on the course is drawn in the course's own units.
    ctx.save();
    view.enter(ctx);
    drawWater(ctx, hole, t, tall);
    drawSlopeFlow(ctx, hole, t);
    drawTunnels(ctx, hole, theme, t, tall);
    drawBumpers(ctx, hole, theme, this.bumperFlash, tall);
    if (this.glint) drawGlint(ctx, this.glint, theme);
    drawCup(ctx, hole.cup, theme, t, this.flagLift, tall, calm ? 0 : this.jiggle);
    drawTrail(ctx, this.trail);
    // A ball in flight passes over the toys.
    const flying = this.ball.air > 0;
    if (!flying) this.drawTheBall(ctx, tall);
    drawMechanisms(ctx, hole, theme, this.holeTime, tall);
    if (flying) this.drawTheBall(ctx, tall);
    drawHazardEdges(ctx, hole);
    if (this.state !== 'title') {
      mark(ctx, 'pickup', hole.cup.x, hole.cup.y, 23);
      if (this.state !== 'holed' && this.state !== 'water') mark(ctx, 'player', this.ball.x, this.ball.y, 17);
    }
    if (aiming) {
      drawPutter(ctx, this.ball, this.angle, backswing(this.power), 0.96, tall);
      drawAim(ctx, this.ball, aim, t, tall);
      if (forecast) drawForecast(ctx, forecast, tall);
    } else if (!calm && this.swing.time < SWING) {
      // Through the ball and gone.
      const k = this.swing.time / SWING;
      const through = backswing(this.swing.power) * (1 - Math.min(1, k * 3)) - 10 * Math.min(1, k * 3);
      drawPutter(ctx, this.swing, this.swing.angle, through, 1 - k * k, tall);
    }
    ctx.restore();

    if (aiming) {
      drawPowerTag(ctx, this.ball, aim, view, monoFont(tall ? 40 : 20, 800));
      if (forecast) drawForecastLabel(ctx, forecast, view, this.ball, sansFont(tall ? 34 : 19, 800));
    }
    this.drawParticles(ctx);
    if (this.state === 'aim' || this.state === 'roll') {
      drawCallout(ctx, view, this.callout.at, this.callout.words, this.callout.time);
    }
    ctx.restore();

    if (this.state === 'title') {
      if (tall) drawTallTitle(ctx, view, t, savedMedalPoints(this.save), this.save.bestRound, this.save.ball, this.focusBall);
      else drawTitle(ctx, t, savedMedalPoints(this.save), this.save.bestRound, this.save.ball, this.focusBall, this.touchUi);
      return;
    }
    if (this.state === 'end') {
      const pop = over ? 0 : this.stateTime;
      const points = savedMedalPoints(this.save);
      if (tall) drawTallRoundEnd(ctx, view, this.card, this.save.best, points, this.coinsSoFar(), this.newBestRound, this.unlocked, pop);
      else drawRoundEnd(ctx, this.card, this.save.best, points, this.coinsSoFar(), this.newBestRound, this.unlocked, pop);
      this.drawParticles(ctx);
      return;
    }

    const played = totals(this.card, HOLES);
    const hud = tall ? drawTallHud : drawHud;
    hud(ctx, this.hole, this.strokes, played.strokes - played.par, this.coinsSoFar());
    if (tall) {
      const first = this.hole === 0 && this.strokes === 0;
      drawDeck(ctx, view, this.power, this.lastPower, first ? 'Drag anywhere back, let go to putt' : tipFor(hole, true));
    }

    // Over the deck, since upright the pull runs down into it.
    if (aiming && this.hole === 0 && this.strokes === 0 && !this.dragAnchor) this.drawCoach(ctx, view);

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 244, 190, ${screenFlash(this.flash * 0.45)})`;
      ctx.fillRect(0, 0, 800, height);
    }
    if (this.state === 'card' || this.peeking) this.drawCard(ctx, view);
    else if (this.message.time > 0 && !over) {
      const alpha = this.message.time * 3;
      const centred = this.state === 'holed' || this.state === 'water';
      if (tall) {
        // The sign keeps off the cup, and off the splash or the tee it is about.
        const about = this.state === 'water' ? this.wetSpot : hole.tee;
        const y = signHeight(view, [view.at(hole.cup.x, hole.cup.y).y, view.at(about.x, about.y).y]);
        tallBanner(ctx, this.message.title, this.message.sub, y, alpha);
      } else {
        const y = centred ? 300 : hole.tee.y > 330 && !hole.bannerLow ? 128 : 512;
        banner(ctx, this.message.title, this.message.sub, y, alpha);
      }
    }
  }

  /** A touch screen gets touch wording from the first frame, before any tap. */
  private get touchUi(): boolean {
    return this.coarse || this.press.isTouch();
  }

  private drawTheBall(ctx: CanvasRenderingContext2D, turned: boolean): void {
    if (this.state === 'holed' && this.sink >= 1) return;
    drawBall(ctx, this.ball, this.skin, this.sink, this.geometry.cup, this.heading, turned);
  }

  /** A ghost finger showing the pull, until the first putt. */
  private drawCoach(ctx: CanvasRenderingContext2D, view: GolfView): void {
    // With Reduce motion on the finger holds mid-pull.
    const k = getPlayerSettings().reducedMotion ? 0.55 : (this.clock % 2) / 2;
    const pull = Math.min(1, k * 1.6);
    const ball = view.at(this.ball.x, this.ball.y);
    const tall = view.tall;
    // Back from the cup: down and left on a wide table, straight down upright.
    const x = tall ? ball.x + 84 : ball.x - 20 - pull * 70;
    const y = tall ? ball.y - 10 + pull * 120 : ball.y + 34 + pull * 6;
    const grow = tall ? 1.7 : 1;
    ctx.save();
    ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 0.95;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3a2716';
    ctx.lineWidth = 2.5;
    ctx.translate(x, y);
    ctx.scale(grow, grow);
    ctx.beginPath();
    ctx.roundRect(-8, -4, 16, 34, 8);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-16, 18, 34, 28, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Upright, the deck below says the same in bigger letters.
    if (tall) return;
    ctx.save();
    ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 0.95;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3a2716';
    ctx.font = sansFont(21, 900);
    ctx.textAlign = 'left';
    ctx.lineWidth = 4;
    ctx.strokeText('Pull back, let go', this.ball.x - 60, this.ball.y + 104);
    ctx.fillText('Pull back, let go', this.ball.x - 60, this.ball.y + 104);
    ctx.restore();
  }

  private drawCard(ctx: CanvasRenderingContext2D, view: GolfView): void {
    const done = this.state === 'card';
    const last = this.card[this.hole];
    const title = done ? (last >= STROKE_LIMIT ? 'Picked up' : holeName(last, this.geometry.par)) : 'Scorecard';
    const sub = done
      ? `${this.geometry.name}${this.bestLabel ? ' (new best)' : ''}`
      : `Round ${relative(totals(this.card, HOLES).strokes - totals(this.card, HOLES).par)}`;
    const pop = done ? Math.min(1, this.stateTime * 3) : 1;
    const next = this.card.length >= HOLES.length ? 'Final card' : 'Next hole';
    const close = this.touchUi ? 'Tap to close' : 'Tap or Space to close';
    if (view.tall) {
      drawTallCard(ctx, view, {
        done,
        title,
        sub,
        card: this.card,
        best: this.save.best,
        fresh: done ? this.hole : -1,
        pop,
        points: savedMedalPoints(this.save),
        next: this.isRunning ? next : null,
        close: this.isRunning ? close : null,
      });
      return;
    }
    ctx.fillStyle = 'rgba(28, 16, 4, 0.5)';
    ctx.fillRect(0, 0, 800, 600);
    paper(ctx, { x: 24, y: 80, w: 752, h: done ? 490 : 390 });
    text(ctx, title, 400, 118, 36, '#3a2716', 'center', 900);
    text(ctx, sub, 400, 154, 22, '#7d5a35');
    scoreTable(ctx, 180, this.card, this.save.best, done ? this.hole : -1, pop);
    if (done) {
      medal(ctx, 250, 451, 16, medalFor(last, HOLES[this.hole]));
      const points = savedMedalPoints(this.save);
      text(ctx, `${points} of 27 medal points`, 284, 452, 22, '#3a2716', 'left');
      if (this.isRunning) button(ctx, boxesFor(view).cardNext, next, true, 28);
    } else if (this.isRunning) {
      text(ctx, close, 400, 434, 21, '#7d5a35');
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    // Reduce motion keeps the sparks of a knock; no confetti, spray or dust.
    const calm = getPlayerSettings().reducedMotion;
    this.particles.forEach((p, t) => {
      if (calm && p.kind !== 3 && p.kind !== 5) return;
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.fillStyle = p.color;
      if (p.kind === 0) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else if (p.kind === 5) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.2 - t), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  protected onRestart(): void {
    // Straight back to the tee, unless there is a new ball to choose.
    const newBall = this.unlocked;
    this.save = golfSave.load();
    this.resetRun();
    if (!newBall) this.teeOff();
  }

  protected onDestroy(): void {
    this.layer = null;
    this.particles.clear();
  }
}

/** Real pixels per canvas unit, whatever the surface reports as logical. */
function backingScale(ctx: CanvasRenderingContext2D): number {
  try {
    const a = CanvasRenderingContext2D.prototype.getTransform.call(ctx).a;
    return a > 1 ? Math.min(2, Math.round(a * 4) / 4) : 1;
  } catch {
    return 1;
  }
}

const CONFETTI = ['#e2493b', '#f2b631', '#2f7de1', '#46a85a', '#ffffff', '#ff7ab0'];
