// Arcade and sports cabinets.

import { SCALES } from '../scales';
import type { Score } from '../notation';

/** Endless Runner: a bright cross-country shuffle that always leans forward. */
export const openCountry: Score = {
  bpm: 148,
  key: 'D',
  scale: SCALES.mixolydian,
  parts: {
    bass: { play: 'bass', voice: 'fingerBass', gain: -2 },
    picking: { play: 'arp', voice: 'banjo', octave: 0, gain: -8, pan: -0.3, room: 0.1 },
    strum: { play: 'comp', voice: 'steel', gain: -11, pan: 0.3, room: 0.12 },
    lead: { play: 'line', voice: 'ocarina', alt: 'harmonica', octave: 0, gain: -5, room: 0.22, echo: 0.14 },
    answer: { play: 'line', voice: 'fiddle', octave: 0, gain: -7, pan: 0.18, room: 0.25, from: 0.3 },
  },
  kit: { gain: 3.5, room: 0.08, mix: { shaker: 2 } },
  sections: {
    intro: {
      chords: 'D | C | G | D',
      drums: { kickSoft: 'x---x---x---x---', shaker: 'x-xxx-xxx-xxx-xx' },
      parts: { bass: 'R - R - 5 - R -', picking: '1 3 2 3 4 3 2 3' },
    },
    a: {
      chords: 'D | C | G | D | D | C | Em | A7',
      drums: { kickSoft: 'x---x---x---x---', snareTight: 'o-oox-oxo-oox-xo', shaker: 'x-o-x-o-x-o-x-o-' },
      parts: {
        bass: 'R - R - 5 - R -',
        picking: '1 3 2 3 4 3 2 3',
        lead: '5 . 6 . 8 . . 6 | 5 . . 4 . . - - | 2 . 4 . 6 . . 4 | 3 . . . . - 1 2 | 3 . 5 . 8 . . 9 | 8 . . 7 . . - - | 6 . 5 4 . 2 . 4 | 5 . . . - - - -',
      },
    },
    b: {
      chords: 'G | D | G | A | Bm | G | Em | A7',
      drums: { kickSoft: 'x---x---x---x---', snareTight: 'o-oox-oxo-oox-xo', tambourine: '----x-------x---' },
      parts: {
        bass: 'R - 5 - R - 5 -',
        strum: '- - x - - - x x',
        lead: '8 . . 9 8 . 6 . | 5 . . . - - - - | 8 . . 9 8 . 6 . | 9 . . . - - 6 8 | 9 . . 8 9 . . 6 | 8 . 6 . 4 . . . | 2 . 4 . 6 . 5 4 | 5 . . . - - - -',
      },
    },
    c: {
      chords: 'Bm | Bm | G | G | Em | Em | A7sus4 | A7',
      drums: { kickSoft: 'x-------x-------', shaker: 'x-xxx-xxx-xxx-xx', clap: '----x-------x---' },
      parts: {
        bass: 'R . . . - - 5 .',
        picking: '1 2 3 4 3 2 3 4',
        answer: '6 . . . . . 8 . | 6 . . . 5 . . . | 4 . . . . . 6 . | 4 . . . 2 . . . | 2 . . . . . 4 . | 6 . . . 5 . 4 . | 5 . . . . . . . | . . . . - - - -',
      },
    },
  },
  form: 'b +fill, a +fill, intro, a -picking +fill, c +fill, b lead^ +fill, a -lead, b +fill',
  again: 'c +fill, a lead=harmonica +fill, b +fill, a -lead, c -drums, b +fill, a +fill',
  fill: { kickSoft: 'x---x---x-------', snareTight: 'o-oox-oxxoxoxxxx', tomLow: '--------x---x---' },
  space: { seconds: 0.9, dark: 0.45, echoBeats: 0.75, echoLevel: 0.5 },
};

