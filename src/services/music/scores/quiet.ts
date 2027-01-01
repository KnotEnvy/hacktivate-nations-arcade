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
  kit: { gain: 6, room: 0.25, mix: { tick: 1.5 } },
  sections: {
    intro: {
      chords: 'Em | Em',
      drums: { tick: 'x---x---x---x---', woodLow: '--------------x-' },
      parts: { bass: 'R - - - - - - - | R - - - - - 5, -', pad: 'x . . . | . . . .', lead: '- - - - - - - - | - - - - - - 4 .' },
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
    strum: { play: 'comp', voice: 'ukulele', gain: -13.5, notes: 4, octave: 0, pan: -0.25, room: 0.2 },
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
  form: 'a -drums -bass, b, intro, a lead=kalimba, c, a -lead, b -turn, a',
  again: 'c, a, b lead=ocarina, c -strum, a lead=vibraphone, b, a -lead',
  space: { seconds: 0.9, dark: 0.5 },
};

/** Bubble Pop: a skipping shuffle where every note starts low and swells, like a bubble. */
export const soapAndSteel: Score = {
  bpm: 122,
  key: 'F',
  scale: SCALES.major,
  swing: 1,
  parts: {
    bass: { play: 'bass', voice: 'subBass', gain: -5, gate: 0.6 },
    lead: { play: 'line', voice: 'bloop', alt: 'softLead', octave: 1, gain: -5, pan: 0.06, room: 0.18, echo: 0.14 },
    chords: { play: 'comp', voice: 'spiccato', gain: -10.5, octave: 0, pan: -0.28, room: 0.2, gate: 0.5 },
    bubbles: { play: 'arp', voice: 'bloop', octave: 1, gain: -10.5, pan: 0.38, room: 0.3, echo: 0.3, gate: 0.5 },
    float: { play: 'line', voice: 'softLead', alt: 'flute', octave: 0, gain: -7, pan: -0.06, room: 0.28, echo: 0.15 },
  },
  kit: { gain: -0.5, room: 0.1 },
  sections: {
    a: {
      chords: 'F | Dm | Gm7 | C7 | F | Dm | Bb | C7',
      drums: { kickSoft: 'x---x---x---x---', rim: '----x-------x---', shaker: 'x-xxx-xxx-xxx-xx' },
      parts: {
        bass: 'R . - - 5 . - 5',
        chords: '- - x - - - x -',
        lead: '5 - 3 5 - 8 - 5 | 6 - 5 3 - 1 - - | 4 - 2 4 - 6 - 4 | 5 . . - - - - - | 8 - 5 8 - 3\' - 8 | 6 - 8 6 - 3 - - | 4 - 6 8 - 6 - 4 | 5 . 2 . 5 - - -',
      },
    },
    b: {
      chords: 'Bb | C | Am | Dm | Gm | C7 | F | F',
      drums: { kickSoft: 'x-------x-------', brush: '----x-------x---', shaker: 'x-x-x-x-x-x-x-x-' },
      parts: {
        bass: 'R . . . 5 . . -',
        bubbles: '1 - 2 - 3 - 4 - | - - - - - - - -',
        chords: '- - - - - - x -',
        float: '6 . . 8 . . 6 . | 5 . . . 2 . . . | 3 . . 5 . . 3 . | 1 . . . - - - - | 2 . . 4 . . 6 . | 5 . . 4 . . 2 . | 1 . . . . . - - | - - - - - - - -',
      },
    },
    c: {
      chords: 'Dm | Gm7 | C7 | F',
      drums: { kickSoft: 'x---x---x---x---', clap: '----o-------o---' },
      parts: { bass: 'R . - 5 - - R -', bubbles: '1 2 3 4 5 - - - | - - 5 4 3 2 1 -', chords: '- - x - - - x -' },
    },
  },
  form: 'a, a +fill, b, c, a lead=vibraphone, b bubbles_, c -bass, a +fill',
  again: 'b, a, c, a lead_ +fill, b float=vibraphone, c -chords, a, b -float',
  fill: { kickSoft: 'x---x---x---x---', rim: '----x-----x-x-xx', tomHigh: '--------x-x-----' },
  space: { seconds: 1.3, dark: 0.5, echoBeats: 1, echoLevel: 0.45 },
};

/** Sim Farm: first light over the fence. Guitar, accordion, and a tune from bar one. */
export const sleepyValley: Score = {
  bpm: 88,
  key: 'A',
  scale: SCALES.major,
  parts: {
    bass: { play: 'bass', voice: 'upright', gain: -10.5, room: 0.08 },
    pick: { play: 'arp', voice: 'warmGuitar', octave: 0, gain: -12.5, pan: -0.22, room: 0.2 },
    strum: { play: 'comp', voice: 'warmGuitar', octave: 0, notes: 4, gain: -17.5, pan: 0.22, room: 0.2 },
    lead: { play: 'line', voice: 'accordion', alt: 'clarinet', octave: 0, gain: -9, pan: 0.06, room: 0.25 },
    hum: { play: 'comp', voice: 'strings', gain: -22, notes: 3, pan: 0.2, room: 0.3 },
  },
  kit: { gain: -6, room: 0.12 },
  sections: {
    a: {
      chords: 'A | F#m | D | E | A | C#m | D | E7',
      drums: { kickSoft: 'x-------x-------', brush: '----x-------x---', shaker: '--o---o---o---o-' },
      parts: {
        bass: 'R . - . 5 . - .',
        pick: '1 3 4 3 5 3 4 3',
        strum: '- - x . - - x .',
        lead: '5 . . 6 5 . 3 . | 1 . . . 2 . 3 . | 4 . . . 6 . . . | 5 . . . - - - - | 5 . . 6 8 . 5 . | 3 . . . 7 . 5 . | 6 . . 5 4 . 2 . | 2 . . . - - - -',
      },
    },
    b: {
      chords: 'D | A | Bm | F#m | D | A/C# | Bm7 | E7sus4',
      drums: { kickSoft: 'x-------x-----x-', brush: '----x-------x---', shaker: 'x-o-x-o-x-o-x-o-' },
      parts: {
        bass: 'R . - . 5 . 3 .',
        strum: 'x . x x - x x .',
        hum: 'x . . .',
        lead: '6 . . . 8 . . . | 5 . . . 3 . . . | 4 . . 6 9 . . . | 8 . . . 6 . - - | 6 . . 8 9 . 8 . | 3\' . . . 8 . 5 . | 6 . . . 4 . . . | 5 . . . - - - -',
      },
    },
    c: {
      chords: 'F#m | C#m | D | A',
      drums: { shaker: 'x-o-x-o-x-o-x-o-' },
      parts: { pick: '1 2 3 4 3 2 3 2', bass: 'R . . . . . . .', hum: 'x . . .' },
    },
    // A reel for market day.
    d: {
      chords: 'A | D | A | E7 | A | D | E7 | A',
      drums: { kickSoft: 'x---x---x---x---', tambourine: '--x---x---x---x-' },
      parts: {
        bass: 'R - 5 - R - 5 -',
        strum: '- x - x - x - x',
        lead: '5 . 3 5 8 . 5 . | 6 . 4 6 8 . 6 . | 5 . 3 5 3 . 1 . | 2 . . . - - - - | 5 . 3 5 8 . 3\' . | 2\' . 8 . 6 . 4 . | 5 . 4 . 2 . 7, . | 1 . . . - - - -',
      },
    },
  },
  form: 'a -drums -strum, a lead=clarinet, b, c, d, b -hum, a, c',
  again: 'd, a, c, b lead=harmonica, a -lead, d lead=fiddle, b, c',
  space: { seconds: 1.3, dark: 0.6 },
};

/** Puzzle RPG: lanterns up the mountain. A walking pulse, and a horn that sees the next ridge. */
export const unlitRoad: Score = {
  bpm: 100,
  key: 'D',
  scale: SCALES.mixolydian,
  parts: {
    bass: { play: 'bass', voice: 'upright', gain: -3.5, room: 0.12 },
    guitar: { play: 'arp', voice: 'warmGuitar', octave: 0, gain: -7, pan: -0.25, room: 0.25 },
    lead: { play: 'line', voice: 'clarinet', alt: 'flute', octave: 0, gain: -6, pan: 0.08, room: 0.3 },
    horn: { play: 'line', voice: 'hornSection', alt: 'fiddle', octave: 0, gain: -2, pan: -0.05, room: 0.35 },
    strings: { play: 'comp', voice: 'strings', gain: -14.5, notes: 3, pan: 0.15, room: 0.35 },
    lanterns: { play: 'arp', voice: 'celesta', octave: 1, gain: -10, pan: 0.32, room: 0.4, echo: 0.2 },
  },
  kit: { gain: 2, room: 0.18 },
  sections: {
    a: {
      chords: 'D | C | G | D | Bm | G | C | A7sus4',
      drums: { kickSoft: 'x-----x-x-------', tabor: '----x--o----x-o-', shaker: 'x-o-x-o-x-o-x-o-' },
      parts: {
        bass: 'R . - R 5 . R -',
        guitar: '1 3 4 3 5 3 4 3',
        lead: '5, . 1 2 3 . . 5 | 4 . 3 2 1 . 2 . | 4 . . 5 6 . . . | 5 . . . - - 3 4 | 6 . 5 6 8 . . 6 | 6 . 5 4 6 . . . | 7 . 6 5 4 . 5 . | 5 . . . - - - -',
      },
    },
    b: {
      chords: 'G | D/F# | Em | C | G | D/F# | C | A7sus4',
      drums: { kickSoft: 'x---x---x---x---', tabor: '----x--o----x-oo', tambourine: '--x---x---x---x-' },
      parts: {
        bass: 'R . R - 5 . R -',
        guitar: '1 2 3 4 3 2 4 3',
        strings: 'x . . .',
        horn: '8 . . 9 8 . 6 . | 5 . . . 3 . 5 . | 6 . . 7 6 . 4 . | 2 . . . . . - - | 8 . . 9 3\' . 8 . | 9 . 8 . 5 . . . | 7 . . 6 5 . 4 . | 5 . . . . . - -',
      },
    },
    // A lit window: stop, count the lanterns, go on.
    c: {
      chords: 'Bm | G | D | A7sus4',
      drums: { kickSoft: 'x-------x-------', shaker: 'x-o-x-o-x-o-x-o-' },
      parts: { bass: 'R . . . 5 . . .', lanterns: '1 2 3 4 3 2 3 2', strings: 'x . . .', guitar: '1 - 3 - 4 - 3 -' },
    },
    d: {
      chords: 'Em | C | G | D | Em | C | Am | A7sus4',
      drums: { kickSoft: 'x-----x-x-----x-', tabor: '----x-------x---', shaker: 'x-xxx-xxx-xxx-xx' },
      parts: {
        bass: 'R . - R 5 . - R',
        guitar: '1 3 4 3 5 3 4 3',
        lanterns: '- - - - 4 - 3 - | - - - - 5 - 4 -',
        lead: '2 . 4 . 6 . . 5 | 4 . . . 2 . . . | 4 . 6 . 8 . . 7 | 5 . . . - - - - | 6 . . 5 4 . 2 . | 7 . . 6 4 . . . | 5 . 7 . 9 . . . | 8 . . . 9 . . .',
      },
    },
  },
  form: 'a, a lead=flute lead^ +fill, b +fill, c, d +fill, b horn=fiddle +fill, a lead_, c',
  again: 'd, b +fill, a -lead, a +fill, c, b strings^ +fill, d lead=fiddle +fill, a',
  fill: { kickSoft: 'x-----x-x---x---', tabor: 'x--xx-x-x-xxx-xx' },
  space: { seconds: 1.7, dark: 0.5, echoBeats: 1.5, echoLevel: 0.35 },
};
