export type Difficulty = 'easy' | 'normal' | 'hard';

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];

export const LANES = 4;

/** Lanes 0-1 belong to the left hand (or thumb), 2-3 to the right. */
export const handOf = (lane: number): number => (lane < 2 ? 0 : 1);

export type NoteKind = 'tap' | 'hold' | 'slide';

export interface SlideStep {
  t: number;
  lane: number;
}

export interface ChartNote {
  id: number;
  t: number;
  lane: number;
  kind: NoteKind;
  /** Release time for holds and slides; equals `t` for taps. */
  end: number;
  /** Lane changes of a slide, in time order. */
  path: SlideStep[];
  accent: boolean;
  /** Struck together with another note. */
  chord: boolean;
}

/** The lane a held note occupies at `time`. */
export function laneAt(note: ChartNote, time: number): number {
  let lane = note.lane;
  for (const step of note.path) if (time >= step.t) lane = step.lane;
  return lane;
}

/** Every timed judgement a note asks of the player. */
export const unitsOf = (note: ChartNote): number =>
  note.kind === 'tap' ? 1 : 2 + note.path.length;
