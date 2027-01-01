// Lantern Row, the arcade's shooting gallery. One arcade run is a night at the
// fair: pick drills from the midway, and whatever you better is banked.

import { BaseGame } from '@/games/shared/BaseGame';
import { GameSave } from '@/games/shared/save/GameSave';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, RunPhase } from '@/lib/types';
import { Band, FAIR } from './audio/band';
import { GalleryAudio } from './audio/sfx';
import { dailyPlan, dateKey } from './content/gauntlet';
import { buildLoadout } from './content/rifles';
import { difficultyById } from './content/rules';
import {
  DailyShow,
  DrillShow,
  EndlessShow,
  type Show,
  type ShowOptions,
} from './core/show';
import type { InputKind } from './core/types';
import { definition } from './definition';
import { Effects } from './render/effects';
import type { Ctx } from './render/kit';
import { drawClosing } from './render/moments';
import { award, bossesBeaten, goldCount, medalCount } from './state/progress';
import { parseSave, type SaveData } from './state/save';
import { BenchScreen } from './ui/benchScreen';
import { BoothScreen } from './ui/boothScreen';
import { Controls, MOVE_KEYS, type Frame } from './ui/controls';
import type { Host, Screen, ShowRequest } from './ui/host';
import { IntroScreen } from './ui/introScreen';
import { MapScreen } from './ui/mapScreen';
import { OptionsScreen } from './ui/optionsScreen';
import { PlayScreen } from './ui/playScreen';
import { ResultsScreen } from './ui/resultsScreen';
import { TitleScreen } from './ui/titleScreen';

export class TargetShooterGame extends BaseGame implements Host {
  manifest: GameManifest = {
    id: 'target-shooter',
    title: 'Target Shooter',
    thumbnail: '/games/target-shooter/target-shooter-thumb.jpg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 160,
    tier: 3,
    description:
      'A dusk carnival gallery: five booths, five boss contraptions and a rifle that rewards a steady hand.',
  };

  private readonly store = new GameSave<SaveData>(definition.id, parseSave);
  save: SaveData = parseSave(null);
  audio!: GalleryAudio;
  private band!: Band;
  readonly effects = new Effects();
  screen!: Screen;
  time = 0;
  kind: InputKind = 'mouse';
  still = false;
  contrast = false;
  private controls: Controls | null = null;
  private lastTouch = -10;
  /** Which screen is up, for scripted checks. */
  get gameState(): string {
    return this.screen?.name ?? 'title';
  }

  protected onInit(): void {
    this.renderBaseHud = false;
    this.audio = new GalleryAudio(() => this.services?.audio);
    this.band = new Band(() => this.services?.audio, definition.id);
    this.save = this.store.load();
    this.controls = new Controls(this.canvas, () => this.services?.input);
    this.reset();
  }

