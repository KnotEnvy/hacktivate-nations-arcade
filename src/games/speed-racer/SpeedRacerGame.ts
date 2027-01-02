import { BaseGame } from '@/games/shared/BaseGame';
import { createRng } from '@/games/shared/fx/juice';
import { PressTracker } from '@/games/shared/input/PressTracker';
import type { GameManifest } from '@/lib/types';
import { LOOPS, SFX, type SfxName } from './audio/sfx';
import { STAGES, type RivalId } from './content/stages';
import { WIDTH } from './render/canvas';
import { Effects } from './render/effects';
import { banner, drawHud, hint, recap } from './render/hud';
import { Scene } from './render/scene';
import { dashTop, drawTallHud, tallBanner, tallHint, tallRecap, wreckCall } from './render/tallHud';
import { lineOf, viewFor, type View } from './render/view';
import { Coach, type Lesson } from './sim/coach';
import { driftTier } from './sim/player';
import { Race } from './sim/race';
import { RIVALS, WEAPON_NAMES } from './sim/tuning';
import type { DriveInput, RaceEvent } from './sim/types';

const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  throttle: ['ArrowUp', 'KeyW'],
  brake: ['ArrowDown', 'KeyS'],
  drift: ['KeyC', 'ShiftLeft', 'ShiftRight'],
  fire: ['Space'],
  boost: ['KeyX'],
  weapon: ['KeyQ', 'KeyE', 'KeyZ'],
} as const;
const CODES: string[] = Object.values(KEYS).flat();

interface Banner {
  title: string;
  line: string;
  colour: string;
  face?: RivalId;
  age: number;
  life: number;
}

const IDLE: DriveInput = { steer: 0, throttle: false, brake: false, drift: false, fire: false, boost: false, weapon: false };

export class SpeedRacerGame extends BaseGame {
  manifest: GameManifest = {
    id: 'speed-racer',
    title: 'Coastline Turbo',
    thumbnail: '/games/speed-racer/speed-racer-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 130,
    tier: 2,
    description: 'Race a sunset coast road. Drift, boost, fight off rivals and dock for firepower.',
  };

  private race!: Race;
  private readonly scene = new Scene();
  private readonly fx = new Effects();
  private readonly press = new PressTracker();
  private readonly coach = new Coach();
  private drivingInput: DriveInput = IDLE;
  private readonly stale = new Set<string>();
  private banners: Banner[] = [];
  private lesson: { lesson: Lesson; alpha: number } | null = null;
  private clock = 0;
  private rotorIn = 0;
  private gunSounds = 0;
  private tierHeard = 0;
  private hurtAt = -Infinity;
  private touchDevice = false;
  private jitter: () => number = Math.random;

  constructor(private readonly options: { seed?: number } = {}) {
    super();
  }

  protected onInit(): void {
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.touchDevice = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches === true;
    this.newRun();
    // A key still held from the shell's Start button does nothing until released.
    this.press.update(this.services.input, CODES, 0);
    for (const code of CODES) if (this.press.isDown(code)) this.stale.add(code);
  }

  protected onRestart(): void {
    this.newRun();
  }

  /** The picture follows the canvas, which is taller on an upright phone. */
  private shape(): View {
    const view = viewFor(this.canvas?.height ?? 600);
    if (view !== this.scene.view) {
      this.scene.setView(view);
      this.fx.grow = view.tall ? 1.4 : 1;
    }
    return view;
  }

  /** The phone was turned: the race carries on, on the new picture. */
  protected onResize(): void {
    this.fx.clearScreen();
    this.shape();
  }

  private newRun(): void {
    const seed = this.options.seed ?? Math.floor(Math.random() * 1e9);
    this.race = new Race(createRng(seed));
    this.jitter = createRng(seed + 1);
    this.fx.reset();
    this.scene.reset();
    this.coach.reset();
    this.press.reset();
    this.stale.clear();
    this.drivingInput = IDLE;
    this.lesson = null;
    this.clock = this.rotorIn = 0;
    this.tierHeard = 0;
    this.hurtAt = -Infinity;
    this.banners = [];
    this.announce(this.manifest.title.toUpperCase(), `Section 1  ${STAGES[0].name}`, '#ffd35c', 2.4);
    this.services.audio.playMusic?.(STAGES[0].music, 1);
    this.publish();
  }

