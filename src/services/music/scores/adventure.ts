// Battles, dungeons and far places.

import { SCALES } from '../scales';
import type { Score } from '../notation';

/** Space Shooter: a fleet march. Snare, brass and a bass that never lands. */
export const holdTheLine: Score = {
  bpm: 138,
  key: 'C',
  scale: SCALES.minor,
  parts: {
    bass: { play: 'bass', voice: 'spiccato', gain: -1.5, room: 0.12 },
    brass: { play: 'line', voice: 'brass', alt: 'synthLead', octave: 0, gain: -4, room: 0.3 },
    strings: { play: 'comp', voice: 'strings', gain: -12, notes: 3, room: 0.3, octave: 1 },
    pulse: { play: 'arp', voice: 'spiccato', octave: 1, gain: -8, pan: 0.35, room: 0.2 },
  },
  kit: { gain: 1, room: 0.14 },
  sections: {
    intro: {
      chords: 'Cm | Cm | Ab | G7',
      drums: { timpani: 'x-------x-x-x-x-', snareField: '--------x-xxx-xx', crash: 'x---------------|----------------|----------------|----------------' },
      parts: {
        bass: 'R - R R R - R R R - R R R - 8 R',
        strings: 'x . . .',
        brass: '5, . 5, 5, 1 . . . | . . 1 2 3 . 5 . | 6 . . . 5 . 3 . | 5 . . . . . - -',
      },
    },
    a: {
      chords: 'Cm | Cm | Ab | Bb | Cm | Eb | Fm | G7',
      drums: { kick: 'x---x---x---x---', snareTight: '----x-oox-o-x-oo', hat: 'x-x-x-x-x-x-x-x-' },
      parts: {
        bass: 'R - R R R - R R R - R R R - 8 R',
        brass: '1 . . 1 5 . . . | 4 . 3 . 2 . 3 . | 1 . . 1 6 . . . | 5 . . . 4 . . . | 5 . . 5 8 . . . | 7 . 5 . 3 . 5 . | 6 . . 5 4 . . . | 5 . . . - - - -',
        pulse: '1 - 2 - 3 - 2 -',
      },
    },
    b: {
      chords: 'Ab | Bb | Gm | Cm | Ab | Bb | C | G7',
      drums: { kick: 'x-----x-x-----x-', snare: '----x-------x---', hatOpen: '--x---x---x---x-', crash: 'x---------------|----------------|----------------|----------------' },
      parts: {
        bass: 'R - - R - - R - R - - R - - 8 -',
        strings: 'x . . .',
        brass: '8 . . . 9 . 8 . | 7 . . . 4 . . . | 7 . . . 8 . 7 . | 5 . . . 3 . . . | 8 . . . 9 . 3\' . | 4\' . . . 2\' . . . | #3\' . . . . . . . | 2\' . . . - - - -',
      },
    },
    c: {
      chords: 'Fm | Cm | Db | G7',
      drums: { tomLow: 'x-----x---x-----', tomHigh: '---x--------x-x-', hat: '--x---x---x---x-' },
      parts: { bass: 'R . . . - - R - R . . . - - - -', strings: 'x . . .', pulse: '1 2 3 2 1 2 3 2 1 2 3 2 4 3 2 1' },
    },
  },
  form: 'intro, a +fill, b +fill, a -brass +fill, c +fill, a brass=synthLead brass^ +fill, b +fill',
  again: 'c +fill, a +fill, b -strings +fill, c -drums, b brass=wideLead +fill, a -pulse +fill, a brass^ +fill',
  fill: { kick: 'x---x---x---x---', snareTight: 'x-xxx-xxx-xxxxxx', crash: '----------------' },
  space: { seconds: 1.6, dark: 0.4, echoBeats: 0.75, echoLevel: 0.4 },
};

