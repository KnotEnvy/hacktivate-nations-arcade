import type { RunEnding, RunPhase } from '@/lib/types';
import type { Achievement } from '@/services/AchievementService';

/** One row in the run shell's controls list. */
export interface ControlHint {
  action: string;
  keys: string;
  touch?: string;
}

/** On-screen buttons the shell draws for games with no touch input of their own. */
export interface TouchControls {
  /** Which directions the stick sends (as arrow keys). */
  stick: 'none' | 'horizontal' | 'vertical' | 'full';
  buttons: Array<{ code: string; label: string }>;
}

/**
 * What a believable run looks like. The server rejects a session outside these
 * limits, so set them above the best honest play, not at the average.
 */
export interface ScoringLimits {
  maxScore: number;
  /** Points per second of play, on top of `scoreGrace`. */
  maxScorePerSecond: number;
  scoreGrace?: number;
  maxPickups: number;
  metrics?: Record<string, number>;
}

/**
 * How a run of this game turns into arcade coins. Score and pickup scales differ
 * by more than 100x between games, so each one sets its own. `lib/payout.ts`
 * is the only place that applies them.
 */
export interface PayoutRules {
  /** Points that earn one coin. May be under 1 for games that score small. */
  scorePerCoin: number;
  /** Coins for each pickup. May be fractional. */
  coinsPerPickup: number;
  /**
   * The most a run earns per minute played, before perks, ramping up over its
   * first seconds. Set it above good honest play so it only bites on tricks
   * such as restart farming. Leave it out where a run can bank points earned in
   * an earlier sitting.
   */
  maxCoinsPerMinute?: number;
}

/** Everything the platform needs to know about a game, kept beside the game. */
export interface GameDefinition {
  id: string;
  controls: ControlHint[];
  /** 'native' when the game reads touches itself. */
  touch: 'native' | TouchControls;
  /** Keys that pause. Defaults to P and Escape; list fewer if the game uses one. */
  pauseKeys?: string[];
  /** Gamepad button index -> key code, on top of the defaults. */
  gamepad?: Record<number, string>;
  scoring?: ScoringLimits;
  /** Left out: a coin per 100 points and 10 per pickup. */
  payout?: PayoutRules;
  /** New games list achievements here; older ones are in data/Achievements. */
  achievements?: Achievement[];
  /**
   * True when the game draws a tall layout for an upright phone. The shell then
   * makes its canvas taller there and drops the hint to turn the phone.
   */
  upright?: boolean;
  /** True when the game draws this same score itself, so the bar need not. */
  showsScore?: boolean;
  /** True when the game stores progress through GameSave. */
  save?: boolean;
  /**
   * True when the game queues DOM events itself and reads InputManager as
   * well, so a short press must not be held over for it: it would act twice.
   */
  ownEvents?: boolean;
  /**
   * For a game that does not override these on its class: where its run
   * stands, and how it ended when the session outcome does not say.
   */
  runPhase?: (game: unknown) => RunPhase;
  ending?: (game: unknown) => RunEnding | null;
  /** The game has its own start screen, so the shell shows no card over it. */
  ownTitle?: boolean;
}