  /** The numbers the shell reports; kept current so leaving early counts. */
  private publish(): void {
    this.score = this.race.score;
    this.pickups = this.race.pickups;
    const stats = this.race.stats;
    this.extendedGameData = { ...stats, distance: Math.floor(stats.distance), pacifist_distance: Math.floor(stats.pacifist_distance) };
  }

  private held(codes: readonly string[]): boolean {
    return codes.some(code => this.press.isDown(code) && !this.stale.has(code));
  }

  private readInput(): DriveInput {
    for (const code of this.stale) if (!this.press.isDown(code)) this.stale.delete(code);
    return {
      steer: ((this.held(KEYS.right) ? 1 : 0) - (this.held(KEYS.left) ? 1 : 0)) as DriveInput['steer'],
      throttle: this.held(KEYS.throttle),
      brake: this.held(KEYS.brake),
      drift: this.held(KEYS.drift),
      fire: this.held(KEYS.fire),
      boost: this.held(KEYS.boost),
      weapon: this.press.anyJustPressed(KEYS.weapon),
    };
  }

  protected onUpdate(dt: number): void {
    const step = Math.min(dt, 1 / 30);
    this.shape();
    this.clock += step;
    this.press.update(this.services.input, CODES, step);
    this.drivingInput = this.readInput();
    const simulated = this.fx.hitStop.filter(step);
    const events = simulated > 0 ? this.race.step(simulated, this.drivingInput) : [];
    this.scene.update(step, this.race, this.drivingInput, this.fx);
    this.fx.update(step);
    for (const event of events) this.react(event);
    this.publish();
    this.lesson = this.coach.update(step, this.race);
    if (this.banners.length) {
      const first = this.banners[0];
      first.age += step;
      if (first.age >= first.life) this.banners.shift();
    }
    this.loops(step);
    if (this.race.phase === 'over') {
      this.services.audio.stopMusic?.(1.5);
      this.endGame();
    }
  }

  private announce(title: string, line: string, colour: string, life = 2.2, face?: RivalId, urgent = false): void {
    const next = { title, line, colour, face, age: 0, life };
    if (urgent) this.banners = [next];
    else {
      this.banners.push(next);
      if (this.banners.length > 3) this.banners.splice(1, 1);
    }
  }

  private sound(name: SfxName, rate = 1, volume = 1, x = 0): void {
    this.services.audio.playSfx?.(SFX[name], {
      rate: rate * (0.95 + this.jitter() * 0.1),
      volume,
      pan: Math.max(-0.7, Math.min(0.7, x * 0.6)),
    });
  }

  /** Engine, tyres and rotors, following what the car is doing. */
  private loops(dt: number): void {
    const p = this.race.player;
    if (this.race.phase === 'over') return;
    // The engine labours in a slide and opens up under nitro.
    const load = p.boosting ? 1.06 : p.drifting ? 0.95 : 1;
    this.services.audio.playLoop?.(LOOPS.engine, {
      rate: (0.45 + p.speed / 500) * load,
      volume: (p.boosting ? 0.2 : 0.105 + p.speed / 8000) * Math.min(1, p.speed / 150),
    });
    if (p.drifting || p.spin > 0) {
      this.services.audio.playLoop?.(LOOPS.skid, {
        // The note bends with the slide and never sits still.
        rate: 0.92 + Math.min(2.4, p.charge) * 0.08 + Math.sin(this.clock * 9) * 0.03 + Math.sin(this.clock * 3.7) * 0.05,
        volume: 0.33,
        pan: p.x * 0.4,
      });
    }
    // Each turbo charge stored rings once, a step higher than the last.
    const tier = p.drifting ? driftTier(p.charge) : 0;
    if (tier > this.tierHeard) {
      this.sound('tier', 0.8 + tier * 0.2, 0.9, p.x);
      this.scene.tierUp();
    }
    this.tierHeard = tier;
    if (this.race.chopper && (this.rotorIn -= dt) <= 0) {
      this.rotorIn = 0.72;
      this.sound('chopper', 1, 0.85, this.race.chopper.x);
    }
  }

