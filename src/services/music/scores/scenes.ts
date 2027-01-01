// Games with more than one place to be: the game's own tune, dressed for each.

import { restage, type Score } from '../notation';
import { SCALES } from '../scales';
import { singingCrystal } from './adventure';
import { coastRoad, openCountry } from './arcade';

/** The same lines over other chords. */
const over = (score: Score, chords: Record<string, string>): Score['sections'] =>
  Object.fromEntries(
    Object.entries(chords).map(([name, line]) => [name, { ...score.sections[name], chords: line }])
  );

// ---- Endless Runner

export const emberCoast = restage(openCountry, {
  bpm: 152,
  move: -2,
  drums: { kick: 'x-----x-x-x-----', snare: '----x-------x-o-', hat: 'x-x-x-x-x-x-x-x-' },
  kit: { ...openCountry.kit, gain: -4.5 },
  parts: {
    bass: { gain: -6 },
    picking: { voice: 'muted', gain: -10, echo: 0.3 },
    strum: { voice: 'nylon', gain: -15.5 },
    lead: { voice: 'twang', alt: 'fiddle', octave: 0, gain: -3, echo: 0.3 },
    answer: { voice: 'steel', gain: -6 },
  },
  form: 'intro, b +fill, a +fill, c, b lead=fiddle +fill, a -lead, a +fill',
});

export const neonSkyline = restage(openCountry, {
  bpm: 146,
  move: 4,
  drums: { kick: 'x---x---x---x---', clap: '----x-------x---', hatOpen: '--x---x---x---x-', shaker: 'x-oxx-oxx-oxx-ox' },
  kit: { ...openCountry.kit, gain: -3.5 },
  parts: {
    bass: { voice: 'synthBass', gain: -3.5 },
    picking: { voice: 'thinPulse', gain: -13, echo: 0.35 },
    strum: { voice: 'glassKeys', gain: -16 },
    lead: { voice: 'wideLead', alt: 'synthLead', octave: 0, gain: -6, echo: 0.3 },
    answer: { voice: 'softLead', gain: -11.5, echo: 0.3 },
  },
  space: { seconds: 1.6, dark: 0.35, echoBeats: 0.75, echoLevel: 0.6 },
});

export const duneSea = restage(openCountry, {
  bpm: 144,
  scale: SCALES.desert,
  drums: { taiko: 'x-------x-x-----', congaHigh: '--x--x----x--x-x', tambourine: 'x-x-x-x-x-x-x-x-' },
  kit: { ...openCountry.kit, gain: -1 },
  parts: {
    bass: { voice: 'upright', gain: -6.5 },
    picking: { voice: 'koto', gain: -13.5 },
    strum: { voice: 'steel', gain: -16.5 },
    lead: { voice: 'recorder', alt: 'harmonica', octave: 1, gain: -10 },
    answer: { voice: 'cello', gain: -10 },
  },
  sections: over(openCountry, {
    intro: 'D | Cm | Gm | D',
    a: 'D | Cm | Eb | D | D | Cm | Eb | D',
    b: 'Gm | D | Gm | Cm | Eb | Gm | Eb | D',
    c: 'Gm | Gm | Eb | Eb | Cm | Cm | D | D',
  }),
  space: { seconds: 1.5, dark: 0.5, echoBeats: 0.75, echoLevel: 0.3 },
});

export const deepCanopy = restage(openCountry, {
  bpm: 142,
  move: -5,
  drums: { congaLow: 'x-----x-x-------', congaHigh: '---x-x----xx-x-x', shaker: 'x-xxx-xxx-xxx-xx', woodblock: '----x-------x-x-' },
  kit: { ...openCountry.kit, gain: 0 },
  parts: {
    bass: { voice: 'upright', gain: -5 },
    picking: { voice: 'kalimba', octave: 1, gain: -12 },
    strum: { voice: 'marimba', gain: -13.5 },
    lead: { voice: 'ocarina', alt: 'marimba', octave: 2, gain: -9 },
    answer: { voice: 'flute', octave: 1, gain: -10 },
  },
  form: 'c, a, b +fill, c -drums, a lead=marimba, b -lead, b +fill',
});