/** Snake: a sly garden creeper. The tune winds by step and never hurries. */
export const gardenCreeper: Score = {
  bpm: 104,
  key: 'G',
  scale: SCALES.dorian,
  swing: 0.7,
  swingUnit: 16,
  parts: {
    bass: { play: 'bass', voice: 'upright', gain: -2, room: 0.05 },
    lead: { play: 'line', voice: 'bassClarinet', alt: 'clarinet', octave: 0, gain: -4, pan: 0.12, room: 0.18 },
    reply: { play: 'line', voice: 'pizzicato', octave: 1, gain: -0.5, pan: -0.28, room: 0.2 },
    stabs: { play: 'comp', voice: 'marimba', gain: -10.5, pan: 0.3, room: 0.15 },
  },
  kit: { gain: 2.5, room: 0.1 },
  sections: {
    intro: {
      chords: 'Gm7 | Gm7',
      drums: { congaLow: 'x-----x---x-----', congaHigh: '---x-------x-x--', shaker: 'x-o-x-o-x-o-x-o-' },
      parts: { bass: 'R - - R - - 5 - - 7 - - 8 - 7 5' },
    },
    a: {
      chords: 'Gm7 | Gm7 | C9 | Gm7 | Gm7 | Gm7 | Eb7 D7 | Gm7',
      drums: { congaLow: 'x-----x---x-----', congaHigh: '---x-------x-x--', shaker: 'x-o-x-o-x-o-x-o-', rim: '----x-------x---' },
      parts: {
        bass: 'R - - R - - 5 - - 7 - - 8 - 7 5',
        lead: '1 2 3 2 1 . - - 5, . 7, . 1 . - - | 1 2 3 4 5 . 4 . 3 . 2 . 1 . - - | 6 . 5 6 5 . 3 . 2 . 3 . 1 . - - | 7, . 1 . 2 . 1 . . . - - - - - - | 1 2 3 2 1 . - - 5, . 7, . 1 . - - | 5 6 7 6 5 . 4 . 3 4 5 4 3 . 2 . | 3 . . 1 b6, . 1 . #7, . . . 2 . . . | 1 . . . . . - - - - - - - - - -',
        stabs: '- - - - - - x - - - - - - - - - | - - - - - - - - - - x - - x - -',
      },
    },
    b: {
      chords: 'Cm7 | F7 | Bbmaj7 | Ebmaj7 | Am7b5 | D7 | Gm7 | D7',
      drums: { congaLow: 'x-----x---x--x--', congaHigh: '---x--x----x-x--', shaker: 'x-oxx-oxx-oxx-ox', rim: '----x-------x--o' },
      parts: {
        bass: 'R - - R - - 3 - 5 - - 5 - - n -',
        reply: '- - 4 . b6 . 8 . 3\' . 8 . b6 . - - | - - 7 . 9 . 8 . 7 . 5 . 4 . - - | - - 3 . 5 . 7 . 6 . 5 . 3 . - - | - - b6 . 5 . 3 . 5 . . . - - - - | - - 2 . 4 . b6 . 8 . b6 . 4 . - - | - - #7, . 2 . 5 . 4 . 2 . #7, . - - | 5 . - - 3 . - - 1 . - - 3 . 4 . | 5 . - - 2 . - - #7, . - - - - - -',
        stabs: 'x - - - - - x - - - x - - - - -',
      },
    },
    c: {
      chords: 'Gm7 | C9 | Gm7 | C9',
      drums: { congaLow: 'x-----x---x-----', congaHigh: '---x-------x-x--', congaSlap: '--------------xo', scrape: '----x-------x---' },
      parts: { bass: 'R - 8 - 7 5 - R - - R - 3 - 5 -', stabs: '- - x - - - - x - - x - - - - -' },
    },
  },
  form: 'intro, a, a +fill, b +fill, c, a lead=clarinet lead^ +fill, b, c -stabs',
  again: 'a -reply, b +fill, c, b reply=marimba, a +fill, c -drums, a +fill',
  fill: { congaLow: 'x---x-x-x-xxx---', congaHigh: '--xx---x-x---xxx', shaker: 'x-o-x-o-x-o-x-o-' },
  space: { seconds: 0.9, dark: 0.55 },
};

