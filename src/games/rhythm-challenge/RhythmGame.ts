/**
 * Rhythm Challenge: the shell-facing game. It owns the sound, the input queue
 * and the save, and hands each frame to whichever screen is up.
 */
import { BaseGame } from '@/games/shared/BaseGame';
import { createRng } from '@/games/shared/fx/juice';
import { GameSave } from '@/games/shared/save/GameSave';
import type { GameManifest } from '@/lib/types';
import { AudioClock } from './audio/clock';
import { Jukebox } from './audio/jukebox';
import { AudioRig } from './audio/rig';
import { VENUES } from './content/tour';
import { InputRouter } from './input/router';
import { Covers } from './render/cover';
import {
  MENU_KEYS,
  type App,
  type Outcome,
  type Route,
  type Screen,
} from './screens/app';
import { CalibrateScreen } from './screens/calibrate';
import { OptionsScreen } from './screens/options';
import { PLAY_KEYS, PlayScreen } from './screens/play';
import { PracticeScreen } from './screens/practice';
import { ResultsScreen } from './screens/results';
import { SongScreen } from './screens/songs';
import { TitleScreen } from './screens/title';
import { TourScreen } from './screens/tour';
import {
  loadSettings,
  storeSettings,
  type DeviceSettings,
} from './state/device';
import {
  clearedSongs,
  parseProgress,
  recordSong,
  snapshot,
  starsFor,
  tourKey,
  unlockedSince,
  venuesCleared,
  type Progress,
  type Reward,
} from './state/progress';
import {
  accuracy,
  gradeOf,
  GRADES,
  isFullCombo,
  judged,
} from './systems/score';

export interface RhythmOptions {
  /** High-resolution seconds; tests drive their own. */
  now?: () => number;
  seed?: number;
}

export class RhythmGame extends BaseGame {
  manifest: GameManifest = {
    id: 'rhythm-challenge',
    title: 'Rhythm Challenge',
    thumbnail: '/games/rhythm-challenge/rhythm-challenge-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 280,
    tier: 4,
    description: 'Hit every beat on time',
  };

  /** Swappable so a scripted run can put both clocks on one timebase. */
  now: () => number;
  private readonly seed: number | undefined;
  private screen!: Screen;
  private rig!: AudioRig;
  private clock!: AudioClock;
  private jukebox!: Jukebox;
  private router!: InputRouter;
  private app!: App;
  private saves = new GameSave<Progress>('rhythm-challenge', parseProgress);
  private progress!: Progress;
  private settings!: DeviceSettings;
  private rng: () => number = Math.random;
  private needsFlush = true;
  private touched = false;
  private banked = 0;
  private maxCombo = 0;
  private blocks = 0;

  constructor(options: RhythmOptions = {}) {
    super();
    this.now = options.now ?? (() => performance.now() / 1000);
    this.seed = options.seed;
  }