/** Rockfall: no brakes. A theremin drifts over a pulse in uneven threes. */
export const noBrakes: Score = {
  bpm: 112,
  key: 'B',
  scale: SCALES.phrygian,
  parts: {
    bass: { play: 'bass', voice: 'subBass', gain: 0 },
    blips: { play: 'arp', voice: 'chipLead', octave: 0, gain: -6, pan: -0.38, room: 0.2, echo: 0.35, gate: 0.4 },
    lead: { play: 'line', voice: 'theremin', alt: 'softLead', octave: 1, gain: -9, room: 0.45, echo: 0.2 },
    dark: { play: 'comp', voice: 'warmPad', octave: -1, gain: -15, notes: 2, room: 0.4 },
    metal: { play: 'line', voice: 'anvilBell', octave: 0, gain: -11, pan: 0.35, room: 0.5, echo: 0.3, layer: 'ambience' },
  },
  kit: { gain: -4, room: 0.18 },
  sections: {
    intro: {
      chords: 'Bm | Bm | C | Bm',
      drums: { kickDeep: 'x---------------|x-----------x-x-' },
      parts: { dark: 'x . . .', lead: '5 . . . 8 . . . | 7 . . . 5 . . . | 4 . . . 2 . . . | 1 . . . - - - -', bass: 'R . . . . . - - | R . . . - - R R' },
    },
    a: {
      chords: 'Bm | Bm | C | Bm | Bm | G | C | Bm',
      drums: { kickDeep: 'x-----x---x-x---', noiseSnare: '----x-------x--o', tomLow: '--------------x-', hat: 'x-xxx-xxx-xxx-xx' },
      parts: {
        bass: 'R - - R - - R - - R - - R - R -',
        dark: 'x . . .',
        lead: '5 . . . . . . . | 4 . . . 3 . . . | 2 . . . . . . . | 1 . . . . . - - | 5 . . . . . . . | 8 . . . 6 . . . | 4 . . . 2 . . . | 1 . . . - - - -',
        metal: '- - - - - - - - | - - - - - - 5 - | - - - - - - - - | - - - - 1 - - -',
      },
    },
    b: {
      chords: 'Em | Em | Bm | Bm | G | Am | C | F#m7b5',
      drums: { kickDeep: 'x-----x---x-x---', noiseSnare: '----x-------x---', ride: 'x--x--x--x--x-x-' },
      parts: {
        bass: 'R - - R - - 8 - - R - - 5 - R -',
        blips: '1 - - 2 - - 3 - - 2 - - 4 - 3 -',
        lead: '4 . . . 8 . . . | 7 . . . 6 . . . | 5 . . . . . . . | 3 . . . . . - - | 6 . . . 8 . . . | 7 . . . 9 . . . | 2\' . . . 8 . 6 . | 5 . . . . . - -',
      },
    },
    c: {
      chords: 'Bm | C | Bm | C',
      drums: { kickDeep: 'x-----------x---', pipe: '------x---------|--------------x-' },
      parts: { bass: 'R . . . . . . . . . - - - - - -', blips: '1 - - 3 - - 2 - - 4 - - 3 - 2 -', dark: 'x . . .' },
    },
  },
  form: 'intro, a, b, c, a -lead, b lead=softLead, c, a lead_',
  again: 'c, b, a -metal, c -drums, b -lead, a, b',
  space: { seconds: 2.4, dark: 0.55, echoBeats: 1.5, echoLevel: 0.6 },
};

