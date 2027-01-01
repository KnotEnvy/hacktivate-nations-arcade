// How a tune is written down, and how a page of it becomes timed notes.
//
// Bars are split by "|". A bar's words share it evenly, so eight words are
// eighth notes and six are triplets. In every line "." holds the note before
// and "-" is silence.
//   line   scale degrees: 1..9, then ' up or , down an octave, # or b before
//   bass   chord tones: R 3 5 6 7 8, n (a step below the next root), N (that root)
//   arp    chord tones counted upward from the root: 1 2 3 4 5 ...
//   comp   x plays the whole chord, X leans on it
// "!" after a note is loud, "?" quiet. Drums use one letter a step: X x o -

import type { DrumName, VoiceName } from './voices';

export type Play = 'line' | 'bass' | 'arp' | 'comp';
export type Layer = 'bass' | 'drums' | 'melody' | 'chords' | 'arpeggio' | 'ambience';

export interface PartSpec {
  play: Play;
  voice: VoiceName;
  /** A second instrument that takes the part over on later rounds. */
  alt?: VoiceName;
  /** Octaves up or down. */
  octave?: number;
  /** Decibels against the other parts. */
  gain?: number;
  pan?: number;
  /** 0..1 into the room, and into the echo. */
  room?: number;
  echo?: number;
  /** Share of a note's written length that sounds. */
  gate?: number;
  /** Notes in each chord (comp). */
  notes?: number;
  /** Cuts in once the game's intensity reaches this. */
  from?: number;
  layer?: Layer;
  /** 0..1 of valve overdrive on the whole part. */
  drive?: number;
  /** Low-pass for the whole part, in Hz. */
  tone?: number;
}

export type Groove = Partial<Record<DrumName, string>>;

export interface Section {
  chords: string;
  drums?: Groove;
  /** One line of notation per part that plays here. */
  parts: Record<string, string>;
}

export interface Score {
  bpm: number;
  key: string;
  scale: readonly number[];
  /** Beats in a bar. 4 unless said. */
  meter?: number;
  /** 0 straight .. 1 full triplet, on eighths or sixteenths. */
  swing?: number;
  swingUnit?: 8 | 16;
  parts: Record<string, PartSpec>;
  /** Decibels for the whole kit, and for single drums. */
  kit?: { gain?: number; room?: number; from?: number; mix?: Partial<Record<DrumName, number>> };
  sections: Record<string, Section>;
  /** Sections in order, separated by commas: "A", "A -lead", "A lead^ bell=harp". */
  form: string;
  /** The order on every other round, so a long game is not one loop. */
  again: string;
  /** Replaces the groove in the last bar of a section that asks with "+fill". */
  fill?: Groove;
  space?: { seconds: number; dark: number; level?: number; echoBeats?: number; echoLevel?: number };
}

export interface Note {
  /** Beats from the top of the round. */
  at: number;
  beats: number;
  midi: number;
  /** 0..1 */
  velocity: number;
  part: string;
  voice: VoiceName;
}

export interface Hit {
  at: number;
  drum: DrumName;
  velocity: number;
}

export interface Round {
  beats: number;
  notes: Note[];
  hits: Hit[];
  /** The chord under each stretch, for stingers and for checking. */
  chords: ChordSpan[];
  sections: { name: string; at: number; beats: number }[];
}

export interface Chord {
  root: number;
  bass: number;
  /** Semitones above the root. */
  tones: readonly number[];
}
export interface ChordSpan extends Chord {
  at: number;
  beats: number;
}

const PITCHES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUALITIES: Record<string, readonly number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  5: [0, 7],
  6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  9: [0, 4, 7, 10, 14],
  m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '7sus4': [0, 5, 7, 10],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  aug: [0, 4, 8],
  '7b9': [0, 4, 7, 10, 13],
  'maj7#11': [0, 4, 7, 11, 18],
};

export function pitchClass(name: string): number {
  const base = PITCHES[name[0]];
  if (base === undefined) throw new Error(`No such note: ${name}`);
  const shift = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0;
  return (base + shift + 12) % 12;
}

