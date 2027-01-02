// Retro Strike: 70s ten-pin with a league ladder, trick shots and a ball rack.

import { BaseGame } from '@/games/shared/BaseGame';
import { HitStop, ParticlePool, Shake, createRng } from '@/games/shared/fx/juice';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, RunPhase } from '@/lib/types';

import { play, roll, type SoundId } from './audio/sfx';
import { BALLS, BALL_ORDER, type BallId } from './content/balls';
import { RIVALS } from './content/rivals';
import { TRICKS } from './content/tricks';
import type { VenueId } from './content/venues';
import {
  bowl,
  finalScore,
  newMatch,
  scoreBonus,
  type Call,
  type Match,
} from './logic/match';
import { oilAdvice } from './logic/advice';
import { PATTERNS, type PatternId } from './logic/oil';
import { ALL_PINS, mph, type Hit, type ShotResult, type Throw } from './logic/physics';
import { ballUnlocked, bowlSave, totalStars, trickOpen, tricksCleared, type BowlSave } from './logic/save';
import { postedScore, scoreSheet } from './logic/scoring';
import { project, setLens } from './render/camera';
import { drawAim, drawBanner, drawCall, drawHeldBall, drawSetup, drawTallBanner, drawTrace, drawTurkey, SWEET, WILD, type CallView } from './render/hud';
import { BURST_TIME, drawBurst, drawParty, drawStreak, drawVerdict, Hops, PARTY_TIME, type Burst } from './render/juice';
import { drawPortrait, type Mood } from './render/portrait';
import { drawRivalTurn, drawTallRivalTurn, type RivalNote } from './render/rival';
import { drawScene, pinCamera } from './render/scene';
import { drawScoreboard, drawTrickBoard, type BoardRow } from './render/scoreboard';
import { drawTallScoreboard, drawTallTrickBoard } from './render/tallBoard';
import { drawTallSetup } from './render/tallDeck';
import { viewFor, type View } from './render/view';
import { CONFIRM, Controls, WIDE_LANE } from './state/controls';
import { Deck, SWEEP_TIME } from './state/deck';
import { RivalTurn, type RivalEvents } from './state/rivalTurn';
import { buttonAt, navigate, type Button, type Direction } from './ui/buttons';
import * as layout from './ui/layout';
import * as menus from './ui/menus';
import { plate, star, text } from './ui/paint';
import * as tallMenus from './ui/tallMenus';

export type Screen = 'title' | 'ladder' | 'intro' | 'tricks' | 'rack' | 'play';
export type Phase = 'setup' | 'meter' | 'rolling' | 'call' | 'sweep' | 'rival' | 'result' | 'trickResult';
export type Mode = 'quick' | 'league' | 'trick';

const CODES = [
  'Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyB', 'Backspace',
];
const ATTEMPTS = 3;

interface Lane {
  venue: VenueId;
  pattern: PatternId;
}

interface ResultCard {
  score: number;
  rivalScore: number;
  stats: Array<[string, number]>;
  news: string[];
  coins: number;
}

export class BowlingGame extends BaseGame {
  manifest: GameManifest = {
    id: 'bowling',
    title: 'Retro Strike',
    thumbnail: '/games/bowling/bowling-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 100,
    tier: 2,
    description:
      'Master the lanes with physics-based bowling! Features realistic pin action, oil patterns, and classic 10-frame scoring.',
  };

  protected renderBaseHud = false;

  private readonly press = new PressTracker();
  private readonly coarse =
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches === true;
  private readonly controls = new Controls();
  private rng = createRng(1);
  private deck = new Deck(() => this.rng());
  private readonly shake = new Shake(9, 0.008, 2.2);
  private readonly hitStop = new HitStop();
  private readonly particles = new ParticlePool(220);

  private screen: Screen = 'title';
  private phase: Phase = 'setup';
  private mode: Mode = 'quick';
  private focus = 'quick';
  private armed = false;
  private save!: BowlSave;
  private match: Match = newMatch();
  private rung = 0;
  private lane = 0;
  private trick = 0;
  private attempt = 1;
  private stars = 0;
  /** Trick stars newly earned in this run. */
  private runStars = 0;

  private clock = 0;
  private stateTime = 0;
  private zoom = 0;
  private slow = 0;
  private mood = 0;
  private lastPower: number | null = null;
  /** How to answer worn oil, when the chosen line has stopped working. */
  private advice: string | null = null;
  private call: (CallView & { duration: number; next: Call | null }) | null =
    null;
  private turn = new RivalTurn(() => this.rng());
  private rivalNote: RivalNote | null = null;
  private result: ResultCard = { score: 0, rivalScore: 0, stats: [], news: [], coins: 0 };
  private hover = { x: -1, y: -1 };
  private knockIn = 0;
  private struck = false;
  private throws = 0;

  // Drawing only. Its own luck, so the lane's is not disturbed.
  private fxRng = createRng(2);
  private readonly hops = new Hops();
  private burst: Burst | null = null;
  private party = PARTY_TIME;
  private verdict: { word: string; color: string; age: number; stance: number } | null = null;

  protected onInit(): void {
    this.begin();
  }

  protected onRestart(): void {
    this.begin();
  }

