// Shared shapes of the siege. Positions are in cell units: cell (c, r) covers
// [c, c+1) x [r, r+1), so its centre is (c + 0.5, r + 0.5).

export const COLS = 14;
export const ROWS = 11;
export const CELLS = COLS * ROWS;
/** Blocks in a straight line needed to fuse into a bastion. */
export const BASTION_RUN = 6;

export type Paint = 'coral' | 'moss' | 'plum' | 'pine';

export type TowerKind =
  | 'pegger'
  | 'mallet'
  | 'glue'
  | 'chalk'
  | 'longbow'
  | 'dynamo';

export type Branch = 'a' | 'b';

export type EnemyKind =
  | 'mouse'
  | 'beetle'
  | 'hare'
  | 'tortoise'
  | 'knight'
  | 'marbles'
  | 'mole'
  | 'jack'
  | 'jacklet'
  | 'oilcan'
  | 'spinner'
  | 'plane'
  | 'frog'
  | 'bunny'
  | 'crab'
  | 'drummer'
  | 'dancer'
  | 'tick'
  | 'roller'
  | 'musicbox'
  | 'dragon'
  | 'clockmaker';

export type Crest =
  | 'gears'
  | 'tacks'
  | 'bell'
  | 'lookout'
  | 'mint'
  | 'varnish';

export type Terrain =
  | 'paper'
  | 'clutter'
  | 'mug'
  | 'lamp'
  | 'fan'
  | 'ink'
  | 'brass'
  | 'stud'
  | 'beltR'
  | 'beltL'
  | 'beltU'
  | 'beltD'
  | 'rulerA'
  | 'rulerB'
  | 'entry'
  | 'keep';

export type Difficulty = 0 | 1 | 2;
export type TargetMode = 'first' | 'strong' | 'close' | 'weak';

export interface Block {
  /** Which placed piece this cell came from, for drawing seams. */
  piece: number;
  paint: Paint;
  /** Bastion ids along the row and the column, or 0. */
  h: number;
  v: number;
}

export interface Bastion {
  id: number;
  across: boolean;
  crest: Crest;
  /** Seconds until the next pulse, for bell and tacks. */
  timer: number;
}

export interface Tower {
  id: number;
  kind: TowerKind;
  level: 1 | 2 | 3;
  branch: Branch | null;
  cell: number;
  mode: TargetMode;
  /** Cogs spent, for selling. */
  spent: number;
  cooldown: number;
  angle: number;
  /** 1 at the moment of firing, decays for recoil. */
  recoil: number;
  stun: number;
  shots: number;
  kills: number;
  dealt: number;
}

export interface Piece {
  uid: number;
  shape: string;
  paint: Paint;
  rot: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  shield: number;
  x: number;
  y: number;
  /** Ground walkers move from `cell` to `next`; t runs 0..1. */
  cell: number;
  next: number;
  t: number;
  /** Heading, for drawing and straight-line rules. */
  dx: number;
  dy: number;
  straight: number;
  slow: number;
  slowT: number;
  glueT: number;
  freezeT: number;
  stunT: number;
  markT: number;
  mark: number;
  bull: boolean;
  wetT: number;
  dot: number;
  dotT: number;
  hasteT: number;
  /** Underground or mid-leap time left. */
  under: number;
  leap: number;
  fromX: number;
  fromY: number;
  /** Kind-specific counters. */
  timer: number;
  charges: number;
  phase: number;
  /** Flyers: progress 0..1 from the start to the toy box. */
  flight: number;
  startX: number;
  startY: number;
  alive: boolean;
  /** Seconds since it last took a hit, for the health bar flash. */
  hurt: number;
}

/** What a shot carries, fixed at the moment it leaves the tower. */
export interface Payload {
  damage: number;
  pierce: number;
  splash: number;
  slow: number;
  slowTime: number;
  dot: number;
  mark: number;
  bull: boolean;
  freeze: number;
  stun: number;
  under: boolean;
}

export interface Shot {
  kind: TowerKind;
  tower: number;
  load: Payload;
  x: number;
  y: number;
  tx: number;
  ty: number;
  target: number;
  /** Seconds flown and total for lobbed shots. */
  t: number;
  dur: number;
  lob: boolean;
  alive: boolean;
}

export interface Spawn {
  kind: EnemyKind;
  at: number;
  entry: number;
}

export type SimEvent =
  | { t: 'shot'; kind: TowerKind; branch: Branch | null; x: number; y: number }
  | { t: 'hit'; kind: TowerKind; x: number; y: number }
  | { t: 'splash'; kind: TowerKind; x: number; y: number; r: number }
  | { t: 'zap'; points: number[] }
  | { t: 'beam'; x: number; y: number; tx: number; ty: number }
  | { t: 'shield'; x: number; y: number }
  | { t: 'die'; kind: EnemyKind; x: number; y: number; reward: number }
  | { t: 'leak'; kind: EnemyKind; damage: number; x: number; y: number }
  | { t: 'spawn'; kind: EnemyKind; x: number; y: number }
  | { t: 'boss'; kind: EnemyKind }
  | { t: 'bell'; x: number; y: number }
  | { t: 'tune'; x: number; y: number }
  | { t: 'wind'; x: number; y: number }
  | { t: 'burrow'; x: number; y: number }
  | { t: 'hop'; x: number; y: number }
  | { t: 'crush'; x: number; y: number }
  | { t: 'heal'; x: number; y: number }
  | { t: 'cleared'; wave: number; bonus: number };

export type Phase = 'build' | 'wave' | 'won' | 'lost';