/** Crystal Caverns: water on stone in a slow six, and the crystal singing. */
export const singingCrystal: Score = {
  bpm: 92,
  key: 'D',
  scale: SCALES.minor,
  meter: 3,
  parts: {
    bass: { play: 'bass', voice: 'lowStrings', gain: -9.5, room: 0.25 },
    harp: { play: 'arp', voice: 'harp', octave: 0, gain: -8.5, pan: -0.25, room: 0.35 },
    lead: { play: 'line', voice: 'flute', alt: 'celesta', octave: 1, gain: -9, pan: 0.1, room: 0.4 },
    crystal: { play: 'line', voice: 'glass', octave: 2, gain: -8.5, pan: 0.35, room: 0.5, echo: 0.35 },
    strings: { play: 'comp', voice: 'strings', gain: -17, notes: 3, room: 0.35 },
  },
  kit: { gain: 1.5, room: 0.35 },
  sections: {
    intro: {
      chords: 'Dm | Bb | Dm | Bb',
      parts: { harp: '1 2 3 4 3 2', crystal: '- - - - - - | - - 5 . . . | - - - - - - | - - 3 . . .' },
    },
    a: {
      chords: 'Dm | Bb | F | C | Gm | Dm | Bb | A7',
      drums: { tabor: 'x-----|----o-', shaker: 'o-o-o-' },
      parts: {
        bass: 'R . .',
        harp: '1 2 3 4 3 2',
        lead: '5 . . . 3 . | 4 . 3 . 1 . | 3 . . . 5 . | 2 . . . - - | 4 . . . 7 . | 5 . 4 . 3 . | 4 . 3 . 1 . | #7, . . . - -',
        crystal: '- - - - - - | - - - - - - | - - - - - - | - - 5 . . .',
      },
    },
    b: {
      chords: 'Bb | C | Am | Dm | Gm | C | F | A7',
      drums: { tabor: 'x---o-|x-o-o-', shaker: 'o-o-oo' },
      parts: {
        bass: 'R . 5',
        harp: '1 3 4 5 4 3',
        strings: 'x . .',
        lead: '8 . . . 6 . | 7 . . . 5 . | 5 . . . 2 . | 4 . 5 . 1 . | 4 . . 6 8 . | 7 . . . 9 . | 8 . . . 5 . | #7 . . . . .',
      },
    },
    c: {
      chords: 'Gm | Dm | Gm | A7sus4',
      parts: { harp: '1 - 3 - 2 -', strings: 'x . .', crystal: '5 . . 3 . . | - - - - - - | 4 . . 7 . . | 5 . . . . .', bass: 'R . .' },
    },
  },
  form: 'intro, a, a lead=celesta, b, c, a -lead, b -strings, c',
  again: 'a lead=recorder, c, b, a harp=psaltery -lead, b lead=celesta, c, intro',
  space: { seconds: 2.4, dark: 0.35, echoBeats: 1, echoLevel: 0.5 },
};

/** Dungeon Crawl: embers, a low choir, and drums that wait for a fight. */
export const emberDepths: Score = {
  bpm: 80,
  key: 'C',
  scale: SCALES.phrygian,
  parts: {
    bass: { play: 'bass', voice: 'lowStrings', gain: -5.5, room: 0.25 },
    choir: { play: 'comp', voice: 'choir', gain: -16, octave: -1, notes: 3, room: 0.45 },
    lead: { play: 'line', voice: 'cello', alt: 'bassClarinet', octave: 0, gain: -6, pan: -0.12, room: 0.35, from: 0.3 },
    ember: { play: 'arp', voice: 'psaltery', octave: 0, gain: -10.5, pan: 0.32, room: 0.4, from: 0.4 },
    chug: { play: 'bass', voice: 'pizzicato', octave: 1, gain: -7.5, pan: 0.15, room: 0.15, from: 0.6, layer: 'drums' },
  },
  // Exploring runs at 0.5 and a fight at 0.7, so the drums are the fight.
  kit: { gain: 3, room: 0.3, from: 0.6, mix: { woodLow: -4 } },
  sections: {
    intro: {
      chords: 'Cm | Cm | Db | Cm',
      drums: { taiko: 'x-----x---x-----', tabor: '------------x-xx' },
      parts: { bass: 'R . . .', choir: 'x . . .', chug: 'R - R R - R R - R - R R - R 5 -' },
    },
    a: {
      chords: 'Cm | Db | Cm | Bbm | Cm | Ab | Db | G7b9',
      drums: { taiko: 'x-----x---x-----', tabor: '----x-------x-xo', anvil: '------------o---|----------------' },
      parts: {
        bass: 'R . . . . . 5 .',
        choir: 'x . . .',
        ember: '1 - - - 3 - - - 2 - - - 3 - - -',
        chug: 'R - R R - R R - R - R R - R 5 -',
        lead: '1 . . 2 3 . . . | 2 . . . 1 . . . | 5 . . 4 3 . . . | 4 . . . - - - - | 5 . . 6 5 . 3 . | 8 . . . 6 . . . | 4 . . 3 2 . . . | #7, . . . - - - -',
      },
    },
    b: {
      chords: 'Fm | Cm | Db | Ab | Fm | Cm | Db | Cm',
      drums: { taiko: 'x---x-----x-x---', tabor: '----x--x----x-xx', shaker: 'x-o-x-o-x-o-x-o-' },
      parts: {
        bass: 'R . . . 5 . . .',
        choir: 'x . . .',
        chug: 'R R - R R - R - R R - R R - 8 -',
        lead: '6 . . . 8 . . . | 5 . . . 3 . . . | 4 . . 6 8 . . . | 5 . . . . . - - | 6 . . . 8 . . . | 7 . . . 5 . 3 . | 2 . . 4 2 . . . | 1 . . . . . - -',
      },
    },
    c: {
      chords: 'Cm | Db | Cm | Db',
      drums: { taiko: 'x-------x-------', woodLow: '------x-------x-', tabor: '------------o-oo' },
      parts: { bass: 'R . . . . . . .', ember: '1 - - 2 - - 3 - - 2 - - 4 - - -', choir: 'x . . .', chug: 'R - - R - - R - R - - R - - R -' },
    },
  },
  form: 'intro, a, c, b, a lead=bassClarinet, c -choir, b -lead',
  again: 'c, b, a -lead, c, a ember=harp, b lead=bassClarinet, c -ember',
  space: { seconds: 2.4, dark: 0.6 },
};

