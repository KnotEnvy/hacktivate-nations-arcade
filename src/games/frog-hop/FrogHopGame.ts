import { BaseGame } from '@/games/shared/BaseGame';
import { createRng } from '@/games/shared/fx/juice';
import { PressTracker } from '@/games/shared/input/PressTracker';
import type { GameManifest } from '@/lib/types';
import { SFX, type SfxName } from './audio/sfx';
import { PAD_X, ROW_Y, WIDTH } from './content/layout';
import type { PlatformKind } from './content/places';
import { Effects } from './render/effects';
import { drawBanner, drawCleared, drawDeck, drawFarewell, drawHint, drawHud } from './render/hud';
import { Scene } from './render/scene';
import { viewFor, type View } from './render/view';
import { Crossing } from './sim/crossing';
import type { DeathKind, Direction, PowerKind, SimEvent } from './sim/types';

const DIRECTION_KEYS: ReadonlyArray<readonly [Direction, readonly string[]]> = [
  ['up', ['ArrowUp', 'KeyW']],
  ['down', ['ArrowDown', 'KeyS']],
  ['left', ['ArrowLeft', 'KeyA']],
  ['right', ['ArrowRight', 'KeyD']],
];
const CONFIRM_KEYS = ['Space', 'Enter'];
const CODES = [...DIRECTION_KEYS.flatMap(([, keys]) => keys), ...CONFIRM_KEYS];

const DEATH_WORDS: Record<DeathKind, string> = {
  splat: 'Squashed!',
  splash: 'Splash!',
  eaten: 'Chomp!',
  time: 'Too slow!',
};

const POWER_WORDS: Record<PowerKind, string> = {
  coin: '+25',
  time: '+10 seconds',
  shield: 'Bubble shield',
  speed: 'Quick legs',
};

/** What each thing in the river sounds like underfoot, its pitch and its level. */
const LANDINGS: Record<PlatformKind, [SfxName, number, number]> = {
  log: ['wood', 1, 0.8],
  turtle: ['wood', 1.35, 0.8],
  lily: ['water', 1, 0.8],
  croc: ['wood', 0.7, 0.8],
  floe: ['wood', 1.8, 0.8],
};

export class FrogHopGame extends BaseGame {
  manifest: GameManifest = {
    id: 'frog-hop',
    title: 'Frog Hop',
    thumbnail: '/games/frog-hop/frog-hop-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 120,
    tier: 2,
    description: 'Guide your frog across busy roads and treacherous rivers!',
  };

  private sim!: Crossing;
  private readonly scene = new Scene();
  private readonly fx = new Effects();
  private readonly press = new PressTracker();
  private jitter: () => number = Math.random;
  private clock = 0;
  private bannerAge = 0;
  private gestureSpent = false;
  private touchDevice = false;
  private ambientIn = 3;

  constructor(private readonly options: { seed?: number } = {}) {
    super();
  }

  protected onInit(): void {
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.touchDevice =
      typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches === true;
    this.newRun();
    // A key still held from the shell's Start button is not a hop.
    this.press.update(this.services.input, CODES, 0);
  }

  protected onRestart(): void {
    this.newRun();
  }

  /** Nothing asked for before a pause happens after it. */
  protected onPause(): void {
    // The shell lets every key and button go, which is not the player doing so.
    this.press.reset();
    this.sim.dropQueuedHop();
  }

  private newRun(): void {
    const seed = this.options.seed ?? Math.floor(Math.random() * 1e9);
    this.sim = new Crossing(createRng(seed));
    this.jitter = createRng(seed + 1);
    this.fx.reset();
    this.press.reset();
    this.clock = 0;
    this.bannerAge = 0;
    this.ambientIn = 3;
    this.publish();
  }

  /** The numbers the shell reports; kept current so leaving early counts. */
  private publish(): void {
    this.score = this.sim.score;
    this.pickups = this.sim.stats.coinsCollected;
    this.extendedGameData = { ...this.sim.stats };
  }

  private readHop(): Direction | null {
    const press = this.press;
    for (const [direction, keys] of DIRECTION_KEYS) {
      if (press.anyJustPressed(keys)) return direction;
    }
    if (press.pointerJustPressed()) this.gestureSpent = false;
    if (press.pointerDown() && !this.gestureSpent) {
      const swipe = press.swipe(26);
      if (swipe) {
        this.gestureSpent = true;
        return swipe;
      }
    }
    if (!press.pointerJustReleased() || this.gestureSpent) return null;
    // A tap hops forward; a mouse click hops toward where it landed.
    if (press.isTouch()) return 'up';
    const at = press.pointerPosition();
    const frog = this.sim.position();
    const dx = at.x - frog.x;
    const dy = this.view.fieldY(at.y) - frog.y;
    if (Math.abs(dy) < 30 && Math.abs(dx) > 20) return dx > 0 ? 'right' : 'left';
    return dy > 30 ? 'down' : 'up';
  }

