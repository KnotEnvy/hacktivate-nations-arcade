// Puzzles and unhurried games. Space matters more than notes here: the tune
// rests at least as often as it speaks.

import { SCALES } from '../scales';
import type { Score } from '../notation';

/** Minesweeper: a clock, a held breath, and a few careful steps. */
export const carefulNow: Score = {
  bpm: 84,
  key: 'E',
  scale: SCALES.minor,
  parts: {
    bass: { play: 'bass', voice: 'pizzicato', gain: -8, octave: 0, room: 0.2 },
    pad: { play: 'comp', voice: 'glassPad', gain: -18.5, notes: 3, room: 0.4 },
    lead: { play: 'line', voice: 'vibraphone', alt: 'celesta', octave: 0, gain: -5, pan: 0.1, room: 0.3 },
    steps: { play: 'arp', voice: 'pizzicato', octave: 0, gain: -10.5, pan: -0.28, room: 0.25 },
  },
  kit: { gain: 4.5, room: 0.25, mix: { tick: 4 } },
  sections: {
    intro: {
      chords: 'Em | Em | Em | Em',
      drums: { tick: 'x---x---x---x---', woodLow: '--------------x-' },
      parts: { bass: 'R - - - - - - - | R - - - - - 5, -', pad: 'x . . . | . . . .' },
    },
    a: {
      chords: 'Em | Em | Cmaj7 | Cmaj7 | Am | Am | B7sus4 | B7',
      drums: { tick: 'x---x---x---x---', woodLow: '------x-------x-' },
      parts: {
        bass: 'R - - - - - 5, - | R - - - - - - -',
        pad: 'x . . .',
        lead: '5 . . - 8 . . . | - - 9 . 8 . 7 . | 5 . . . . . - - | - - - - - - - - | 4 . . - 8 . . . | - - 7 . 6 . 4 . | 5 . . . 8 . . . | #7 . . . - - - -',
      },
    },
    b: {
      chords: 'G | D | Am | Em | C | G | F#m7b5 | B7',
      drums: { tick: 'x---x---x---x---', woodblock: '--x-------x-----', shaker: '--o---o---o---o-' },
      parts: {
        bass: 'R - - - 5 - - -',
        steps: '1 - 2 - 3 - 2 -',
        pad: 'x . . .',
        lead: '7 . . . - - 5 . | 9 . . . - - 7 . | 8 . . . - - 6 . | 5 . . . . . - - | 8 . 9 . 3\' . . . | 9 . . . 7 . . . | 8 . . . 6 . 4 . | 5 . . . . . - -',
      },
    },
    c: {
      chords: 'Am | Em | Am | B7sus4',
      drums: { tick: 'x---x---x---x---' },
      parts: { steps: '- - 1 - 2 - - - | - - 3 - 2 - - -', pad: 'x . . .', bass: 'R - - - - - - -' },
    },
  },
  form: 'intro, a, a lead=celesta, b, c, a, b -lead, c -pad',
  again: 'a -lead, b, c, a lead=kalimba, b lead=celesta, c, a',
  space: { seconds: 1.9, dark: 0.55 },
};

