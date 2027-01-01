import type { Difficulty } from '../chart/types';

/** A song is data: bars of notes and patterns that `compile.ts` turns into timed events. */

export type DrumKind =
  | 'kick'
  | 'snare'
  | 'clap'
  | 'rim'
  | 'hat'
  | 'open'
  | 'ride'
  | 'crash'
  | 'tom'
  | 'tomLow'
  | 'shaker'
  | 'cowbell';

export type LeadPatch =
  | 'bell'
  | 'super'
  | 'reed'
  | 'flute'
  | 'guitar'
  | 'pluck'
  | 'fiddle'
  | 'chip'
  | 'brass';

export type BassPatch =
  | 'round'
  | 'synth'
  | 'upright'
  | 'nylon'
  | 'pick'
  | 'reese'
  | 'chip'
  | 'slap';

export type CompPatch =
  | 'epiano'
  | 'stab'
  | 'brass'
  | 'nylon'
  | 'power'
  | 'clav'
  | 'strum'
  | 'chip';

export type PadPatch = 'warm' | 'strings' | 'air' | 'drone';

export interface DrumPattern {
  kick?: string;
  snare?: string;
  clap?: string;
  rim?: string;
  hat?: string;
  ride?: string;
  tom?: string;
  tomLow?: string;
  shaker?: string;
  cowbell?: string;
}

export interface SectionDef {
  /** One chord per bar. Two chords in a bar are written "Am7,D7". */
  chords: string;
  /** One string per bar: "E5:4 r:2 G5:2!" (note:steps, ! accent, ~ slide on, + tie). */
  lead: string[];
  /** Cycled bar by bar. Patterns longer than a bar span several bars. */
  drums?: DrumPattern;
  /** Replaces those lanes of `drums` in the section's last bar. */
  fill?: DrumPattern;
  /** r root, o octave, f fifth, t third, s seventh, a approach next root, - hold. */
  bass?: string;
  /** x stab, X accented stab, - hold. */
  comp?: string;
  /** Digits index the chord's tones. */
  arp?: string;
  pad?: boolean;
  /** Loudness trim for the whole section. */
  level?: number;
  /** A crash on the section's first beat. */
  crash?: boolean;
  /** What the charts lean on besides the melody. */
  chart?: ChartHint;
  /** Authored lane order for the charted strikes, per difficulty. */
  lanes?: Partial<Record<Difficulty, string>>;
}

export interface ChartHint {
  /** Normal and Hard also tap the bass line. */
  bass?: boolean;
  /** Hard also taps the chord stabs. */
  comp?: boolean;
  /** Snare and kick matter as much as the melody (drum breaks, intros). */
  drums?: boolean;
  /** Hard may stream the hats. */
  hats?: boolean;
  /** Chord the backbeat on Hard (big choruses). */
  backbeatChords?: boolean;
}

export type SectionKind =
  | 'intro'
  | 'verse'
  | 'pre'
  | 'chorus'
  | 'bridge'
  | 'drop'
  | 'outro';

export interface ArrangementStep {
  section: string;
  kind: SectionKind;
  /** Shown in the HUD and the practice picker. */
  label: string;
}

export interface Palette {
  paper: string;
  inkA: string;
  inkB: string;
  /** The near-black where the two inks overprint. */
  over: string;
}

export type PosterMotif =
  | 'lantern'
  | 'neon'
  | 'kettle'
  | 'tide'
  | 'bloom'
  | 'courier'
  | 'harvest'
  | 'parade'
  | 'stairs';

export interface SongDef {
  id: string;
  title: string;
  artist: string;
  style: string;
  /** Beats per minute of the felt pulse (dotted quarter in 6/8). */
  bpm: number;
  beatsPerBar: number;
  stepsPerBeat: number;
  /** Fraction of a step that off-steps are pushed late. */
  swing?: number;
  /** Tonic pitch name and scale, used to tune hit sounds and remix transposition. */
  key: string;
  mode: 'major' | 'minor' | 'dorian';
  palette: Palette;
  motif: PosterMotif;
  /** Mix trim so every song lands at a similar loudness. */
  gain: number;
  lead: LeadPatch;
  bass: BassPatch;
  comp: CompPatch;
  pad: PadPatch;
  /** 1-10 per difficulty, shown on the song card. */
  level: { easy: number; normal: number; hard: number };
  sections: Record<string, SectionDef>;
  arrangement: ArrangementStep[];
}
