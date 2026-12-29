// What a boss contraption is made of. It is drawn behind its targets, loses
// ornaments as it is hurt and keeps its own covers over what hides.

import type { DrillRun } from '../../core/drill';
import type { Target, Vec } from '../../core/types';
import type { Ctx } from '../kit';

export interface MachineState {
  phase: number;
  /** Animation time; holds still when the player asked for less motion. */
  t: number;
  /** 0..1 of the current phase's machinery broken. */
  damage: number;
  /** 0..1 across the whole fight. */
  ruin: number;
  /** Seconds since one of its parts was last struck. */
  since: number;
  /** Where the sights are, for eyes that follow them. */
  aim: Vec;
  run: DrillRun;
}

/** A piece bolted on until the damage shakes it loose. */
export interface Part {
  /** Comes off once the phase's damage reaches this. */
  at: number;
  place(s: MachineState): readonly [number, number, number?];
  /** Painted about its own centre, so it can tumble. */
  draw(ctx: Ctx): void;
}

export interface Machine {
  draw(ctx: Ctx, s: MachineState): void;
  parts(phase: number): readonly Part[];
  /** Places steam escapes from once a phase is hurt. */
  vents(phase: number): ReadonlyArray<readonly [number, number]>;
  /** The cover over a target that hides: `front` is drawn over it. */
  shutter(
    ctx: Ctx,
    target: Target,
    x: number,
    y: number,
    open: number,
    front: boolean
  ): void;
  /** What tumbles off when one of its targets is destroyed. */
  shed?(target: Target, phase: number): ((ctx: Ctx) => void) | null;
}

export const still =
  (x: number, y: number, angle = 0) =>
  () =>
    [x, y, angle] as const;