/** Memory Match: a parlour waltz, brushes and vibraphone under a low lamp. */
export const velvetTable: Score = {
  bpm: 104,
  key: 'Eb',
  scale: SCALES.major,
  meter: 3,
  swing: 0.8,
  parts: {
    bass: { play: 'bass', voice: 'upright', gain: -4.5, room: 0.08 },
    piano: { play: 'comp', voice: 'rhodes', gain: -12.5, notes: 3, pan: -0.22, room: 0.2 },
    lead: { play: 'line', voice: 'vibraphone', alt: 'clarinet', octave: 0, gain: -3, pan: 0.15, room: 0.25 },
    strings: { play: 'comp', voice: 'strings', gain: -18, notes: 3, room: 0.3 },
  },
  kit: { gain: -1, room: 0.15, mix: { brush: 2 } },
  sections: {
    intro: {
      chords: 'Ebmaj7 | Abmaj7 | Ebmaj7 | Abmaj7',
      drums: { kickSoft: 'x-----', brush: '--x-x-' },
      parts: { bass: 'R - -', piano: '- x .' },
    },
    a: {
      chords: 'Ebmaj7 | Cm7 | Fm9 | Bb7 | Gm7 | C7 | Fm7 | Bb7',
      drums: { kickSoft: 'x-----', brush: '--x-x-', ride: 'x-x-xx' },
      parts: {
        bass: 'R . 5 | R . n',
        piano: '- x . | - x -',
        lead: '5 . . . 3 5 | 8 . . . 7 . | 6 . . . 4 6 | 9 . . . . . | 9 . . . 7 5 | 3\' . #8 . 6 . | 8 . 6 . 4 . | 5 . . - - -',
      },
    },
    b: {
      chords: 'Abmaj7 | Abm6 | Ebmaj7 | C7 | Fm7 | Bb7 | Ebmaj7 | Ebmaj7',
      drums: { kickSoft: 'x-----', brush: '--x-x-', ride: 'x-x-xx' },
      parts: {
        bass: 'R . 3 | R . n',
        piano: '- x - | - x x',
        strings: 'x . .',
        lead: '8 . . . 6 . | b6 . . . 9 . | 7 . . . 5 . | 3 . . . . . | 4 . 6 . 8 . | 9 . 7 . 5 . | 5 . . . . . | - - - - - -',
      },
    },
    c: {
      chords: 'Cm7 | Cm7 | Fm7 | Fm7 | Abmaj7 | Gm7 | Fm7 | Bb7sus4',
      drums: { brush: 'x-x-x-' },
      parts: { bass: 'R . .', piano: 'x . . | - x -', strings: 'x . .' },
    },
  },
  form: 'intro, a, a lead=clarinet lead^, b, c, a -lead, b, a',
  again: 'c, a, b lead=clarinet lead^, c -strings, a lead=celesta lead^, b -lead, a',
  space: { seconds: 1.4, dark: 0.55 },
};

/** Block Puzzle: glass pieces fitting into each other, a figure against itself. */
export const glassSteps: Score = {
  bpm: 100,
  key: 'D',
  scale: SCALES.lydian,
  parts: {
    bass: { play: 'bass', voice: 'subBass', gain: -7.5 },
    left: { play: 'arp', voice: 'glass', octave: 0, gain: -8, pan: -0.4, room: 0.25 },
    right: { play: 'arp', voice: 'marimba', octave: 1, gain: -9, pan: 0.4, room: 0.2 },
    lead: { play: 'line', voice: 'softLead', alt: 'musicBox', octave: 1, gain: -8, room: 0.3, echo: 0.25 },
    pad: { play: 'comp', voice: 'choir', gain: -18, room: 0.35 },
  },
  kit: { gain: -1, room: 0.1 },
  sections: {
    intro: {
      chords: 'Dmaj7 | Dmaj7 | E/D | E/D',
      parts: { left: '1 - 3 - 4 - 2 - 3 - 1 - 4 - 2 -', bass: 'R . . .' },
    },
    a: {
      chords: 'Dmaj7 | Dmaj7 | E/D | E/D | Bm7 | Bm7 | Gmaj7 | A',
      drums: { kickSoft: 'x-------x-------', shaker: '--o---o---o---o-', rim: '------------x---' },
      parts: {
        bass: 'R . . . . . 5 .',
        left: '1 - 3 - 4 - 2 - 3 - 1 - 4 - 2 -',
        right: '- - 3 - - 4 - - 5 - - 4 - - 3 -',
        lead: '- - - - 5 . . . | 7 . . . . . 6 . | 4 . . . . . . . | 2 . . . - - - - | - - - - 6 . . . | 8 . . . . . 7 . | 6 . . . . . 5 . | 5 . . . - - - -',
      },
    },
    b: {
      chords: 'Gmaj7 | A | F#m7 | Bm7 | Gmaj7 | A | Bm7 | A',
      drums: { kickSoft: 'x-----x-x-------', clap: '------------o---', hat: '--x---x---x---x-' },
      parts: {
        bass: 'R . . R . . 5 .',
        left: '1 - 3 - 4 - 2 - 3 - 1 - 4 - 2 -',
        right: '4 - 3 4 - 2 3 - 4 - 3 4 - 2 1 -',
        pad: 'x . . .',
        lead: '6 . . 8 . . 9 . | 5 . . . . . - - | 5 . . 7 . . 8 . | 6 . . . . . - - | 6 . . 8 . . 9 . | 3\' . . . 2\' . . . | 8 . . . . . . . | - - - - - - - -',
      },
    },
    c: {
      chords: 'Em7 | F#m7 | Gmaj7 | A7sus4',
      parts: { left: '1 - - 2 - - 3 - - 4 - - 3 - 2 -', pad: 'x . . .', bass: 'R . . . . . . .' },
    },
  },
  form: 'intro, a, a right^ lead=musicBox, b, c, b -lead, a, c',
  again: 'a -lead, b lead=glass, a lead=wideLead lead_, c, a, b right_, c -pad',
  space: { seconds: 2, dark: 0.35, echoBeats: 1.5, echoLevel: 0.45 },
};

