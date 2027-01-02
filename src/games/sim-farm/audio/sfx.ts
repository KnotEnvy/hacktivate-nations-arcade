// The farm's own sounds: soft marimba and wood, birds by season, rain on tin.

import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';
import type { AudioManager } from '@/services/AudioManager';
import type { Weather } from '../sim/types';

/** A marimba bar: a warm sine with a quick woody knock on top. */
const bar = (freq: number, delay = 0, gain = 0.4): SfxLayer[] => [
  { wave: 'sine', freq, delay, decay: 0.28, gain },
  { wave: 'sine', freq: freq * 3.9, delay, decay: 0.045, gain: gain * 0.35 },
  {
    wave: 'noise',
    delay,
    decay: 0.018,
    gain: gain * 0.25,
    filter: { type: 'bandpass', freq: freq * 5, q: 1.4 },
  },
];

const notes = (freqs: number[], step: number, gain = 0.34): SfxRecipe => ({
  layers: freqs.flatMap((f, i) => bar(f, i * step, gain)),
});

export const SFX = {
  tap: { layers: bar(392, 0, 0.3) },
  back: { layers: bar(294, 0, 0.3) },
  nope: {
    layers: [
      { wave: 'triangle', freq: 190, to: 140, decay: 0.14, gain: 0.35 },
      { wave: 'triangle', freq: 176, to: 130, delay: 0.09, decay: 0.14, gain: 0.3 },
    ],
  },
  till: {
    layers: [
      {
        wave: 'noise',
        decay: 0.11,
        gain: 0.55,
        filter: { type: 'lowpass', freq: 900, to: 220 },
      },
      { wave: 'sine', freq: 130, to: 70, decay: 0.1, gain: 0.45 },
    ],
  },
  sow: notes([587], 0, 0.3),
  water: {
    layers: [
      {
        wave: 'noise',
        attack: 0.03,
        decay: 0.22,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 2600, to: 1100, q: 0.9 },
      },
      { wave: 'sine', freq: 520, to: 900, delay: 0.05, decay: 0.07, gain: 0.16 },
      { wave: 'sine', freq: 430, to: 760, delay: 0.13, decay: 0.07, gain: 0.12 },
    ],
  },
  harvest: notes([523, 784], 0.05),
  soil: {
    layers: [
      {
        wave: 'noise',
        decay: 0.18,
        gain: 0.4,
        filter: { type: 'bandpass', freq: 700, to: 320, q: 0.8 },
      },
      ...bar(330, 0.05, 0.22),
    ],
  },
  cover: {
    layers: [
      {
        wave: 'noise',
        attack: 0.04,
        decay: 0.16,
        gain: 0.3,
        filter: { type: 'highpass', freq: 1800 },
      },
    ],
  },
  coin: {
    layers: [
      ...bar(1047, 0, 0.28),
      ...bar(1568, 0.07, 0.24),
      { wave: 'sine', freq: 3136, delay: 0.07, decay: 0.18, gain: 0.06 },
    ],
  },
  buy: notes([440, 330], 0.08, 0.3),
  build: {
    layers: [
      {
        wave: 'noise',
        decay: 0.05,
        gain: 0.5,
        filter: { type: 'bandpass', freq: 500, q: 3 },
      },
      {
        wave: 'noise',
        delay: 0.14,
        decay: 0.05,
        gain: 0.5,
        filter: { type: 'bandpass', freq: 640, q: 3 },
      },
      ...bar(523, 0.3, 0.3),
      ...bar(659, 0.38, 0.3),
      ...bar(784, 0.46, 0.34),
    ],
  },
  order: notes([523, 659, 784, 1047], 0.08),
  goal: notes([392, 523, 659, 784, 1047, 784, 1047], 0.11, 0.32),
  season: notes([523, 494, 392, 440, 523, 659], 0.16, 0.3),
  night: {
    layers: [
      { wave: 'sine', freq: 262, attack: 0.08, decay: 0.4, gain: 0.16 },
      { wave: 'sine', freq: 196, delay: 0.12, attack: 0.08, decay: 0.45, gain: 0.14 },
    ],
  },
  ripe: notes([880, 1175], 0.07, 0.2),
  egg: {
    layers: [
      { wave: 'square', freq: 620, to: 780, decay: 0.05, gain: 0.1, filter: { type: 'lowpass', freq: 1800 } },
      { wave: 'square', freq: 560, to: 760, delay: 0.09, decay: 0.05, gain: 0.1, filter: { type: 'lowpass', freq: 1800 } },
      { wave: 'square', freq: 700, to: 500, delay: 0.18, decay: 0.12, gain: 0.12, filter: { type: 'lowpass', freq: 1600 } },
    ],
  },
  moo: {
    layers: [
      {
        wave: 'sawtooth',
        freq: 130,
        to: 105,
        attack: 0.08,
        hold: 0.2,
        decay: 0.3,
        gain: 0.2,
        filter: { type: 'lowpass', freq: 520, to: 340, q: 4 },
      },
    ],
  },
  baa: {
    gain: 2.8,
    layers: [0, 0.06, 0.12, 0.18, 0.24].map(
      (delay): SfxLayer => ({
        wave: 'sawtooth',
        freq: 300,
        to: 270,
        delay,
        decay: 0.06,
        gain: 0.12,
        filter: { type: 'bandpass', freq: 900, q: 3 },
      })
    ),
  },
  buzz: {
    gain: 2.6,
    layers: [
      {
        wave: 'sawtooth',
        freq: 210,
        to: 236,
        attack: 0.05,
        decay: 0.28,
        gain: 0.07,
        filter: { type: 'bandpass', freq: 1200, q: 2 },
      },
    ],
  },
  bird: {
    layers: [
      { wave: 'sine', freq: 2300, to: 3200, decay: 0.07, gain: 0.1 },
      { wave: 'sine', freq: 3000, to: 2500, delay: 0.1, decay: 0.06, gain: 0.08 },
      { wave: 'sine', freq: 2600, to: 3400, delay: 0.19, decay: 0.08, gain: 0.09 },
    ],
  },
  swift: {
    layers: [
      { wave: 'sine', freq: 3600, to: 2400, decay: 0.16, gain: 0.07 },
      { wave: 'sine', freq: 3300, to: 2300, delay: 0.22, decay: 0.14, gain: 0.05 },
    ],
  },
  crow: {
    gain: 2.6,
    layers: [0, 0.2].map(
      (delay): SfxLayer => ({
        wave: 'sawtooth',
        freq: 470,
        to: 380,
        delay,
        decay: 0.13,
        gain: 0.08,
        filter: { type: 'bandpass', freq: 1100, q: 2.5 },
      })
    ),
  },
  owl: {
    layers: [
      { wave: 'sine', freq: 360, attack: 0.06, decay: 0.24, gain: 0.14 },
      { wave: 'sine', freq: 340, delay: 0.38, attack: 0.06, decay: 0.36, gain: 0.12 },
    ],
  },
  tin: {
    gain: 3.5,
    layers: [
      {
        wave: 'noise',
        decay: 0.03,
        gain: 0.14,
        filter: { type: 'bandpass', freq: 3400, q: 6 },
      },
    ],
  },
  rain: {
    layers: [
      {
        wave: 'noise',
        attack: 0.15,
        hold: 0.7,
        decay: 0.3,
        gain: 0.12,
        filter: { type: 'bandpass', freq: 1500, q: 0.5 },
      },
    ],
  },
  wind: {
    gain: 1.8,
    layers: [
      {
        wave: 'noise',
        attack: 0.6,
        hold: 0.4,
        decay: 0.9,
        gain: 0.09,
        filter: { type: 'bandpass', freq: 420, to: 700, q: 1.6 },
      },
    ],
  },
  thunder: {
    layers: [
      {
        wave: 'noise',
        attack: 0.02,
        hold: 0.15,
        decay: 1.1,
        gain: 0.5,
        filter: { type: 'lowpass', freq: 380, to: 90 },
      },
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;

/** Plays the farm's sounds with a little pitch life, and the weather's bed. */
export class FarmAudio {
  private next = 0;
  private rainClock = 0;
  private tinClock = 0;
  private birdClock = 3;
  private count = 0;

  constructor(private readonly audio: () => AudioManager | undefined) {}

  play(name: SfxName, rate = 1, volume = 1): void {
    // A small wobble of pitch so repeated strokes do not sound stamped.
    this.count = (this.count + 1) % 5;
    this.audio()?.playSfx?.(SFX[name], {
      rate: rate * (1 + (this.count - 2) * 0.012),
      volume,
    });
  }

  /** Weather and wildlife, scheduled from game time. */
  ambience(dt: number, weather: Weather, season: number): void {
    const wet = weather === 'rain' || weather === 'storm';
    if (wet) {
      this.rainClock -= dt;
      this.tinClock -= dt;
      if (this.rainClock <= 0) {
        this.rainClock = 0.9;
        this.play('rain', 1, weather === 'storm' ? 1 : 0.7);
      }
      if (this.tinClock <= 0) {
        this.next = (this.next * 31 + 17) % 101;
        this.tinClock = 0.07 + (this.next % 9) * 0.03;
        this.play('tin', 0.8 + (this.next % 7) * 0.09, 0.7);
      }
    }
    this.birdClock -= dt;
    if (this.birdClock > 0) return;
    this.next = (this.next * 31 + 17) % 101;
    this.birdClock = 5 + (this.next % 8);
    if (wet) {
      if (weather === 'storm') this.play('thunder', 0.8 + (this.next % 5) * 0.08);
      return;
    }
    if (season === 3 || weather === 'frost' || weather === 'snow') {
      this.play(this.next % 3 ? 'wind' : 'owl', 1, 0.8);
    } else if (season === 2) {
      this.play(this.next % 2 ? 'crow' : 'wind', 1, 0.8);
    } else if (season === 1) {
      this.play(this.next % 2 ? 'swift' : 'bird', 0.9 + (this.next % 4) * 0.06, 0.8);
    } else {
      this.play('bird', 0.85 + (this.next % 6) * 0.07, 0.85);
    }
  }
}
