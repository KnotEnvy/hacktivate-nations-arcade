/**
 * Ice Hockey: the shell-facing game. It owns the save, the sound and the
 * controls, and hands each frame to whichever screen is up.
 */
import { BaseGame } from '@/games/shared/BaseGame';
import { createRng } from '@/games/shared/fx/juice';
import type { GameManifest, RunPhase } from '@/lib/types';
import { Soundscape } from './audio/soundscape';
import { uprightZoom, zoomFor } from './render/view';
import { profileStore, type Profile } from './season/save';
import { noMetrics, type App, type Metrics, type Screen } from './ui/app';
import { Controls } from './ui/input';
import { Backdrop } from './ui/screens/backdrop';
import { HubScreen } from './ui/screens/hub';
import { PlayScreen } from './ui/screens/play';
import { ResultScreen } from './ui/screens/result';
import { ShootoutScreen } from './ui/screens/shootout';
import { TitleScreen } from './ui/screens/title';

export interface IceHockeyOptions {
  seed?: number;
}

/** Below this CSS width the whole rink is too small to read. */
const SMALL_PICTURE = 560;

export class IceHockeyGame extends BaseGame {
  manifest: GameManifest = {
    id: 'ice-hockey',
    title: 'Ice Hockey',
    thumbnail: '/games/ice-hockey/ice-hockey-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 200,
    tier: 3,
    description: 'Fast breaks on thin ice',
  };

  private readonly controls = new Controls();
  private screen!: Screen;
  private profile!: Profile;
  private app!: App;
  private metrics: Metrics = noMetrics();
  private rng: () => number = Math.random;
  private touch = false;
  private small = false;

  constructor(private readonly options: IceHockeyOptions = {}) {
    super();
  }

  protected onInit(): void {
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.endGameOutcome = 'completed';
    this.profile = profileStore.load();
    this.rng = createRng(this.options.seed ?? Date.now() % 2147483647);
    this.touch =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)')?.matches === true;
    this.app = this.makeApp();
    this.measure();
    this.controls.prime();
    this.go(new TitleScreen(this.app));
  }

  private makeApp(): App {
    // Getters, so screens always see the current objects.
    const live = {
      profile: () => this.profile,
      metrics: () => this.metrics,
      touch: () => this.touch,
      small: () => this.small,
      height: () => this.canvas.height,
      framing: () => {
        const { camera } = this.profile.settings;
        const height = this.canvas.height;
        return height > 600
          ? { zoom: uprightZoom(camera, height), height }
          : { zoom: zoomFor(camera, this.small), height };
      },
      over: () => !this.isRunning,
    };
    const seed = () => Math.floor(this.rng() * 1e9);
    return {
      sound: new Soundscape(this.services.audio, createRng(seed())),
      backdrop: new Backdrop(seed),
      time: 0,
      get profile() {
        return live.profile();
      },
      get metrics() {
        return live.metrics();
      },
      get touch() {
        return live.touch();
      },
      get small() {
        return live.small();
      },
      get height() {
        return live.height();
      },
      get tall() {
        return live.height() > 600;
      },
      get framing() {
        return live.framing();
      },
      save: () => {
        profileStore.store(this.profile);
      },
      go: screen => this.go(screen),
      award: points => {
        if (!this.isRunning || !(points > 0)) return;
        this.score += Math.round(points);
      },
      finishRun: () => this.finishRun(),
      get over() {
        return live.over();
      },
      seed,
    };
  }

  private go(screen: Screen): void {
    this.screen?.dispose?.();
    this.screen = screen;
    this.controls.prime();
  }

  private measure(): void {
    const width = this.canvas.clientWidth ?? 0;
    this.small = width > 0 && width < SMALL_PICTURE;
  }

  /** Whether the match or shoot-out on screen is won, once it is decided. */
  private won(): boolean | null {
    const screen = this.screen;
    return screen instanceof PlayScreen ||
      screen instanceof ShootoutScreen ||
      screen instanceof ResultScreen
      ? screen.won
      : null;
  }

  protected runPhase(): RunPhase {
    if (this.won() !== null) return 'decided';
    return this.screen instanceof PlayScreen ||
      this.screen instanceof ShootoutScreen
      ? 'play'
      : 'menu';
  }

  protected onUpdate(dt: number): void {
    this.app.time += dt;
    this.measure();
    const intent = this.controls.read(this.services.input, dt);
    if (intent.tap && this.services.input.getTouches().length) {
      this.touch = true;
    }
    this.screen.update(dt, intent);
    this.extendedGameData = { ...this.metrics };
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.screen.render(ctx);
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.screen.render(ctx);
  }

  protected onPause(): void {
    this.screen.suspend?.();
  }

  protected onResume(): void {
    this.controls.prime();
  }

  finishRun(): void {
    if (!this.isRunning) return;
    const won = this.won();
    if (won !== null) this.endingWords ??= won ? 'won' : 'lost';
    // A match left part-way is kept before the run is closed.
    this.screen.suspend?.();
    this.extendedGameData = { ...this.metrics };
    super.finishRun();
  }

  protected onRestart(): void {
    this.metrics = noMetrics();
    this.extendedGameData = null;
    this.controls.prime();
    const season = this.profile.season;
    this.go(
      season && season.stage !== 'done'
        ? new HubScreen(this.app)
        : new TitleScreen(this.app)
    );
  }

  protected onDestroy(): void {
    this.screen.suspend?.();
    this.screen.dispose?.();
  }
}