/** Color Drop: bright drops landing off the beat. */
export const paintDrops: Score = {
  bpm: 102,
  key: 'Bb',
  scale: SCALES.major,
  parts: {
    bass: { play: 'bass', voice: 'upright', gain: -6 },
    chords: { play: 'comp', voice: 'nylon', gain: -15, notes: 4, pan: -0.25, room: 0.15 },
    lead: { play: 'line', voice: 'kalimba', alt: 'flute', octave: 1, gain: -3, pan: 0.1, room: 0.2 },
    drops: { play: 'line', voice: 'marimba', octave: 1, gain: -3.5, pan: 0.32, room: 0.2 },
  },
  kit: { gain: -3, room: 0.1 },
  sections: {
    intro: {
      chords: 'Bbmaj7 | Gm7 | Bbmaj7 | Gm7',
      drums: { shaker: 'x-oxx-oxx-oxx-ox', rim: 'x-----x-----x---' },
      parts: { bass: 'R . - 5 R . - 5', chords: 'x - - x - - x - - - x - - x - -' },
    },
    a: {
      chords: 'Bbmaj7 | Gm7 | Cm9 | F7 | Dm7 | G7 | Cm7 | F7',
      drums: { kickSoft: 'x-----xxx-----x-', shaker: 'x-oxx-oxx-oxx-ox', rim: 'x-----x-----x---' },
      parts: {
        bass: 'R . - 5 R . - 5',
        chords: 'x - - x - - x - - - x - - x - -',
        lead: '- 5 - 3 5 - 8 . | - 7 - 5 3 . - - | - 4 - 2 4 - 6 . | 5 . . . - - - - | - 5 - 3 5 - 8 . | #8 . 3\' . #8 . 6 . | 6 . 4 . 2 . 4 . | 5 . . . - - - -',
      },
    },
    b: {
      chords: 'Ebmaj7 | F | Dm7 | Gm7 | Ebmaj7 | F | Bbmaj7 | F7sus4',
      drums: { kickSoft: 'x-----xxx-----x-', shaker: 'x-oxx-oxx-oxx-ox', congaHigh: '---x--x----x-x--', congaLow: '--------x-------' },
      parts: {
        bass: 'R . - R 5 . - n',
        chords: '- - x - - x - - - - x - - x - -',
        drops: '8 . 6 . 4 6 - 8 | 9 . . 5 - - - - | 7 . 5 . 3 5 - 7 | 8 . . 6 - - - - | 8 . 6 . 4 6 - 8 | 9 . 3\' . 4\' . 2\' . | 3\' . . . - 8 - 5 | 5 . . . - - - -',
      },
    },
    c: {
      chords: 'Gm7 | Dm7 | Ebmaj7 | F7sus4',
      drums: { shaker: 'x-o-x-o-x-o-x-o-', clave: 'x--x--x---x-x---' },
      parts: { bass: 'R . . . . . 5 .', chords: 'x . . . . . x . . . . . - - - -' },
    },
  },
  form: 'intro, a, b, a lead=flute, c, a -lead, b drops=glass, a',
  again: 'c, a, b -drops, b, c lead=flute, a lead=flute, b drops=steelPan, a -chords',
  space: { seconds: 1, dark: 0.45 },
};

