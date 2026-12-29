/**
 * Judges strikes against a chart. All times are song seconds, already
 * corrected for output latency and the player's calibration.
 */
import { laneAt, type ChartNote } from '../chart/types';

export type Judgement = 'perfect' | 'great' | 'good' | 'miss';

export interface Windows {
  perfect: number;
  great: number;
  good: number;
  /** A strike this early spends the note as a miss, so mashing does not pay. */
  early: number;
}

export type Timing = 'relaxed' | 'standard' | 'strict';

export const WINDOWS: Record<Timing, Windows> = {
  relaxed: { perfect: 0.07, great: 0.125, good: 0.18, early: 0.24 },
  standard: { perfect: 0.045, great: 0.09, good: 0.135, early: 0.19 },
  strict: { perfect: 0.03, great: 0.06, good: 0.1, early: 0.15 },
};

/** How long a held lane may be let go before the hold breaks. */
const LIFT_GRACE = 0.11;
/** Letting go this close to the end of a hold still completes it. */
const TAIL_GRACE = 0.16;

export interface Verdict {
  note: ChartNote;
  judgement: Judgement;
  /** Seconds off the beat; negative is early. Zero for holds and misses. */
  delta: number;
  part: 'head' | 'step' | 'tail';
  lane: number;
}

export interface NoteState {
  note: ChartNote;
  status: 'waiting' | 'holding' | 'done';
  /** Index of the next slide step to judge. */
  step: number;
  /** When the held lane was let go, if it is up now. */
  liftedAt: number | null;
  /** How it ended, for drawing. */
  result: 'hit' | 'broken' | 'missed' | null;
  /** Holds are not checked before this (resume after a pause). */
  graceUntil: number;
}

export interface PressOutcome {
  verdicts: Verdict[];
  /** The strike met nothing. */
  stray: boolean;
}

export class Judge {
  readonly states: NoteState[] = [];
  private first = 0;

  constructor(
    notes: ChartNote[],
    private readonly windows: Windows
  ) {
    this.append(notes);
  }

  append(notes: ChartNote[]): void {
    for (const note of notes) {
      this.states.push({
        note,
        status: 'waiting',
        step: 0,
        liftedAt: null,
        result: null,
        graceUntil: 0,
      });
    }
  }

  /** Index of the earliest note that can still matter. */
  get cursor(): number {
    return this.first;
  }

  get finished(): boolean {
    return this.states.every(s => s.status === 'done');
  }

  private grade(delta: number): Judgement {
    const off = Math.abs(delta);
    if (off <= this.windows.perfect) return 'perfect';
    if (off <= this.windows.great) return 'great';
    return 'good';
  }

  /** Everything a note still owed is a miss. */
  private fail(
    state: NoteState,
    from: 'head' | 'step' | 'tail',
    lane: number,
    delta = 0
  ): Verdict[] {
    const { note } = state;
    state.status = 'done';
    state.result = from === 'head' ? 'missed' : 'broken';
    const verdict = (part: Verdict['part']): Verdict => ({
      note,
      judgement: 'miss',
      delta,
      part,
      lane,
    });
    if (note.kind === 'tap') return [verdict('head')];
    const steps = note.path.length - state.step;
    const out: Verdict[] = [];
    if (from === 'head') out.push(verdict('head'));
    for (let i = 0; i < steps; i++) out.push(verdict('step'));
    out.push(verdict('tail'));
    return out;
  }

  private strike(state: NoteState, delta: number): Verdict {
    const { note } = state;
    if (note.kind === 'tap') {
      state.status = 'done';
      state.result = 'hit';
    } else {
      state.status = 'holding';
      state.liftedAt = null;
    }
    return {
      note,
      judgement: this.grade(delta),
      delta,
      part: 'head',
      lane: note.lane,
    };
  }