/** Neon Bricks: a night court. Four on the floor, one long arc of a melody. */
export const neonCourt: Score = {
  bpm: 122,
  key: 'A',
  scale: SCALES.minor,
  parts: {
    bass: { play: 'bass', voice: 'synthBass', gain: -2 },
    pad: { play: 'comp', voice: 'warmPad', gain: -16, notes: 3, room: 0.3 },
    arp: { play: 'arp', voice: 'thinPulse', octave: 1, gain: -14, pan: -0.34, room: 0.15, echo: 0.3 },
    lead: { play: 'line', voice: 'wideLead', alt: 'chipLead', octave: 1, gain: -6, room: 0.25, echo: 0.28 },
    keys: { play: 'comp', voice: 'glassKeys', gain: -13, pan: 0.3, room: 0.22, echo: 0.2 },
  },
  kit: { gain: -3, room: 0.1, mix: { clap: -1 } },
  sections: {
    intro: {
      chords: 'Am | F | C | G',
      drums: { kick: 'x---x---x---x---', hat: '--x---x---x---x-' },
      parts: { bass: '- - R - - - R - - - R - - - 8 -', arp: '1 - 3 2 - 4 3 - 1 - 3 2 - 4 5 -' },
    },
    a: {
      chords: 'Am | F | C | G | Am | F | Dm | E7',
      drums: { kick: 'x---x---x---x---', clap: '----x-------x---', hat: 'o-x-o-x-o-x-o-xo' },
      parts: {
        bass: '- - R - - - R - - - R - - - 8 -',
        pad: 'X . . .',
        lead: '5 . . . . 3 4 5 | 8 . . . 6 . . . | 5 . . . . 3 2 3 | 2 . . . . . - - | 5 . . . . 3 4 5 | 8 . . 9 8 . 6 . | 4 . . . . 6 5 4 | 5 . . . #7, . . .',
      },
    },
    b: {
      chords: 'Fmaj7 | G | Em7 | Am | Fmaj7 | G | Am | Am',
      drums: { kick: 'x---x---x---x---', clap: '----x-------x---', hatOpen: '--x---x---x---x-', shaker: 'o-oxo-oxo-oxo-ox' },
      parts: {
        bass: 'R - - R - - R - R - - R - - 8 -',
        keys: '- - - x - - x - - - - x - - x -',
        arp: '1 2 3 4 3 2 1 2 3 4 5 4 3 2 3 4',
        lead: '- - 8 . 9 . 3\' . | 2\' . . . 7 . . . | - - 7 . 8 . 9 . | 8 . . . 5 . . . | - - 8 . 9 . 3\' . | 4\' . 3\' . 2\' . 7 . | 8 . . . . . . . | . . - - - - - -',
      },
    },
    c: {
      chords: 'Dm7 | Am7 | Dm7 | Am7 | Fmaj7 | C | E7 | E7',
      drums: { hat: 'o-x-o-x-o-x-o-xo', rim: '------x-----x---' },
      parts: {
        bass: 'R . . . . . - - R . . . 5 . - -',
        pad: 'x . . .',
        keys: 'x - - x - - x - - - x - - - - -',
      },
    },
  },
  form: 'intro, a +fill, a arp=glassKeys +fill, b +fill, c, a -lead +fill, b lead=synthLead +fill, a +fill',
  again: 'c, b +fill, a lead=chipLead +fill, c -drums, a +fill, b -lead, b +fill',
  fill: { kick: 'x---x---x---x-x-', snareTight: '--------o-x-xxxx', clap: '----x-----------' },
  space: { seconds: 1.5, dark: 0.4, echoBeats: 0.75, echoLevel: 0.6 },
};

