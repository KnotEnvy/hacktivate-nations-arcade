// ===== src/lib/types.ts =====
import type { Earning } from '@/lib/earnings';
import type { InputManager } from '@/services/InputManager';
import type { AudioManager } from '@/services/AudioManager';
import type { Analytics } from '@/services/Analytics';
import type { CurrencyService } from '@/services/CurrencyService';
import type { AchievementService } from '@/services/AchievementService';

export type InputType = 'keyboard' | 'touch' | 'gamepad';

/** Shelf category used to group and filter the arcade library. */
export type GameCategory =
  | 'Action'
  | 'Arcade'
  | 'Puzzle'
  | 'Shooter'
  | 'Sports'
  | 'Adventure'
  | 'Racing'
  | 'Strategy'
  | 'RPG';

export interface GameManifest {
  id: string;           // unique kebab-case
  title: string;
  thumbnail: string;    // 512×512 png path
  inputSchema: InputType[];
  assetBudgetKB: number; // ≤ 300
  tier: number;         // unlock tier (0 = default)
  description?: string;
  category?: GameCategory; // library filter + card label
  tagline?: string;        // one short line for dense card layouts
}

export interface Services {
  input: InputManager;
  audio: AudioManager;
  analytics: Analytics;
  currency: CurrencyService;
  achievements: AchievementService;
}

/** Where a run stands. Only 'play' is timed, and only a played run is recorded. */
export type RunPhase = 'menu' | 'play' | 'decided';

/** How a finished run is worded: won, lost, or stopped by the player. */
export type RunEnding = 'won' | 'lost' | 'quit';

export interface GameModule {
  init(canvas: HTMLCanvasElement, services: Services): void;
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  
  // Lifecycle hooks
  pause?(): void;
  resume?(): void;
  resize?(width: number, height: number): void;
  destroy?(): void;
  isGameOver?: () => boolean;
  getScore?: () => GameScore;
  restart?: () => void;
  /** End the run now, keeping what was earned. */
  finishRun?(): void;
  /** finishRun() because the player chose to stop. */
  quitRun?(): void;
  /** False until real play starts: such a visit is never recorded. */
  hasPlayed?(): boolean;
  /** The result is settled, whether or not the game's recap has been closed. */
  isDecided?(): boolean;
  getEnding?(): RunEnding;
  /** The finished, played run, handed over exactly once. */
  takeRunResult?(): GameScore | null;
  /** True when what is on screen is the game's own start screen. */
  opensOnTitle?(): boolean;
  /** The game's own run clock, for a game that shows one. */
  getClockMs?(): number;
    
  
  // Metadata
  manifest: GameManifest;
}

export interface GameScore {
  score: number;
  pickups: number;
  timePlayedMs: number;
  coinsEarned: number;
  /** Set by a game whose score waited in its save (lib/earnings.ts). */
  earnings?: Earning[];
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  type: 'daily' | 'weekly';
  gameId?: string; // null for cross-game challenges
  target: number;
  progress: number;
  reward: number;
  expiresAt: Date;
}

export interface UserProgress {
  level: number;
  totalCoins: number;
  unlockedTiers: number[];
  unlockedGames: string[];
  achievements: string[];
  lastPlayedAt: Date;
}
