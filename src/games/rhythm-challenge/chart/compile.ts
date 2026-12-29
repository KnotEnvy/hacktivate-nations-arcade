/**
 * Charts are cut from the song's own events. Each difficulty says which parts
 * of the arrangement it listens to and how fast a hand may be asked to move;
 * sections add hints (break down to the drums, double the bass line).
 */
import type {
  DrumEvent,
  NoteEvent,
  SectionSpan,
  Timeline,
} from '../content/compile';
import {
  handOf,
  LANES,
  type ChartNote,
  type Difficulty,
  type NoteKind,
  type SlideStep,
} from './types';

export interface ChartRules {
  /** Shortest time between two separate strikes. */
  minGap: number;
  /** Shortest time before one lane is asked for again. */
  jackGap: number;
  /** Most strikes in any two seconds. */
  cap: number;
  /** Sparse passages are topped up from the rhythm section to this many. */
  fill: number;
  /** Melody notes at least this many beats long are held. */
  holdBeats: number;
  slides: boolean;
  /** Offbeat positions (fractions of a beat) finer than this are skipped. */
  finestBeat: number;
}

export const RULES: Record<Difficulty, ChartRules> = {
  easy: {
    minGap: 0.4,
    jackGap: 0.5,
    cap: 4,
    fill: 0,
    holdBeats: 2,
    slides: false,
    finestBeat: 0.5,
  },
  normal: {
    minGap: 0.17,
    jackGap: 0.28,
    cap: 8,
    fill: 5,
    holdBeats: 1.5,
    slides: true,
    finestBeat: 0.25,
  },
  hard: {
    minGap: 0.085,
    jackGap: 0.16,
    cap: 15,
    fill: 9,
    holdBeats: 1.5,
    slides: true,
    finestBeat: 0.25,
  },
};

/** Time a hand needs after letting go before it can strike again. */
const REGRIP = 0.08;
const PHRASE_BEATS = 8;
/** Onsets weighted below this only fill gaps. */
const BACKING = 0.28;

interface Onset {
  t: number;
  lead?: NoteEvent;
  bass?: NoteEvent;
  comp?: NoteEvent;
  drums: Set<string>;
  weight: number;
}

interface Draft {
  t: number;
  lane: number;
  kind: NoteKind;
  end: number;
  path: SlideStep[];
  accent: boolean;
  chord: boolean;
  /** Second note of a chord: dropped first when hands are full. */
  partner: boolean;
}

const key = (t: number) => Math.round(t * 1000);

function sourceWeight(
  onset: Onset,
  difficulty: Difficulty,
  span: SectionSpan
): number {
  const easy = difficulty === 'easy';
  const hard = difficulty === 'hard';
  const hint = span.hint;
  const lift = hint.drums ? 0.4 : 0;
  let weight = 0;
  const take = (w: number) => (weight = Math.max(weight, w));
  if (onset.lead) take(onset.lead.accent ? 1.5 : 1);
  if (onset.drums.has('crash')) take(easy ? 0.85 : 0.95);
  if (onset.drums.has('snare') || onset.drums.has('clap')) {
    take((hard ? 0.8 : easy ? 0.4 : 0.55) + lift);
  }
  if (onset.drums.has('kick')) {
    take((hard ? 0.72 : easy ? 0.35 : 0.42) + lift);
  }
  if (onset.drums.has('tom') || onset.drums.has('tomLow')) {
    take(hard ? 0.7 : easy ? 0 : 0.45);
  }
  if (onset.drums.has('rim') && hint.drums) take(easy ? 0.45 : 0.6);
  if (onset.bass && hint.bass && !easy) take(hard ? 0.68 : 0.48);
  if (onset.comp && hint.comp && hard) take(0.6);
  if (onset.drums.has('hat') && hint.hats && hard) take(0.3);
  return weight;
}

/** Anything the band is playing can top up a quiet passage. */
const isBacking = (onset: Onset): boolean =>
  Boolean(onset.bass || onset.comp) ||
  ['hat', 'open', 'ride', 'shaker', 'rim', 'cowbell'].some(k =>
    onset.drums.has(k)
  );