/** Tap Dodge: quick feet. A short riff that ducks, and gaps to duck into. */
export const cloudDeck: Score = {
  bpm: 164,
  key: 'F#',
  scale: SCALES.minor,
  parts: {
    bass: { play: 'bass', voice: 'reese', gain: -4.5, gate: 0.7 },
    lead: { play: 'line', voice: 'pluckSynth', alt: 'clav', octave: 0, gain: -4, pan: 0.05, room: 0.14, echo: 0.16, gate: 0.7 },
    stabs: { play: 'comp', voice: 'clav', gain: -18, notes: 3, pan: -0.3, room: 0.12, gate: 0.5 },
    drops: { play: 'arp', voice: 'pluckSynth', octave: 0, gain: -10, pan: 0.35, room: 0.2, echo: 0.25, gate: 0.6 },
  },
  kit: { gain: -6.5, room: 0.07, mix: { hat: 1 } },
  sections: {
    a: {
      chords: 'F#m | F#m | D | E | F#m | F#m | D | C#7',
      drums: { kick: 'x--x--x---x-----|x--x------x--x--', snareTight: '----x--o-o--x--o', hat: 'x-xxx-xxx-xxx-xx' },
      parts: {
        bass: 'R - - R - - R - - - 8 - R - 7 -',
        stabs: '- - - - - - x - - - - - - - x -',
        lead: '1 - - 3 - - 5 - 8 - 5 - 3 - 4 - | 5 - - 4 - - 3 - 1 - - - - - - - | 6 - - 5 - - 3 - 6 - 5 - 3 - 4 - | 2 - - 4 - - 7 - 9 - - - - - - - | 1 - - 3 - - 5 - 8 - 5 - 3 - 4 - | 5 - - 8 - - 5 - 3\' - - - 2\' - 8 - | 6 - - 8 - - 6 - 4 - 3 - 1 - 3 - | 5 - - 2 - - 5 - #7 - - - - - - -',
      },
    },
    b: {
      chords: 'D | E | C#m | F#m | D | E | F#m | F#m',
      drums: { kick: 'x-----x---x-----', snareTight: '----x--o-o--x-oo', hatOpen: '--x---x---x---x-', shaker: 'x-xxx-xxx-xxx-xx' },
      parts: {
        bass: 'R - - R - - R - R - - 8 - - 5 -',
        drops: '1 - 2 - 3 - 2 - 4 - 3 - 2 - 3 -',
        lead: '8 . 8 - 6 - 8 - | 9 . 9 - 7 - 9 - | 9 - 7 - 5 - 7 - | 8 . . - - - 3 5 | 8 . 8 - 6 - 8 - | 9 . 4\' - 9 - 7 - | 3\' . . . 8 . - - | - - - - - - - -',
      },
    },
    c: {
      chords: 'F#m | F#m | Bm | C#7',
      drums: { kick: 'x-------x-------', rim: '--x--x----x--x--', hat: 'x-x-x-x-x-x-x-x-' },
      parts: { bass: 'R - - R - - R - - - - - 5 - 7 -', drops: '1 2 - 3 - 2 - 4 - 3 - 2 - 1 - 2' },
    },
    d: {
      chords: 'Bm | Bm | F#m | F#m | Bm | Bm | C#7 | C#7',
      drums: { kick: 'x---x---x---x---', clap: '----x-------x---', hat: 'x-xxx-xxx-xxx-xx' },
      parts: {
        bass: 'R - R - R - R - R - R - 8 - 5 -',
        stabs: '- - x - - - x - - - x - - - x -',
        lead: '4 - - 6 - - 8 - - - - - 6 - 4 - | 8 - - 6 - - 4 - - - - - - - - - | 3 - - 5 - - 8 - - - - - 5 - 3 - | 8 - - 5 - - 3 - - - - - - - - - | 4 - 6 - 8 - 6 - 8 - 9 - 3\' - 9 - | 8 - - - 6 - - - 4 - - - - - - - | 5 - #7 - 9 - #7 - 5 - - - 2 - 4 - | 5 - - - - - - - - - - - - - - -',
      },
    },
  },
  form: 'a +fill, b +fill, c, a lead=clav +fill, d +fill, b +fill, c -drops, a +fill',
  again: 'd +fill, a -lead, a +fill, b lead=softLead +fill, c, d -stabs +fill, b +fill',
  fill: { kick: 'x-x-------x-----', snareTight: '----x--x-xx-xxxx', hat: 'x-x-x-x-x-x-x-x-' },
  space: { seconds: 1, dark: 0.45, echoBeats: 0.75, echoLevel: 0.4 },
};