  /** Where things are drawn on the canvas as it is shaped just now. */
  private get view(): View {
    return viewFor(this.canvas.height);
  }

  protected onUpdate(dt: number): void {
    const step = Math.min(dt, 1 / 30);
    this.clock += step;
    this.bannerAge += step;
    this.press.update(this.services.input, CODES, step);
    const hop = this.readHop();
    if (this.sim.phase === 'cleared' && (hop || this.press.anyJustPressed(CONFIRM_KEYS))) {
      this.sim.skipCleared();
    }
    const events = this.sim.step(this.fx.hitStop.filter(step), hop);
    this.fx.update(step);
    this.publish();
    for (const event of events) this.react(event);
    this.ambience(step);
    if (this.sim.phase === 'over') this.endGame();
  }

  private sound(name: SfxName, rate = 1, volume = 1, x = WIDTH / 2): void {
    this.services.audio.playSfx?.(SFX[name], {
      rate: rate * (0.95 + this.jitter() * 0.1),
      volume,
      pan: (x / WIDTH) * 1.2 - 0.6,
    });
  }

  private ambience(dt: number): void {
    if ((this.ambientIn -= dt) > 0) return;
    this.ambientIn = 3 + this.jitter() * 6;
    this.sound('croak', 0.7 + this.jitter() * 0.7, 0.22, this.jitter() * WIDTH);
  }