/** The Gilded Psalter: recorder, psaltery and drone, as if off the vellum. */
export const marginalia: Score = {
  bpm: 126,
  key: 'D',
  scale: SCALES.dorian,
  meter: 3,
  parts: {
    bass: { play: 'bass', voice: 'reedOrgan', octave: 0, gain: -12.5, room: 0.25 },
    psaltery: { play: 'arp', voice: 'psaltery', octave: 0, gain: -9.5, pan: -0.28, room: 0.3 },
    lead: { play: 'line', voice: 'recorder', alt: 'fiddle', octave: 1, gain: -9, pan: 0.12, room: 0.32 },
    choir: { play: 'comp', voice: 'choir', gain: -17, notes: 2, room: 0.45 },
    fiddle: { play: 'line', voice: 'fiddle', octave: 0, gain: -11, pan: 0.25, room: 0.3, from: 0.45 },
  },
  // A page is fought at 0.5 and its great beasts at 0.9.
  kit: { gain: 0.5, room: 0.2, from: 0.3, mix: { taiko: -3 } },
  sections: {
    intro: {
      chords: 'Dm | Dm | C | Dm',
      drums: { tabor: 'x--ox-' },
      parts: { psaltery: '1 - 3 4 3 -', bass: 'R . .' },
    },
    a: {
      chords: 'Dm | C | Dm | Am | F | C | Dm | Dm',
      drums: { tabor: 'x--ox-|x-oox-', tambourine: '--x---' },
      parts: {
        bass: 'R . .',
        psaltery: '1 - 3 4 3 -',
        lead: '5 . 4 3 4 . | 2 . 3 2 7, . | 1 . 3 . 5 . | 5 . . . - - | 8 . 7 5 7 . | 7 . 5 4 2 . | 3 . 2 . 7, . | 1 . . . - -',
      },
    },
    b: {
      chords: 'F | G | Am | Dm | F | G | Am | Dm',
      drums: { tabor: 'x-xox-', tambourine: '--x-x-', taiko: 'x-----' },
      parts: {
        bass: 'R . 5',
        psaltery: '3 1 2 3 4 3',
        choir: 'x . .',
        lead: '5 . 7 . 8 . | 8 . 6 . 4 . | 5 . 8 . 7 5 | 4 . 3 . 1 . | 5 . 7 . 8 . | 9 . 8 . 6 . | 7 . 5 . 2 . | 1 . . . . .',
        fiddle: '3 . . . . . | 4 . . . . . | 2 . . . . . | 1 . . . . . | 3 . . . . . | 6 . . . . . | 5 . . . . . | 5, . . . . .',
      },
    },
    c: {
      chords: 'Dm | Dm | G | G | C | C | Am | Am',
      drums: { tabor: 'x---o-' },
      parts: {
        bass: 'R . .',
        choir: 'x . .',
        fiddle: '1 . . . 3 . | 5 . . . . . | 6 . . . 4 . | 2 . . . . . | 7 . . . 5 . | 4 . . 2 . . | 5 . . . . . | . . . . - -',
      },
    },
  },
  form: 'intro, a, a lead=fiddle lead_, b, c, a, b -lead, c -choir, b',
  again: 'c, a -lead, b, a lead=flute, c psaltery=harp, b lead=fiddle, a',
  space: { seconds: 2.2, dark: 0.45 },
};