/** Retro Strike: a twelve-bar shuffle for a lane with a jukebox, and room between the licks. */
export const tenFrames: Score = {
  bpm: 138,
  key: 'A',
  scale: SCALES.mixolydian,
  swing: 1,
  parts: {
    bass: { play: 'bass', voice: 'upright', gain: -6 },
    organ: { play: 'comp', voice: 'hammond', gain: -16.5, pan: 0.3, room: 0.14 },
    lead: { play: 'line', voice: 'hollowBody', alt: 'hammond', octave: 0, gain: -3, pan: -0.12, room: 0.24, echo: 0.16 },
    riff: { play: 'line', voice: 'parlourPiano', octave: 0, gain: -3.5, pan: -0.25, room: 0.16 },
    left: { play: 'line', voice: 'parlourPiano', octave: -1, gain: -6, pan: -0.25, room: 0.12 },
  },
  kit: { gain: -1, room: 0.12 },
  sections: {
    // Stop time: the piano asks, the whole band answers with one hit.
    intro: {
      chords: 'A7 | A7 | D7 | E7',
      drums: { kick: '------------x---|x---------------', snareTight: '------------o---|x---------------' },
      parts: {
        riff: '1 . 3 5 6 . 5 . | 3 . - - - - - - | 4 . 6 8 9 . 8 . | 9 . - - - - 5 #7',
        left: '1 . 3 5 6 . 5 . | 3 . - - - - - - | 4 . 6 8 9 . 8 . | 5 . - - - - - -',
        bass: '- - - - - - 5 - | R . - - - - - -',
        organ: '- - - - - - - - | X . - - - - - -',
      },
    },
    a: {
      chords: 'A7 | A7 | A7 | A7 | D7 | D7 | A7 | A7 | E7 | D7 | A7 | E7',
      drums: { kick: 'x-------x-------', snareTight: '----x--o----x---', ride: 'x---x-x-x---x-x-' },
      parts: {
        bass: 'R . 3 . 5 . 6 . | 7 . 6 . 5 . 3 .',
        organ: '- - - - - - - - | - - - x - - x . ',
        lead: '- - 5 6 8 . 6 . | 5 . . - - - - - | - - 5 6 8 . 9 . | 8 . 6 . - - - - | - - 4 6 8 . 6 . | 4 . . - - - - - | - - 5 6 8 . 6 . | 5 . 3 . - - - - | #7 . 5 . 2 . - - | 8 . 6 . 4 . - - | 3 . 5 . 6 . 5 . | 5 . . . - - - -',
      },
    },
    b: {
      chords: 'D7 | D7 | A7 | A7 | B7 | B7 | E7 | E7',
      drums: { kick: 'x-----x-x-------', snareTight: '----x-------x---', hat: 'x---x-x-x---x-x-' },
      parts: {
        bass: 'R . - . 5 . 6 .',
        organ: 'x . . . . . - -',
        riff: '4 . 6 8 - - - - | - - 9 . 8 . 6 . | 3 . 5 6 - - - - | - - 8 . 6 . 5 . | #4 . 6 8 - - - - | - - 9 . 8 . 6 . | 5 . #7 9 - - - - | 9 . #7 . 5 . - -',
      },
    },
    c: {
      chords: 'A7 | D7 | A7 | E7',
      drums: { kick: 'x-------x-------', clap: '----x-------x---', brush: 'x-x-x-x-x-x-x-x-' },
      parts: { bass: 'R 3 5 6 7 6 5 3', organ: '- - - x - - - -' },
    },
  },
  form: 'intro, a +fill, b +fill, c, a lead=hammond +fill, b riff^, intro, a -organ +fill',
  again: 'c, a +fill, b +fill, a -lead, intro, b riff=hollowBody +fill, c -drums, a lead=parlourPiano +fill',
  fill: { kick: 'x-------x-------', snareTight: '----x-----x-x-xx', tomLow: '--------x---x-x-' },
  space: { seconds: 1, dark: 0.5, echoBeats: 0.67, echoLevel: 0.3 },
};

