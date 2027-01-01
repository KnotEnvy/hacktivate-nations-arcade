export type BlockType = 'brick' | 'steel' | 'glass' | 'garden';
export type PowerUpType = 'slowmo' | 'widen' | 'perfect';
export type Quality = 'perfect' | 'good' | 'rough';
export type FailReason = 'miss' | 'lean';

export interface Floor {
  /** Centre without sway. */
  x: number;
  w: number;
  type: BlockType;
  perfect: boolean;
}

export interface FallingBlock {
  x: number;
  h: number;
  vy: number;
  w: number;
  type: BlockType;
}

export interface Piece {
  x: number;
  h: number;
  w: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  type: BlockType;
  life: number;
  /** Floor number, for matching colours. */
  index: number;
}

export interface Balloon {
  type: PowerUpType;
  /** Floor index it hangs beside. */
  floor: number;
  x: number;
}

export interface Wind {
  state: 'calm' | 'warn' | 'blow';
  timer: number;
  dir: 1 | -1;
}

export type RunEvent =
  | { type: 'drop'; block: BlockType }
  | {
      type: 'land';
      quality: Quality;
      streak: number;
      points: number;
      x: number;
      w: number;
      h: number;
      block: BlockType;
      precision: number;
      /** Barely caught: pays little, but always something. */
      sliver: boolean;
    }
  | { type: 'retry' }
  | { type: 'cut'; width: number; x: number; h: number }
  | { type: 'shatter'; x: number; h: number }
  | { type: 'grow'; amount: number; x: number; w: number; h: number }
  | { type: 'net' }
  | { type: 'fail'; reason: FailReason }
  | { type: 'biome'; index: number; bonus: number }
  | { type: 'balloon'; power: PowerUpType }
  | { type: 'power'; power: PowerUpType; x: number; h: number }
  | { type: 'hold' }
  | { type: 'job'; text: string; bonus: number }
  | { type: 'danger' }
  | { type: 'rescue' }
  | { type: 'creak' }
  | { type: 'gustWarn'; dir: 1 | -1 }
  | { type: 'gust'; dir: 1 | -1 };