function gather(
  timeline: Timeline,
  span: SectionSpan,
  difficulty: Difficulty
): Onset[] {
  const onsets = new Map<number, Onset>();
  const at = (t: number) => {
    let onset = onsets.get(key(t));
    if (!onset) {
      onset = { t, drums: new Set(), weight: 0 };
      onsets.set(key(t), onset);
    }
    return onset;
  };
  for (const e of timeline.events) {
    if (e.t < span.start - 1e-6 || e.t >= span.end - 1e-6) continue;
    if (e.type === 'drum') at(e.t).drums.add((e as DrumEvent).kind);
    else if (e.voice === 'lead') at(e.t).lead = e;
    else if (e.voice === 'bass') at(e.t).bass = e;
    else if (e.voice === 'comp') at(e.t).comp = e;
  }
  const rules = RULES[difficulty];
  const out: Onset[] = [];
  for (const onset of onsets.values()) {
    const beats = (onset.t - span.start) / span.beat;
    const part = beats - Math.floor(beats + 1e-6);
    // Swung steps sit a little late of the grid, so allow them some slack.
    const onGrid = (size: number) => {
      const off = part % size;
      return Math.min(off, size - off) < 0.07;
    };
    const coarse = onGrid(rules.finestBeat) || onGrid(1 / 3);
    if (difficulty === 'easy' && !(onGrid(0.5) || (part > 0.6 && onset.lead))) {
      continue;
    }
    if (difficulty !== 'easy' && !coarse && !onset.lead) continue;
    let weight = sourceWeight(onset, difficulty, span);
    if (weight <= 0) {
      const fine =
        difficulty === 'hard' ? coarse : onGrid(0.5) || onGrid(1 / 3);
      if (!rules.fill || !fine || !isBacking(onset)) continue;
      weight = onset.bass || onset.comp ? 0.15 : 0.08;
    }
    if (onGrid(1)) weight += 0.3;
    else if (onGrid(0.5)) weight += 0.12;
    onset.weight = weight;
    out.push(onset);
  }
  return out;
}

/** Would adding `t` put more than `limit` strikes in some two seconds? */
function crowded(kept: number[], t: number, limit: number): boolean {
  const near = kept.filter(o => Math.abs(o - t) < 2);
  near.push(t);
  near.sort((a, b) => a - b);
  return near.some(
    (from, i) =>
      from <= t &&
      near[i + limit] !== undefined &&
      near[i + limit] < from + 2 - 1e-4
  );
}

/** Keep the strongest onsets that leave the hands time to move. */
function select(onsets: Onset[], rules: ChartRules): Onset[] {
  const ranked = [...onsets].sort((a, b) => b.weight - a.weight || a.t - b.t);
  const kept: Onset[] = [];
  const times: number[] = [];
  for (const onset of ranked) {
    if (times.some(o => Math.abs(o - onset.t) < rules.minGap - 1e-4)) continue;
    const limit = onset.weight < BACKING ? rules.fill : rules.cap;
    if (crowded(times, onset.t, limit)) continue;
    kept.push(onset);
    times.push(onset.t);
  }
  return kept.sort((a, b) => a.t - b.t);
}

const reflect = (lane: number): number =>
  lane < 0 ? -lane : lane >= LANES ? 2 * (LANES - 1) - lane : lane;

const stepFor = (interval: number): number =>
  Math.sign(interval) * (Math.abs(interval) >= 5 ? 2 : 1);

function chordWanted(
  onset: Onset,
  difficulty: Difficulty,
  span: SectionSpan
): boolean {
  const crash = onset.drums.has('crash');
  const accent = onset.lead?.accent ?? false;
  if (difficulty === 'easy') return crash && accent;
  if (accent || crash) return true;
  return (
    difficulty === 'hard' &&
    Boolean(span.hint.backbeatChords) &&
    Boolean(onset.lead) &&
    (onset.drums.has('snare') || onset.drums.has('clap'))
  );
}