  private begin(): void {
    this.rng = createRng(Math.floor(Math.random() * 0x7fffffff));
    this.save = bowlSave.load();
    this.extendedGameData = null;
    this.press.reset();
    this.controls.reset();
    this.shake.reset();
    this.hitStop.reset();
    this.particles.clear();
    this.clearFx();
    this.deck = new Deck(() => this.rng());
    this.turn = new RivalTurn(() => this.rng());
    this.rivalNote = null;
    this.match = newMatch();
    this.screen = 'title';
    this.phase = 'setup';
    this.focus = this.mode === 'trick' ? 'tricks' : this.mode;
    this.armed = false;
    this.runStars = 0;
    this.clock = this.stateTime = this.zoom = this.slow = this.mood = 0;
    this.lastPower = null;
    this.call = null;
    this.hover = { x: -1, y: -1 };
    this.endGameSound = null;
    this.endGameOutcome = 'abandoned';
  }

  /** The canvas as it is shaped now, with the lens set to match. */
  private shape(): View {
    const view = viewFor(this.canvas.height, this.mode === 'league' ? 2 : 1);
    setLens(view.lens);
    return view;
  }

  private clearFx(): void {
    this.hops.clear();
    this.burst = null;
    this.verdict = null;
    this.party = PARTY_TIME;
  }

  /** Turning the phone moves the camera only: the ball, the card and the match stay. */
  protected onResize(): void {
    this.particles.clear();
    this.burst = null;
    this.controls.drop();
    this.hover = { x: -1, y: -1 };
  }

  // ---------------------------------------------------------------- update --

  protected runPhase(): RunPhase {
    if (this.screen !== 'play') return 'menu';
    return this.phase === 'result' ? 'decided' : 'play';
  }

  protected onUpdate(dt: number): void {
    this.shape();
    this.clock += dt;
    this.stateTime += dt;
    this.press.update(this.services.input, CODES, dt);
    // Nothing held on the way in counts, so the Start button cannot choose.
    if (!this.armed) {
      if (!this.press.pointerDown() && !CODES.some(c => this.press.isDown(c))) this.armed = true;
      return;
    }
    this.shake.update(dt);
    this.particles.update(dt);
    this.mood *= Math.exp(-dt * 0.9);
    this.party = Math.min(PARTY_TIME, this.party + dt);
    if (this.burst && (this.burst.age += dt) >= BURST_TIME) this.burst = null;
    if (this.verdict) this.verdict.age += dt;

    if (this.screen === 'play') this.updatePlay(dt);
    else this.updateMenu();
  }

  private sound(id: SoundId, volume = 1, x = 400, rate = 1): void {
    play(this.services, id, volume, (x - 400) / 600, rate);
  }

  private show(screen: Screen, focus: string): void {
    this.screen = screen;
    this.focus = focus;
    this.stateTime = 0;
  }

  private lanes(): Lane[] {
    return [
      { venue: 'house', pattern: 'house' },
      ...RIVALS.slice(0, this.save.beaten).map(r => ({ venue: r.venue, pattern: r.pattern })),
    ];
  }

  private buttons(): Button[] {
    const h = this.canvas.height;
    switch (this.screen) {
      case 'title':
        return layout.titleButtons(this.lanes().length, h);
      case 'ladder':
        return layout.ladderButtons(this.save.beaten, h);
      case 'intro':
        return layout.introButtons(h);
      case 'tricks':
        return layout.trickButtons(i => trickOpen(this.save, i), this.isRunning && this.runStars > 0, h);
      case 'rack':
        return layout.rackButtons(i => ballUnlocked(this.save, BALL_ORDER[i]), h);
      default: {
        if (this.phase === 'result') return layout.resultButtons(h);
        if (this.phase === 'trickResult')
          return layout.trickResultButtons(this.hasNextTrick(), h);
        const view = this.shape();
        return layout.setupButtons(this.touchUi, view.tall ? view.deck : undefined);
      }
    }
  }

  /** Shared menu handling: returns the button chosen this frame. */
  private chosen(buttons: Button[]): string | null {
    const press = this.press;
    const direction: Direction | null = press.anyJustPressed(['ArrowLeft', 'KeyA'])
      ? 'left'
      : press.anyJustPressed(['ArrowRight', 'KeyD'])
        ? 'right'
        : press.anyJustPressed(['ArrowUp', 'KeyW'])
          ? 'up'
          : press.anyJustPressed(['ArrowDown', 'KeyS'])
            ? 'down'
            : null;
    if (direction) {
      const sideways = direction === 'left' || direction === 'right';
      if (this.screen === 'title' && this.focus === 'quick' && sideways) {
        this.cycleLane(direction === 'left' ? -1 : 1);
      } else {
        const next = navigate(buttons, this.focus, direction);
        if (next !== this.focus) this.sound('tick');
        this.focus = next;
      }
    }
    const at = press.pointerPosition();
    if (!press.isTouch() && (at.x !== this.hover.x || at.y !== this.hover.y)) {
      this.hover = at;
      const over = buttonAt(buttons, at.x, at.y);
      if (over && !over.id.startsWith('lane')) this.focus = over.id;
    }
    let picked: Button | undefined;
    if (press.pointerJustPressed()) picked = buttonAt(buttons, at.x, at.y);
    else if (press.anyJustPressed(CONFIRM)) picked = buttons.find(b => b.id === this.focus) ?? buttons[0];
    if (!picked) return null;
    if (picked.disabled) {
      this.focus = picked.id;
      this.sound('locked');
      return null;
    }
    if (!picked.id.startsWith('lane')) this.focus = picked.id;
    this.sound('select');
    return picked.id;
  }

  private cycleLane(step: number): void {
    const count = this.lanes().length;
    this.lane = (this.lane + step + count) % count;
    if (count > 1) this.sound('tick');
  }

