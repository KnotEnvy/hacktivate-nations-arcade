/** One play-through: a timeline, its chart, the judge and the running tally. */
import {
  handOf,
  LANES,
  unitsOf,
  type ChartNote,
  type Difficulty,
} from '../chart/types';
import type { SectionSpan, Timeline } from '../content/compile';
import { Judge, WINDOWS, type Verdict } from './judge';
import {
  addStray,
  addVerdict,
  newTally,
  scoreMultiplier,
  SONG_POINTS,
  type Modifiers,
  type ScoreContext,
  type Tally,
} from './score';

export type PerformanceKind = 'song' | 'endless' | 'practice';

export interface PerformanceSpec {
  kind: PerformanceKind;
  songId: string;
  difficulty: Difficulty;
  mods: Modifiers;
  timeline: Timeline;
  notes: ChartNote[];
  /** Endless mode: append the next block and return its notes. */
  feed?: () => ChartNote[];
}

/** Points per judged unit when the chart has no fixed length. */
const ENDLESS_UNIT_POINTS = 35;
/** Song seconds before the crowd can walk out. */
export const FAIL_GRACE = 18;
/** How far ahead the endless mix is built. */
const FEED_AHEAD = 8;

export function mirrorNotes(notes: ChartNote[]): ChartNote[] {
  const flip = (lane: number) => LANES - 1 - lane;
  return notes.map(n => ({
    ...n,
    lane: flip(n.lane),
    path: n.path.map(p => ({ t: p.t, lane: flip(p.lane) })),
  }));
}

export class Performance {
  readonly judge: Judge;
  readonly tally: Tally;
  readonly context: ScoreContext;
  failed = false;
  /** Blocks built so far in endless mode. */
  blocks = 1;

  constructor(readonly spec: PerformanceSpec) {
    const notes = spec.mods.mirror ? mirrorNotes(spec.notes) : spec.notes;
    this.judge = new Judge(notes, WINDOWS[spec.mods.timing]);
    this.tally = newTally(spec.kind === 'endless' ? 70 : 60);
    const multiplier = scoreMultiplier(spec.mods);
    this.context =
      spec.kind === 'endless'
        ? {
            difficulty: spec.difficulty,
            units: 1,
            points: ENDLESS_UNIT_POINTS * multiplier,
          }
        : {
            difficulty: spec.difficulty,
            units: notes.reduce((sum, n) => sum + unitsOf(n), 0),
            points: SONG_POINTS[spec.difficulty] * multiplier,
          };
  }

  get timeline(): Timeline {
    return this.spec.timeline;
  }

  private count(verdicts: Verdict[], t: number): Verdict[] {
    for (const v of verdicts) {
      addVerdict(this.tally, v.judgement, v.delta, this.context);
    }
    this.checkCrowd(t);
    return verdicts;
  }

  private checkCrowd(t: number): void {
    if (
      t >= FAIL_GRACE &&
      this.tally.crowd <= 0 &&
      this.spec.kind !== 'practice' &&
      !this.spec.mods.noFail
    ) {
      this.failed = true;
    }
  }

  /** A `free` strike that meets nothing costs nothing. */
  press(
    lane: number,
    t: number,
    free = false
  ): { verdicts: Verdict[]; stray: boolean } {
    const outcome = this.judge.press(lane, t);
    // Tapping along before the first note or after the last costs nothing.
    const states = this.judge.states;
    const live =
      states.length > 0 &&
      t > states[0].note.t - 0.5 &&
      t < states[states.length - 1].note.end + 0.5;
    const stray = outcome.stray && live && !free;
    if (stray) addStray(this.tally, this.context);
    return { verdicts: this.count(outcome.verdicts, t), stray };
  }

  release(lane: number, t: number): void {
    this.judge.release(lane, t);
  }

  update(t: number, isDown: (lane: number) => boolean): Verdict[] {
    if (this.spec.feed && t > this.timeline.end - FEED_AHEAD) {
      const notes = this.spec.feed();
      this.judge.append(this.spec.mods.mirror ? mirrorNotes(notes) : notes);
      this.blocks++;
    }
    return this.count(this.judge.update(t, isDown), t);
  }

  /** True once the last note is judged and the music has rung out. */
  over(t: number): boolean {
    return (
      !this.spec.feed && t > this.timeline.end + 0.8 && this.judge.finished
    );
  }

  section(t: number): SectionSpan | undefined {
    const sections = this.timeline.sections;
    for (let i = sections.length - 1; i >= 0; i--) {
      if (sections[i].start <= t) return sections[i];
    }
    return sections[0];
  }

  /** Which hands have a hold in progress, for the lane hints. */
  holding(): boolean[] {
    const out = [false, false];
    for (const state of this.judge.states) {
      if (state.status === 'holding') out[handOf(state.note.lane)] = true;
    }
    return out;
  }
}
