/** What a screen is, where one can go, and what the game offers it. */
import type { Difficulty } from '../chart/types';
import type { Jukebox } from '../audio/jukebox';
import type { AudioClock } from '../audio/clock';
import type { AudioRig } from '../audio/rig';
import { BACK, MOVE, SELECT } from '../audio/sfx';
import type { RawEvent } from '../input/router';
import type { Covers } from '../render/cover';
import type { DeviceSettings } from '../state/device';
import type { Progress, Reward } from '../state/progress';
import type { Tally } from '../systems/score';
import { Menu, type Control, type Dir } from './ui';

export interface Gig {
  venueId: string;
  /** Which of the set's three songs this is. */
  index: number;
  accuracies: number[];
}

export type PlaySpec =
  | { kind: 'song'; songId: string; difficulty: Difficulty; gig?: Gig }
  | { kind: 'endless'; difficulty: Difficulty }
  | {
      kind: 'practice';
      songId: string;
      difficulty: Difficulty;
      /** Section indices, inclusive. */
      from: number;
      to: number;
      rate: number;
    };

export interface Outcome {
  spec: PlaySpec;
  tally: Tally;
  failed: boolean;
  /** 0..1 of the song reached. */
  progress: number;
  /** Endless blocks reached. */
  blocks: number;
}

export type Route =
  | { name: 'title' }
  | { name: 'songs'; mode: 'play' | 'practice' }
  | { name: 'tour' }
  | { name: 'practice'; songId: string }
  | { name: 'play'; spec: PlaySpec }
  | { name: 'results'; outcome: Outcome; reward: Reward | null }
  | { name: 'calibrate'; from: 'title' | 'options' }
  | { name: 'options' };

export interface Screen {
  readonly name: Route['name'];
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  handle(event: RawEvent): void;
  /** The shell has paused the run: stop sounding. */
  pause?(): void;
  resume?(): void;
  exit?(): void;
}

export interface App {
  readonly rig: AudioRig;
  readonly clock: AudioClock;
  readonly jukebox: Jukebox;
  readonly covers: Covers;
  readonly settings: DeviceSettings;
  readonly progress: Progress;
  /** A finger has been used: draw touch targets. */
  readonly touch: boolean;
  /** The page's height on an upright phone, or null on the 4:3 page. */
  readonly tall: number | null;
  saveSettings(): void;
  saveProgress(): void;
  go(route: Route): void;
  /**
   * Add a finished (or abandoned) performance to the run the shell is scoring,
   * and record it. Call once per performance.
   */
  bank(outcome: Outcome): Reward | null;
  /** Close the run: the shell pays out and shows its summary. */
  endRun(): void;
  nextSeed(): number;
  /** The score the shell shows while a song is being played. */
  showScore(live: number): void;
  setCapture(fn: ((code: string) => void) | null): void;
  /** Seeded noise for effects. */
  random(): number;
}

const DIRS: Record<string, Dir> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};
const CONFIRM = ['Enter', 'NumpadEnter', 'Space'];
const LEAVE = ['Backspace', 'KeyX'];
export const MENU_KEYS = [...Object.keys(DIRS), ...CONFIRM, ...LEAVE];

export abstract class MenuScreen implements Screen {
  abstract readonly name: Route['name'];
  protected readonly menu: Menu;
  /** Seconds to ignore input, so a last strike does not press a button. */
  protected quiet = 0.12;
  protected time = 0;
  /** The page height the buttons were last laid out for. */
  private shape: number | null = null;

  constructor(protected readonly app: App) {
    this.menu = new Menu(() => app.rig.sfx(MOVE, 0.6));
  }

  protected abstract controls(): Control[];
  protected abstract draw(ctx: CanvasRenderingContext2D): void;
  protected leave?(): void;
  protected fallback?: string;

  /** Rebuild the buttons after anything they show has changed. */
  protected refresh(): void {
    this.shape = this.app.tall;
    this.menu.set(this.controls(), this.fallback);
  }

  /** Lay the buttons out again if the phone has turned. */
  private reshape(): void {
    if (this.app.tall !== this.shape) this.refresh();
  }

  protected choose(action: () => void): () => void {
    return () => {
      this.app.rig.sfx(SELECT, 0.8);
      action();
    };
  }

  update(dt: number): void {
    this.reshape();
    this.time += dt;
    this.quiet = Math.max(0, this.quiet - dt);
  }

  render(ctx: CanvasRenderingContext2D): void {
    this.reshape();
    this.draw(ctx);
    this.menu.render(ctx);
  }

  protected goBack(): void {
    if (!this.leave) return;
    this.app.rig.sfx(BACK, 0.7);
    this.leave();
  }

  handle(event: RawEvent): void {
    if (this.quiet > 0) return;
    if (event.type === 'key') {
      if (!event.down) return;
      const dir = DIRS[event.code];
      if (dir) this.menu.nav(dir);
      else if (CONFIRM.includes(event.code)) this.menu.confirm();
      else if (LEAVE.includes(event.code)) this.goBack();
      return;
    }
    if (event.phase === 'down') {
      this.menu.pointerDown(event.id, event.x, event.y);
    } else if (event.phase === 'up') {
      this.menu.pointerUp(event.id, event.x, event.y);
    } else if (!event.touch) {
      this.menu.hover(event.x, event.y);
    }
  }
}