/** Frog Hop: a washboard stomp from the reeds. One hops, the other answers. */
export const lilyPadStomp: Score = {
  bpm: 116,
  key: 'F',
  scale: SCALES.major,
  swing: 0.55,
  swingUnit: 16,
  parts: {
    bass: { play: 'bass', voice: 'tuba', gain: -0.5, room: 0.06 },
    pluck: { play: 'comp', voice: 'banjo', gain: -10.5, pan: 0.28, room: 0.1 },
    lead: { play: 'line', voice: 'clarinet', alt: 'ocarina', octave: 0, gain: -6, pan: -0.1, room: 0.2 },
    hops: { play: 'line', voice: 'marimba', octave: 0, gain: -4, pan: 0.2, room: 0.15 },
  },
  kit: { gain: 4.5, room: 0.08, mix: { croak: 1 } },
  sections: {
    intro: {
      chords: 'F | C7',
      drums: { croak: '--------x---x---', scrape: '----------------|------------x-x-' },
      parts: { hops: '1 3 5 8 . - - - | 9 7 5 4 . - - -', bass: '- - - - - - R - | - - - - R - 5, -' },
    },
    a: {
      chords: 'F | F | Bb | F | F | Dm | G7 | C7',
      drums: { kickSoft: 'x-------x-------', snareTight: '----o--o----o-oo', woodblock: '--x---x-x-x---x-' },
      parts: {
        bass: 'R - 5, - R - 5, -',
        pluck: '- x - x',
        lead: '3 - 5 - 8 . . 5 | 6 5 3 . - - 3 5 | 6 - 8 - 6 . . 4 | 5 . . . - - - - | 3 - 5 - 8 . . 9 | 3\' 2\' 8 . 6 . - - | 6 . 8 6 . 2 #4 . | 5 - 7 - 9 - - -',
      },
    },
    b: {
      chords: 'Bb | Bdim | F | D7 | Gm | C7 | F | C7',
      drums: { kickSoft: 'x-----x-x-------', croak: '------------x---', snareTight: '----x-------x-oo', shaker: 'x-x-x-x-x-x-x-x-' },
      parts: {
        bass: 'R - 3 - 5 - 3 -',
        pluck: '- x - x - x - x',
        hops: '4 6 8 6 4 6 8 . | #4 6 8 6 #4 6 8 . | 5 8 3\' 8 5 8 3\' . | 6 #8 3\' . - - - - | 2 4 6 4 2 4 6 . | 5 4 2 4 5 7 9 . | 8 . 5 . 3 . 5 . | 9 - - - - - - -',
      },
    },
    c: {
      chords: 'F | F | F | F',
      drums: { croak: 'x-----x-----x---', scrape: '--x-x---x-x-----', woodLow: '------x-------x-', woodblock: '----x-------x---' },
      parts: { bass: 'R - - R - - 5, -' },
    },
    // Deep water: slower thoughts, then back to hopping.
    d: {
      chords: 'Dm | Am | Bb | F | Gm | Dm | G7 | C7',
      drums: { kickSoft: 'x-------x-------', scrape: '----x-------x---', woodLow: '------x-------x-' },
      parts: {
        bass: 'R . - - 5 . - -',
        pluck: '- x - x',
        lead: '8 . . 6 . . 8 . | 7 . . 5 . . - - | 6 . . 4 . . 6 . | 5 . . . - - - - | 4 . . 2 . . 4 . | 6 . . 8 . . - - | 7 . . 6 . . 4 . | 5 . . . - - - -',
      },
    },
  },
  form: 'intro, a +fill, b +fill, intro, d +fill, a lead=ocarina +fill, c, b hops^ +fill',
  again: 'd, a +fill, intro, b +fill, a -lead, c, d lead=ocarina +fill, a +fill',
  fill: { kickSoft: 'x---x---x---x---', woodblock: 'x-xxx-x---------', woodLow: '---------xx-x-xx' },
  space: { seconds: 0.7, dark: 0.5 },
};

/** Tower Builder: paper-street stride, and a tune that climbs a storey each time. */
export const paperStoreys: Score = {
  bpm: 112,
  key: 'C',
  scale: SCALES.major,
  parts: {
    bass: { play: 'bass', voice: 'tuba', gain: -5, room: 0.05 },
    chords: { play: 'comp', voice: 'honkyTonk', gain: -14, pan: 0.22, room: 0.1 },
    lead: { play: 'line', voice: 'toyPiano', alt: 'clarinet', octave: 0, gain: -5, pan: -0.1, room: 0.16 },
    high: { play: 'line', voice: 'clarinet', octave: 1, gain: -13, pan: -0.3, room: 0.2 },
  },
  kit: { gain: -1.5, room: 0.08 },
  sections: {
    intro: {
      chords: 'C | G7 | C | G7',
      drums: { kickSoft: 'x---x---', rim: '--x---x-' },
      parts: { bass: 'R - 5, -', chords: '- x - x' },
    },
    a: {
      chords: 'C | C#dim | Dm7 | G7 | C | Am | D7 | G7',
      drums: { kickSoft: 'x-------x-------', brush: '----x-------x---', woodblock: '------x-------xx' },
      parts: {
        bass: 'R - 5, -',
        chords: '- x - x',
        lead: '5 3 - 5 . 3 8 . | 7 b6 - 7 . 3 5 . | 6 4 - 6 . 4 9 . | 9 7 - 6 . 5 4 . | 5 3 - 5 . 3 8 . | 3\' . 8 . 6 . - - | 9 . 8 #4 6 . 9 . | 7 . 5 . - - - -',
      },
    },
    b: {
      chords: 'F | F#dim | C/G | A7 | Dm | G7 | C | C7',
      drums: { kickSoft: 'x-------x-------', snareTight: '----o--o----o---', hat: 'x---x-x-x---x-x-' },
      parts: {
        bass: 'R - 5 - 3 - n -',
        chords: '- x - x',
        lead: '6 . 8 . 6 5 4 . | 6 . 8 . 6 . #4 . | 5 . 8 . 3\' . 8 . | 2\' b2\' . 6 . . - - | 4 5 6 . 9 . 8 . | 7 6 5 . 4 . 2 . | 3 . 5 . 8 . . . | 3 . 5 . b7 . - -',
      },
    },
    c: {
      chords: 'Am | E7 | Am | D7 | G | D7 | G7 | G7',
      drums: { brush: '--x---x---x---x-', tick: 'x---x---x---x---' },
      parts: {
        bass: 'R - - - R - - -',
        high: '8 . . . 7 . 8 . | 7 . . . #5 . . . | 6 . . . 8 . 3\' . | 2\' . . . 8 . 6 . | 7 . . . 9 . . . | 8 . . . 6 . #4 . | 5 . . . . . . . | 4 . . . 2 . . .',
      },
    },
  },
  form: 'intro, a, a lead^, b +fill, c, a lead=clarinet, b lead^ +fill, a +fill',
  again: 'c, a +fill, b -lead, b +fill, a chords=toyPiano, c, a lead^ +fill',
  fill: { kickSoft: 'x---x---x-------', snareTight: 'o-o-o-ooo-xoxoxx', woodblock: '--------x-x-----' },
  space: { seconds: 0.8, dark: 0.5 },
};