  private react(event: RaceEvent): void {
    const fx = this.fx;
    const race = this.race;
    const view = this.scene.view;
    const line = (y: number) => lineOf(view, y);
    const player = () => this.scene.locate(race.player.z, race.player.x);
    switch (event.type) {
      case 'go':
        this.sound('go');
        if (event.life > 1) this.announce(`CAR ${event.life}`, 'Back on the road', '#9df3ff', 1.6, undefined, true);
        break;
      case 'gun':
        // Every other round is heard, so rapid fire stays a rhythm and not a buzz.
        if (++this.gunSounds % 2) this.sound('gun', 1, 0.5, race.player.x);
        break;
      case 'hit': {
        const at = this.scene.locate(event.z, event.x);
        fx.sparks(at.x, at.y, 5);
        this.sound('hit', 1, 0.55, event.x);
        break;
      }
      case 'explode': {
        const at = this.scene.locate(event.z, event.x);
        fx.explode(at.x, at.y, Math.min(1.6, Math.max(0.45, at.scale / 34)) * (event.big ? 1.5 : 1));
        fx.shake.add(event.big ? 0.65 : 0.3);
        fx.hitStop.trigger(event.big ? 0.11 : 0.045);
        this.sound('explosion', event.big ? 0.75 : 1.1, event.big ? 1 : 0.75, event.x);
        break;
      }
      case 'score': {
        const at = this.scene.locate(event.z, event.x, 2.6);
        fx.say(at.x, Math.max(line(200), at.y), `+${event.points}${event.combo > 1 ? `  x${event.combo}` : ''}`, '#ffd35c', 26);
        this.sound('combo', 0.85 + event.combo * 0.12, 0.8, event.x);
        break;
      }
      case 'bump': {
        const at = this.scene.locate(race.player.z + 1, event.x, 0.6);
        fx.sparks(at.x, at.y, event.heavy ? 18 : 10);
        fx.shake.add(event.heavy ? 0.45 : 0.24);
        this.sound('bump', event.heavy ? 0.8 : 1.15, event.heavy ? 1 : 0.7, event.x);
        break;
      }
      case 'damage': {
        const at = player();
        fx.sparks(at.x, at.y - 40, 22, '#ffb3a0');
        // Warm sparks off both flanks, where the rim lights.
        for (const side of [-1, 1]) fx.sparks(at.x + side * 60 * view.zoom, at.y - 30 * view.zoom, 9, '#ffb13c');
        this.scene.hit();
        fx.shards(at.x, at.y - 40 * view.zoom, view.zoom);
        this.hurtAt = this.clock;
        fx.shake.add(0.8);
        fx.wound();
        fx.hitStop.trigger(0.1);
        this.sound('crunch', 1, 1, race.player.x);
        break;
      }
      case 'civilianLost':
        this.sound('civilian');
        if (event.left > 0) {
          this.announce('CIVILIAN LOST', event.left === 1 ? 'One more ends this run' : `${event.left} more end this run`, '#ff8a9a', 2, undefined, true);
        }
        break;
      case 'dock':
        this.sound('dock');
        fx.flashScreen('#8fffc0', 0.2);
        this.announce(WEAPON_NAMES[event.weapon], this.touchDevice ? 'Tap Weapon to use' : 'Press Q to use', '#8fffc0', 1.8, undefined, true);
        break;
      case 'weapon':
        this.sound(event.weapon, 1, 0.9, race.player.x);
        fx.shake.add(0.16);
        break;
      case 'boost':
        this.sound('boost');
        this.scene.boost();
        fx.shake.add(0.3);
        fx.flashScreen('#ffd0f0', 0.14);
        break;
      case 'turbo':
        this.sound('turbo', 0.85 + event.tier * 0.12);
        fx.say(WIDTH / 2, line(420), `TURBO ${'I'.repeat(event.tier)}`, ['#5ff0ff', '#ffd35c', '#ff6fa8'][event.tier - 1], 24);
        break;
      case 'nearMiss': {
        const at = player();
        fx.say(at.x, line(388), `NEAR MISS  +${event.points}`, '#9df3ff', 22);
        this.sound('near', 1, 0.8, race.player.x);
        break;
      }
      case 'incoming':
        if (event.what === 'ram') this.sound('warn', 1, 0.8);
        else if (event.what === 'shot') this.sound('shot', 1, 0.7);
        else if (event.what === 'bomb') this.sound('bombFall', 1, 0.8);
        else if (event.what === 'mine') this.sound('shot', 0.55, 0.45);
        else {
          this.sound('warn', 1.5, 0.45);
          if (race.stats.van_pickups > 0 && !this.banners.length) fx.say(WIDTH / 2, line(206), 'Supply truck ahead', '#8fffc0', 22);
        }
        break;
      case 'chopper':
        this.sound('chopper');
        this.announce('BOMB CHOPPER', 'Stay out of the rings', '#ff8a9a', 2.4);
        break;
      case 'bombBlast': {
        const at = this.scene.locate(race.player.z + event.dz + 0.4, event.x, 0.2);
        fx.explode(at.x, at.y, 1.1);
        fx.shake.add(0.45);
        this.sound('explosion', 0.9, 0.9, event.x);
        break;
      }
      case 'rival':
        this.sound('horn', event.rival === 'nox' ? 0.7 : event.rival === 'brutus' ? 0.85 : 1.25);
        this.announce(RIVALS[event.rival].name, RIVALS[event.rival].taunt, RIVALS[event.rival].colour, 2.8, event.rival, true);
        break;
      case 'rivalDown':
        this.sound('rivalDown');
        fx.flashScreen('#fff6c8', 0.4);
        this.announce(`${RIVALS[event.rival].name} IS OUT`, `+${event.points}`, '#ffd35c', 2.4, event.rival, true);
        break;
      case 'rivalFled':
        this.announce(`${RIVALS[event.rival].name} GOT AWAY`, 'Next time', RIVALS[event.rival].colour, 2, event.rival);
        break;
      case 'stageClear': {
        const next = STAGES[event.next];
        this.sound('section');
        fx.flashScreen('#ffe0f0', 0.22);
        this.announce('SECTION CLEAR', `+${event.bonus}${event.perfect ? '  no civilians lost' : ''}`, '#8fffc0', 1.8, undefined, true);
        this.announce(next.name, next.line, '#ffd35c', 2.4);
        this.services.audio.playMusic?.(next.music, 2);
        break;
      }
      case 'lap':
        this.announce(`LAP ${event.lap}`, 'The road gets meaner', '#ff6fa8', 2);
        break;
      case 'extraLife':
        this.sound('life');
        fx.say(WIDTH / 2, line(176), 'SPARE CAR EARNED', '#ffd35c', 26);
        break;
      case 'wreck': {
        const at = player();
        fx.explode(at.x, at.y - 40, 1.6);
        fx.shake.add(1);
        fx.hitStop.trigger(0.15);
        this.sound('explosion', 0.65);
        this.sound('crunch', 0.7);
        break;
      }
      case 'over':
        this.sound('over');
        break;
    }
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const view = this.shape();
    const race = this.race;
    this.scene.draw(ctx, race, this.fx, this.drivingInput, this.clock);
    this.fx.drawOverlay(ctx, view.h);
    const broken = this.clock - this.hurtAt;
    if (view.tall) drawTallHud(ctx, race, this.clock, view.h, broken);
    else drawHud(ctx, race, this.clock, broken);
    const wrecked = race.phase === 'wreck';
    const next = this.banners[0];
    if (next) {
      if (view.tall) tallBanner(ctx, next.title, next.line, next.colour, next.age, next.life, dashTop(race), next.face);
      else banner(ctx, next.title, next.line, next.colour, next.age, next.life, next.face);
    } else if (this.lesson && !wrecked) {
      const { lesson, alpha } = this.lesson;
      const keys = lesson.keys[this.touchDevice ? 1 : 0];
      if (view.tall) tallHint(ctx, lesson.text, keys, alpha, dashTop(race));
      else hint(ctx, lesson.text, keys, alpha);
    }
    this.fx.drawPopups(ctx);
    if (wrecked) wreckCall(ctx, race.phaseT, race.lives - 1, view.tall ? view.horizon + 60 : 210, view.tall);
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    const view = this.shape();
    this.scene.draw(ctx, this.race, this.fx, IDLE, this.clock);
    if (view.tall) tallRecap(ctx, this.race, view.h);
    else recap(ctx, this.race);
  }
}
