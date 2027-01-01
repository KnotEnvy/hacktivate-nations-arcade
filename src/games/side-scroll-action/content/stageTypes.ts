import type {
  BossId,
  EnemyType,
  PickupKind,
  StageId,
  WeaponId,
} from '../sim/types';

export type SolidStyle =
  | 'ground'
  | 'boxcar'
  | 'flatbed'
  | 'tanker'
  | 'hopper'
  | 'crate'
  | 'container'
  | 'brick'
  | 'iron'
  | 'girder'
  | 'conveyor';

export interface Solid {
  x: number;
  y: number;
  w: number;
  h: number;
  style: SolidStyle;
  /** Conveyor belts carry whoever stands on them. */
  belt?: number;
}

export type LedgeStyle =
  | 'catwalk'
  | 'girder'
  | 'plank'
  | 'chain'
  | 'cargo'
  | 'hook';

export interface Ledge {
  id: string;
  x: number;
  y: number;
  w: number;
  style: LedgeStyle;
  crumbles?: boolean;
}

/** A one-way platform that oscillates along a line. */
export interface Mover {
  id: string;
  x: number;
  y: number;
  w: number;
  dx: number;
  dy: number;
  period: number;
  phase: number;
  style: LedgeStyle;
}

export type HazardKind = 'slag' | 'jet' | 'piston' | 'signal' | 'rising';

export interface Hazard {
  key: string;
  kind: HazardKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Cycle length in seconds; 0 means always on. */
  period: number;
  /** Seconds of each cycle the hazard is live. */
  on: number;
  phase: number;
  /** Signals travel left at this speed, across [zone0, zone1]. */
  speed?: number;
  zone0?: number;
  zone1?: number;
  /** Rising slag: trigger x, climb speed and the height it stops at. */
  triggerX?: number;
  stopY?: number;
}

export interface Wind {
  x0: number;
  x1: number;
  /** Air drift in px/s while the gust blows. */
  push: number;
  period: number;
  on: number;
  phase: number;
}

export interface SpawnDef {
  type: EnemyType;
  x: number;
  y: number;
}

/** Enemies appear when the player passes `at`. */
export interface SpawnGroup {
  at: number;
  foes: SpawnDef[];
}

export interface PickupDef {
  x: number;
  y: number;
  kind: PickupKind;
  weapon?: WeaponId;
}

export interface Checkpoint {
  x: number;
  y: number;
}

export interface Arena {
  key: string;
  boss: BossId;
  x0: number;
  x1: number;
  floorY: number;
  /** Where a respawn inside this arena drops the player. */
  entry: number;
}

export interface Prompt {
  x: number;
  y: number;
  action: 'move' | 'jump' | 'fire' | 'dash' | 'melee' | 'aim' | 'drop' | 'duck' | 'swap';
  text: string;
}

export interface Prop {
  x: number;
  y: number;
  kind:
    | 'lamp'
    | 'signalpost'
    | 'barrel'
    | 'chimney'
    | 'pipe'
    | 'wheel'
    | 'crane'
    | 'banner'
    | 'cable';
  size: number;
}

export interface StageDef {
  id: StageId;
  index: number;
  name: string;
  tagline: string;
  width: number;
  height: number;
  /** Falling below this costs a hit and returns you to safe footing. */
  killY: number;
  spawn: { x: number; y: number };
  solids: Solid[];
  ledges: Ledge[];
  movers: Mover[];
  hazards: Hazard[];
  winds: Wind[];
  groups: SpawnGroup[];
  pickups: PickupDef[];
  checkpoints: Checkpoint[];
  arenas: Arena[];
  prompts: Prompt[];
  props: Prop[];
}