  private updateMenu(): void {
    const id = this.chosen(this.buttons());
    const back = this.press.justPressed('Backspace');
    switch (this.screen) {
      case 'title':
        if (id === 'quick') this.startQuick();
        else if (id === 'league') this.show('ladder', `rival${Math.min(this.save.beaten, RIVALS.length - 1)}`);
        else if (id === 'tricks') this.openTricks();
        else if (id === 'rack') this.show('rack', this.save.ball);
        else if (id === 'lane-') this.cycleLane(-1);
        else if (id === 'lane+') this.cycleLane(1);
        break;
      case 'ladder':
        if (id === 'back' || back) this.show('title', 'league');
        else if (id?.startsWith('rival')) {
          this.rung = Number(id.slice(5));
          this.show('intro', 'play');
        }
        break;
      case 'intro':
        if (id === 'back' || back) this.show('ladder', `rival${this.rung}`);
        else if (id === 'play') this.startLeague();
        break;
      case 'tricks':
        if (id === 'back' || back) this.show('title', 'tricks');
        else if (id === 'finish') {
          this.endingWords = 'quit';
          this.finish();
        }
        else if (id?.startsWith('trick')) this.startTrick(Number(id.slice(5)));
        break;
      case 'rack':
        if (id === 'back' || back) this.show('title', 'rack');
        else if (id) this.chooseBall(id as BallId);
        break;
    }
  }

  private chooseBall(id: BallId): void {
    this.save.ball = id;
    bowlSave.store(this.save);
  }

  private nextBall(): void {
    const open = BALL_ORDER.filter(id => ballUnlocked(this.save, id));
    this.chooseBall(open[(open.indexOf(this.save.ball) + 1) % open.length]);
    this.readLane();
    this.sound('select');
  }

  // ----------------------------------------------------------------- modes --

  private startQuick(): void {
    this.mode = 'quick';
    const lanes = this.lanes();
    this.startGame(lanes[this.lane % lanes.length].pattern);
  }

  private startLeague(): void {
    this.mode = 'league';
    this.turn.open(RIVALS[this.rung]);
    this.startGame(RIVALS[this.rung].pattern);
  }

  private startGame(pattern: PatternId): void {
    this.match = newMatch();
    this.deck.oiled(pattern);
    this.deck.setPins(ALL_PINS);
    this.show('play', 'continue');
    this.lastPower = null;
    this.beginSetup();
  }

  private openTricks(): void {
    this.mode = 'trick';
    const next = TRICKS.findIndex((_, i) => trickOpen(this.save, i) && !this.save.trickStars[i]);
    this.show('tricks', `trick${Math.max(0, next)}`);
  }

  private startTrick(index: number): void {
    this.mode = 'trick';
    this.trick = index;
    this.attempt = 1;
    this.deck.oiled('house');
    this.deck.setPins(TRICKS[index].pins, TRICKS[index].posts ?? []);
    this.match = { ...newMatch(), pickups: 0 };
    this.show('play', 'retry');
    this.lastPower = null;
    this.beginSetup();
  }

  private hasNextTrick(): boolean {
    return this.trick + 1 < TRICKS.length && trickOpen(this.save, this.trick + 1);
  }

  private beginSetup(): void {
    this.phase = 'setup';
    this.stateTime = 0;
    this.call = null;
    this.controls.rest();
    this.readLane();
  }

  /** Before a first ball, see whether wear has carried this line off. */
  private readLane(): void {
    const fullRack =
      this.deck.pins.length === ALL_PINS.length &&
      this.deck.pins.every(p => p.status === 'standing');
    if (this.mode === 'trick' || !fullRack) {
      this.advice = null;
      return;
    }
    const { stance, target, hook } = this.controls;
    this.advice = oilAdvice(
      this.deck.oil,
      { stance, target, hook, power: this.lastPower ?? 0.65 },
      this.save.ball
    );
  }

  private finish(): void {
    this.endGameOutcome = 'completed';
    this.finishRun();
  }

  // ------------------------------------------------------------------ play --

  private venue(): VenueId {
    if (this.mode === 'league') return RIVALS[this.rung].venue;
    if (this.mode === 'quick') {
      const lanes = this.lanes();
      return lanes[this.lane % lanes.length].venue;
    }
    return 'house';
  }

  private updatePlay(dt: number): void {
    const theirs = this.phase === 'rival';
    const ball = (theirs ? this.turn.deck : this.deck).delivery?.ball;
    const closeUp = theirs
      ? this.turn.step === 'call' || (this.turn.step === 'rolling' && (ball?.z ?? 0) > 430)
      : this.phase === 'call' || (this.phase === 'rolling' && (ball?.z ?? 0) > 430);
    const rate = closeUp ? 4.5 : 6;
    // The camera leans in after the ball before it closes on the pins.
    const rolling = theirs ? this.turn.step === 'rolling' : this.phase === 'rolling';
    const follow = rolling && ball ? 0.22 * Math.min(1, ball.z / 430) : 0;
    this.zoom += ((closeUp ? 1 : follow) - this.zoom) * Math.min(1, dt * rate);
    if (this.deck.updateSweep(dt)) this.sound('setPins', 0.8);

    switch (this.phase) {
      case 'setup': {
        const view = this.shape();
        const lane = view.tall ? { left: 0, right: 800, top: view.board, bottom: view.deck } : WIDE_LANE;
        this.handle(this.controls.aim(this.press, dt, this.buttons(), lane));
        break;
      }
      case 'meter':
        this.handle(this.controls.swinging(this.press, dt));
        break;
      case 'rolling':
        this.updateRolling(dt);
        break;
      case 'call':
        this.updateCall(dt);
        break;
      case 'sweep':
        if (this.deck.sweep < 0 && this.stateTime > SWEEP_TIME + 0.1) this.afterSweep();
        break;
      case 'rival':
        this.updateRival(dt);
        break;
      case 'result': {
        const id = this.stateTime > 0.8 ? this.chosen(this.buttons()) : null;
        if (id === 'continue') this.finish();
        break;
      }
      case 'trickResult': {
        const id = this.stateTime > 0.4 ? this.chosen(this.buttons()) : null;
        if (id === 'retry') this.startTrick(this.trick);
        else if (id === 'next') this.startTrick(this.trick + 1);
        else if (id === 'list' || this.press.justPressed('Backspace')) this.openTricks();
        break;
      }
    }
  }