/** Block Defense: a garrison march. A horn calls, the drums are skin and not scrap. */
export const timberAndGear: Score = {
  bpm: 108,
  key: 'G',
  scale: SCALES.harmonicMinor,
  parts: {
    bass: { play: 'bass', voice: 'upright', gain: -4, octave: 0, room: 0.12 },
    low: { play: 'line', voice: 'hornSection', alt: 'cello', octave: 0, gain: -5, pan: -0.1, room: 0.3 },
    pluck: { play: 'comp', voice: 'spiccato', gain: -10.5, notes: 3, pan: 0.25, room: 0.22, gate: 0.6 },
    gears: { play: 'arp', voice: 'marimba', octave: 0, gain: -9, pan: 0.35, room: 0.18 },
    high: { play: 'line', voice: 'clarinet', alt: 'flute', octave: 0, gain: -6, pan: 0.1, room: 0.25 },
  },
  kit: { gain: -2, room: 0.2 },
  sections: {
    intro: {
      chords: 'Gm | D7',
      drums: { timpani: 'x-------x-------|x-------x-x-x-x-', snareField: '----------------|--------o-ooooxx' },
      parts: { low: '1 . . 5, 1 . 3 . | 2 . . . . . - -', bass: 'R . . . . . . .' },
    },
    a: {
      chords: 'Gm | Gm | D7 | Gm | Eb | Cm | D7 | D7',
      drums: { kickDeep: 'x-------x-------', snareField: '----x-oo----x-oo|----x-oo--o-x-oo' },
      parts: {
        bass: 'R - 5, - R - 5, -',
        pluck: '- x - x',
        low: '1 . 1 2 3 . 1 . | 5 . 3 . 1 . - - | 5, . 7, . 2 . 4 . | 3 . 2 . 1 . - - | 3 . 3 4 5 . 3 . | 6 . 4 . 1 . - - | 2 . 4 . 7 . 5 . | 5 . . . - - - -',
      },
    },
    b: {
      chords: 'Eb | Bb | Cm | Gm | Eb | Cm | A7 | D7',
      drums: { kickDeep: 'x---x---x---x---', snareField: 'x-oo--ooo-oox-oo', tambourine: '--o---o---o---o-' },
      parts: {
        bass: 'R - 5 - R - 5 -',
        gears: '1 - 3 - 4 - 3 -',
        pluck: 'x - - x - - x -',
        high: '8 . . 5 3 . 5 . | b7 . . 5 3 . . . | 6 . . 4 1 . 4 . | 5 . . . . . - - | 8 . . 9 3\' . 8 . | 6 . . . 8 . 6 . | 9 . . . #6 . . . | 7 . . . 5 . . .',
      },
    },
    c: {
      chords: 'Cm | Gm | Cm | D7',
      drums: { timpani: 'x-------x-------', shaker: 'x-o-x-o-x-o-x-o-' },
      parts: { gears: '1 - 2 - 3 - 2 - 4 - 3 - 2 - 3 -', bass: 'R - - - - - 5 -', pluck: 'x - - - x - - -' },
    },
  },
  form: 'intro, a +fill, b +fill, c, a low=cello +fill, b high=flute +fill, intro, a -pluck +fill',
  again: 'c, a +fill, b +fill, c -drums, a low=clarinet low^ +fill, b -high, intro, b +fill',
  fill: { kickDeep: 'x-------x---x---', snareField: 'x-ooxooox-ooxxxx', timpani: '--------x---x-x-' },
  space: { seconds: 1.4, dark: 0.6 },
};

