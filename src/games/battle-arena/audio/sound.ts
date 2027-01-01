// The cabinet's voice: frame drums, cloth and wood, a crowd that answers
// spectacle. All synthesised from recipes.

import type { AudioManager } from '@/services/AudioManager';
import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';
import type { SimEvent, SwingSound, World } from '../sim/types';

const tone = (
  wave: OscillatorType,
  freq: number,
  to: number,
  decay: number,
  gain: number,
  delay = 0
): SfxLayer => ({ wave, freq, to, decay, gain, delay });

const hiss = (
  type: BiquadFilterType,
  freq: number,
  to: number,
  decay: number,
  gain: number,
  extra: Partial<SfxLayer> = {}
): SfxLayer => ({
  wave: 'noise',
  decay,
  gain,
  filter: { type, freq, to, q: 1.1 },
  ...extra,
});

const note = (freq: number, delay: number, decay = 0.22): SfxLayer => ({
  wave: 'triangle',
  freq,
  delay,
  attack: 0.01,
  hold: 0.06,
  decay,
  gain: 0.32,
});

export const RECIPES = {
  drumLow: {
    layers: [
      tone('sine', 112, 58, 0.3, 0.8),
      hiss('lowpass', 700, 200, 0.07, 0.3),
    ],
  },
  drumSlap: {
    layers: [
      hiss('bandpass', 1500, 900, 0.08, 0.45),
      tone('triangle', 210, 150, 0.1, 0.3),
    ],
  },
  drumTip: { layers: [hiss('highpass', 3800, 3000, 0.03, 0.22)] },
  swishBlade: {
    layers: [hiss('bandpass', 1100, 3200, 0.1, 0.34, { attack: 0.02 })],
  },
  swishHeavy: {
    layers: [hiss('bandpass', 280, 1100, 0.2, 0.55, { attack: 0.06 })],
  },
  swishThrust: {
    layers: [hiss('bandpass', 2200, 4200, 0.08, 0.3, { attack: 0.01 })],
  },
  swishChain: {
    layers: [
      hiss('bandpass', 500, 1500, 0.15, 0.3, { attack: 0.04 }),
      tone('square', 1650, 1250, 0.04, 0.08),
      tone('square', 1380, 1100, 0.04, 0.07, 0.05),
    ],
  },
  swishPunch: {
    layers: [hiss('lowpass', 1600, 600, 0.07, 0.3, { attack: 0.01 })],
  },
  hit: {
    layers: [
      tone('triangle', 330, 150, 0.08, 0.5),
      hiss('bandpass', 1300, 500, 0.06, 0.55),
    ],
  },
  heavyHit: {
    layers: [
      tone('sine', 140, 42, 0.26, 0.9),
      tone('triangle', 230, 80, 0.12, 0.45),
      hiss('lowpass', 1400, 250, 0.16, 0.65),
    ],
  },
  hurt: {
    layers: [
      tone('sawtooth', 190, 90, 0.11, 0.26),
      hiss('lowpass', 900, 300, 0.09, 0.5),
    ],
  },
  parry: {
    layers: [
      tone('square', 1244, 1230, 0.3, 0.13),
      tone('square', 1865, 1850, 0.26, 0.09),
      tone('triangle', 2793, 2770, 0.4, 0.16),
      hiss('highpass', 5000, 3500, 0.09, 0.5),
    ],
  },
  dodge: {
    layers: [hiss('bandpass', 520, 1500, 0.14, 0.3, { attack: 0.03 })],
  },
  perfect: {
    layers: [note(784, 0, 0.18), note(1175, 0.05, 0.24)],
  },
  stagger: {
    layers: [
      tone('triangle', 520, 190, 0.3, 0.35),
      tone('triangle', 400, 160, 0.3, 0.25, 0.09),
    ],
  },
  wall: {
    layers: [
      tone('sine', 96, 38, 0.3, 0.8),
      hiss('lowpass', 600, 120, 0.3, 0.75),
    ],
  },
  ko: {
    gain: 0.55,
    layers: [
      tone('sine', 160, 34, 0.55, 0.9),
      hiss('lowpass', 2200, 150, 0.42, 0.7),
      tone('triangle', 620, 300, 0.12, 0.3),
    ],
  },
  crowd: {
    layers: [
      hiss('bandpass', 620, 880, 0.9, 0.5, { attack: 0.3, hold: 0.35 }),
      hiss('bandpass', 1350, 1500, 0.8, 0.22, { attack: 0.4, hold: 0.25 }),
    ],
  },
  gasp: {
    layers: [hiss('bandpass', 900, 1400, 0.4, 0.3, { attack: 0.12 })],
  },
  quake: {
    gain: 0.6,
    layers: [tone('sine', 82, 30, 0.6, 1), hiss('lowpass', 900, 90, 0.5, 0.8)],
  },
  special: {
    layers: [
      note(294, 0),
      note(440, 0.07),
      note(587, 0.14, 0.34),
      hiss('bandpass', 700, 2600, 0.3, 0.3, { attack: 0.12 }),
    ],
  },
  trap: {
    layers: [
      tone('square', 240, 110, 0.09, 0.2),
      hiss('highpass', 2500, 1200, 0.12, 0.3),
    ],
  },
  horn: {
    layers: [
      note(294, 0, 0.2),
      note(392, 0.18, 0.2),
      note(440, 0.36, 0.2),
      note(587, 0.54, 0.6),
      note(294, 0.54, 0.6),
    ],
  },
  fall: {
    layers: [note(392, 0, 0.3), note(330, 0.24, 0.3), note(247, 0.48, 0.8)],
  },
  gong: {
    gain: 0.6,
    layers: [
      tone('sine', 98, 96, 1.4, 0.55),
      tone('sine', 147.5, 146, 1.1, 0.35),
      tone('sine', 263, 260, 0.8, 0.2),
      hiss('bandpass', 420, 300, 0.5, 0.25),
    ],
  },
  taunt: {
    layers: [
      tone('triangle', 440, 660, 0.12, 0.3),
      tone('triangle', 660, 880, 0.16, 0.3, 0.12),
    ],
  },
  gift: {
    layers: [note(659, 0, 0.1), note(880, 0.07, 0.1), note(1319, 0.14, 0.28)],
  },
  move: { layers: [tone('triangle', 520, 430, 0.05, 0.25)] },
  choose: {
    layers: [
      tone('triangle', 440, 660, 0.08, 0.3),
      hiss('bandpass', 1400, 900, 0.05, 0.25),
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SoundId = keyof typeof RECIPES;

const SWINGS: Record<SwingSound, SoundId> = {
  blade: 'swishBlade',
  heavy: 'swishHeavy',
  thrust: 'swishThrust',
  chain: 'swishChain',
  punch: 'swishPunch',
};

const BEAT = 60 / 102 / 4;
/** Which drum sounds on which sixteenth, and from what excitement. */
const PATTERN: Array<[number, SoundId, number, number]> = [
  [0, 'drumLow', 0, 1],
  [6, 'drumLow', 0, 0.6],
  [10, 'drumLow', 0, 0.8],
  [4, 'drumSlap', 1, 0.8],
  [12, 'drumSlap', 1, 0.9],
  [15, 'drumSlap', 2, 0.45],
  [2, 'drumTip', 2, 0.8],
  [8, 'drumTip', 1, 0.7],
  [14, 'drumTip', 2, 0.9],
];

export class Sound {
  private nextBeat = 0;
  private step = 0;
  private audio: AudioManager | null = null;

  attach(audio: AudioManager): void {
    this.audio = audio;
  }

  play(id: SoundId, volume = 1, x = 0, rate = 1, when?: number): void {
    this.audio?.playSfx?.(RECIPES[id], {
      volume,
      pan: Math.max(-0.7, Math.min(0.7, x / 420)),
      // Repeats never sound stamped out.
      rate: when === undefined ? rate * (0.93 + Math.random() * 0.14) : rate,
      when,
    });
  }

  /** Schedules drum hits a little ahead on the audio clock. */
  drums(excitement: number, quiet: boolean): void {
    const now = this.audio?.getAudioTime?.() ?? 0;
    if (this.nextBeat < now - 0.3 || this.nextBeat > now + 1) {
      this.nextBeat = now + 0.05;
    }
    while (this.nextBeat < now + 0.16) {
      const beat = this.step % 16;
      const layer = excitement >= 67 ? 2 : excitement >= 34 ? 1 : 0;
      for (const [at, id, needs, level] of PATTERN) {
        if (at !== beat || needs > layer) continue;
        this.play(id, level * (quiet ? 0.14 : 0.27), 0, 1, this.nextBeat);
      }
      this.step += 1;
      this.nextBeat += BEAT;
    }
  }

  react(e: SimEvent, w: World): void {
    switch (e.t) {
      case 'swing':
        this.play(SWINGS[e.sound], e.player ? 0.6 : 0.22, e.x);
        break;
      case 'hit':
        this.play(e.heavy ? 'heavyHit' : 'hit', e.player ? 0.85 : 0.35, e.x);
        if (e.sweet) this.play('drumSlap', 0.6, e.x, 1.6);
        if (w.fighters.find(f => f.id === e.to)?.isPlayer) {
          this.play('hurt', 0.7, e.x);
        }
        break;
      case 'block':
        this.play('parry', e.player ? 0.45 : 0.2, e.x, 0.62);
        this.play('drumSlap', e.player ? 0.6 : 0.2, e.x, 0.8);
        break;
      case 'break':
        this.play('wall', 0.6, e.x, 1.5);
        this.play('stagger', 0.55, e.x);
        break;
      case 'phase':
        this.play('gong', 0.75, e.x);
        this.play('crowd', 0.7);
        break;
      case 'banner':
        this.play(e.tone === 'red' ? 'gong' : 'drumLow', 0.6, 0, 1.2);
        break;
      case 'parry':
        this.play('parry', e.player ? 0.8 : 0.35, e.x);
        if (e.player) this.play('gasp', 0.6);
        break;
      case 'dodge':
        this.play('dodge', e.player ? 0.6 : 0.18, e.x);
        break;
      case 'perfect':
        if (e.player) this.play('perfect', 0.55, e.x);
        break;
      case 'stagger':
        this.play('stagger', 0.45, e.x);
        break;
      case 'down':
        this.play('wall', 0.35, e.x, 1.3);
        break;
      case 'ko':
        this.play('ko', e.byPlayer || e.player ? 0.85 : 0.45, e.x);
        this.play('crowd', e.byPlayer ? 0.8 : 0.4);
        break;
      case 'wall':
        this.play('wall', e.player ? 0.7 : 0.3, e.x);
        break;
      case 'hazard':
        this.play(e.kind === 'stone' ? 'quake' : 'trap', 0.35, e.x);
        break;
      case 'script':
        this.play('special', e.player ? 0.75 : 0.4, e.x);
        break;
      case 'strike':
        this.play(e.r > 70 ? 'quake' : 'swishHeavy', 0.45, e.x);
        break;
      case 'charge':
        this.play('swishHeavy', e.player ? 0.4 : 0.2, e.x, 0.7);
        break;
      case 'taunt':
        this.play('taunt', 0.6, e.x);
        this.play('crowd', 0.6);
        break;
      case 'gift':
        this.play('gift', 0.6, e.x);
        break;
      case 'ring':
        this.play('gong', 0.7);
        break;
      case 'favour':
        this.play('crowd', 0.45 + e.level * 0.18);
        break;
    }
  }
}