/** Mini Golf: a strummed stroll past the windmill, whistled by somebody with all day. */
export const windmillNine: Score = {
  bpm: 106,
  key: 'G',
  scale: SCALES.major,
  swing: 0.6,
  parts: {
    bass: { play: 'bass', voice: 'upright', gain: -6 },
    strum: { play: 'comp', voice: 'ukulele', gain: -13.5, notes: 4, octave: 0, pan: -0.25, room: 0.12 },
    lead: { play: 'line', voice: 'whistle', alt: 'kalimba', octave: 1, gain: -8, pan: 0.1, room: 0.25 },
    turn: { play: 'arp', voice: 'xylophone', octave: 1, gain: -10.5, pan: 0.35, room: 0.2 },
  },
  kit: { gain: -0.5, room: 0.1 },
  sections: {
    intro: {
      chords: 'G | C | G | D7',
      drums: { kickSoft: 'x-------x-------', shaker: 'x-o-x-o-x-o-x-o-' },
      parts: { strum: 'x - x x - x x -', bass: 'R - - - 5, - - -' },
    },
    a: {
      chords: 'G | Em | C | D7 | G | B7 | C | D7',
      drums: { kickSoft: 'x-------x-------', brush: '----x-------x---', shaker: 'x-o-x-o-x-o-x-o-' },
      parts: {
        bass: 'R - - - 5, - - R',
        strum: 'x - x x - x x -',
        lead: '5 . 6 5 3 . . . | 1 . 2 . 3 . - - | 4 . 5 6 8 . . . | 6 . . . - - - - | 5 . 6 5 3 . 5 . | 7 . . . #5 . 7 . | 8 . 6 . 4 . 6 . | 9 . . . - - - -',
      },
    },
    b: {
      chords: 'C | Cm6 | G | E7 | A7 | D7 | G | G',
      drums: { kickSoft: 'x-----x-x-------', brush: '----x-------x---', woodblock: '--x---x---x---x-' },
      parts: {
        bass: 'R - 3 - 5 - n -',
        strum: 'x - x x - x x -',
        turn: '3 - 4 - 5 - 4 -',
        lead: '8 . . 6 . . 4 . | 8 . . b6 . . 4 . | 5 . . . 3 . . . | 3 . . . . . - - | #4 . 6 . 8 . 9 . | 9 . . 7 . . 4 . | 5 . . . . . . . | - - - - - - - -',
      },
    },
    c: {
      chords: 'Em | Bm | C | G | Am | Am | D7 | D7',
      drums: { shaker: 'x-o-x-o-x-o-x-o-', tick: '----x-------x---' },
      parts: { bass: 'R - - - 5 - - -', turn: '1 2 3 4 3 2 3 2', strum: 'x . . . - - x -' },
    },
  },
  form: 'intro, a, b, a lead=kalimba, c, a -lead, b -turn, a',
  again: 'c, a, b lead=ocarina, c -strum, a lead=vibraphone, b, a -lead',
  space: { seconds: 0.9, dark: 0.5 },
};