function draftSection(
  timeline: Timeline,
  span: SectionSpan,
  difficulty: Difficulty,
  lanes: string | undefined
): Draft[] {
  const rules = RULES[difficulty];
  const onsets = select(gather(timeline, span, difficulty), rules);
  const melody = timeline.events.filter(
    (e): e is NoteEvent =>
      e.type === 'note' &&
      e.voice === 'lead' &&
      e.t >= span.start - 1e-6 &&
      e.t < span.end - 1e-6
  );
  const low = Math.min(...melody.map(n => n.midi), 127);
  const high = Math.max(...melody.map(n => n.midi), low + 1);
  const drafts: Draft[] = [];

  let phrase = -1;
  let lane = 0;
  let midi: number | null = null;
  let last = -Infinity;
  let kicks = 0;
  let snares = 0;
  let hats = 0;
  let consumedUntil = -Infinity;
  let index = 0;

  for (const onset of onsets) {
    if (onset.lead && onset.t <= consumedUntil) continue;
    const p = Math.floor(
      (onset.t - span.start) / span.beat / PHRASE_BEATS + 1e-6
    );
    if (p !== phrase) {
      phrase = p;
      midi = null;
      kicks = snares = hats = 0;
    }
    const gap = onset.t - last;
    let next: number;
    const lead = onset.lead;
    if (lead) {
      if (midi === null) {
        next = Math.round(((lead.midi - low) / (high - low)) * (LANES - 1));
      } else if (lead.midi === midi) {
        next = gap >= rules.jackGap ? lane : lane ^ 1;
      } else {
        next = reflect(lane + stepFor(lead.midi - midi));
        if (next === lane && gap < rules.jackGap) next = lane ^ 1;
      }
      midi = lead.midi;
    } else if (onset.drums.has('crash')) {
      next = 0;
    } else if (onset.drums.has('snare') || onset.drums.has('clap')) {
      next = 2 + (snares++ % 2);
    } else if (onset.drums.has('kick')) {
      next = 1 - (kicks++ % 2);
    } else if (onset.drums.has('tom')) {
      next = 2;
    } else if (onset.drums.has('tomLow')) {
      next = 1;
    } else if (onset.weight >= BACKING && onset.bass) {
      next = onset.bass.midi % 12 < 6 ? 0 : 1;
    } else if (onset.weight >= BACKING && onset.comp) {
      next = 2 + (snares++ % 2);
    } else {
      // Fill-ins rock between the two hands.
      next = [1, 2, 0, 3][hats++ % 4];
    }
    if (lanes) next = Number(lanes[index % lanes.length]);
    index++;
    lane = next;
    last = onset.t;

    const draft: Draft = {
      t: onset.t,
      lane,
      kind: 'tap',
      end: onset.t,
      path: [],
      accent: lead?.accent ?? onset.drums.has('crash'),
      chord: false,
      partner: false,
    };

    if (lead) {
      const release = Math.min(span.beat * 0.25, 0.14);
      const following = melody[melody.indexOf(lead) + 1];
      if (
        lead.slide &&
        rules.slides &&
        following &&
        following.t - lead.t > 0.25
      ) {
        let target = reflect(lane + stepFor(following.midi - lead.midi || 1));
        if (target === lane) target = lane ^ 1;
        draft.kind = 'slide';
        draft.path = [{ t: following.t, lane: target }];
        draft.end = following.t + Math.max(0.3, following.dur * 0.85 - release);
        consumedUntil = draft.end;
        lane = target;
        midi = following.midi;
      } else if (
        lead.dur >= rules.holdBeats * span.beat - 1e-3 &&
        lead.dur - release >= 0.3
      ) {
        draft.kind = 'hold';
        draft.end = onset.t + lead.dur - release;
      }
    }
    drafts.push(draft);

    if (draft.kind === 'tap' && chordWanted(onset, difficulty, span)) {
      drafts.push({ ...draft, lane: LANES - 1 - draft.lane, partner: true });
    }
  }
  return drafts;
}

interface Busy {
  from: number;
  to: number;
}

