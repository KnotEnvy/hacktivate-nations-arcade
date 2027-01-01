/** Short player-triggered sounds, tuned to the key and played through the shell. */
import { frequencyOf } from '../content/theory';
import type { SfxRecipe } from '@/services/sfxSynth';

/** A woodblock-and-paper tap at the given pitch, loud enough to sit with the band. */
export const hitRecipe = (midi: number, strong: boolean): SfxRecipe => ({
  layers: [
    {
      wave: 'triangle',
      freq: frequencyOf(midi),
      decay: 0.09,
      gain: strong ? 0.32 : 0.24,
    },
    {
      wave: 'sine',
      freq: frequencyOf(midi + 12),
      decay: 0.045,
      gain: strong ? 0.16 : 0.1,
    },
    {
      wave: 'noise',
      decay: 0.025,
      gain: strong ? 0.3 : 0.22,
      filter: { type: 'bandpass', freq: 3800, q: 1.2 },
    },
  ],
});

export const MISS: SfxRecipe = {
  layers: [
    { wave: 'sine', freq: 130, to: 70, decay: 0.12, gain: 0.3 },
    {
      wave: 'noise',
      decay: 0.07,
      gain: 0.14,
      filter: { type: 'lowpass', freq: 900 },
    },
    // A knock a phone speaker can play: the two above are mostly too low for it.
    { wave: 'triangle', freq: 233, to: 165, decay: 0.12, gain: 0.24 },
  ],
};

export const EMPTY_TAP: SfxRecipe = {
  gain: 4,
  layers: [
    {
      wave: 'noise',
      decay: 0.02,
      gain: 0.1,
      filter: { type: 'bandpass', freq: 1600, q: 2 },
    },
  ],
};

export const MOVE: SfxRecipe = {
  layers: [{ wave: 'triangle', freq: 660, decay: 0.035, gain: 0.14 }],
};

export const SELECT: SfxRecipe = {
  layers: [
    { wave: 'triangle', freq: 523, decay: 0.08, gain: 0.22 },
    { wave: 'triangle', freq: 784, delay: 0.05, decay: 0.12, gain: 0.2 },
    {
      wave: 'noise',
      decay: 0.03,
      gain: 0.1,
      filter: { type: 'highpass', freq: 3000 },
    },
  ],
};

export const BACK: SfxRecipe = {
  layers: [{ wave: 'triangle', freq: 392, to: 260, decay: 0.09, gain: 0.2 }],
};

/** A press-plate thunk for the grade stamp. */
export const STAMP: SfxRecipe = {
  layers: [
    { wave: 'sine', freq: 180, to: 55, decay: 0.22, gain: 0.6 },
    {
      wave: 'noise',
      decay: 0.12,
      gain: 0.3,
      filter: { type: 'lowpass', freq: 2400, to: 300 },
    },
  ],
};

export const CLICK_HIGH: SfxRecipe = {
  layers: [{ wave: 'square', freq: 1760, decay: 0.035, gain: 0.3 }],
};

export const CLICK: SfxRecipe = {
  layers: [{ wave: 'square', freq: 1175, decay: 0.03, gain: 0.24 }],
};

/** A crowd "hey" for combo milestones. */
export const CHEER: SfxRecipe = {
  layers: [
    {
      wave: 'noise',
      attack: 0.12,
      hold: 0.1,
      decay: 0.55,
      gain: 0.16,
      filter: { type: 'bandpass', freq: 1100, to: 1700, q: 0.8 },
    },
    {
      wave: 'sawtooth',
      freq: 392,
      to: 440,
      attack: 0.08,
      decay: 0.3,
      gain: 0.04,
    },
    {
      wave: 'sawtooth',
      freq: 494,
      to: 523,
      attack: 0.1,
      decay: 0.3,
      gain: 0.03,
    },
  ],
};