/** Bubble Pop: steel pans by the water, everything slightly buoyant. */
export const soapAndSteel: Score = {
  bpm: 108,
  key: 'C',
  scale: SCALES.major,
  parts: {
    bass: { play: 'bass', voice: 'fingerBass', gain: -6 },
    lead: { play: 'line', voice: 'steelPan', alt: 'vibraphone', octave: 1, gain: -4, pan: 0.08, room: 0.22 },
    chords: { play: 'comp', voice: 'steelPan', gain: -12, octave: 0, pan: -0.3, room: 0.2, gate: 0.4 },
    bubbles: { play: 'arp', voice: 'glass', octave: 1, gain: -15, pan: 0.36, room: 0.35, echo: 0.3 },
  },
  kit: { gain: -3.5, room: 0.1 },
  sections: {
    intro: {
      chords: 'C | F | G | C',
      drums: { kickSoft: 'x-----x-x-----x-', shaker: 'x-xxx-xxx-xxx-xx' },
      parts: { bass: 'R . - 5 - 8 . -', chords: '- - x - - - x - - - x - - - x -' },
    },
    a: {
      chords: 'C | F | G7 | C | Am | Dm | G7 | C',
      drums: { kickSoft: 'x-----x-x-----x-', shaker: 'x-xxx-xxx-xxx-xx', congaHigh: '----x--x----x-xx', congaLow: '--x-------x-----' },
      parts: {
        bass: 'R . - 5 - 8 . -',
        chords: '- - x - - - x - - - x - - - x -',
        lead: '3 . . 5 . . 8 . . . 6 . 5 . - - | 6 . . 4 . . 6 . . . . . - - - - | 5 . . 7 . . 9 . . . 7 . 5 . - - | 8 . . 5 . . 3 . . . . . - - - - | 8 . . 6 . . 3 . . . 5 . 6 . - - | 4 . . 6 . . 9 . . . 8 . 6 . - - | 7 . . 5 . . 4 . . . 2 . 7, . - - | 1 . . . . . - - - - - - - - - -',
      },
    },
    b: {
      chords: 'F | C | G | Am | F | C | Dm7 | G7',
      drums: { kickSoft: 'x-----x-x-----x-', clave: 'x--x--x---x-x---', shaker: 'x-xxx-xxx-xxx-xx', hatOpen: '--x---x---x---x-' },
      parts: {
        bass: 'R . - 5 - 8 . 5',
        bubbles: '1 - 3 - 4 - 3 - 2 - 4 - 3 - 5 -',
        chords: '- - x - - - x - - - x - - - x -',
        lead: '8 . . . 9 . 8 . . . 6 . . . - - | 5 . . . 6 . 5 . . . 3 . . . - - | 7 . . . 8 . 7 . . . 5 . . . - - | 3 . . . . . . . - - - - - - - - | 8 . . . 9 . 8 . . . 6 . . . - - | 3\' . . . 9 . 8 . . . 5 . . . - - | 6 . . 8 . . 9 . . . 8 . 6 . - - | 7 . . . . . . . - - - - - - - -',
      },
    },
    c: {
      chords: 'Am | Em | F | G',
      drums: { shaker: 'x-o-x-o-x-o-x-o-', congaLow: 'x-----x---x-----' },
      parts: { bass: 'R . . . . . . .', bubbles: '1 - - 2 - - 3 - - 4 - - 3 - - -', chords: 'x - - - - - x - - - - - - - - -' },
    },
  },
  form: 'intro, a, b, a -lead, c, a lead=vibraphone, b bubbles_, a',
  again: 'c, a, b lead=marimba, c -chords, b, a lead=kalimba, a',
  space: { seconds: 1.6, dark: 0.5, echoBeats: 0.75, echoLevel: 0.5 },
};

/** Sim Farm: a fingerpicked morning, with an accordion over the fence. */
export const sleepyValley: Score = {
  bpm: 78,
  key: 'A',
  scale: SCALES.major,
  parts: {
    bass: { play: 'bass', voice: 'upright', gain: -8.5, room: 0.08 },
    pick: { play: 'arp', voice: 'nylon', octave: 0, gain: -9.5, pan: -0.18, room: 0.18 },
    lead: { play: 'line', voice: 'recorder', alt: 'accordion', octave: 1, gain: -11, pan: 0.15, room: 0.3 },
    hum: { play: 'comp', voice: 'accordion', gain: -22, notes: 3, pan: 0.25, room: 0.25 },
  },
  kit: { gain: -11, room: 0.12 },
  sections: {
    intro: { chords: 'A | D/A | A | D/A', parts: { pick: '1 3 4 3 5 3 4 3', bass: 'R . . . . . . .' } },
    a: {
      chords: 'A | F#m | D | E | A | C#m | D | E7',
      drums: { kickSoft: 'x-------x-------', shaker: '----o-------o---' },
      parts: {
        bass: 'R . . . 5 . . .',
        pick: '1 3 4 3 5 3 4 3',
        lead: '5 . . 6 5 . 3 . | 1 . . . 2 . 3 . | 4 . . . 6 . . . | 5 . . . - - - - | 5 . . 6 8 . 5 . | 3 . . . 7 . 5 . | 6 . . 5 4 . 2 . | 2 . . . - - - -',
      },
    },
    b: {
      chords: 'D | A | Bm | F#m | D | A/C# | Bm7 | E7sus4',
      drums: { kickSoft: 'x-------x-----x-', shaker: '--o-o-o---o-o-o-', rim: '------------o---' },
      parts: {
        bass: 'R . . . 5 . 3 .',
        pick: '1 2 4 3 5 4 3 2',
        hum: 'x . . .',
        lead: '6 . . . 8 . . . | 5 . . . 3 . . . | 4 . . 6 9 . . . | 8 . . . 6 . - - | 6 . . 8 9 . 8 . | 3\' . . . 8 . 5 . | 6 . . . 4 . . . | 5 . . . - - - -',
      },
    },
    c: {
      chords: 'F#m | C#m | D | A',
      parts: { pick: '1 - 3 - 4 - 3 - 5 - 4 - 3 - 2 -', bass: 'R . . . . . . .', hum: 'x . . .' },
    },
  },
  form: 'intro, a, b, a -lead, c, a lead=harmonica, b -hum, c',
  again: 'a, c, b lead=ocarina, a pick=harp -lead, c, a, b',
  space: { seconds: 1.3, dark: 0.55 },
};