/** Side-Scroll Action, Rustline: a riff on an iron road, hammers for a backbeat. */
export const lastIronRoad: Score = {
  bpm: 126,
  key: 'E',
  scale: SCALES.minor,
  parts: {
    bass: { play: 'bass', voice: 'fingerBass', gain: -2.5 },
    riff: { play: 'line', voice: 'driven', octave: -1, gain: -12, pan: -0.25, room: 0.12, drive: 0.6, tone: 2800, gate: 0.85 },
    chords: { play: 'comp', voice: 'driven', octave: -1, notes: 2, gain: -14, pan: 0.28, room: 0.15, drive: 0.4, tone: 2600 },
    lead: { play: 'line', voice: 'harmonica', alt: 'twang', octave: 0, gain: -6, pan: 0.06, room: 0.3, echo: 0.2 },
  },
  kit: { gain: 2, room: 0.15, mix: { anvil: 1, steam: -2 } },
  sections: {
    intro: {
      chords: 'E5 | E5 | G5 | A5',
      drums: { kick: 'x-----x-x-x-----', anvil: '----x-------x---', steam: '--------------x-' },
      parts: { riff: '1 - 1 3 - 1 4 3 | 1 - 1 3 - 1 7, . | 3 - 3 5 - 3 4 . | 4 - 4 3 - 1 7, .' },
    },
    a: {
      chords: 'Em | Em | G | A | Em | Em | C | B7',
      drums: { kick: 'x-----x-x-x-----', snareBig: '----x-------x---', anvil: '------------x---', hat: 'x-x-x-x-x-x-x-x-' },
      parts: {
        bass: 'R - R 8 - R 7 5',
        riff: '1 - 1 3 - 1 4 3 | 1 - 1 3 - 1 7, . | 3 - 3 5 - 3 4 . | 4 - 4 3 - 1 7, . | 1 - 1 3 - 1 4 3 | 1 - 1 3 - 1 7, . | 6, - 6, 1 - 6, 3 . | 5, . . . #7, . . .',
        lead: '- - - - 5 . 7 . | 8 . . 7 5 . . . | - - - - 5 . 7 . | 8 . . . - - - - | - - - - 5 . 7 . | 8 . . 9 3\' . . . | 9 . 8 . 7 . 5 . | #7 . . . - - - -',
      },
    },
    b: {
      chords: 'C | G | D | Em | C | G | A | B7',
      drums: { kick: 'x---x---x---x---', snareBig: '----x-------x---', hatOpen: '--x---x---x---x-', pipe: '--------------x-' },
      parts: {
        bass: 'R R R R R R 5 5',
        chords: 'X . . . x . x .',
        lead: '3\' . . . 9 . 8 . | 7 . . . 5 . . . | 9 . . . 8 . 7 . | 5 . . . . . - - | 3\' . . . 9 . 8 . | 7 . . . 9 . . . | 8 . . . 4 . 5 . | #7 . . . . . - -',
      },
    },
    c: {
      chords: 'Em | Em | Em | D',
      drums: { kickDeep: 'x-------x-------', anvil: '----x-------x-x-', steam: 'x---------------', pipe: '--x---x---x-----' },
      parts: { bass: 'R - - R - - R - R - - R - 7 5 -' },
    },
  },
  form: 'intro +fill, a +fill, a -lead +fill, b +fill, c, a lead=twang +fill, b chords^ +fill',
  again: 'c +fill, a +fill, b -lead +fill, c -bass, b +fill, a -riff, a lead^ +fill',
  fill: { kick: 'x---x---x-x-x-x-', snareBig: 'x-x-xxx-xxx-xxxx', anvil: '------------x---' },
  space: { seconds: 1.4, dark: 0.5, echoBeats: 0.75, echoLevel: 0.35 },
};

