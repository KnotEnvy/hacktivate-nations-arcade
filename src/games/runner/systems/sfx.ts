// The runner's own sounds: springy and bright on the good beats, low and
// gritty when something hurts. Played with AudioManager.playSfx.

import type { LoopRecipe } from '@/services/sfxLoop';
import type { SfxRecipe } from '@/services/sfxSynth';

/** A short run of notes, for the chimes and fanfares. */
const notes = (
  freqs: number[],
  gap: number,
  wave: OscillatorType,
  gain: number,
  decay = 0.16
): SfxRecipe => ({
  layers: freqs.map((freq, i) => ({
    wave,
    freq,
    delay: i * gap,
    decay,
    gain,
  })),
});

/** Boots scraping along for as long as the slide is held. */
export const SCRAPE: LoopRecipe = {
  layers: [
    { wave: 'noise', gain: 0.3, filter: { type: 'lowpass', freq: 980 }, throb: { hz: 17, depth: 0.2 } },
    { wave: 'noise', gain: 0.3, filter: { type: 'lowpass', freq: 300 } },
  ],
};

export const SFX = {
  jump: {
    repeats: true,
    layers: [
      // A sole pushing off, with a short soft spring over it.
      { wave: 'noise', decay: 0.05, gain: 0.26, filter: { type: 'bandpass', freq: 700, to: 1300, q: 0.8 } },
      { wave: 'triangle', freq: 165, to: 265, decay: 0.1, gain: 0.34 },
      { wave: 'triangle', freq: 330, to: 470, decay: 0.085, gain: 0.17 },
    ],
  },
  /** One footfall: soft, since a run has thousands. */
  step: {
    repeats: true,
    layers: [
      { wave: 'noise', decay: 0.045, gain: 0.2, filter: { type: 'bandpass', freq: 780, to: 420, q: 0.8 } },
      { wave: 'sine', freq: 150, to: 88, decay: 0.05, gain: 0.2 },
    ],
  },
  land: {
    repeats: true,
    layers: [
      { wave: 'noise', decay: 0.11, gain: 0.34, filter: { type: 'lowpass', freq: 820, to: 300 } },
      { wave: 'sine', freq: 165, to: 58, decay: 0.13, gain: 0.44 },
      // The second foot.
      { wave: 'noise', delay: 0.07, decay: 0.05, gain: 0.14, filter: { type: 'bandpass', freq: 700, q: 0.8 } },
      { wave: 'sine', freq: 140, to: 80, delay: 0.07, decay: 0.05, gain: 0.16 },
    ],
  },
  slide: {
    layers: [
      { wave: 'noise', attack: 0.05, decay: 0.34, gain: 0.25, filter: { type: 'bandpass', freq: 1350, to: 380, q: 0.9 } },
      { wave: 'noise', attack: 0.02, decay: 0.16, gain: 0.26, filter: { type: 'lowpass', freq: 600, to: 220 } },
    ],
  },
  /** Played at a rising rate as the combo climbs. */
  coin: {
    layers: [
      { wave: 'triangle', freq: 988, decay: 0.07, gain: 0.2 },
      { wave: 'triangle', freq: 1319, delay: 0.05, decay: 0.12, gain: 0.2 },
    ],
  },
  clean: notes([523, 659, 784], 0.07, 'triangle', 0.2),
  menuMove: {
    layers: [{ wave: 'triangle', freq: 540, to: 680, decay: 0.06, gain: 0.2 }],
  },
  start: notes([392, 523, 784], 0.06, 'square', 0.12),
  event: notes([523, 784, 1047, 1568], 0.08, 'square', 0.12, 0.2),
  powerup: {
    layers: [
      { wave: 'square', freq: 330, to: 990, decay: 0.28, gain: 0.12 },
      { wave: 'sine', freq: 660, to: 1980, delay: 0.04, decay: 0.3, gain: 0.14 },
    ],
  },
  graze: {
    layers: [
      { wave: 'sine', freq: 1760, to: 2350, decay: 0.05, gain: 0.16 },
    ],
  },
  bounce: {
    layers: [
      { wave: 'sine', freq: 180, to: 720, decay: 0.26, gain: 0.3 },
      { wave: 'triangle', freq: 360, to: 1440, decay: 0.18, gain: 0.1 },
    ],
  },
  stomp: {
    layers: [
      { wave: 'square', freq: 520, to: 90, decay: 0.14, gain: 0.16 },
      {
        wave: 'noise',
        decay: 0.12,
        gain: 0.22,
        filter: { type: 'highpass', freq: 1400 },
      },
    ],
  },
  hurt: {
    layers: [
      { wave: 'sawtooth', freq: 240, to: 70, decay: 0.3, gain: 0.22 },
      {
        wave: 'noise',
        decay: 0.18,
        gain: 0.28,
        filter: { type: 'lowpass', freq: 900 },
      },
    ],
  },
  death: {
    layers: [
      { wave: 'sawtooth', freq: 420, to: 45, decay: 0.85, gain: 0.2 },
      { wave: 'square', freq: 210, to: 30, delay: 0.08, decay: 0.8, gain: 0.1 },
    ],
  },
  bossArrive: {
    layers: [
      { wave: 'sawtooth', freq: 55, to: 110, attack: 0.2, decay: 0.7, gain: 0.28 },
      {
        wave: 'noise',
        attack: 0.3,
        decay: 0.6,
        gain: 0.14,
        filter: { type: 'lowpass', freq: 240 },
      },
    ],
  },
  fireball: {
    layers: [
      { wave: 'sawtooth', freq: 620, to: 160, decay: 0.22, gain: 0.13 },
      {
        wave: 'noise',
        decay: 0.2,
        gain: 0.14,
        filter: { type: 'bandpass', freq: 900, q: 0.8 },
      },
    ],
  },
  pound: {
    layers: [
      { wave: 'sine', freq: 110, to: 35, decay: 0.3, gain: 0.45 },
      {
        wave: 'noise',
        decay: 0.22,
        gain: 0.25,
        filter: { type: 'lowpass', freq: 380 },
      },
    ],
  },
  summon: {
    layers: [
      { wave: 'triangle', freq: 220, to: 660, decay: 0.2, gain: 0.2 },
      { wave: 'triangle', freq: 660, to: 220, delay: 0.16, decay: 0.2, gain: 0.16 },
    ],
  },
  /** The boss leans back, then lunges. */
  charge: {
    layers: [
      {
        wave: 'noise',
        attack: 0.35,
        decay: 0.6,
        gain: 0.24,
        filter: { type: 'bandpass', freq: 220, to: 1100, q: 1 },
      },
      { wave: 'sawtooth', freq: 70, to: 190, attack: 0.3, decay: 0.55, gain: 0.14 },
    ],
  },
  guarded: {
    layers: [
      { wave: 'square', freq: 170, to: 150, decay: 0.09, gain: 0.14 },
      { wave: 'triangle', freq: 640, decay: 0.05, gain: 0.12 },
    ],
  },
  bossHit: {
    layers: [
      { wave: 'square', freq: 330, to: 110, decay: 0.12, gain: 0.2 },
      {
        wave: 'noise',
        decay: 0.1,
        gain: 0.3,
        filter: { type: 'bandpass', freq: 1500, q: 0.7 },
      },
    ],
  },
  bossDown: notes([392, 523, 659, 784, 1047], 0.11, 'square', 0.13, 0.3),
  lesson: notes([659, 988], 0.09, 'triangle', 0.22),
  runOver: notes([392, 330, 262, 196], 0.13, 'triangle', 0.22, 0.28),
} satisfies Record<string, SfxRecipe>;
