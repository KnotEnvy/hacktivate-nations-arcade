// The Ember Depths' own sounds: iron, stone and fire. Systems still name a cue
// by what happened; this is the one place those names become recipes.

import type { AudioManager, SoundName } from '@/services/AudioManager';
import type { SfxRecipe } from '@/services/sfxSynth';

const RECIPES = {
  /** Blade through air. */
  sword_swing: {
    repeats: true,
    gain: 1.9,
    layers: [
      { wave: 'noise', decay: 0.14, attack: 0.02, gain: 1, filter: { type: 'bandpass', freq: 750, to: 2400, q: 0.9 } },
      { wave: 'noise', decay: 0.12, attack: 0.02, gain: 0.6, filter: { type: 'bandpass', freq: 320, to: 620, q: 0.9 } },
      // The edge singing as it passes.
      { wave: 'triangle', freq: 1560, to: 2240, attack: 0.03, decay: 0.15, gain: 0.13 },
      { wave: 'sine', freq: 2130, to: 2980, attack: 0.03, decay: 0.12, gain: 0.08 },
    ],
  },
  /** A boot on flagstones, with the grit under it. */
  footstep_stone: {
    repeats: true,
    layers: [
      { wave: 'sine', freq: 140, to: 74, decay: 0.06, gain: 0.5 },
      { wave: 'noise', decay: 0.045, gain: 0.5, filter: { type: 'bandpass', freq: 1000, to: 620, q: 0.9 } },
      { wave: 'noise', delay: 0.035, decay: 0.05, gain: 0.16, filter: { type: 'bandpass', freq: 2100, q: 1 } },
    ],
  },
  /** Steel drawn: a mimic's lid. */
  sword_draw: {
    layers: [
      { wave: 'noise', decay: 0.22, gain: 0.35, filter: { type: 'highpass', freq: 2400, to: 5200 } },
      { wave: 'sawtooth', freq: 190, to: 90, decay: 0.3, gain: 0.3 },
    ],
  },
  /** Blade on shield. */
  sword_clash: {
    layers: [
      { wave: 'square', freq: 1480, to: 1420, decay: 0.12, gain: 0.18 },
      { wave: 'square', freq: 2210, to: 2160, decay: 0.09, gain: 0.12 },
      { wave: 'noise', decay: 0.05, gain: 0.4, filter: { type: 'highpass', freq: 3000 } },
    ],
  },
  /** A blow that lands. */
  hit: {
    repeats: true,
    layers: [
      { wave: 'triangle', freq: 220, to: 74, decay: 0.12, gain: 1 },
      { wave: 'sine', freq: 130, to: 52, decay: 0.14, gain: 0.6 },
      { wave: 'noise', decay: 0.06, gain: 0.7, filter: { type: 'lowpass', freq: 1800 } },
    ],
  },
  death_cry: {
    layers: [
      { wave: 'sawtooth', freq: 300, to: 60, decay: 0.24, gain: 0.3, filter: { type: 'lowpass', freq: 1400, to: 300 } },
      { wave: 'noise', delay: 0.03, decay: 0.16, gain: 0.25, filter: { type: 'bandpass', freq: 500, to: 180 } },
    ],
  },
  hurt_grunt: {
    layers: [
      { wave: 'sawtooth', freq: 150, to: 72, decay: 0.18, gain: 0.45, filter: { type: 'lowpass', freq: 900 } },
      { wave: 'square', freq: 64, to: 40, decay: 0.22, gain: 0.3 },
    ],
  },
  /** Stone on stone. */
  collision: {
    layers: [
      { wave: 'noise', decay: 0.14, gain: 0.6, filter: { type: 'lowpass', freq: 700, to: 200 } },
      { wave: 'sine', freq: 95, to: 45, decay: 0.16, gain: 0.6 },
    ],
  },
  explosion: {
    layers: [
      { wave: 'noise', decay: 0.5, gain: 0.8, filter: { type: 'lowpass', freq: 2400, to: 120 } },
      { wave: 'sine', freq: 110, to: 30, decay: 0.45, gain: 0.7 },
    ],
  },
  /** Cloth and air: dash, thrown iron, a spell leaving the hand. */
  whoosh: {
    gain: 1.9,
    layers: [
      { wave: 'noise', attack: 0.03, decay: 0.21, gain: 1, filter: { type: 'bandpass', freq: 420, to: 1600, q: 0.9 } },
      { wave: 'noise', attack: 0.02, decay: 0.16, gain: 0.7, filter: { type: 'lowpass', freq: 320, to: 620 } },
    ],
  },
  coin: {
    layers: [
      { wave: 'triangle', freq: 1760, decay: 0.07, gain: 0.3 },
      { wave: 'triangle', freq: 2637, delay: 0.05, decay: 0.14, gain: 0.25 },
    ],
  },
  /** A tumbler turning, a latch dropping. */
  unlock: {
    layers: [
      { wave: 'square', freq: 420, decay: 0.03, gain: 0.2 },
      { wave: 'square', freq: 620, delay: 0.07, decay: 0.03, gain: 0.2 },
      { wave: 'triangle', freq: 880, to: 1320, delay: 0.14, decay: 0.2, gain: 0.28 },
    ],
  },
  /** A page turned: menu movement. */
  click: {
    layers: [
      { wave: 'noise', decay: 0.035, gain: 0.3, filter: { type: 'bandpass', freq: 2600, q: 1.2 } },
      { wave: 'sine', freq: 520, to: 430, decay: 0.04, gain: 0.18 },
    ],
  },
  error: {
    layers: [
      { wave: 'square', freq: 140, decay: 0.09, gain: 0.22 },
      { wave: 'square', freq: 104, delay: 0.1, decay: 0.14, gain: 0.22 },
    ],
  },
  success: {
    layers: [
      { wave: 'triangle', freq: 392, decay: 0.18, gain: 0.3 },
      { wave: 'triangle', freq: 587, delay: 0.09, decay: 0.2, gain: 0.3 },
      { wave: 'triangle', freq: 784, delay: 0.18, decay: 0.4, gain: 0.28 },
    ],
  },
  powerup: {
    layers: [
      { wave: 'sawtooth', freq: 220, to: 660, attack: 0.05, decay: 0.28, gain: 0.2, filter: { type: 'lowpass', freq: 800, to: 3200 } },
      { wave: 'sine', freq: 440, to: 1320, delay: 0.08, decay: 0.3, gain: 0.22 },
    ],
  },
  /** A refused death. */
  extraLife: {
    layers: [
      { wave: 'sine', freq: 523, decay: 0.5, gain: 0.3 },
      { wave: 'sine', freq: 659, delay: 0.1, decay: 0.55, gain: 0.3 },
      { wave: 'sine', freq: 988, delay: 0.22, decay: 0.7, gain: 0.26 },
    ],
  },
  /** The iron gate. */
  gate_open: {
    layers: [
      { wave: 'noise', attack: 0.08, hold: 0.12, decay: 0.35, gain: 0.35, filter: { type: 'bandpass', freq: 260, to: 520, q: 3 } },
      { wave: 'sawtooth', freq: 55, to: 82, attack: 0.05, decay: 0.5, gain: 0.3, filter: { type: 'lowpass', freq: 500 } },
    ],
  },
} satisfies Partial<Record<SoundName, SfxRecipe>>;

/** Cues that repeat in a fight get a little pitch scatter so they stay alive. */
const VARIED = new Set<SoundName>(['sword_swing', 'footstep_stone', 'hit', 'death_cry', 'collision', 'whoosh', 'coin', 'explosion']);

/** His boots: one fall for every stride, and none while he stands or dashes. */
export class Footsteps {
  private left = 0;

  update(walking: boolean, dt: number, cue: (name: SoundName, volume: number) => void): void {
    this.left = walking ? this.left - dt : 0.08;
    if (this.left > 0) return;
    this.left = 0.3;
    cue('footstep_stone', 0.4);
  }
}

export function playCue(audio: AudioManager | undefined, name: SoundName, volume: number): void {
  const recipe = (RECIPES as Partial<Record<SoundName, SfxRecipe>>)[name];
  if (!recipe) {
    audio?.playSound?.(name, { volume });
    return;
  }
  audio?.playSfx?.(recipe, { volume, rate: VARIED.has(name) ? 0.92 + Math.random() * 0.16 : 1 });
}
