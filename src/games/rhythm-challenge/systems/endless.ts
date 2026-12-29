/**
 * The endless remix: sections from across the set list, pulled into one key
 * and pushed a little faster each time.
 */
import { createRng } from '@/games/shared/fx/juice';
import { compileChart, Fairness } from '../chart/compile';
import type { ChartNote, Difficulty } from '../chart/types';
import {
  appendSection,
  emptyTimeline,
  type Timeline,
} from '../content/compile';
import { pitchClass } from '../content/theory';
import type { ArrangementStep, SongDef } from '../content/types';

const LEAD_IN = 0;
const START_RATE = 0.9;
const RATE_STEP = 0.022;
const TOP_RATE = 1.28;
/** Nothing is pushed past this pulse, whatever its own tempo. */
const TOP_BPM = 188;

export interface Block {
  songId: string;
  label: string;
  start: number;
  bpm: number;
}

export class Remix {
  readonly timeline: Timeline = emptyTimeline();
  readonly blocks: Block[] = [];
  private readonly rng: () => number;
  private readonly fairness: Fairness;
  private nextId = 0;
  private home: number | null = null;

  constructor(
    private readonly songs: readonly SongDef[],
    private readonly difficulty: Difficulty,
    seed: number
  ) {
    this.rng = createRng(seed);
    this.fairness = new Fairness(difficulty);
  }

  private pick(): { song: SongDef; step: ArrangementStep } {
    const last = this.blocks[this.blocks.length - 1]?.songId;
    const songs = this.songs.filter(
      s => this.songs.length === 1 || s.id !== last
    );
    const song = songs[Math.floor(this.rng() * songs.length)];
    // The mix opens gently and leans on the big sections later.
    const wanted =
      this.blocks.length < 2
        ? ['verse']
        : ['verse', 'chorus', 'chorus', 'drop', 'drop', 'pre', 'bridge'];
    const steps = song.arrangement.filter(s => wanted.includes(s.kind));
    const step =
      steps[Math.floor(this.rng() * steps.length)] ?? song.arrangement[1];
    return { song, step };
  }

  /** Append one section and return the notes charted for it. */
  next(): ChartNote[] {
    const { song, step } = this.pick();
    const index = this.blocks.length;
    const rate = Math.min(
      TOP_RATE,
      START_RATE + index * RATE_STEP,
      TOP_BPM / song.bpm
    );
    const tonic = pitchClass(song.key);
    this.home ??= tonic;
    let transpose = (this.home - tonic + 12) % 12;
    if (transpose > 6) transpose -= 12;

    const at = index === 0 ? LEAD_IN : this.timeline.end;
    appendSection(this.timeline, song, step.section, step.kind, song.title, {
      at,
      rate,
      transpose,
    });
    const span = this.timeline.sections[this.timeline.sections.length - 1];
    this.blocks.push({
      songId: song.id,
      label: song.title,
      start: at,
      bpm: Math.round(song.bpm * rate),
    });
    const notes = compileChart(this.timeline, this.difficulty, {
      spans: [span],
      fairness: this.fairness,
      firstId: this.nextId,
    });
    this.nextId += notes.length;
    return notes;
  }
}