  press(lane: number, t: number): PressOutcome {
    const w = this.windows;

    // A slide waiting to turn into this lane takes the strike first.
    for (let i = this.first; i < this.states.length; i++) {
      const state = this.states[i];
      if (state.note.t > t + w.early) break;
      if (state.status !== 'holding') continue;
      const step = state.note.path[state.step];
      if (step && step.lane === lane && Math.abs(t - step.t) <= w.good) {
        state.step++;
        state.liftedAt = null;
        const delta = t - step.t;
        return {
          verdicts: [
            {
              note: state.note,
              judgement: Math.abs(delta) <= w.great ? 'perfect' : 'great',
              delta,
              part: 'step',
              lane,
            },
          ],
          stray: false,
        };
      }
      // Taking a hold back up keeps it alive. Near its end the strike belongs
      // to whatever comes next.
      if (laneAt(state.note, t) === lane && t < state.note.end - TAIL_GRACE) {
        state.liftedAt = null;
        return { verdicts: [], stray: false };
      }
    }

    for (let i = this.first; i < this.states.length; i++) {
      const state = this.states[i];
      const { note } = state;
      if (note.t > t + w.early) break;
      if (state.status !== 'waiting' || note.lane !== lane) continue;
      if (note.t < t - w.good) continue;
      const delta = t - note.t;
      if (delta < -w.good) {
        return {
          verdicts: this.fail(state, 'head', lane, delta),
          stray: false,
        };
      }
      return { verdicts: [this.strike(state, delta)], stray: false };
    }
    return { verdicts: [], stray: true };
  }

  release(lane: number, t: number): void {
    for (let i = this.first; i < this.states.length; i++) {
      const state = this.states[i];
      if (state.note.t > t + this.windows.early) break;
      if (state.status === 'holding' && laneAt(state.note, t) === lane) {
        state.liftedAt ??= t;
      }
    }
  }

  /** Advance to `t`: expire unhit notes and follow holds and slides. */
  update(t: number, isDown: (lane: number) => boolean): Verdict[] {
    const w = this.windows;
    const out: Verdict[] = [];
    for (let i = this.first; i < this.states.length; i++) {
      const state = this.states[i];
      const { note } = state;
      if (note.t > t + w.early) break;
      if (state.status === 'waiting') {
        if (t > note.t + w.good) {
          out.push(...this.fail(state, 'head', note.lane));
        }
      } else if (state.status === 'holding') {
        this.follow(state, t, isDown, out);
      }
    }
    while (
      this.first < this.states.length &&
      this.states[this.first].status === 'done'
    ) {
      this.first++;
    }
    return out;
  }

  private follow(
    state: NoteState,
    t: number,
    isDown: (lane: number) => boolean,
    out: Verdict[]
  ): void {
    const w = this.windows;
    const { note } = state;
    const step = note.path[state.step];
    if (step && t > step.t + w.good) {
      if (!isDown(step.lane) && t >= state.graceUntil) {
        out.push(...this.fail(state, 'step', step.lane));
        return;
      }
      state.step++;
      state.liftedAt = null;
      out.push({
        note,
        judgement: 'great',
        delta: 0,
        part: 'step',
        lane: step.lane,
      });
    }

    const next = note.path[state.step];
    const turning = next !== undefined && t > next.t - w.good;
    const lane = next && t >= next.t ? next.lane : laneAt(note, t);
    if (!turning && t >= state.graceUntil && t < note.end - TAIL_GRACE) {
      if (isDown(lane)) {
        state.liftedAt = null;
      } else {
        state.liftedAt ??= t;
        if (t - state.liftedAt > LIFT_GRACE) {
          out.push(...this.fail(state, 'tail', lane));
          return;
        }
      }
    }
    const letGoLate =
      state.liftedAt !== null && state.liftedAt >= note.end - TAIL_GRACE;
    if (note.path.length === state.step && (t >= note.end || letGoLate)) {
      state.status = 'done';
      state.result = 'hit';
      out.push({
        note,
        judgement: 'perfect',
        delta: 0,
        part: 'tail',
        lane,
      });
    }
  }

  /** After a rewind, give the player a moment to take up held lanes again. */
  regrip(until: number): void {
    for (let i = this.first; i < this.states.length; i++) {
      const state = this.states[i];
      if (state.status === 'holding') {
        state.graceUntil = until;
        state.liftedAt = null;
      }
    }
  }
}
