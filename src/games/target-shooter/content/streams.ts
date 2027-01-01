// The vocabulary drills are written in. A drill is a list of phases, each a
// handful of streams that keep putting targets on the range.

import type { Depth, Screen, Shutter, TargetKind } from '../core/types';

export interface ItemSpec {
  kind: TargetKind;
  depth: Depth;
  decoy?: boolean;
  hp?: number;
  /** Destroying every key target ends the phase. */
  key?: boolean;
  group?: string;
  order?: number;
  /** Ricochet direction for a deflector, radians. */
  angle?: number;
  shutter?: Shutter;
  /** Size multiplier on the kind's radius. */
  size?: number;
}

export interface FixedItem extends ItemSpec {
  x: number;
  y: number;
}

export interface SwingItem extends ItemSpec {
  px: number;
  py: number;
  len: number;
  amp: number;
  period: number;
  phase?: number;
}

export interface DriftItem extends ItemSpec {
  x: number;
  y: number;
  ax: number;
  ay: number;
  period: number;
  phase?: number;
}

export type Stream =
  | {
      type: 'rail';
      y: number;
      depth: Depth;
      /** px/s, negative runs right to left. */
      speed: number;
      accel?: number;
      gap: number;
      kinds: readonly TargetKind[];
      /** Share of targets painted as decoys. */
      decoys?: number;
      size?: number;
    }
  | {
      type: 'popup';
      slots: ReadonlyArray<readonly [number, number, Depth]>;
      every: number;
      hold: number;
      max: number;
      kinds: readonly TargetKind[];
      decoys?: number;
      /** Seconds a lamp warns before the target appears. */
      tell?: number;
      pairs?: boolean;
    }
  | {
      type: 'launch';
      every: number;
      depth: Depth;
      from: 'left' | 'right' | 'both';
      kinds: readonly TargetKind[];
      decoys?: number;
      burst?: number;
    }
  | {
      type: 'fixed';
      items: readonly FixedItem[];
      respawn: number;
      set?: boolean;
    }
  | { type: 'swing'; items: readonly SwingItem[]; respawn: number }
  | { type: 'drift'; items: readonly DriftItem[]; respawn: number }
  | {
      type: 'orbit';
      cx: number;
      cy: number;
      r: number;
      omega: number;
      items: readonly ItemSpec[];
      respawn: number;
    }
  | { type: 'stars'; every: number; hold: number };

export interface Phase {
  banner: string;
  streams: readonly Stream[];
  screens?: readonly Screen[];
}

export interface Wind {
  base: number;
  gust?: number;
  period?: number;
}

export interface DrillDef {
  id: string;
  name: string;
  /** One short line for the intro card. */
  blurb: string;
  /** One line of advice on the range, the first time the drill is played. */
  tip?: string;
  /** 0..4 */
  booth: number;
  boss?: boolean;
  /** Hits needed. Bosses count their key targets instead. */
  goal: number;
  /** Target time and hard time limit, seconds, for a mouse. */
  par: number;
  limit: number;
  shells: number;
  phases: readonly Phase[];
  wind?: Wind;
  /** Long range: far shots fall. */
  falls?: boolean;
  /** Only the lit bell counts, in order. */
  sequence?: boolean;
  /** Only ricochet hits count toward the goal. */
  banksOnly?: boolean;
  /** Bells throw the shot on, away from where they were struck. */
  bellsBank?: boolean;
}