  private react(event: SimEvent): void {
    const fx = this.fx;
    switch (event.type) {
      case 'hop':
        this.sound('hop', event.fast ? 1.25 : 1, 0.75, this.sim.frog.x);
        break;
      case 'land':
        if (event.on === 'ground') {
          this.sound('ground', 1, 0.7, event.x);
          fx.dust(event.x, event.y, this.sim.place.id === 'frost' ? '#ffffff' : '#e8d8b0');
        } else {
          const [thump, rate, volume] = LANDINGS[event.on];
          this.sound(thump, rate, volume, event.x);
          const raft = this.sim.support(event.x, this.sim.frog.row);
          if (raft) fx.dip(raft.id);
          fx.ripple(event.x, event.y + 8, 2);
        }
        break;
      case 'bonk':
        this.sound('bonk', 1, 0.8, event.x);
        break;
      case 'death':
        if (event.kind === 'splash') {
          this.sound('splash', 1, 1, event.x);
          fx.splash(event.x, event.y);
          fx.shake.add(0.35);
        } else {
          this.sound(event.kind === 'splat' ? 'splat' : event.kind === 'eaten' ? 'chomp' : 'bonk', 1, 1, event.x);
          fx.burst(event.x, event.y, ['#8fe043', '#e8f7a4', '#3f8f23'], 18);
          fx.shake.add(0.7);
          fx.hitStop.trigger(0.09);
        }
        fx.say(event.x, event.y - 30, DEATH_WORDS[event.kind], '#ffb3a8', 28);
        break;
      case 'shieldBreak':
        this.sound('shieldBreak', 1, 1, event.x);
        fx.burst(event.x, event.y, ['#d5ecff', '#8fc8ff'], 16);
        fx.say(event.x, event.y - 30, 'Shield saved you', '#cfe8ff', 22);
        break;
      case 'respawn':
        // A press begun for the last frog does not move this one.
        this.gestureSpent = true;
        this.sound('croak', 1.2, 0.7);
        break;
      case 'pad': {
        const cove = PAD_X.findIndex(x => x === event.x);
        if (cove >= 0) fx.cheer(cove);
        fx.bloom(event.x, event.y + 5);
        this.sound('home', 1 + Math.min(4, event.streak - 1) * 0.08, 1, event.x);
        if (event.fly) this.sound('tongue', 1, 1, event.x);
        fx.burst(event.x, event.y, ['#ffd35c', '#fff6c8', '#8fe043'], 20);
        fx.ripple(event.x, event.y + 14, 2);
        const bonus = event.streak > 1 ? `  x${(1 + Math.min(4, event.streak - 1) * 0.25).toFixed(2)}` : '';
        fx.say(event.x, event.y + 44, `${event.fly ? 'Fly! ' : ''}+${event.points}${bonus}`, '#fff3a0', 24);
        fx.flashScreen('#fff6c8', 0.18);
        break;
      }
      case 'froglet':
        this.sound('home', 1.35, 1, event.x);
        fx.burst(event.x, event.y, ['#ff7aa8', '#ffd3e6', '#ffffff'], 24);
        fx.say(event.x, event.y - 36, `Rescued! +${event.points}`, '#ffc4dd', 24);
        break;
      case 'close':
        this.sound('close', 1 + Math.min(4, event.chain) * 0.09, 0.9, event.x);
        // Each one in a row rings a step higher.
        this.sound('ping', 1 + Math.min(4, event.chain - 1) * 0.19, 0.8, event.x);
        fx.whoosh(event.x, event.y, this.passing(event.x, event.y));
        fx.shake.add(0.14);
        fx.say(event.x, event.y - 30, event.chain > 1 ? `Close x${event.chain}! +${event.points}` : `Close! +${event.points}`, '#ffffff', 20);
        break;
      case 'power':
        this.sound(event.kind === 'coin' ? 'coin' : 'power', 1, 0.9, event.x);
        fx.burst(event.x, event.y, event.kind === 'coin' ? ['#f0b429', '#ffe089'] : ['#d5f5c8', '#cfe8ff'], 14, 90);
        fx.say(event.x, event.y - 30, POWER_WORDS[event.kind], event.kind === 'coin' ? '#ffd35c' : '#e4ffd8', 22);
        break;
      case 'warn':
        if (event.what === 'express') this.sound('horn');
        else if (event.what === 'surge') {
          this.sound('alert', 0.8, 0.9);
          fx.say(WIDTH / 2, ROW_Y[3], 'The current is surging!', '#e6fbff', 26);
        } else if (event.what === 'heron') this.sound('heron', 1, 0.9);
        else this.sound('bubbles', 0.7, 0.9);
        break;
      case 'express':
        this.sound('rush', 1.2, 1);
        break;
      case 'heronStrike':
        this.sound('strike', 1, 1, event.x);
        fx.shake.add(0.35);
        if (!event.hit) {
          fx.dust(event.x, event.y);
          fx.say(event.x, event.y - 40, 'Missed you!', '#e6e9ff', 22);
        }
        break;
      case 'jaws':
        this.sound('chomp', 1.1, 0.3, event.x);
        break;
      case 'dive':
        if (event.x > 0 && event.x < WIDTH) this.sound('bubbles', 1, 0.45, event.x);
        break;
      case 'lowTime':
        this.sound('tick', event.left <= 3 ? 1.3 : 1, 0.8);
        break;
      case 'cleared':
        this.sound('fanfare');
        fx.confetti();
        fx.flashScreen('#fff6c8', 0.3);
        break;
      case 'round':
        this.gestureSpent = true;
        this.bannerAge = 0;
        break;
      case 'over':
        this.sound('over');
        break;
    }
  }

  /** Which way the nearest vehicle of that row is travelling. */
  private passing(x: number, y: number): number {
    let best = Infinity;
    let dir = 1;
    for (const v of this.sim.vehicles) {
      if (ROW_Y[v.row] !== y) continue;
      const gap = Math.abs(v.x + v.w / 2 - x);
      if (gap < best) {
        best = gap;
        dir = Math.sign(v.speed) || 1;
      }
    }
    return dir;
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const sim = this.sim;
    const view = this.view;
    this.scene.draw(ctx, sim, this.fx, this.clock, view);
    drawHud(ctx, sim, view);
    drawDeck(ctx, sim, view);
    if (sim.phase === 'cleared') {
      drawCleared(ctx, sim, this.touchDevice, view);
      this.fx.drawParticles(ctx, view);
    } else {
      drawBanner(ctx, sim, this.bannerAge, view);
      if (!sim.begun && this.bannerAge > 2.4) {
        drawHint(ctx, this.touchDevice, this.bannerAge, view);
      }
    }
    this.fx.drawFlash(ctx, view);
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    const view = this.view;
    this.scene.draw(ctx, this.sim, this.fx, this.clock, view);
    drawHud(ctx, this.sim, view);
    const title = this.sim.lives <= 0 ? 'Out of frogs' : 'See you at the pond';
    drawFarewell(ctx, this.sim, title, view);
  }
}