/** Ice Hockey: a rink organ calls, and the stands and the brass call back. */
export const harbourCup: Score = {
  bpm: 132,
  key: 'Bb',
  scale: SCALES.major,
  parts: {
    bass: { play: 'bass', voice: 'fingerBass', gain: -4.5 },
    guitar: { play: 'comp', voice: 'driven', octave: -1, notes: 2, gain: -18, pan: 0.25, room: 0.1, drive: 0.35, tone: 2200, gate: 0.8 },
    organ: { play: 'line', voice: 'hammond', alt: 'hornSection', octave: 0, gain: -7, pan: -0.08, room: 0.35 },
    reply: { play: 'line', voice: 'hornSection', alt: 'brassBand', octave: 0, gain: -4, pan: 0.2, room: 0.35 },
    stabs: { play: 'comp', voice: 'hammond', octave: 0, gain: -10, pan: -0.2, room: 0.35 },
  },
  kit: { gain: -1, room: 0.2, mix: { clap: 1 } },
  sections: {
    intro: {
      chords: 'Bb | F',
      drums: { clap: '--------x-x-x---', kickDeep: '--------x-x-x---' },
      parts: { organ: '1 3 5 8 - - - - | 2 5 7 9 - - - -' },
    },
    a: {
      chords: 'Bb | Bb | Eb | Bb | Bb | Gm | Cm | F',
      drums: { kick: 'x-----x-x-------', snareBig: '----x-------x---', hat: 'x-x-x-x-x-x-x-x-' },
      parts: {
        bass: 'R - R R - R 5 -',
        guitar: 'x . . - x - - -',
        organ: '5 . 5 6 8 . . - | - - - - - - - - | 4 . 4 5 6 . . - | - - - - - - - - | 5 . 5 6 8 . . - | - - - - - - - - | 9 . 8 . 6 . 4 . | 5 . . . - - - -',
        reply: '- - - - - - - - | - - 5 . 3 . 1 - | - - - - - - - - | - - 3 . 5 . 3 - | - - - - - - - - | - - 6 . 8 . 6 - | - - - - - - - - | - - - - 5 . 7 -',
      },
    },
    b: {
      chords: 'Gm | Eb | Bb | F | Gm | Eb | F | F',
      drums: { kick: 'x---x---x---x---', snareBig: '----x-------x---', hatOpen: '--x---x---x---x-' },
      parts: {
        bass: 'R - R R - R R -',
        guitar: 'X . . . . . - -',
        organ: '8 . . . 6 . 8 . | 6 . . . - - - - | 5 . . . 3 . 5 . | 2 . . . - - - - | 8 . . . 9 . 3\' . | 8 . . . 6 . - - | 7 . . . 9 . . . | 5 . . - - - - -',
        reply: '- - - - - - - - | - - - - 4 . 6 - | - - - - - - - - | - - - - 5 . 7 - | - - - - - - - - | - - - - - - - - | - - - - - - - - | - - - 5 7 . 9 -',
      },
    },
    c: {
      chords: 'Bb | Bb | Ab | Eb',
      drums: { kickDeep: 'x-x-----x-x-----', clap: '----x-------x---', tambourine: '--x---x---x---x-' },
      parts: { stabs: 'x - x - - - - -', bass: 'R - R - - - - -' },
    },
  },
  form: 'intro, a +fill, b +fill, c, a organ=hornSection reply=hammond +fill, intro, b -guitar +fill, c +fill',
  again: 'a +fill, c, b organ=hornSection +fill, intro, a -guitar +fill, c +fill, b -organ, a +fill',
  fill: { kick: 'x-------x-------', snareBig: 'x---x-x-x-xxx-xx', tomLow: '------------x-x-' },
  space: { seconds: 1.6, dark: 0.55 },
};

