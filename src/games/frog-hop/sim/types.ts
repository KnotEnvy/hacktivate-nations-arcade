import type { ExpressKind, PlatformKind, VehicleKind } from '../content/places';

export type Direction = 'up' | 'down' | 'left' | 'right';
export type DeathKind = 'splat' | 'splash' | 'eaten' | 'time';
export type PowerKind = 'coin' | 'time' | 'shield' | 'speed';
export type Phase = 'play' | 'dying' | 'cleared' | 'over';
export type SinkState = 'up' | 'warn' | 'under';

export interface Frog {
  x: number;
  row: number;
  hopping: boolean;
  /** 0..1 through the current hop. */
  t: number;
  fromX: number;
  fromRow: number;
  toX: number;
  toRow: number;
  facing: Direction;
  shield: number;
  boost: number;
  invuln: number;
  death: DeathKind | null;
  /** Seconds since a refused hop, for the head shake. */
  bonk: number;
  landed: number;
}

export interface Platform {
  id: number;
  row: number;
  kind: PlatformKind;
  x: number;
  w: number;
  speed: number;
  dives: boolean;
  /** Seconds into the dive, jaw or sink cycle. */
  clock: number;
  state: SinkState;
}

export interface Vehicle {
  id: number;
  row: number;
  kind: VehicleKind;
  x: number;
  w: number;
  speed: number;
  paint: number;
  /** Seconds until this one can award another close call. */
  quiet: number;
}

export interface Cove {
  filled: boolean;
  fly: number;
  nextFly: number;
  /** Seconds into the alligator's cycle; negative when nothing guards it. */
  guard: number;
}

export interface PowerUp {
  kind: PowerKind;
  row: number;
  x: number;
  platform: number | null;
  offset: number;
  life: number;
}

export interface Froglet {
  platform: number;
  offset: number;
  life: number;
}

export interface Express {
  kind: ExpressKind;
  state: 'wait' | 'warn' | 'run';
  t: number;
  row: number;
  dir: 1 | -1;
  x: number;
  w: number;
}

export interface Heron {
  state: 'wait' | 'stalk' | 'lock' | 'strike' | 'leave';
  t: number;
  x: number;
  y: number;
}

export interface Surge {
  state: 'calm' | 'warn' | 'surge';
  t: number;
}

export type SimEvent =
  | { type: 'hop'; fast: boolean }
  | { type: 'land'; on: 'ground' | PlatformKind; x: number; y: number }
  | { type: 'bonk'; x: number; y: number }
  | { type: 'death'; kind: DeathKind; x: number; y: number }
  | { type: 'shieldBreak'; x: number; y: number }
  | { type: 'respawn' }
  | { type: 'pad'; x: number; y: number; points: number; fly: boolean; streak: number }
  | { type: 'froglet'; x: number; y: number; points: number }
  | { type: 'close'; x: number; y: number; points: number; chain: number }
  | { type: 'power'; kind: PowerKind; x: number; y: number; points: number }
  | { type: 'warn'; what: 'express' | 'surge' | 'heron' | 'guard' }
  | { type: 'express' }
  | { type: 'heronStrike'; x: number; y: number; hit: boolean }
  | { type: 'jaws'; x: number; y: number }
  | { type: 'dive'; x: number; y: number }
  | { type: 'lowTime'; left: number }
  | { type: 'cleared'; round: number; stars: number; bonus: number; extraLife: boolean }
  | { type: 'round'; round: number }
  | { type: 'over' };

/** Lifetime-of-the-run counters; the achievement metrics are these names. */
export interface RunStats {
  roundsCompleted: number;
  frogsRescued: number;
  coinsCollected: number;
  powerupsUsed: number;
  perfectRounds: number;
  closeCallCount: number;
  maxRound: number;
  fliesCaught: number;
  froglingsRescued: number;
  hopStreak: number;
  heronDodges: number;
  starsEarned: number;
}

export const emptyStats = (): RunStats => ({
  roundsCompleted: 0,
  frogsRescued: 0,
  coinsCollected: 0,
  powerupsUsed: 0,
  perfectRounds: 0,
  closeCallCount: 0,
  maxRound: 1,
  fliesCaught: 0,
  froglingsRescued: 0,
  hopStreak: 0,
  heronDodges: 0,
  starsEarned: 0,
});
