// Shared vocabulary of the gallery. Positions are logical 800x600 pixels and
// times are seconds of drill time, so everything here replays identically.

export interface Vec {
  x: number;
  y: number;
}

/** 1 is the near rail, 3 the far one. Distance costs travel time and drift. */
export type Depth = 1 | 2 | 3;

export type TargetKind =
  | 'plate'
  | 'duck'
  | 'bottle'
  | 'clay'
  | 'bell'
  | 'star'
  | 'disc'
  | 'gear'
  | 'valve'
  | 'hub'
  | 'rope'
  | 'vane'
  | 'deflector';

export type Motion =
  | { type: 'fixed'; x: number; y: number }
  | { type: 'rail'; rail: number; d0: number; y: number; x0: number }
  | { type: 'popup'; x: number; y: number; rise: number; hold: number }
  | {
      type: 'swing';
      px: number;
      py: number;
      len: number;
      amp: number;
      period: number;
      phase: number;
    }
  | { type: 'arc'; x0: number; y0: number; vx: number; vy: number; g: number }
  | { type: 'orbit'; spinner: number; r: number; a0: number }
  | {
      type: 'drift';
      x: number;
      y: number;
      ax: number;
      ay: number;
      period: number;
      phase: number;
    };

/** A shutter that is only open for part of each cycle. */
export interface Shutter {
  period: number;
  open: number;
  phase: number;
}

export interface Target {
  id: number;
  kind: TargetKind;
  /** Painted with the white cross: shooting one is a penalty. */
  decoy: boolean;
  depth: Depth;
  /** Hit radius on screen, already scaled for depth and difficulty. */
  r: number;
  motion: Motion;
  born: number;
  /** Leaves on its own at this time. */
  dies: number;
  hp: number;
  maxHp: number;
  points: number;
  /** Boss part that must be destroyed to finish the phase. */
  key: boolean;
  /** Stream that spawned it, so respawns go back where they came from. */
  stream: number;
  slot: number;
  /** Position in a ringing sequence, from 0. */
  order: number;
  /** A rope drops every live target sharing this group. */
  group: string;
  /** Ricochet direction in radians, for deflectors. */
  angle: number;
  shutter: Shutter | null;
  gone: boolean;
  /** Last time it was struck, for the flinch animation. */
  struck: number;
}

export interface Pose {
  x: number;
  y: number;
  /** Swing tilt or spin, radians. */
  tilt: number;
  /** 0..1 rise of a popup; 1 otherwise. */
  up: number;
  visible: boolean;
}

/** A barrier: grille bars stop a shot but can be seen through. */
export interface Screen {
  x: number;
  y: number;
  w: number;
  h: number;
  depth: Depth;
  style: 'grille' | 'plank';
}

export interface Spinner {
  cx: number;
  cy: number;
  angle: number;
  omega: number;
}

export interface Rail {
  y: number;
  depth: Depth;
  /** Signed px/s: negative runs right to left. */
  speed: number;
  /** Fraction of extra speed gained per second. */
  accel: number;
  /** Distance the belt has travelled, always positive. */
  travelled: number;
}

export type InputKind = 'mouse' | 'touch' | 'keys';

export type Precision = 'bull' | 'inner' | 'edge';

export type ReloadQuality = 'plain' | 'clean' | 'dead';

export type LoseReason = 'time' | 'shells' | 'strikes';

export type DrillEvent =
  | { type: 'fire'; x: number; y: number }
  | {
      type: 'hit';
      target: Target;
      x: number;
      y: number;
      points: number;
      precision: Precision;
      combo: number;
      destroyed: boolean;
      bank: boolean;
    }
  | { type: 'miss'; x: number; y: number; depth: Depth }
  | { type: 'decoy'; target: Target; x: number; y: number; points: number }
  | { type: 'block'; x: number; y: number }
  | { type: 'ricochet'; from: Vec; to: Vec }
  | { type: 'drop'; group: string; x: number; y: number }
  | { type: 'wrong'; x: number; y: number }
  | { type: 'dry' }
  | { type: 'reload-start' }
  | { type: 'reload-done'; quality: ReloadQuality }
  | { type: 'jam' }
  | { type: 'gasp' }
  | { type: 'pop'; x: number; y: number }
  | { type: 'launch'; x: number; y: number }
  | { type: 'tell'; x: number; y: number }
  | { type: 'star'; x: number; y: number }
  | { type: 'wind'; value: number }
  | { type: 'phase'; index: number; banner: string }
  | { type: 'wave'; wave: number }
  | { type: 'bonus-time'; seconds: number }
  | { type: 'win' }
  | { type: 'lose'; reason: LoseReason };