export const runnerBoss = restage(openCountry, {
  bpm: 156,
  scale: SCALES.minor,
  drums: { kick: 'x-x---x-x-x---x-', snareBig: '----x-------x---', hat: 'x-x-x-x-x-x-x-x-' },
  parts: {
    bass: { voice: 'reese', gain: -3 },
    picking: { voice: 'driven', octave: -1, gain: -21.5, drive: 0.5, tone: 2600 },
    strum: { voice: 'brassBand', gain: -13 },
    lead: { voice: 'brass', alt: 'synthLead', octave: 0, gain: -5 },
    answer: { voice: 'lowStrings', octave: 0, gain: -3.5 },
  },
  sections: over(openCountry, {
    intro: 'Dm | C | Gm | Dm',
    a: 'Dm | C | Gm | Dm | Dm | C | Em7b5 | A7',
    b: 'Gm | Dm | Gm | C | Em7b5 | Gm | Em7b5 | A7',
    c: 'Bb | Bb | Gm | Gm | Em7b5 | Em7b5 | A7sus4 | A7',
  }),
  form: 'a +fill, b +fill, c +fill, a -lead +fill, b +fill',
  again: 'a +fill, c +fill, b lead=synthLead +fill, a +fill',
});

export const roadsideRest = restage(openCountry, {
  bpm: 112,
  drums: { shaker: 'x-o-x-o-x-o-x-o-', kickSoft: 'x-------x-------' },
  kit: { ...openCountry.kit, gain: 1 },
  parts: {
    strum: { gain: -14 },
    bass: { gain: -4 },
    picking: { voice: 'nylon', gain: -11.5 },
    lead: { voice: 'whistle', gain: -8 },
    answer: { voice: 'harmonica', gain: -10 },
  },
  form: 'intro, c, a, c -answer, b -drums',
  again: 'a -lead, c, b, c -drums',
});

// ---- Coastline Turbo

export const steelSpan = restage(coastRoad, {
  bpm: 140,
  move: -3,
  parts: {
    bass: { voice: 'synthBass', gain: 1 },
    keys: { voice: 'glassKeys', gain: -13 },
    lead: { voice: 'brass', alt: 'synthLead', gain: -5, echo: 0.3 },
    sparkle: { voice: 'thinPulse', gain: -13.5 },
  },
  drums: { kick: 'x-----x-x-x-----', snareBig: '----x-------x---', hat: 'x-x-x-x-x-x-x-x-', anvil: '--------------x-' },
  form: 'c, b +fill, a +fill, c, b -lead +fill, a lead=synthLead +fill',
});

export const sunsetCoast = restage(coastRoad, {
  bpm: 132,
  move: 1,
  kit: { ...coastRoad.kit, gain: -0.5 },
  parts: {
    brass: { gain: -3 },
    bass: { gain: -1 },
    keys: { voice: 'honkyTonk', gain: -10 },
    lead: { voice: 'harmonica', alt: 'twang', gain: -7 },
    sparkle: { voice: 'steel', gain: -8.5 },
  },
  drums: { kick: 'x-----xxx-----x-', snare: '----x--o----x--o', shaker: 'x-xxx-xxx-xxx-xx', tambourine: '----x-------x---' },
  form: 'intro, a +fill, b +fill, c, a lead=twang +fill, b +fill, c',
});

export const openSea = restage(coastRoad, {
  bpm: 104,
  move: 3,
  kit: { ...coastRoad.kit, gain: 0.5 },
  parts: {
    bass: { voice: 'subBass', gain: -1 },
    keys: { voice: 'rhodes', gain: -14 },
    brass: { voice: 'warmPad', gain: -1.5, gate: 0.96 },
    lead: { voice: 'softLead', alt: 'flute', gain: -7, echo: 0.35 },
    sparkle: { voice: 'glass', gain: -14 },
  },
  drums: { kickSoft: 'x-------x-----x-', rim: '----x-------x---', shaker: 'x-o-x-o-x-o-x-o-' },
  form: 'intro, c, a, b, c -drums, a lead=flute, b -lead',
  again: 'c, b, a -lead, c, a, b',
  space: { seconds: 2.2, dark: 0.45, echoBeats: 1.5, echoLevel: 0.5 },
});