/** Puzzle RPG, the Unlit Road: brush, string and breath, with the dark between. */
export const unlitRoad: Score = {
  bpm: 70,
  key: 'D',
  scale: SCALES.minor,
  parts: {
    bass: { play: 'bass', voice: 'harp', octave: 0, gain: -5, room: 0.35 },
    koto: { play: 'line', voice: 'koto', octave: 0, gain: -2, pan: -0.2, room: 0.35, echo: 0.2 },
    flute: { play: 'line', voice: 'breathFlute', alt: 'cello', octave: 1, gain: -6.5, pan: 0.18, room: 0.5 },
    mist: { play: 'comp', voice: 'glassPad', gain: -18, notes: 3, room: 0.5 },
    lanterns: { play: 'arp', voice: 'chime', octave: 1, gain: -11, pan: 0.3, room: 0.5 },
  },
  kit: { gain: -2, room: 0.4, mix: { taiko: -2 } },
  sections: {
    intro: {
      chords: 'Dm | Dm | Bbmaj7 | Dm',
      parts: { koto: '1 . . 2 3 . . . | - - - - 5 . . . | 1 . . 2 3 . . . | 2 . . . . . . .', mist: 'x . . .' },
    },
    a: {
      chords: 'Dm | Dm | Gm | Dm | Bbmaj7 | Gm | Am | Dm',
      drums: { taiko: 'x---------------|------------o---', woodLow: '----------o-----' },
      parts: {
        bass: 'R - - - 5 - - - | R - - - - - - -',
        mist: 'x . . .',
        koto: '5 . . 6 5 . 3 2 | 3 . . . - - - - | 1 . . 3 4 . 3 . | 2 . . 1 . . - - | 5 . . 6 5 . 3 . | 4 . . . 1 . 3 . | 2 . . . 5, . . . | 1 . . . - - - -',
      },
    },
    b: {
      chords: 'Bbmaj7 | C | Am7 | Dm | Gm7 | Am7 | Bbmaj7 | Asus4',
      drums: { taiko: 'x---------o-----', shaker: '----o-------o---' },
      parts: {
        bass: 'R - - - 5 - 8 -',
        mist: 'x . . .',
        flute: '8 . . . . . 7 . | 5 . . . . . - - | 7 . . . . . 5 . | 4 . 3 . . . - - | 4 . . . 7 . . . | 5 . . . 4 . . . | 3 . . 2 1 . . . | 2 . . . . . - -',
        koto: '- - - - - - 3 5 | - - - - 2 . 5 . | - - - - - - 3 5 | - - - - 1 . 5 . | - - - - - - 3 4 | - - - - 5 . . . | - - - - - - - - | - - - - 1 2 4 5',
      },
    },
    c: {
      chords: 'Gm | Dm | Gm | Asus4',
      parts: { mist: 'x . . .', lanterns: '- - 1 - - - 3 - - - 2 - - - - -', bass: 'R . . . . . . .' },
    },
  },
  form: 'intro, a, b, c, a koto=harp, b flute=cello flute_, c, a -drums',
  again: 'c, b -koto, a, c -bass, b, a koto=psaltery, intro',
  space: { seconds: 2.4, dark: 0.45, echoBeats: 1.5, echoLevel: 0.4 },
};
