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
  /** New games list achievements here; older ones are in data/Achievements. */
  achievements?: Achievement[];
  /** True when the game fills an upright phone, so no hint to turn it. */
  upright?: boolean;
  /** True when the game stores progress through GameSave. */
  save?: boolean;
}
