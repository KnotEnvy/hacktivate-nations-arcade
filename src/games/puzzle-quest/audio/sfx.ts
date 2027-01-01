// The cabinet's sound: struck glass for each colour, a choir under long
// cascades, vellum for page turns.

import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';

/** A struck pane: a sine with its bright, quickly dying partials. */
const chime = (freq: number, gain = 0.32, delay = 0): SfxLayer[] => [
  { wave: 'sine', freq, decay: 0.42, gain, delay },
  { wave: 'sine', freq: freq * 2.76, decay: 0.16, gain: gain * 0.4, delay },
  { wave: 'triangle', freq: freq * 5.4, decay: 0.07, gain: gain * 0.18, delay },
];

const choirVoice = (freq: number, delay: number): SfxLayer => ({
  wave: 'sawtooth',
  freq,
  delay,
  attack: 0.14,
  hold: 0.22,
  decay: 0.55,
  gain: 0.075,
  filter: { type: 'bandpass', freq: 750, to: 1100, q: 1.4 },
});

const rustle = (delay: number, freq: number, to: number, decay: number, gain: number): SfxLayer => ({
  wave: 'noise',
  delay,
  attack: 0.015,
  decay,
  gain,
  filter: { type: 'bandpass', freq, to, q: 0.9 },
});

export const SFX = {
  ember: { layers: chime(587.33) },
  tide: { layers: chime(440) },
  leaf: { layers: chime(659.25) },
  dusk: { layers: chime(783.99) },
  florin: {
    layers: [...chime(1318.5, 0.2), ...chime(1760, 0.18, 0.05)],
  },
  skull: {
    layers: [
      { wave: 'sine', freq: 150, to: 55, decay: 0.2, gain: 0.7 },
      { wave: 'noise', decay: 0.07, gain: 0.3, filter: { type: 'highpass', freq: 1800 } },
      { wave: 'square', freq: 310, to: 180, decay: 0.05, gain: 0.12 },
    ],
  },
  swap: {
    layers: [
      rustle(0, 2200, 3800, 0.09, 0.24),
      { wave: 'sine', freq: 494, to: 659, decay: 0.09, gain: 0.2 },
      { wave: 'sine', freq: 988, delay: 0.03, decay: 0.08, gain: 0.09 },
    ],
  },
  deny: {
    layers: [
      { wave: 'triangle', freq: 165, to: 130, decay: 0.12, gain: 0.45 },
      { wave: 'square', freq: 117, to: 98, delay: 0.07, decay: 0.1, gain: 0.14 },
    ],
  },
  select: {
    layers: [
      { wave: 'triangle', freq: 988, decay: 0.06, gain: 0.26 },
      { wave: 'sine', freq: 1976, decay: 0.035, gain: 0.08 },
    ],
  },
  land: { layers: [{ wave: 'sine', freq: 240, to: 170, decay: 0.05, gain: 0.2 }, rustle(0, 3200, 2000, 0.03, 0.08)] },
  pane: {
    layers: [...chime(1046.5, 0.2), ...chime(1568, 0.18, 0.06), ...chime(2093, 0.14, 0.12)],
  },
  shatter: {
    layers: [rustle(0, 5200, 2200, 0.2, 0.32), ...chime(1975, 0.12, 0.02), ...chime(1397, 0.12, 0.06)],
  },
  choir: {
    layers: [choirVoice(261.63, 0), choirVoice(329.63, 0.02), choirVoice(392, 0.04), choirVoice(523.25, 0.08)],
  },
  extra: { layers: [...chime(1046.5, 0.3), ...chime(1568, 0.3, 0.11)] },
  cast: {
    layers: [
      { wave: 'triangle', freq: 330, to: 990, attack: 0.03, decay: 0.28, gain: 0.26 },
      rustle(0, 900, 5000, 0.3, 0.16),
      ...chime(1318.5, 0.14, 0.2),
    ],
  },
  hit: {
    layers: [
      { wave: 'sine', freq: 120, to: 48, decay: 0.24, gain: 0.75 },
      rustle(0, 1500, 300, 0.14, 0.35),
    ],
  },
  hurt: {
    layers: [
      { wave: 'sawtooth', freq: 196, to: 82, decay: 0.26, gain: 0.25, filter: { type: 'lowpass', freq: 900 } },
      { wave: 'sine', freq: 90, to: 45, decay: 0.22, gain: 0.6 },
    ],
  },
  heal: { layers: [...chime(523.25, 0.18), ...chime(659.25, 0.18, 0.08), ...chime(987.77, 0.18, 0.16)] },
  ward: {
    layers: [
      { wave: 'square', freq: 220, decay: 0.16, gain: 0.12, filter: { type: 'lowpass', freq: 1400 } },
      ...chime(349.23, 0.22, 0.02),
    ],
  },
  charge: {
    layers: [
      { wave: 'sawtooth', freq: 55, to: 110, attack: 0.3, hold: 0.2, decay: 0.4, gain: 0.28, filter: { type: 'lowpass', freq: 500, to: 900 } },
      { wave: 'sawtooth', freq: 58, to: 117, attack: 0.3, hold: 0.2, decay: 0.4, gain: 0.2, filter: { type: 'lowpass', freq: 500, to: 900 } },
    ],
  },
  interrupt: {
    layers: [rustle(0, 6500, 1500, 0.35, 0.45), ...chime(880, 0.3, 0.04), ...chime(1318.5, 0.3, 0.14)],
  },
  page: {
    layers: [rustle(0, 700, 3400, 0.16, 0.3), rustle(0.11, 2800, 900, 0.14, 0.22)],
  },
  ui: { layers: [{ wave: 'triangle', freq: 660, to: 560, decay: 0.05, gain: 0.2 }] },
  coin: { layers: [...chime(1568, 0.2), ...chime(2093, 0.2, 0.07)] },
  // A rising motif on D, F sharp, A, B, then the octave chord.
  victory: {
    layers: [
      ...chime(587.33, 0.3),
      ...chime(739.99, 0.3, 0.14),
      ...chime(880, 0.3, 0.28),
      ...chime(987.77, 0.26, 0.46),
      ...chime(1174.66, 0.34, 0.64),
      choirVoice(293.66, 0.6),
      choirVoice(369.99, 0.6),
      choirVoice(440, 0.6),
    ],
  },
  defeat: {
    layers: [
      ...chime(440, 0.24),
      ...chime(415.3, 0.24, 0.22),
      ...chime(293.66, 0.28, 0.46),
      { wave: 'sawtooth', freq: 73.42, attack: 0.2, hold: 0.3, delay: 0.46, decay: 0.7, gain: 0.2, filter: { type: 'lowpass', freq: 380 } },
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