  private reset(): void {
    this.time = 0;
    this.lastTouch = -10;
    this.kind =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)')?.matches
        ? 'touch'
        : 'mouse';
    this.effects.clear();
    this.controls?.reset();
    this.extendedGameData = this.metrics();
    this.screen = new TitleScreen(this);
  }

  protected onRestart(): void {
    this.band.stop();
    this.save = this.store.load();
    this.reset();
  }

  protected runPhase(): RunPhase {
    return this.screen instanceof PlayScreen ? 'play' : 'menu';
  }

  protected onUpdate(dt: number): void {
    const settings = getPlayerSettings();
    this.still = settings.reducedMotion;
    this.contrast = settings.highContrast;
    this.time += dt;
    const frame = this.controls!.poll(dt);
    this.follow(frame);
    this.screen.update(dt, frame);
    this.band.update(this.screen.tune?.() ?? FAIR);
  }

  /** Whatever the player touched last is what the game speaks to. */
  private follow(frame: Frame): void {
    if (frame.fingers.length) {
      this.kind = 'touch';
      this.lastTouch = this.time;
    } else if (
      Object.values(MOVE_KEYS).some(keys =>
        keys.some(k => frame.pressed.has(k))
      )
    ) {
      this.kind = 'keys';
    } else if (
      // Browsers echo a tap as mouse events a moment later.
      this.time - this.lastTouch > 1 &&
      (frame.mouseMoved || frame.leftPressed || frame.rightPressed)
    ) {
      this.kind = 'mouse';
    }
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.screen.render(ctx as Ctx);
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.screen.render(ctx as Ctx);
    drawClosing(
      ctx as Ctx,
      this.canvas.height,
      {
        banked: this.score,
        fresh: this.pickups,
        medals: medalCount(this.save),
        golds: goldCount(this.save),
      },
      this.time
    );
  }

  protected onPause(): void {
    this.controls?.reset();
    this.band.stop();
  }

  protected onResume(): void {
    this.controls?.reset();
  }

  protected onDestroy(): void {
    this.band?.destroy();
    this.controls?.destroy();
    this.controls = null;
    this.effects.clear();
  }

  // ----------------------------------------------------------------- host --

  get banked(): number {
    return this.score;
  }

  get height(): number {
    return this.canvas.height;
  }

  today(): string {
    return dateKey(new Date());
  }

  audioNow(): number | undefined {
    return this.services?.audio?.getAudioTime?.();
  }

  persist(): void {
    this.store.store(this.save);
  }

  private go(screen: Screen): void {
    this.screen = screen;
    this.controls?.reset();
  }

  toMap(focus?: string): void {
    this.go(new MapScreen(this, focus));
  }

  toBooth(booth: number, focus?: string): void {
    this.go(new BoothScreen(this, booth, focus));
  }

  toIntro(request: ShowRequest): void {
    this.go(new IntroScreen(this, request));
  }

  toBench(back: () => void): void {
    this.go(new BenchScreen(this, back));
  }

  toOptions(): void {
    this.go(new OptionsScreen(this));
  }

  private make(request: ShowRequest): Show {
    const options: ShowOptions = {
      load: buildLoadout(this.save.equipped, this.save.upgrades),
      difficulty: difficultyById(this.save.difficulty),
      assist: this.save.assist,
      seed: Math.floor(Math.random() * 1e9),
    };
    if (request.mode === 'drill') return new DrillShow(request.def, options);
    if (request.mode === 'endless') return new EndlessShow(options);
    // The same three drills at the same setting for everyone who plays today.
    return new DailyShow(dailyPlan(this.today()), {
      ...options,
      difficulty: difficultyById('standard'),
    });
  }

  play(request: ShowRequest): void {
    this.go(new PlayScreen(this, this.make(request), request));
  }

  finish(show: Show, request: ShowRequest): void {
    const result = show.result();
    const earned = award(this.save, result, this.today());
    this.persist();
    this.score += earned.banked;
    this.pickups += earned.newMedals;
    this.extendedGameData = this.metrics();
    this.go(new ResultsScreen(this, result, earned, request));
  }

  abandon(request: ShowRequest): void {
    this.effects.clear();
    if (request.mode === 'drill') {
      this.toBooth(request.def.booth, request.def.id);
    } else this.toMap(request.mode);
  }

  get over(): boolean {
    return !this.isRunning;
  }

  closeUp(): void {
    this.persist();
    this.band.stop();
    this.endGameSound = null;
    this.endGameOutcome = 'completed';
    this.endingWords = 'quit';
    this.endGame();
  }

  /** Lifetime figures for achievements, held within what the server accepts. */
  private metrics(): Record<string, number> {
    const { life, endless } = this.save;
    const values: Record<string, number> = {
      ts_drills: life.drills,
      ts_medals: medalCount(this.save),
      ts_golds: goldCount(this.save),
      ts_bosses: bossesBeaten(this.save),
      ts_combo: life.combo,
      ts_bulls: life.bulls,
      ts_reloads: life.reloads,
      ts_clean: life.clean,
      ts_banks: life.banks,
      ts_wave: endless.wave,
      ts_dailies: life.dailies,
    };
    const limits = definition.scoring?.metrics ?? {};
    for (const key of Object.keys(values)) {
      values[key] = Math.min(values[key], limits[key] ?? values[key]);
    }
    return values;
  }
}
