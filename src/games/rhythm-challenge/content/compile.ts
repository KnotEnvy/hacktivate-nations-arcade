import { chordTones, parseBar, parseChord, type Chord } from './theory';
import type {
  ChartHint,
  DrumKind,
  DrumPattern,
  SectionDef,
  SectionKind,
  SongDef,
} from './types';

export type Voice = 'lead' | 'bass' | 'comp' | 'pad' | 'arp';

export interface NoteEvent {
  type: 'note';
  voice: Voice;
  t: number;
  dur: number;
  midi: number;
  vel: number;
  accent: boolean;
  slide: boolean;
  /** Which song's instruments play it. */
  song: string;
}

export interface DrumEvent {
  type: 'drum';
  kind: DrumKind;
  t: number;
  vel: number;
  fill: boolean;
  song: string;
}

export type SongEvent = NoteEvent | DrumEvent;

export interface SectionSpan {
  id: string;
  kind: SectionKind;
  label: string;
  start: number;
  end: number;
  beat: number;
  hint: ChartHint;
  songId: string;
}

export interface Bar {
  t: number;
  dur: number;
  chord: Chord;
}

export interface Beat {
  t: number;
  down: boolean;
}

export interface Timeline {
  events: SongEvent[];
  sections: SectionSpan[];
  bars: Bar[];
  beats: Beat[];
  /** Seconds at which the last bar ends. */
  end: number;
}

export const emptyTimeline = (): Timeline => ({
  events: [],
  sections: [],
  bars: [],
  beats: [],
  end: 0,
});

export const barSteps = (song: SongDef): number =>
  song.beatsPerBar * song.stepsPerBeat;

export const beatSeconds = (song: SongDef, rate = 1): number =>
  60 / song.bpm / rate;

export const barSeconds = (song: SongDef, rate = 1): number =>
  beatSeconds(song, rate) * song.beatsPerBar;

const DRUM_LANES: (keyof DrumPattern)[] = [
  'kick',
  'snare',
  'clap',
  'rim',
  'hat',
  'ride',
  'tom',
  'tomLow',
  'shaker',
  'cowbell',
];

/** The slice of a repeating pattern that belongs to bar `index`. */
function patternBar(pattern: string, index: number, steps: number): string {
  if (pattern.length % steps !== 0) {
    throw new Error(`Pattern "${pattern}" is not a multiple of ${steps} steps`);
  }
  const bars = pattern.length / steps;
  const at = (index % bars) * steps;
  return pattern.slice(at, at + steps);
}

interface SectionOptions {
  /** Seconds at which the section starts. */
  at: number;
  rate?: number;
  transpose?: number;
  /** Where the bass should head when the section ends. */
  nextChord?: Chord;
}

const sectionChords = (section: SectionDef): Chord[][] =>
  section.chords
    .trim()
    .split(/\s+/)
    .map(bar => bar.split(',').map(parseChord));

export const firstChord = (section: SectionDef): Chord =>
  sectionChords(section)[0][0];

