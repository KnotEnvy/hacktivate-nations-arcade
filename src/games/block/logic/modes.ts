export const MODE_IDS = ['climb', 'dash', 'sprint', 'daily'] as const;
export type ModeId = (typeof MODE_IDS)[number];

export interface Mode {
  name: string;
  blurb: string;
  timeLimit?: number;
  lineGoal?: number;
}

export const MODES: Record<ModeId, Mode> = {
  climb: { name: 'CLIMB', blurb: 'Endless. Faster every 10 rows.' },
  dash: { name: 'DASH', blurb: 'Two minutes. Score big.', timeLimit: 120 },
  sprint: { name: 'SPRINT', blurb: 'Clear 40 rows, fast.', lineGoal: 40 },
  daily: { name: 'DAILY', blurb: 'Shared pieces. 2 minutes.', timeLimit: 120 },
};

export const LINES_PER_LEVEL = 10;
export const MAX_LEVEL = 500;

export const levelFor = (lines: number): number =>
  Math.min(MAX_LEVEL, Math.floor(lines / LINES_PER_LEVEL) + 1);

const GRAVITY_MS = [
  800, 680, 570, 470, 385, 315, 255, 205, 165, 130, 105, 85, 68, 55, 45, 36, 29,
  23, 19, 16,
];

/** Seconds a piece takes to sink one row. */
export const gravitySeconds = (level: number): number =>
  GRAVITY_MS[Math.min(level, GRAVITY_MS.length) - 1] / 1000;

/** Sprint pays for every second under five minutes. */
export const sprintBonus = (seconds: number): number =>
  Math.max(0, Math.round((300 - seconds) * 100));

/** One seed per UTC day, so every player meets the same pieces. */
export const dailyKey = (now: Date): number =>
  now.getUTCFullYear() * 10000 +
  (now.getUTCMonth() + 1) * 100 +
  now.getUTCDate();