/** Coastline Turbo: top down, sun low. Major sevenths and a slapped bass. */
export const coastRoad: Score = {
  bpm: 136,
  key: 'E',
  scale: SCALES.major,
  parts: {
    bass: { play: 'bass', voice: 'slapBass', gain: -3 },
    keys: { play: 'comp', voice: 'rhodes', gain: -13.5, notes: 4, pan: -0.25, room: 0.15 },
    brass: { play: 'comp', voice: 'brassBand', octave: 0, gain: -4.5, pan: 0.25, room: 0.2, gate: 0.6 },
    lead: { play: 'line', voice: 'synthLead', alt: 'wideLead', octave: 0, gain: -6, room: 0.22, echo: 0.25 },
    sparkle: { play: 'arp', voice: 'tines', octave: 1, gain: -14.5, pan: 0.38, room: 0.25, echo: 0.3 },
  },
  kit: { gain: -3, room: 0.09 },
  sections: {
    intro: {
      chords: 'Amaj7 | G#m7 | F#m7 | B7sus4',
      drums: { kick: 'x---x---x---x---', hat: 'x-xxx-xxx-xxx-xx' },
      parts: { keys: 'x - - x - - x - - - x - - - - -', bass: 'R - - R - 8 - R - - R - 8 - 5 -' },
    },
    a: {
      chords: 'Amaj7 | G#m7 | C#m7 | C#m7 | F#m7 | B7sus4 | Emaj7 | Emaj7',
      drums: { kick: 'x---x---x---x---', snare: '----x-------x---', hat: 'x-xxx-xxx-xxx-xx' },
      parts: {
        bass: 'R - - R - 8 - R - - R - 8 - 5 -',
        keys: 'x - - x - - x - - - x - - - - -',
        lead: '- - 3 . 5 . 8 . | 7 . . 5 . . . . | - - 5 . 6 . 9 . | 8 . . . . . - - | - - 2 . 4 . 8 . | 6 . . 5 . . 4 . | 5 . . . . . . . | . . - - 3 . 5 .',
      },
    },
    b: {
      chords: 'Amaj7 | B | G#m7 | C#m7 | Amaj7 | B | C#m7 | B',
      drums: { kick: 'x---x---x---x---', snare: '----x-------x--o', hatOpen: '--x---x---x---x-', tambourine: 'x-x-x-x-x-x-x-x-' },
      parts: {
        bass: 'R - 8 - R - 8 - R - 8 - 5 - n -',
        brass: '- - - - - - x - - x - - - - - -',
        sparkle: '1 3 2 4 3 5 4 3',
        lead: '3\' . . 2\' . . 8 . | 9 . . . . . - 8 | 7 . . 5 . . 9 . | 5 . . . . . - - | 3\' . . 2\' . . 8 . | 9 . . . 5\' . . . | 3\' . . . . . 2\' . | 9 . . . - - - -',
      },
    },
    c: {
      chords: 'F#m7 | G#m7 | Amaj7 | B7sus4',
      drums: { kick: 'x-----x---x-----', clap: '----x-------x---', shaker: 'x-oxx-oxx-oxx-ox' },
      parts: {
        bass: 'R - - R - - 5 - - R - - 8 - - -',
        keys: 'x . . . - - x - - - x . . . - -',
        sparkle: '1 - 3 - 2 - 4 - 3 - 5 - 4 - 3 -',
      },
    },
  },
  form: 'intro, a +fill, a lead=wideLead +fill, b +fill, c, b -lead +fill, a +fill, b +fill',
  again: 'c, a -lead +fill, b lead=brass +fill, c -drums, a +fill, b +fill, a -keys +fill',
  fill: { kick: 'x---x---x---x---', snare: '----x--x-xxxx-xx', tomHigh: '--------x-------', tomLow: '------------x-x-' },
  space: { seconds: 1.3, dark: 0.35, echoBeats: 0.75, echoLevel: 0.5 },
};