export function parseChord(symbol: string): Chord {
  const match = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(symbol);
  const tones = match && QUALITIES[match[2]];
  if (!match || !tones) throw new Error(`No such chord: ${symbol}`);
  const root = pitchClass(match[1]);
  return { root, tones, bass: match[3] ? pitchClass(match[3]) : root };
}

const bars = (text: string): string[][] =>
  text
    .split('|')
    .map(bar => bar.trim().split(/\s+/).filter(Boolean))
    .filter(bar => bar.length > 0);

interface Word {
  at: number;
  beats: number;
  text: string;
  /** Position inside its bar. */
  beat: number;
}

/** Notation to words with their start and held length; cycles to fill `total` bars. */
function words(text: string, total: number, meter: number): Word[] {
  const written = bars(text);
  const out: Word[] = [];
  let open: Word | null = null;
  for (let bar = 0; bar < total; bar++) {
    const line = written[bar % written.length];
    const step = meter / line.length;
    line.forEach((word, i) => {
      if (word === '.') {
        if (open) open.beats += step;
      } else if (word === '-') {
        open = null;
      } else {
        open = { at: bar * meter + i * step, beats: step, text: word, beat: i * step };
        out.push(open);
      }
    });
  }
  return out;
}

/** Same numbers every time, so a track is the same track on every visit. */
function hash(a: number, b: number): number {
  let t = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35);
  t = Math.imul(t ^ (t >>> 13), 0x27d4eb2f);
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
}

const mod = (n: number, m: number): number => ((n % m) + m) % m;

interface FormStep {
  section: string;
  mute: Set<string>;
  raise: Map<string, number>;
  voices: Map<string, VoiceName>;
  fill: boolean;
}

export function parseForm(form: string): FormStep[] {
  return form.split(',').map(entry => {
    const [section, ...changes] = entry.trim().split(/\s+/);
    const step: FormStep = { section, mute: new Set(), raise: new Map(), voices: new Map(), fill: false };
    for (const change of changes) {
      if (change === '+fill') step.fill = true;
      else if (change.startsWith('-')) step.mute.add(change.slice(1));
      else if (change.endsWith('^')) step.raise.set(change.slice(0, -1), 1);
      else if (change.endsWith('_')) step.raise.set(change.slice(0, -1), -1);
      else if (change.includes('=')) {
        const [part, voice] = change.split('=');
        step.voices.set(part, voice as VoiceName);
      } else throw new Error(`Form does not understand "${change}"`);
    }
    return step;
  });
}