/**
 * Last pass over the whole song: one job per hand at a time, no lane hammered
 * faster than the difficulty allows. Notes that cannot be placed are dropped.
 */
export class Fairness {
  private readonly busy: Busy[][] = [[], []];
  private readonly laneLast: number[] = Array(LANES).fill(-Infinity);
  private readonly handLast: number[] = [-Infinity, -Infinity];

  constructor(private readonly difficulty: Difficulty) {}

  private handFree(hand: number, from: number, to: number): boolean {
    return this.busy[hand].every(
      b => to < b.from - REGRIP || from >= b.to + REGRIP
    );
  }

  private allows(lane: number, from: number, to: number): boolean {
    const hand = handOf(lane);
    if (from - this.laneLast[lane] < RULES[this.difficulty].jackGap - 1e-4) {
      return false;
    }
    if (Math.abs(from - this.handLast[hand]) < 1e-3) return false;
    // Beginners never tap while the other hand is holding.
    const hands = this.difficulty === 'easy' ? [0, 1] : [hand];
    return hands.every(h => this.handFree(h, from, to));
  }

  private occupy(lane: number, from: number, to: number): void {
    const hand = handOf(lane);
    this.laneLast[lane] = to;
    this.handLast[hand] = from;
    if (to > from) this.busy[hand].push({ from, to });
    this.busy[hand] = this.busy[hand].filter(b => b.to > from - 4);
  }

  /** Returns the note as it can be played, or null. */
  place(draft: Draft): Draft | null {
    const lane = draft.lane;
    const order = [lane, lane ^ 1, LANES - 1 - lane, (LANES - 1 - lane) ^ 1];
    if (draft.partner) {
      const open = order.find(l => this.allows(l, draft.t, draft.t));
      if (open === undefined) return null;
      this.occupy(open, draft.t, draft.t);
      return { ...draft, lane: open };
    }
    for (const candidate of order) {
      const step = draft.path[0];
      const headEnd = step ? step.t : draft.end;
      if (!this.allows(candidate, draft.t, headEnd)) continue;
      if (!step) {
        this.occupy(candidate, draft.t, draft.end);
        return { ...draft, lane: candidate };
      }
      const target =
        step.lane === candidate ? candidate ^ 1 : (step.lane as number);
      const tailFree =
        handOf(target) === handOf(candidate) ||
        this.handFree(handOf(target), step.t, draft.end);
      if (!tailFree) continue;
      this.occupy(candidate, draft.t, step.t);
      this.occupy(target, step.t, draft.end);
      return {
        ...draft,
        lane: candidate,
        path: [{ t: step.t, lane: target }],
      };
    }
    return null;
  }
}

export interface ChartOptions {
  /** Authored lane order for a section's strikes, e.g. a tutorial intro. */
  lanes?: (span: SectionSpan) => string | undefined;
  /** Carry hand state across calls (endless mode adds a section at a time). */
  fairness?: Fairness;
  firstId?: number;
  /** Chart only these sections of the timeline. */
  spans?: SectionSpan[];
}

export function compileChart(
  timeline: Timeline,
  difficulty: Difficulty,
  options: ChartOptions = {}
): ChartNote[] {
  const fairness = options.fairness ?? new Fairness(difficulty);
  const drafts = (options.spans ?? timeline.sections).flatMap(span =>
    draftSection(timeline, span, difficulty, options.lanes?.(span))
  );
  drafts.sort((a, b) => a.t - b.t || Number(a.partner) - Number(b.partner));

  const placed: Draft[] = [];
  for (const draft of drafts) {
    const note = fairness.place(draft);
    if (!note) continue;
    const previous = placed[placed.length - 1];
    if (previous && Math.abs(previous.t - note.t) < 1e-3) {
      previous.chord = note.chord = true;
    }
    placed.push(note);
  }

  let id = options.firstId ?? 0;
  return placed.map(({ t, lane, kind, end, path, accent, chord }) => ({
    id: id++,
    t,
    lane,
    kind,
    end: kind === 'tap' ? t : end,
    path,
    accent,
    chord,
  }));
}