  protected onInit(): void {
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.endGameOutcome = 'completed';

    const perf = () => this.now();
    this.rig = new AudioRig(this.services.audio);
    this.clock = new AudioClock(() => this.rig.time(), perf);
    this.jukebox = new Jukebox(this.rig, this.clock);
    this.router = new InputRouter(this.services.input, this.canvas, perf);
    this.progress = this.saves.load();
    this.settings = loadSettings();
    this.rng = createRng(this.seed ?? Date.now() % 2147483647);
    this.touched =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)')?.matches === true;
    this.app = this.makeApp();
    this.router.attach();
    this.trackKeys();
    this.rig.silencePlatform();
    this.go({ name: 'title' });
  }

  private trackKeys(): void {
    this.router.codes = [
      ...new Set([...MENU_KEYS, ...PLAY_KEYS, ...this.settings.keys]),
    ];
  }

  private makeApp(): App {
    // Getters, so screens always see the current objects.
    const current = {
      settings: () => this.settings,
      progress: () => this.progress,
      touch: () => this.touched,
      // The shell makes the canvas taller on a phone held upright.
      tall: () => (this.canvas.height > 600 ? this.canvas.height : null),
    };
    return {
      rig: this.rig,
      clock: this.clock,
      jukebox: this.jukebox,
      covers: new Covers(),
      get settings() {
        return current.settings();
      },
      get progress() {
        return current.progress();
      },
      get touch() {
        return current.touch();
      },
      get tall() {
        return current.tall();
      },
      saveSettings: () => {
        storeSettings(this.settings);
        this.trackKeys();
      },
      saveProgress: () => {
        this.saves.store(this.progress);
      },
      go: route => this.go(route),
      bank: outcome => this.bank(outcome),
      endRun: () => this.endRun(),
      nextSeed: () => Math.floor(this.rng() * 1e9),
      showScore: live => {
        this.score = Math.round(this.banked + live);
      },
      setCapture: fn => {
        this.router.capture = fn;
      },
      random: () => this.rng(),
    };
  }

  private go(route: Route): void {
    this.screen?.exit?.();
    if (
      route.name === 'play' ||
      route.name === 'calibrate' ||
      route.name === 'practice'
    ) {
      this.jukebox.stop();
    }
    const app = this.app;
    switch (route.name) {
      case 'title':
        this.screen = new TitleScreen(app);
        break;
      case 'songs':
        this.screen = new SongScreen(app, route.mode);
        break;
      case 'tour':
        this.screen = new TourScreen(app);
        break;
      case 'practice':
        this.screen = new PracticeScreen(app, route.songId);
        break;
      case 'play':
        this.screen = new PlayScreen(app, route.spec);
        break;
      case 'results':
        this.screen = new ResultsScreen(app, route.outcome, route.reward);
        break;
      case 'calibrate':
        this.screen = new CalibrateScreen(app, route.from);
        break;
      case 'options':
        this.screen = new OptionsScreen(app);
        break;
    }
  }

  private bank(outcome: Outcome): Reward | null {
    const { spec, tally, failed } = outcome;
    this.banked += tally.score;
    this.score = Math.round(this.banked);
    this.maxCombo = Math.max(this.maxCombo, tally.maxCombo);
    const p = this.progress;
    const before = snapshot(p);
    let reward: Reward | null = null;

    if (spec.kind === 'song' && !failed && judged(tally) > 0) {
      reward = recordSong(p, {
        songId: spec.songId,
        difficulty: spec.difficulty,
        score: Math.round(tally.score),
        accuracy: accuracy(tally),
        grade: gradeOf(tally),
        fullCombo: isFullCombo(tally),
      });
      if (spec.gig && spec.gig.index >= 2) {
        const venue = VENUES.find(v => v.id === spec.gig?.venueId);
        const all = [...spec.gig.accuracies, accuracy(tally)];
        if (venue) {
          const key = tourKey(venue.id, spec.difficulty);
          p.tour[key] = Math.max(
            p.tour[key] ?? 0,
            starsFor(all.reduce((a, b) => a + b, 0) / all.length)
          );
          reward.unlocked = unlockedSince(p, before);
        }
      }
      p.lastSong = spec.songId;
    } else if (spec.kind === 'endless') {
      this.blocks = Math.max(this.blocks, outcome.blocks);
      const score = Math.round(tally.score);
      const newBest = score > p.endlessBest;
      p.endlessBest = Math.max(p.endlessBest, score);
      p.endlessBlocks = Math.max(p.endlessBlocks, outcome.blocks);
      const fans = Math.round(score / 250);
      p.fans += fans;
      reward = { newBest, fans, unlocked: unlockedSince(p, before) };
    }
    this.saves.store(p);
    this.updateMetrics();
    return reward;
  }

  /** Numbers the achievements are matched against. */
  private updateMetrics(): void {
    const records = Object.entries(this.progress.records);
    const count = (test: (entry: (typeof records)[number]) => boolean) =>
      records.filter(test).length;
    this.extendedGameData = {
      rc_songs_cleared: clearedSongs(this.progress).size,
      rc_full_combos: count(([, r]) => r.fullCombo),
      rc_s_grades: count(([, r]) => r.grade >= GRADES.indexOf('S')),
      rc_all_perfects: count(([, r]) => r.grade === GRADES.indexOf('S+')),
      rc_hard_clears: count(([key]) => key.endsWith(':hard')),
      rc_venues_cleared: venuesCleared(this.progress),
      rc_max_combo: this.maxCombo,
      rc_endless_blocks: this.blocks,
    };
  }

  private endRun(): void {
    this.screen.exit?.();
    this.jukebox.stop();
    this.rig.stop();
    this.updateMetrics();
    this.endGame();
  }

  protected onUpdate(dt: number): void {
    if (this.needsFlush) {
      this.router.flush();
      this.needsFlush = false;
    }
    this.rig.silencePlatform();
    this.clock.sync();
    this.router.poll();
    const screen = this.screen;
    for (const event of this.router.drain()) {
      if (event.type === 'pointer' && event.touch) this.touched = true;
      screen.handle(event);
      // A screen change swallows the rest of the frame's input.
      if (this.screen !== screen) break;
    }
    this.screen.update(dt);
    const name = this.screen.name;
    if (this.isRunning && name !== 'play' && name !== 'calibrate') {
      this.jukebox.update(dt);
    }
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.screen.render(ctx);
  }

  /** Still drawn once the run is over, so turning the phone leaves no blank. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.screen.render(ctx);
  }

  protected onPause(): void {
    this.screen.pause?.();
    this.jukebox.drop();
    this.rig.stop();
  }

  protected onResume(): void {
    this.needsFlush = true;
    this.screen.resume?.();
  }

  protected onRestart(): void {
    this.banked = 0;
    this.maxCombo = 0;
    this.blocks = 0;
    this.extendedGameData = null;
    this.needsFlush = true;
    this.go(
      Object.keys(this.progress.records).length
        ? { name: 'songs', mode: 'play' }
        : { name: 'title' }
    );
  }

  protected onDestroy(): void {
    this.screen.exit?.();
    this.jukebox.stop();
    this.rig.stop();
    this.router.detach();
  }
}