function degreeToMidi(text: string, tonic: number, scale: readonly number[]): number {
  const match = /^([#b]?)([1-9])([',]*)/.exec(text);
  if (!match) throw new Error(`Not a note: ${text}`);
  const step = Number(match[2]) - 1;
  let midi = tonic + scale[step % scale.length] + 12 * Math.floor(step / scale.length);
  if (match[1]) midi += match[1] === '#' ? 1 : -1;
  for (const mark of match[3]) midi += mark === "'" ? 12 : -12;
  return midi;
}

const BASS_STEPS: Record<string, number> = { 3: 1, 5: 2, 7: 3 };

/** The closest way to play the next chord from the last one. */
function voicing(chord: Chord, count: number, centre: number, last: readonly number[]): number[] {
  // With room for few notes the root goes first: the bass has it.
  let tones = [...chord.tones];
  if (tones.length > count) tones = tones.filter(tone => tone !== 0);
  if (tones.length > count) tones = tones.filter(tone => tone !== 7);
  tones = tones.slice(0, count);
  const classes = tones.map(tone => mod(chord.root + tone, 12)).sort((a, b) => a - b);
  let best: number[] = [];
  let bestCost = Infinity;
  for (let turn = 0; turn < classes.length * 3; turn++) {
    const octave = Math.floor(turn / classes.length) - 1;
    const notes = classes.map((_, i) => {
      const index = (turn % classes.length) + i;
      return classes[index % classes.length] + 12 * (Math.floor(index / classes.length) + octave + 5);
    });
    const mean = notes.reduce((sum, note) => sum + note, 0) / notes.length;
    let cost = Math.abs(mean - centre) * (last.length ? 0.45 : 1);
    if (last.length) {
      cost += notes.reduce((sum, note, i) => sum + Math.abs(note - last[Math.min(i, last.length - 1)]), 0) / notes.length;
    }
    if (cost < bestCost) {
      bestCost = cost;
      best = notes;
    }
  }
  return best;
}

/** Writes out one round of a score as timed notes. */
export function writeRound(score: Score, round: number): Round {
  const meter = score.meter ?? 4;
  const tonic = 60 + pitchClass(score.key) - (pitchClass(score.key) > 6 ? 12 : 0);
  const steps = parseForm(round % 2 === 0 ? score.form : score.again);
  const out: Round = { beats: 0, notes: [], hits: [], chords: [], sections: [] };
  const lastVoicing: Record<string, number[]> = {};
  const unit = score.swingUnit === 16 ? 0.5 : 1;
  const late = (score.swing ?? 0) / 6;
  const swing = (beat: number): number => {
    if (!late) return beat;
    const whole = Math.floor(beat / unit + 1e-6);
    const t = beat / unit - whole;
    const bent = t < 0.5 ? t * (1 + late * 2) : 0.5 + late + (t - 0.5) * (1 - late * 2);
    return (whole + bent) * unit;
  };
  // An instrument changes hands every second time through.
  const handOver = round % 4 >= 2;

  for (const step of steps) {
    const section = score.sections[step.section];
    if (!section) throw new Error(`No section ${step.section}`);
    const chordBars = bars(section.chords);
    const top = out.beats;
    const length = chordBars.length * meter;
    const spans: ChordSpan[] = [];
    chordBars.forEach((bar, index) =>
      bar.forEach((symbol, i) => {
        const beats = meter / bar.length;
        if (symbol === '.') spans[spans.length - 1].beats += beats;
        else spans.push({ ...parseChord(symbol), at: index * meter + i * beats, beats });
      })
    );
    const spanAt = (beat: number): number => {
      let found = 0;
      for (let i = 0; i < spans.length; i++) if (spans[i].at <= beat + 1e-6) found = i;
      return found;
    };
    out.chords.push(...spans.map(span => ({ ...span, at: span.at + top })));

    Object.entries(section.parts).forEach(([name, text], order) => {
      if (step.mute.has(name)) return;
      const part = score.parts[name];
      if (!part) throw new Error(`No part ${name}`);
      const voice = step.voices.get(name) ?? (handOver && part.alt ? part.alt : part.voice);
      const shift = 12 * ((part.octave ?? 0) + (step.raise.get(name) ?? 0));
      const gate = part.gate ?? (part.play === 'bass' ? 0.88 : 0.96);

      for (const word of words(text, chordBars.length, meter)) {
        const index = spanAt(word.at);
        const span = spans[index];
        const loud = word.text.includes('!') || word.text === 'X';
        const quiet = word.text.includes('?');
        const accent = word.beat === 0 ? 0.9 : word.beat % 1 === 0 ? 0.82 : 0.74;
        const feel = (hash(Math.round((top + word.at) * 48) + round * 977, order) - 0.5) * 0.1;
        const velocity = (loud ? 1 : quiet ? 0.5 : accent) + feel;
        const from = swing(word.at);
        const until = swing(word.at + word.beats);
        const add = (midi: number, offset = 0): void => {
          out.notes.push({
            at: top + from + offset,
            beats: Math.max(0.05, (until - from) * gate),
            midi,
            velocity,
            part: name,
            voice,
          });
        };
        const token = word.text.replace(/[!?]/g, '');

        if (part.play === 'line') {
          add(degreeToMidi(token, tonic, score.scale) + shift);
        } else if (part.play === 'bass') {
          const base = (pc: number): number => 31 + mod(pc - 31, 12);
          const kind = token[0];
          let midi: number;
          if (kind === 'n' || kind === 'N') {
            const next = spans[(index + 1) % spans.length];
            midi = base(next.bass) - (kind === 'n' ? 1 : 0);
          } else if (kind === 'R' || kind === '8') {
            midi = base(span.bass) + (kind === '8' ? 12 : 0);
          } else if (kind === '6') {
            midi = base(span.root) + 9;
          } else {
            const tone = span.tones[BASS_STEPS[kind]] ?? (kind === '7' ? 10 : span.tones[span.tones.length - 1]);
            if (BASS_STEPS[kind] === undefined) throw new Error(`Not a bass note: ${token}`);
            midi = base(span.root) + tone;
          }
          for (const mark of token.slice(1)) midi += mark === "'" ? 12 : mark === ',' ? -12 : 0;
          add(midi + shift);
        } else if (part.play === 'arp') {
          const count = span.tones.length;
          const index = Number(token[0]) - 1;
          if (!(index >= 0)) throw new Error(`Not an arpeggio note: ${token}`);
          const root = 55 + mod(span.root - 55, 12);
          const marks = (token.match(/'/g)?.length ?? 0) - (token.match(/,/g)?.length ?? 0);
          add(root + span.tones[index % count] + 12 * (Math.floor(index / count) + marks) + shift);
        } else {
          const notes = voicing(span, part.notes ?? 3, 62 + shift, lastVoicing[name] ?? []);
          lastVoicing[name] = notes;
          // A hand never lands quite all at once.
          notes.forEach((midi, i) => add(midi, i * 0.012));
        }
      }
    });

    if (!step.mute.has('drums')) {
      const lastBar = chordBars.length - 1;
      const play = (groove: Groove, first: number, last: number): void => {
        for (const [name, text] of Object.entries(groove)) {
          if (!text || step.mute.has(name)) continue;
          const lines = text.split('|').map(line => line.replace(/\s/g, ''));
          for (let bar = first; bar <= last; bar++) {
            const line = lines[bar % lines.length];
            const size = meter / line.length;
            for (let i = 0; i < line.length; i++) {
              const mark = line[i];
              if (mark === '-' || mark === '.') continue;
              const strength = mark === 'X' ? 1 : mark === 'x' ? 0.78 : 0.42;
              const at = bar * meter + i * size;
              out.hits.push({
                at: top + swing(at),
                drum: name as DrumName,
                velocity: strength * (0.94 + 0.12 * hash(Math.round((top + at) * 48) + round, name.length)),
              });
            }
          }
        }
      };
      const filled = step.fill && score.fill;
      if (section.drums) play(section.drums, 0, filled ? lastBar - 1 : lastBar);
      if (filled && score.fill) play(score.fill, lastBar, lastBar);
    }
    out.sections.push({ name: step.section, at: top, beats: length });
    out.beats += length;
  }
  out.notes.sort((a, b) => a.at - b.at);
  out.hits.sort((a, b) => a.at - b.at);
  return out;
}

/** A scene of the same game: the tune kept, its dress changed. */
export function restage(
  score: Score,
  change: Omit<Partial<Score>, 'parts' | 'sections'> & {
    parts?: Record<string, Partial<PartSpec>>;
    sections?: Record<string, Section>;
    /** Semitones to move the whole piece. */
    move?: number;
    /** A groove for every section that has drums. */
    drums?: Groove;
  }
): Score {
  const { parts = {}, sections = {}, move = 0, drums, ...rest } = change;
  const merged: Record<string, PartSpec> = { ...score.parts };
  for (const [name, spec] of Object.entries(parts)) {
    merged[name] = { ...merged[name], ...spec };
  }
  const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const shift = (name: string): string => names[mod(pitchClass(name) + move, 12)];
  const all: Record<string, Section> = {};
  for (const [name, section] of Object.entries(score.sections)) {
    all[name] = { ...section, drums: section.drums && (drums ?? section.drums) };
  }
  Object.assign(all, sections);
  for (const [name, section] of Object.entries(all)) {
    all[name] = {
      ...section,
      chords: move ? section.chords.replace(/[A-G][#b]?/g, shift) : section.chords,
    };
  }
  return { ...score, ...rest, key: shift(rest.key ?? score.key), parts: merged, sections: all };
}