  private handle(event: ReturnType<Controls['aim']>): void {
    if (!event) return;
    switch (event.kind) {
      case 'tick':
        this.sound('tick');
        this.readLane();
        break;
      case 'ball':
        this.nextBall();
        break;
      case 'swing':
        this.phase = 'meter';
        this.sound('swing');
        break;
      case 'cancel':
        this.beginSetup();
        break;
      case 'throw':
        this.throwBall(event.power);
        break;
    }
  }

  private throwBall(power: number): void {
    const wobble = () => this.rng() + this.rng() - 1;
    // Swinging past the line costs accuracy.
    const wild = Math.max(0, power - WILD) / (1 - WILD);
    const t: Throw = {
      stance: this.controls.stance,
      target: this.controls.target + wobble() * 2.4 * wild,
      hook: this.controls.hook,
      power,
    };
    this.lastPower = power;
    this.deck.throwBall(t, this.save.ball);
    this.phase = 'rolling';
    this.stateTime = 0;
    this.throws++;
    this.struck = false;
    this.slow = 0;
    this.sound('release', 0.6 + power * 0.4, project(t.stance, 0, 0).x);
    this.clearFx();
    if (power > WILD) this.verdict = { word: 'TOO HARD', color: '#ff9b8a', age: 0, stance: t.stance };
    else if (power >= SWEET[0] && power <= SWEET[1]) this.verdict = { word: 'SMOOTH', color: '#9df3d8', age: 0, stance: t.stance };
    this.shake.add(0.1 + power * 0.08);
    this.dust(t.stance, 10);
  }

  /** A puff off the boards where the ball comes down. */
  private dust(stance: number, count: number): void {
    const at = project(stance, 0, 4);
    for (let i = 0; i < count; i++) {
      this.particles.spawn({
        x: at.x + (this.fxRng() - 0.5) * 60,
        y: at.y - this.fxRng() * 8,
        vx: (this.fxRng() - 0.5) * 240,
        vy: -20 - this.fxRng() * 60,
        gravity: 160,
        drag: 4,
        life: 0.25 + this.fxRng() * 0.25,
        size: 3 + this.fxRng() * 5,
        color: 'rgba(255,240,205,0.9)',
      });
    }
  }

  private updateRolling(dt: number): void {
    let step = this.hitStop.filter(dt);
    if (this.slow > 0) {
      this.slow -= dt;
      step *= 0.4;
    }
    const hits: Hit[] = [];
    const result = this.deck.update(step, hits);
    this.knockIn = Math.max(0, this.knockIn - dt);
    for (const hit of hits) this.react(hit);
    this.hops.watch(this.deck.pins, step);
    const ball = this.deck.delivery?.ball;
    if (ball && !ball.done && ball.z < 700) {
      const speed = mph(Math.hypot(ball.vx, ball.vz));
      // It fades a little down the lane, and the big moment slows it too.
      const volume = (0.25 + speed / 48) * (1 - ball.z / 1700);
      roll(this.services, ball.gutter, this.slow > 0 ? speed * 0.5 : speed, volume, (project(ball.x, 0, ball.z).x - 400) / 600);
    }
    if (result) this.settle(result);
  }

  private react(hit: Hit): void {
    const at = project(hit.x, 5, hit.z);
    const loud = Math.min(1, hit.power / 150);
    if (hit.kind === 'ball-pin') {
      if (!this.struck) {
        this.struck = true;
        this.sound('crash', 0.5 + loud * 0.5, at.x, 0.94 + this.fxRng() * 0.12);
        this.shake.add(Math.min(0.62, hit.power / 260));
        this.hitStop.trigger(0.06);
        if (!getPlayerSettings().reducedMotion) this.slow = 0.4;
        this.burst = { x: at.x, y: at.y - 6 * at.s, r: (5 + loud * 6) * at.s, age: 0 };
      } else if (this.knockIn <= 0) {
        this.sound('pinLow', loud, at.x);
        this.knockIn = 0.04;
      }
      this.splinters(at.x, at.y, 7);
    } else if (hit.kind === 'pin-pin') {
      if (this.knockIn <= 0) {
        this.sound(this.rng() < 0.5 ? 'pin' : 'pinLow', 0.3 + loud * 0.7, at.x, 0.9 + this.rng() * 0.25);
        this.knockIn = 0.035;
      }
      if (hit.power > 45) this.splinters(at.x, at.y, 2);
    } else if (hit.kind === 'gutter') {
      this.sound('gutter', 0.9, at.x);
    } else if (hit.kind === 'post') {
      this.sound('post', 0.9, at.x);
      this.shake.add(0.2);
    } else if (this.knockIn <= 0) {
      this.sound('deck', 0.3 + loud * 0.5, at.x);
      this.knockIn = 0.05;
    }
  }