/** Appends one pass of a section to `out`. */
export function appendSection(
  out: Timeline,
  song: SongDef,
  sectionId: string,
  kind: SectionKind,
  label: string,
  { at, rate = 1, transpose = 0, nextChord }: SectionOptions
): void {
  const section = song.sections[sectionId];
  if (!section) throw new Error(`${song.id} has no section "${sectionId}"`);
  const steps = barSteps(song);
  const beat = beatSeconds(song, rate);
  const step = beat / song.stepsPerBeat;
  const chords = sectionChords(section);
  const bars = section.lead.length;
  if (chords.length !== bars) {
    throw new Error(
      `${song.id}/${sectionId}: ${chords.length} chords for ${bars} bars`
    );
  }
  const shift = (chord: Chord): Chord => ({
    ...chord,
    root: (chord.root + transpose + 120) % 12,
  });
  const swung = (stepInBar: number) =>
    song.swing && stepInBar % 2 === 1 ? song.swing * step : 0;

  const events: SongEvent[] = [];
  let lastLead: NoteEvent | null = null;

  for (let bar = 0; bar < bars; bar++) {
    const barStart = at + bar * steps * step;
    const barChords = chords[bar].map(shift);
    const chordAt = (s: number) =>
      barChords[Math.floor((s / steps) * barChords.length)];
    out.bars.push({ t: barStart, dur: steps * step, chord: barChords[0] });
    for (let b = 0; b < song.beatsPerBar; b++) {
      out.beats.push({ t: barStart + b * beat, down: b === 0 });
    }

    // Melody.
    let cursor = 0;
    for (const token of parseBar(section.lead[bar])) {
      const t = barStart + cursor * step + swung(cursor);
      if (token.tie) {
        if (lastLead) lastLead.dur += token.steps * step;
      } else if (token.midi !== null) {
        lastLead = {
          type: 'note',
          voice: 'lead',
          t,
          dur: token.steps * step,
          midi: token.midi + transpose,
          vel: token.accent ? 1 : 0.82,
          accent: token.accent,
          slide: token.slide,
          song: song.id,
        };
        events.push(lastLead);
      } else {
        lastLead = null;
      }
      cursor += token.steps;
    }
    if (cursor !== steps) {
      throw new Error(
        `${song.id}/${sectionId} bar ${bar + 1}: ${cursor} steps, wants ${steps}`
      );
    }

    // Drums.
    const isLast = bar === bars - 1;
    for (const lane of DRUM_LANES) {
      const fill = isLast ? section.fill?.[lane] : undefined;
      const pattern = fill ?? section.drums?.[lane];
      if (!pattern) continue;
      const cells = fill ? fill : patternBar(pattern, bar, steps);
      for (let s = 0; s < steps; s++) {
        const c = cells[s];
        if (c === '.' || c === undefined) continue;
        const kind: DrumKind = c === 'o' && lane === 'hat' ? 'open' : lane;
        const vel = c === 'X' ? 1 : c === 'g' ? 0.3 : 0.78;
        events.push({
          type: 'drum',
          kind,
          t: barStart + s * step + swung(s),
          vel,
          fill: Boolean(fill),
          song: song.id,
        });
      }
    }
    if (bar === 0 && section.crash) {
      events.push({
        type: 'drum',
        kind: 'crash',
        t: barStart,
        vel: 0.85,
        fill: false,
        song: song.id,
      });
    }

    // Bass.
    if (section.bass) {
      const cells = patternBar(section.bass, bar, steps);
      let last: NoteEvent | null = null;
      for (let s = 0; s < steps; s++) {
        const c = cells[s];
        if (c === '-') {
          if (last) last.dur += step;
          continue;
        }
        last = null;
        if (c === '.') continue;
        const chord = chordAt(s);
        const tones = chordTones(chord, 28);
        const root = tones[0];
        let midi = root;
        if (c === 'o') midi = root + 12;
        else if (c === 'f') midi = tones[2];
        else if (c === 't') midi = tones[1];
        else if (c === 's') midi = tones[3] ?? root + 12;
        else if (c === 'a') {
          const next =
            bar + 1 < bars ? shift(chords[bar + 1][0]) : (nextChord ?? chord);
          midi = chordTones(next, 28)[0] - 1;
        } else if (c !== 'r') {
          throw new Error(`Unknown bass step "${c}" in ${song.id}`);
        }
        last = {
          type: 'note',
          voice: 'bass',
          t: barStart + s * step + swung(s),
          dur: step,
          midi,
          vel: 0.85,
          accent: false,
          slide: false,
          song: song.id,
        };
        events.push(last);
      }
    }

    // Chord stabs.
    if (section.comp) {
      const cells = patternBar(section.comp, bar, steps);
      let last: NoteEvent[] = [];
      for (let s = 0; s < steps; s++) {
        const c = cells[s];
        if (c === '-') {
          for (const n of last) n.dur += step;
          continue;
        }
        last = [];
        if (c === '.') continue;
        last = chordTones(chordAt(s), 52).map(midi => ({
          type: 'note' as const,
          voice: 'comp' as const,
          t: barStart + s * step + swung(s),
          dur: step,
          midi,
          vel: c === 'X' ? 0.9 : 0.66,
          accent: c === 'X',
          slide: false,
          song: song.id,
        }));
        events.push(...last);
      }
    }

    if (section.arp) {
      const cells = patternBar(section.arp, bar, steps);
      for (let s = 0; s < steps; s++) {
        if (cells[s] === '.') continue;
        const tones = chordTones(chordAt(s), 64);
        const index = Number(cells[s]);
        const midi =
          tones[index % tones.length] + 12 * Math.floor(index / tones.length);
        events.push({
          type: 'note',
          voice: 'arp',
          t: barStart + s * step + swung(s),
          dur: step,
          midi,
          vel: 0.5,
          accent: false,
          slide: false,
          song: song.id,
        });
      }
    }

    if (section.pad) {
      const half = (steps * step) / barChords.length;
      barChords.forEach((chord, i) => {
        for (const midi of chordTones(chord, 48)) {
          events.push({
            type: 'note',
            voice: 'pad',
            t: barStart + i * half,
            dur: half,
            midi,
            vel: 0.5,
            accent: false,
            slide: false,
            song: song.id,
          });
        }
      });
    }
  }

  const end = at + bars * steps * step;
  if (section.level) for (const e of events) e.vel *= section.level;
  events.sort((a, b) => a.t - b.t);
  out.events.push(...events);
  out.sections.push({
    id: sectionId,
    kind,
    label,
    start: at,
    end,
    beat,
    hint: section.chart ?? {},
    songId: song.id,
  });
  out.end = end;
}

/** The whole arrangement. `rate` scales tempo for practice; pitch is unchanged. */
export function compileSong(song: SongDef, rate = 1): Timeline {
  const out = emptyTimeline();
  song.arrangement.forEach((step, i) => {
    const next = song.arrangement[i + 1];
    appendSection(out, song, step.section, step.kind, step.label, {
      at: out.end,
      rate,
      nextChord: next ? firstChord(song.sections[next.section]) : undefined,
    });
  });
  return out;
}
