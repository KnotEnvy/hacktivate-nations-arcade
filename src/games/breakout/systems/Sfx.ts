// Floodlight's own sounds (a night court: glass, steel rails, a stadium
// horn), with a floor on how often any one cue can fire. Six balls ringing
// off a rail in the same frame is one bounce, not six stacked on top of each
// other. Played with AudioManager.playSfx.

import type { SfxRecipe } from '@/services/sfxSynth';

export const SFX = {
  /** The ball leaves the paddle. */
  serve: {
    layers: [
      {
        wave: 'noise',
        attack: 0.02,
        decay: 0.14,
        gain: 0.2,
        filter: { type: 'bandpass', freq: 700, to: 2800, q: 1.3 },
      },
      { wave: 'triangle', freq: 330, to: 660, decay: 0.12, gain: 0.24 },
    ],
  },
  /** Paddle and rails. */
  bounce: {
    layers: [{ wave: 'sine', freq: 440, to: 310, decay: 0.06, gain: 0.34 }],
  },
  /** A tile cracked but standing. */
  crack: {
    layers: [
      {
        wave: 'noise',
        decay: 0.045,
        gain: 0.3,
        filter: { type: 'highpass', freq: 2600 },
      },
      { wave: 'triangle', freq: 560, to: 430, decay: 0.07, gain: 0.22 },
    ],
  },
  /** A glass tile going. */
  brick: {
    layers: [
      { wave: 'sine', freq: 1244, decay: 0.09, gain: 0.22 },
      { wave: 'sine', freq: 1865, delay: 0.02, decay: 0.12, gain: 0.14 },
      {
        wave: 'noise',
        decay: 0.05,
        gain: 0.16,
        filter: { type: 'highpass', freq: 3600 },
      },
    ],
  },
  /** Steel shrugging the ball off. */
  steel: {
    layers: [
      { wave: 'square', freq: 196, decay: 0.08, gain: 0.12 },
      { wave: 'sine', freq: 2093, decay: 0.14, gain: 0.14 },
      { wave: 'sine', freq: 2960, decay: 0.1, gain: 0.08 },
    ],
  },
  /** One of several balls slipping past. */
  drain: {
    layers: [{ wave: 'triangle', freq: 370, to: 150, decay: 0.2, gain: 0.3 }],
  },
  /** The BLAST capsule going off. */
  blast: {
    layers: [
      { wave: 'sine', freq: 150, to: 45, decay: 0.35, gain: 0.45 },
      {
        wave: 'noise',
        decay: 0.3,
        gain: 0.36,
        filter: { type: 'lowpass', freq: 3200, to: 300 },
      },
    ],
  },
  /** The serve is lost. */
  lost: {
    layers: [
      { wave: 'sawtooth', freq: 260, to: 55, decay: 0.5, gain: 0.2 },
      {
        wave: 'noise',
        decay: 0.2,
        gain: 0.24,
        filter: { type: 'lowpass', freq: 900 },
      },
    ],
  },
  powerup: {
    layers: [
      { wave: 'square', freq: 523, decay: 0.07, gain: 0.1 },
      { wave: 'square', freq: 784, delay: 0.06, decay: 0.07, gain: 0.1 },
      { wave: 'triangle', freq: 1047, delay: 0.12, decay: 0.2, gain: 0.26 },
    ],
  },
  /** A set cleared: the floodlight horn, and the lights running up after it. */
  clear: {
    layers: [
      { wave: 'sawtooth', freq: 392, hold: 0.14, decay: 0.2, gain: 0.1 },
      { wave: 'sawtooth', freq: 494, hold: 0.14, decay: 0.2, gain: 0.1 },
      { wave: 'triangle', freq: 784, delay: 0.16, decay: 0.45, gain: 0.24 },
      { wave: 'triangle', freq: 1175, delay: 0.26, decay: 0.5, gain: 0.18 },
      { wave: 'sine', freq: 1568, delay: 0.5, decay: 0.2, gain: 0.1 },
      { wave: 'sine', freq: 1976, delay: 0.62, decay: 0.2, gain: 0.09 },
      { wave: 'sine', freq: 2349, delay: 0.74, decay: 0.34, gain: 0.09 },
    ],
  },
  /** Full time. */
  over: {
    layers: [
      { wave: 'triangle', freq: 440, decay: 0.2, gain: 0.26 },
      { wave: 'triangle', freq: 349, delay: 0.18, decay: 0.2, gain: 0.26 },
      { wave: 'triangle', freq: 220, delay: 0.36, decay: 0.6, gain: 0.3 },
      { wave: 'sine', freq: 110, delay: 0.36, decay: 0.6, gain: 0.24 },
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;

export interface SoundSink {
  playSfx?(recipe: SfxRecipe, options?: { volume?: number }): void;
}

export class Sfx {
  private last = new Map<SfxName, number>();

  constructor(private sink: () => SoundSink | undefined) {}

  /** Play `name` unless it already played within `gap` seconds of `now`. */
  play(name: SfxName, now: number, gap = 0.05, volume?: number): void {
    const prev = this.last.get(name);
    if (prev !== undefined && now - prev < gap && now >= prev) return;
    this.last.set(name, now);
    this.sink()?.playSfx?.(
      SFX[name],
      volume === undefined ? undefined : { volume }
    );
  }

  reset(): void {
    this.last.clear();
  }
}