  private splinters(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.spawn({
        x,
        y,
        vx: (this.rng() - 0.5) * 220,
        vy: -40 - this.rng() * 150,
        gravity: 460,
        life: 0.35 + this.rng() * 0.3,
        size: 1.5 + this.rng() * 2.5,
        color: this.rng() < 0.3 ? '#d0342c' : '#fff1cf',
      });
    }
  }

  private confetti(count: number): void {
    const colors = ['#f4b63b', '#ee7b25', '#d2442c', '#62d3c5', '#fdf1d4'];
    const view = this.shape();
    // It falls further, and shows larger, on an upright phone.
    const far = view.tall ? 1.8 : 1;
    for (let i = 0; i < count; i++) {
      this.particles.spawn({
        x: this.rng() * 800,
        y: view.board - 8 + this.rng() * 40,
        vx: (this.rng() - 0.5) * 90,
        vy: 60 + this.rng() * 150,
        gravity: 60,
        spin: (this.rng() - 0.5) * 12,
        life: (1.4 + this.rng() * 0.8) * far,
        size: (4 + this.rng() * 4) * far,
        color: colors[i % colors.length],
        kind: 1,
      });
    }
  }

  /** Stars flung out of the deck when every pin goes. */
  private starburst(count: number): void {
    const at = project(0, 12, 738);
    const colors = ['#fff0b3', '#ffb45e', '#9df3d8', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + this.fxRng() * 0.4;
      const v = (60 + this.fxRng() * 90) * at.s * 0.9;
      this.particles.spawn({
        x: at.x,
        y: at.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.6 - 60,
        gravity: 180,
        drag: 1.6,
        life: 0.6 + this.fxRng() * 0.4,
        size: (1.4 + this.fxRng() * 2) * at.s,
        color: colors[i % colors.length],
        kind: 2,
      });
    }
  }

  private showCall(title: string, detail: string, coins: number, big: boolean, duration: number, next: Call | null): void {
    this.phase = 'call';
    this.stateTime = 0;
    this.call = { title, detail, coins, big, age: 0, duration, next };
  }

  private settle(result: ShotResult): void {
    if (this.mode === 'trick') {
      this.settleTrick(result);
      return;
    }
    const call = bowl(this.match, result.standing, result.gutter);
    const paid = this.coinsFrom(() => {
      this.pickups += call.coins;
      this.score = postedScore(scoreSheet(this.match.rolls));
    });
    this.updatePayload(false);

    let duration = 1.15;
    if (call.kind === 'strike') {
      duration = 1.9;
      this.mood = 1;
      this.confetti(this.match.tally.streak >= 3 ? 90 : 46);
      this.sound(this.match.tally.streak === 3 ? 'turkey' : 'strike');
      this.sound('boom');
      this.sound('cheer', 0.9);
      this.party = 0;
      this.shake.add(0.4);
      this.starburst(18);
    } else if (call.kind === 'spare') {
      duration = 1.6;
      this.mood = 0.75;
      this.confetti(22);
      this.sound('spare');
      this.sound('cheer', 0.5);
      this.party = 0.9;
      this.starburst(8);
    } else if (call.kind === 'split') {
      duration = 1.5;
      this.mood = -0.8;
      this.sound('split', 0.8);
      this.sound('groan', 0.7);
    } else if (call.kind === 'gutter' || call.kind === 'miss') {
      this.mood = -1;
      this.sound('groan', 0.8);
    }
    // The badge stays on rolls that earn a bonus; any roll can post a score.
    this.showCall(call.title, call.detail, call.coins && paid, call.kind === 'strike' || call.kind === 'spare', duration, call);
  }

  private settleTrick(result: ShotResult): void {
    if (result.standing.length === 0) {
      this.stars = ATTEMPTS + 1 - this.attempt;
      const before = this.save.trickStars[this.trick];
      const gained = Math.max(0, this.stars - before);
      let paid = 0;
      if (gained) {
        this.save.trickStars[this.trick] = this.stars;
        this.runStars += gained;
        paid = this.coinsFrom(() => {
          this.pickups += gained * 3;
          this.score = this.runStars;
        });
        bowlSave.store(this.save);
      }
      this.updatePayload(false);
      this.mood = 1;
      this.confetti(40);
      this.sound('spare');
      this.sound('cheer', 0.8);
      this.showCall('CLEARED', '', paid, true, 1.4, null);
    } else {
      this.stars = 0;
      this.mood = -0.6;
      this.sound('groan', 0.6);
      const left = ATTEMPTS - this.attempt;
      const detail = left ? `${left} ball${left === 1 ? '' : 's'} left` : '';
      this.showCall(`${result.standing.length} LEFT`, detail, 0, false, 1.2, null);
    }
  }

  private updateCall(dt: number): void {
    const call = this.call!;
    call.age += dt;
    const skip = call.age > 0.45 && (this.press.anyJustPressed(CONFIRM) || this.press.pointerJustPressed());
    if (call.age < call.duration && !skip) return;

    if (this.mode === 'trick') {
      if (this.stars > 0 || this.attempt >= ATTEMPTS) {
        this.phase = 'trickResult';
        this.stateTime = 0;
        this.focus = this.stars > 0 && this.hasNextTrick() ? 'next' : 'retry';
        if (this.stars > 0) this.sound('star');
      } else {
        this.attempt++;
        this.deck.startSweep(TRICKS[this.trick].pins);
        this.toSweep();
      }
      return;
    }
    const outcome = call.next!.outcome;
    this.deck.startSweep(outcome.rerack && !outcome.gameOver ? ALL_PINS : null);
    this.toSweep();
  }

  private toSweep(): void {
    this.phase = 'sweep';
    this.stateTime = 0;
    this.sound('sweep', 0.7);
  }

  private afterSweep(): void {
    if (this.mode !== 'trick') {
      const outcome = this.call!.next!.outcome;
      if (this.mode === 'league' && outcome.frameOver) {
        this.turn.begin(this.match);
        this.rivalNote = null;
        this.phase = 'rival';
        this.stateTime = 0;
        this.call = null;
        return;
      }
      if (this.match.state.frame >= 10) {
        this.finishMatch();
        return;
      }
    }
    this.beginSetup();
  }

  /** Their frame plays out quickly; one press bowls the rest of it unseen. */
  private updateRival(dt: number): void {
    this.knockIn = Math.max(0, this.knockIn - dt);
    if (this.rivalNote) this.rivalNote.age += dt;
    const skip = this.stateTime > 0.3 && (this.press.anyJustPressed(CONFIRM) || this.press.pointerJustPressed());
    if (skip) {
      this.turn.finish(this.match);
      this.sound('select');
    } else {
      this.turn.update(dt, this.match, this.rivalEvents);
      this.hops.watch(this.turn.deck.pins, dt);
    }
    if (this.turn.step !== 'done') return;
    this.sound('tick');
    if (this.match.state.frame >= 10) this.finishMatch();
    else this.beginSetup();
  }

  private readonly rivalEvents: RivalEvents = {
    release: stance => {
      this.rivalNote = null;
      this.struck = false;
      this.clearFx();
      this.sound('release', 0.45, project(stance, 0, 0).x);
    },
    hit: hit => this.rivalHit(hit),
    ball: (felled, first, cleared) => {
      const rival = RIVALS[this.rung];
      const title = cleared ? (first ? 'STRIKE' : 'SPARE') : felled === 0 ? 'MISS' : `${felled} PIN${felled === 1 ? '' : 'S'}`;
      const mood: Mood = cleared ? 'happy' : felled < (first ? 7 : 1) ? 'sad' : 'calm';
      const quote = mood === 'happy' ? rival.cheer : mood === 'sad' ? rival.groan : '';
      this.rivalNote = { title, quote, mood, age: 0 };
      if (cleared) {
        this.sound('cheer', 0.35);
        this.party = 0.9;
      }
    },
  };

  private rivalHit(hit: Hit): void {
    const at = project(hit.x, 5, hit.z);
    const loud = Math.min(1, hit.power / 150);
    if (hit.kind === 'ball-pin' && !this.struck) {
      this.struck = true;
      this.sound('crash', 0.3 + loud * 0.3, at.x, 0.94 + this.fxRng() * 0.12);
      this.shake.add(Math.min(0.25, hit.power / 600));
      this.splinters(at.x, at.y, 4);
      this.burst = { x: at.x, y: at.y - 6 * at.s, r: (4 + loud * 4) * at.s, age: 0 };
    } else if (hit.kind === 'gutter') {
      this.sound('gutter', 0.5, at.x);
    } else if ((hit.kind === 'ball-pin' || hit.kind === 'pin-pin') && this.knockIn <= 0) {
      this.sound('pin', 0.2 + loud * 0.3, at.x, 0.9 + this.rng() * 0.25);
      this.knockIn = 0.05;
    }
  }

  private finishMatch(): void {
    const score = finalScore(this.match.rolls);
    const league = this.mode === 'league';
    const rivalScore = league ? finalScore(this.match.rivalRolls) : 0;
    const news: string[] = [];
    let extra = scoreBonus(score);
    const save = this.save;
    save.games++;
    if (score > save.bestGame) {
      if (save.bestGame) news.push('New personal best');
      save.bestGame = score;
    }
    if (league) {
      save.bestByRival[this.rung] = Math.max(save.bestByRival[this.rung], score);
      if (score > rivalScore && this.rung === save.beaten) {
        save.beaten++;
        const rival = RIVALS[this.rung];
        extra += save.beaten === RIVALS.length ? 50 : 15;
        if (rival.reward) news.unshift(`${BALLS[rival.reward].name} ball is yours`);
        news.unshift(save.beaten === RIVALS.length ? 'LEAGUE CHAMPION' : `${RIVALS[this.rung + 1].nickname} will see you now`);
      }
    }
    bowlSave.store(save);
    this.score = score;
    this.pickups += extra;
    this.updatePayload(true);
    this.stopRunClock();

    const tally = this.match.tally;
    this.result = {
      score,
      rivalScore,
      stats: [
        ['Strikes', tally.strikes],
        ['Spares', tally.spares],
        ['Best run', tally.maxStreak],
        ['Gutters', tally.gutterBalls],
      ],
      news,
      coins: this.coinsSoFar(),
    };
    this.phase = 'result';
    this.stateTime = 0;
    this.focus = 'continue';
    this.call = null;
    const won = !league || score > rivalScore;
    // Decided here, however the run is closed from the card.
    this.endGameOutcome = 'completed';
    this.endingWords = won ? 'won' : 'lost';
    this.sound(won ? 'win' : 'lose');
    if (won) this.sound('cheer', 0.8);
  }

  /** Kept current after every ball, so leaving early still counts what was done. */
  private updatePayload(completed: boolean): void {
    const tally = this.match.tally;
    const score = finalScore(this.match.rolls);
    this.extendedGameData = {
      ...(completed ? { totalScore: score, isPerfectGame: score === 300 } : {}),
      strikes: tally.strikes,
      spares: tally.spares,
      gutterBalls: tally.gutterBalls,
      maxConsecutiveStrikes: tally.maxStreak,
      cleanFrames: tally.cleanFrames,
      splitsConverted: tally.splitsConverted,
      rivalsBeaten: this.save.beaten,
      leagueChampion: this.save.beaten >= RIVALS.length ? 1 : 0,
      trickStars: totalStars(this.save),
      trickCleared: tricksCleared(this.save),
    };
  }

  // ---------------------------------------------------------------- render --

  /** The same picture, with nothing left in it that asks for a press. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    const view = this.shape();
    // Upright, the shell shrinks the last picture: only large lettering reads.
    if (!view.tall || (this.screen === 'play' && this.phase === 'result')) {
      this.onRender(ctx);
      return;
    }
    const tally = this.match.tally;
    if (this.mode === 'trick') {
      tallMenus.drawTallSummary(ctx, 'TRICK SHOTS', `${totalStars(this.save)}`, [`of ${TRICKS.length * 3} stars`, `+${this.runStars} this visit`], view.h);
    } else {
      tallMenus.drawTallSummary(ctx, 'RUN ENDED', `${this.score}`, [`Strikes ${tally.strikes}`, `Spares ${tally.spares}`], view.h);
    }
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const t = this.decor;
    const view = this.shape();
    const buttons = this.buttons();
    const h = view.h;
    switch (this.screen) {
      case 'title': {
        const lanes = this.lanes();
        const lane = lanes[this.lane % lanes.length];
        const title = { time: t, focus: this.focus, buttons, save: this.save, lane: `${PATTERNS[lane.pattern].name} oil`, touch: this.touchUi };
        if (view.tall) tallMenus.drawTallTitle(ctx, title, h);
        else menus.drawTitle(ctx, title);
        break;
      }
      case 'ladder':
        if (view.tall) tallMenus.drawTallLadder(ctx, t, this.focus, buttons, this.save, h);
        else menus.drawLadder(ctx, t, this.focus, buttons, this.save);
        break;
      case 'intro':
        if (view.tall) tallMenus.drawTallIntro(ctx, t, this.focus, buttons, RIVALS[this.rung], this.save, this.rung, h);
        else menus.drawIntro(ctx, t, this.focus, buttons, RIVALS[this.rung], this.save, this.rung);
        break;
      case 'tricks':
        if (view.tall) tallMenus.drawTallTricks(ctx, t, this.focus, buttons, this.save, this.runStars, h);
        else menus.drawTricks(ctx, t, this.focus, buttons, this.save, this.runStars);
        break;
      case 'rack':
        if (view.tall) tallMenus.drawTallRack(ctx, t, this.focus, buttons, this.save, h);
        else menus.drawRack(ctx, t, this.focus, buttons, this.save);
        break;
      case 'play':
        this.renderPlay(ctx, buttons, view);
        break;
    }
  }

  /** The clock for decoration: it stands still with Reduce motion on. */
  private get decor(): number {
    return getPlayerSettings().reducedMotion ? 0 : this.clock;
  }

  private renderPlay(ctx: CanvasRenderingContext2D, buttons: Button[], view: View): void {
    const lining =
      this.isRunning && (this.phase === 'setup' || this.phase === 'meter');
    const c = this.controls;
    const theirs = this.phase === 'rival';
    const deck = theirs ? this.turn.deck : this.deck;
    ctx.save();
    this.shake.apply(ctx, 400, view.h / 2);
    pinCamera(ctx, this.zoom, view);
    drawScene(ctx, { venue: this.venue(), time: this.decor, mood: this.mood, deck, zoom: this.zoom, view, hop: pin => this.hops.height(pin) });
    drawParty(ctx, this.party, view);
    const rolling = theirs ? this.turn.step === 'rolling' : this.phase === 'rolling';
    if (rolling && deck.delivery) drawStreak(ctx, deck.trace, deck.delivery.ball);
    if (theirs && this.turn.step === 'ready') {
      drawHeldBall(ctx, RIVALS[this.rung].bowler.ball, this.turn.stance, 0, this.decor);
    }
    if (lining) {
      drawTrace(ctx, this.deck.trace);
      drawAim(ctx, c.stance, c.target, c.hook, this.decor, view.lens.zoom);
      const back = this.phase === 'meter' ? (c.meter ?? 0) * 9 : 0;
      drawHeldBall(ctx, this.save.ball, c.stance, back, this.decor);
    }
    drawBurst(ctx, this.burst);
    // Splinters and confetti only drift, so Reduce motion leaves them out.
    const calm = getPlayerSettings().reducedMotion;
    this.particles.forEach((p, life) => {
      if (calm || p.kind === 1) return;
      ctx.globalAlpha = Math.min(1, life * 2);
      if (p.kind === 2) {
        star(ctx, p.x, p.y, p.size, p.color, 4);
        return;
      }
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    });
    ctx.globalAlpha = 1;
    if (this.verdict) {
      const at = project(this.verdict.stance, 14, 12);
      drawVerdict(ctx, this.verdict.word, this.verdict.color, at.x, at.y, this.verdict.age, view.lens.zoom);
    }
    ctx.restore();

    this.renderBoard(ctx, view);
    if (lining) {
      const setup = {
        buttons,
        stance: c.stance,
        target: c.target,
        hook: c.hook,
        ball: this.save.ball,
        selected: c.selected,
        meter: c.meter,
        lastPower: this.lastPower,
        touch: this.touchUi,
        time: this.decor,
      };
      if (view.tall) drawTallSetup(ctx, setup, view.deck);
      else drawSetup(ctx, setup);
      this.renderCorners(ctx, view);
      if (this.isRunning) this.renderHints(ctx, view);
    }
    this.particles.forEach((p, life) => {
      if (calm || p.kind !== 1) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, life * 2);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    });
    if (this.phase === 'call' && this.call) {
      // Upright, the card sits under the pins, grown to read on a phone.
      if (view.tall) drawCall(ctx, this.call, view.deck - 40, 1.4);
      else drawCall(ctx, this.call);
      if (this.call.detail === 'TURKEY') drawTurkey(ctx, this.call.age, view.tall ? view.deck - 250 : 372);
    }
    if (theirs) {
      const turn = { rival: RIVALS[this.rung], frame: this.turn.frame, note: this.rivalNote, touch: this.touchUi };
      if (view.tall) drawTallRivalTurn(ctx, turn, view.deck, view.h);
      else drawRivalTurn(ctx, turn);
    }
    if (this.phase === 'result') {
      const card = {
        ...this.result,
        time: this.decor,
        focus: this.focus,
        buttons: this.isRunning ? buttons : [],
        rival: this.mode === 'league' ? RIVALS[this.rung] : null,
      };
      if (view.tall) tallMenus.drawTallResult(ctx, card, view.h);
      else menus.drawResult(ctx, card);
    }
    if (this.phase === 'trickResult') {
      const name = TRICKS[this.trick].name;
      if (view.tall) tallMenus.drawTallTrickResult(ctx, this.focus, buttons, name, this.stars, this.decor, view.h);
      else menus.drawTrickResult(ctx, this.focus, buttons, name, this.stars, this.decor);
    }
  }

  /** A touch screen gets touch wording from the first frame, before any tap. */
  private get touchUi(): boolean {
    return this.coarse || this.press.isTouch();
  }

  private renderBoard(ctx: CanvasRenderingContext2D, view: View): void {
    if (this.mode === 'trick') {
      const trick = {
        number: this.trick + 1,
        name: TRICKS[this.trick].name,
        hint: TRICKS[this.trick].hint,
        used: this.phase === 'setup' || this.phase === 'meter' ? this.attempt - 1 : this.attempt,
        attempts: ATTEMPTS,
        stars: this.save.trickStars[this.trick],
      };
      if (view.tall) drawTallTrickBoard(ctx, trick, view.board);
      else drawTrickBoard(ctx, trick);
      return;
    }
    const live = this.phase === 'setup' || this.phase === 'meter' || this.phase === 'rolling';
    const you: BoardRow = { name: 'YOU', rolls: this.match.rolls, frame: live ? Math.min(9, this.match.state.frame) : -1 };
    const rows = [you];
    if (this.mode === 'league') {
      rows.push({
        name: RIVALS[this.rung].short,
        rolls: this.match.rivalRolls,
        frame: this.phase === 'rival' ? this.turn.frame : -1,
      });
    }
    const pattern = this.deck.oil.pattern;
    const board = { rows, note: `${pattern.name} oil, ${pattern.feet} ft. ${pattern.tip}`, time: this.decor };
    if (view.tall) drawTallScoreboard(ctx, board, view.board);
    else drawScoreboard(ctx, board);
  }

  private renderCorners(ctx: CanvasRenderingContext2D, view: View): void {
    if (this.mode !== 'league') return;
    const rival = RIVALS[this.rung];
    if (view.tall) {
      // The board already names them; the face stands by the lane.
      plate(ctx, 662, view.board + 10, 126, 138, 'rgba(36,17,9,0.92)', '#e8a93c', 18);
      drawPortrait(ctx, rival.portrait, 725, view.board + 142, 128, 'calm');
      return;
    }
    // The taller touch controls take the left side, so the rival stands right.
    const [x, y] = this.touchUi ? [660, 108] : [8, 214];
    plate(ctx, x, y, 132, 170, 'rgba(36,17,9,0.92)', '#e8a93c', 14);
    drawPortrait(ctx, rival.portrait, x + 66, y + 130, 112, 'calm');
    text(ctx, rival.nickname, x + 66, y + 150, 16, '#fdf1d4', 'center', 122);
  }

  private renderHints(ctx: CanvasRenderingContext2D, view: View): void {
    const touch = this.touchUi;
    const say = (value: string) => {
      // On the wall, clear of the pins and of the rival's face in the league.
      if (view.tall) drawTallBanner(ctx, value, view.board + 44, this.mode === 'league' ? 650 : 788);
      else drawBanner(ctx, value);
    };
    if (this.advice && this.phase === 'setup') {
      say(this.advice);
      return;
    }
    if (this.save.games > 0 || this.mode === 'trick') return;
    let hint = '';
    if (this.throws === 0) hint = touch ? 'Press BOWL to swing, tap to throw' : 'Space to swing, Space again to throw';
    else if (this.throws === 1) hint = 'The red line is your last ball';
    else if (this.throws === 2) hint = touch ? 'Drag the lane to move your aim' : 'Arrows change stance, aim and hook';
    if (hint && this.phase === 'setup') say(hint);
  }

  protected onDestroy(): void {
    this.particles.clear();
    this.controls.rest();
  }

  /** For tests and tools: where the game is. */
  get view(): { screen: Screen; phase: Phase; mode: Mode; focus: string } {
    return { screen: this.screen, phase: this.phase, mode: this.mode, focus: this.focus };
  }
}