export const alpinePass = restage(coastRoad, {
  bpm: 148,
  move: -2,
  kit: { ...coastRoad.kit, gain: -4.5 },
  parts: {
    bass: { voice: 'fingerBass', gain: -5 },
    keys: { voice: 'driven', octave: -1, notes: 2, gain: -18, drive: 0.45, tone: 3000 },
    lead: { voice: 'wideLead', alt: 'brass', gain: -4, echo: 0.3 },
    sparkle: { voice: 'chipLead', gain: -14.5 },
  },
  drums: { kick: 'x-x---x-x-x---x-', snareBig: '----x-------x---', hatOpen: '--x---x---x---x-' },
  form: 'intro +fill, b +fill, a +fill, c +fill, b lead=brass +fill, a -lead +fill',
});

export const frostPass = restage(coastRoad, {
  bpm: 142,
  move: 5,
  kit: { ...coastRoad.kit, gain: 0.5 },
  parts: {
    bass: { voice: 'reese', gain: 0 },
    keys: { voice: 'glassKeys', gain: -14 },
    brass: { voice: 'choir', gain: -2, gate: 1 },
    lead: { voice: 'celesta', alt: 'wideLead', gain: -3, echo: 0.35 },
    sparkle: { voice: 'musicBox', gain: -15 },
  },
  drums: { kick: 'x---------x-----', snareTight: '----x--o-o--x--o', hat: 'x-x-x-x-x-x-x-x-' },
  form: 'c, a, b +fill, a -lead, c, b lead=wideLead +fill, a +fill',
  space: { seconds: 2.2, dark: 0.3, echoBeats: 0.75, echoLevel: 0.5 },
});

// ---- Crystal Caverns

export const crystalDuel = restage(singingCrystal, {
  bpm: 168,
  drums: { taiko: 'x--x--', tabor: '--ox-o|--ox-x' },
  kit: { gain: 1, room: 0.25, from: 0.1 },
  parts: {
    crystal: { gain: -6.5 },
    bass: { voice: 'lowStrings', gain: -5 },
    harp: { voice: 'pizzicato', gain: -7 },
    lead: { voice: 'fiddle', alt: 'brass', octave: 0, gain: -5 },
    strings: { voice: 'strings', gain: -15 },
  },
  form: 'a, b, a lead=brass, c, b -lead, b',
  again: 'a -lead, b, c, a, b lead=brass',
});

export const goldenOwl = restage(singingCrystal, {
  bpm: 112,
  key: 'F',
  scale: SCALES.major,
  kit: { gain: 0.5, room: 0.35 },
  parts: {
    crystal: { gain: -10 },
    lead: { voice: 'brassBand', alt: 'flute', octave: 0, gain: -6 },
    strings: { gain: -17.5 },
  },
  sections: {
    intro: { chords: 'F | Bb | F | C', parts: { harp: '1 2 3 4 5 4', strings: 'x . .' } },
    a: {
      chords: 'F | Bb | C | F | Dm | Gm | C7 | F',
      drums: { timpani: 'x-----|x---x-', tabor: 'x-o-o-' },
      parts: {
        bass: 'R . 5',
        harp: '1 2 3 4 3 2',
        strings: 'x . .',
        lead: '5 . . . 3 . | 4 . 5 . 6 . | 7 . . . 5 . | 8 . . . . . | 8 . . . 6 . | 9 . 8 . 6 . | 7 . 5 . 9 . | 8 . . . - -',
      },
    },
    c: {
      chords: 'Bb | F | Gm | C7sus4',
      parts: { harp: '1 - 3 - 5 -', strings: 'x . .', crystal: '4 . . 6 . . | 5 . . . . . | 4 . . 2 . . | 5 . . . . .', bass: 'R . .' },
    },
  },
  form: 'intro, a, c, a lead=flute',
  again: 'a -lead, c, a',
});