/** Battle Arena: the ring closes. Drums, shouts and brass in a desert mode. */
export const closingRing: Score = {
  bpm: 120,
  key: 'D',
  scale: SCALES.desert,
  parts: {
    bass: { play: 'bass', voice: 'tuba', gain: -4, room: 0.12 },
    chant: { play: 'comp', voice: 'shout', gain: -12, octave: 0, notes: 2, room: 0.35, gate: 0.6 },
    lead: { play: 'line', voice: 'brassBand', alt: 'harmonica', octave: 0, gain: -5, pan: 0.08, room: 0.3 },
    strings: { play: 'arp', voice: 'steel', octave: 0, gain: -11.5, pan: -0.32, room: 0.18 },
  },
  kit: { gain: -2, room: 0.24, mix: { clap: -2 } },
  sections: {
    intro: {
      chords: 'D | D | Eb | D',
      drums: { taiko: 'x--x--x-x--x--x-', clap: '----x-------x---' },
      parts: { chant: 'X - - - - - - -', bass: 'R - - R - - R -' },
    },
    a: {
      chords: 'D | D | Eb | D | D | Gm | Eb | D',
      drums: { taiko: 'x--x--x-x--x--x-', snareTight: '----x--o----x-oo', tambourine: 'x-x-x-x-x-x-x-x-' },
      parts: {
        bass: 'R - - R - - R -',
        strings: '1 - 3 1 - 4 3 - 1 - 3 1 - 4 3 2',
        lead: '1 . 2 3 2 . 1 . | 5 . . . 4 . 3 . | 2 . . 4 2 . 4 . | 3 . 2 . 1 . - - | 5 . 6 5 4 . 3 . | 4 . . . 8 . . . | 9 . 8 . 7 . 6 . | 5 . . . - - - -',
      },
    },
    b: {
      chords: 'Gm | Gm | D | D | Eb | Cm | D | D',
      drums: { taiko: 'x---x---x---x-x-', congaHigh: '--x--x-x--x--x-x', clap: '----x-------x---', tambourine: '--x---x---x---x-' },
      parts: {
        bass: 'R - R - 5 - R -',
        chant: '- - - - X - - -',
        strings: '3 1 2 3 4 3 2 3',
        lead: '8 . . . 8 9 8 . | 7 . . . 6 . 4 . | 5 . . . 5 6 5 . | 3 . . . . . - - | 2 . . 4 6 . . . | 7 . . 6 4 . . . | 3 . . 2 1 . . . | . . . . - - - -',
      },
    },
    c: {
      chords: 'D | D | D | Eb',
      drums: { taiko: 'X-----x-X-----x-', congaLow: '---x-x-----x-x-x', congaHigh: '--x-----x-x-----' },
      parts: { chant: 'X - - - - - - - | - - - - X - X -' },
    },
  },
  form: 'intro, a +fill, b +fill, c, a -lead +fill, b lead=harmonica, a lead^ +fill, c +fill',
  again: 'a +fill, c, b +fill, a -strings +fill, c, b -lead +fill, a +fill',
  fill: { taiko: 'x-x-x-xxx-x-xxxx', snareTight: '--------x-xxxxxx' },
  space: { seconds: 1.7, dark: 0.5 },
};

/** Target Shooter: the organ on Lantern Row, for anyone who wants it elsewhere. */
export const lanternRow: Score = {
  bpm: 132,
  key: 'F',
  scale: SCALES.major,
  meter: 3,
  parts: {
    bass: { play: 'bass', voice: 'tuba', gain: -10 },
    pipes: { play: 'comp', voice: 'reedOrgan', gain: -17.5, pan: 0.2, room: 0.2, gate: 0.6 },
    lead: { play: 'line', voice: 'accordion', alt: 'organ', octave: 0, gain: -9, pan: -0.1, room: 0.25 },
    bells: { play: 'arp', voice: 'musicBox', octave: 1, gain: -16, pan: 0.35, room: 0.3 },
  },
  kit: { gain: -4.5, room: 0.15 },
  sections: {
    intro: { chords: 'F | C7 | F | C7', drums: { kickSoft: 'x-----', brush: '--x-x-' }, parts: { bass: 'R - -', pipes: '- x x' } },
    a: {
      chords: 'F | F | Gm | C7 | C7 | C7 | F | F',
      drums: { kickSoft: 'x-----', brush: '--x-x-' },
      parts: {
        bass: 'R - - | 5, - -',
        pipes: '- x x',
        lead: '3 . . 4 5 . | 8 . 5 . 3 . | 2 . . 4 6 . | 5 . . . - - | 2 . . 4 5 . | 7 . 6 . 4 . | 3 . 5 . 8 . | 5 . . . - -',
      },
    },
    b: {
      chords: 'Bb | Bb | F | D7 | Gm | C7 | F | C7',
      drums: { kickSoft: 'x-----', brush: '--x-x-', tambourine: '--x-xx' },
      parts: {
        bass: 'R - - | 5, - -',
        pipes: '- x x',
        bells: '1 2 3 4 3 2',
        lead: '6 . . 8 6 . | 4 . . . 6 . | 5 . . 8 5 . | #4 . . . 6 . | 2 . . 4 6 . | 9 . 7 . 5 . | 8 . . . . . | 5 . . . - -',
      },
    },
    c: { chords: 'Dm | Am | Bb | C7', drums: { brush: 'x-x-x-' }, parts: { bass: 'R . .', bells: '1 2 3 4 5 4' } },
  },
  form: 'intro, a, b, a lead=organ lead_, c, a -lead, b, c',
  again: 'a, c, b lead=clarinet, a, c, b -lead, a lead^',
  space: { seconds: 1.2, dark: 0.5 },
};
