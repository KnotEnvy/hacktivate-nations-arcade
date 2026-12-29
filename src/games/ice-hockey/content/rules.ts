// Difficulty levels, assists, line tactics and training: the numbers a player
// can choose.

import type { TeamStyle } from './teams';

export type DifficultyId = 'rookie' | 'pro' | 'elite';

export interface Difficulty {
  id: DifficultyId;
  name: string;
  blurb: string;
  /** Opponent skating speed. */
  speed: number;
  /** Seconds between opponent decisions. */
  think: number;
  /** Multiplies opponent shot and pass scatter. */
  error: number;
  /** How readily opponents hit and poke. */
  aggression: number;
  /** Opponent goalie: seconds before a shot is read. */
  goalieDelay: number;
  /** Opponent goalie movement. */
  goalieSpeed: number;
  /** Chance the opponent wins an uncontested draw. */
  faceoff: number;
  payout: number;
}

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  rookie: {
    id: 'rookie',
    name: 'Rookie',
    blurb: 'Slow to react. Room to learn.',
    speed: 0.86,
    think: 0.3,
    error: 1.7,
    aggression: 0.45,
    goalieDelay: 0.25,
    goalieSpeed: 0.72,
    faceoff: 0.35,
    payout: 0.6,
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    blurb: 'A fair fight.',
    speed: 0.98,
    think: 0.16,
    error: 1,
    aggression: 0.9,
    goalieDelay: 0.16,
    goalieSpeed: 0.95,
    faceoff: 0.5,
    payout: 1,
  },
  elite: {
    id: 'elite',
    name: 'Elite',
    blurb: 'They read you. Bring a plan.',
    speed: 1.05,
    think: 0.09,
    error: 0.65,
    aggression: 1.25,
    goalieDelay: 0.11,
    goalieSpeed: 1.08,
    faceoff: 0.65,
    payout: 1.5,
  },
};

export const DIFFICULTY_IDS: readonly DifficultyId[] = [
  'rookie',
  'pro',
  'elite',
];

export const isDifficultyId = (v: unknown): v is DifficultyId =>
  v === 'rookie' || v === 'pro' || v === 'elite';

export interface Assists {
  /** Passes are aimed and led for you. */
  passAim: boolean;
  /** Shots are nudged toward the open side of the net. */
  shotAim: boolean;
  /** The puck travels slower. */
  slowPuck: boolean;
}

export const DEFAULT_ASSISTS: Assists = {
  passAim: true,
  shotAim: true,
  slowPuck: false,
};

export type PeriodChoice = 'short' | 'normal' | 'long';

export const PERIOD_SECONDS: Record<PeriodChoice, number> = {
  short: 45,
  normal: 60,
  long: 85,
};

export const PERIOD_PAYOUT: Record<PeriodChoice, number> = {
  short: 0.75,
  normal: 1,
  long: 1.25,
};

export type CameraChoice = 'auto' | 'rink' | 'close';

// ---- Line tactics ----------------------------------------------------------

export type Forecheck = 'press' | 'balanced' | 'trap';
export type Attack = 'shoot' | 'balanced' | 'patient';
export type Rotation = 'stars' | 'even' | 'fresh';

export interface Tactics {
  forecheck: Forecheck;
  attack: Attack;
  rotation: Rotation;
}

export const DEFAULT_TACTICS: Tactics = {
  forecheck: 'balanced',
  attack: 'balanced',
  rotation: 'even',
};

export const TACTIC_OPTIONS = {
  forecheck: [
    {
      id: 'press',
      name: 'Press',
      note: 'Two chase deep. Wins pucks, costs legs.',
    },
    {
      id: 'balanced',
      name: 'Balanced',
      note: 'One chases, two cover.',
    },
    {
      id: 'trap',
      name: 'Trap',
      note: 'Sit back in the middle. Few chances either way.',
    },
  ],
  attack: [
    { id: 'shoot', name: 'Shoot', note: 'Fire early and crash the net.' },
    { id: 'balanced', name: 'Balanced', note: 'Take what is there.' },
    { id: 'patient', name: 'Patient', note: 'Work for the open man.' },
  ],
  rotation: [
    {
      id: 'stars',
      name: 'Ride stars',
      note: 'Top line stays on until it is spent.',
    },
    { id: 'even', name: 'Even', note: 'Change when legs get heavy.' },
    { id: 'fresh', name: 'Fresh legs', note: 'Short shifts, always quick.' },
  ],
} as const;

export const isForecheck = (v: unknown): v is Forecheck =>
  v === 'press' || v === 'balanced' || v === 'trap';
export const isAttack = (v: unknown): v is Attack =>
  v === 'shoot' || v === 'balanced' || v === 'patient';
export const isRotation = (v: unknown): v is Rotation =>
  v === 'stars' || v === 'even' || v === 'fresh';

/** The stamina at which the line on the ice is swapped out. */
export const ROTATION_THRESHOLD: Record<Rotation, number> = {
  stars: 32,
  even: 52,
  fresh: 68,
};

/** How a computer team plays, from its club style. */
export function tacticsForStyle(style: TeamStyle): Tactics {
  switch (style) {
    case 'possession':
      return { forecheck: 'balanced', attack: 'patient', rotation: 'even' };
    case 'bruisers':
      return { forecheck: 'press', attack: 'balanced', rotation: 'even' };
    case 'speed':
      return { forecheck: 'balanced', attack: 'shoot', rotation: 'fresh' };
    case 'trap':
      return { forecheck: 'trap', attack: 'patient', rotation: 'even' };
    case 'gunners':
      return { forecheck: 'press', attack: 'shoot', rotation: 'stars' };
    case 'snipers':
      return { forecheck: 'balanced', attack: 'shoot', rotation: 'stars' };
    case 'forecheck':
      return { forecheck: 'press', attack: 'balanced', rotation: 'fresh' };
    case 'balanced':
      return { ...DEFAULT_TACTICS };
  }
}

// ---- Training --------------------------------------------------------------

export type TrainingId =
  | 'skating'
  | 'shooting'
  | 'passing'
  | 'checking'
  | 'goalie'
  | 'stamina';

export const TRAINING: ReadonlyArray<{
  id: TrainingId;
  name: string;
  note: string;
}> = [
  {
    id: 'skating',
    name: 'Edge work',
    note: 'Faster skating and tighter turns',
  },
  {
    id: 'shooting',
    name: 'Shooting',
    note: 'Harder, truer shots, quicker wind-up',
  },
  { id: 'passing', name: 'Passing', note: 'Crisper passes and softer hands' },
  {
    id: 'checking',
    name: 'Battle drills',
    note: 'Heavier hits, better poke checks',
  },
  { id: 'goalie', name: 'Goalie coach', note: 'Quicker reads in your crease' },
  { id: 'stamina', name: 'Dry land', note: 'Legs last longer every shift' },
];

export const MAX_TRAINING_LEVEL = 3;
export type TrainingLevels = Record<TrainingId, number>;

export const noTraining = (): TrainingLevels => ({
  skating: 0,
  shooting: 0,
  passing: 0,
  checking: 0,
  goalie: 0,
  stamina: 0,
});

/** Points needed to reach `level` (1..3) from the one below. */
export const trainingCost = (level: number): number => level;
