// How loud an effect will sound, read from its recipe instead of its playback.

import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';

/** Mean power of each wave at full level. */
const POWER: Record<string, number> = { sine: 0.5, triangle: 1 / 3, sawtooth: 1 / 3, square: 1 };
const FRAME = 0.01;
/** Noise spreads over the whole band, of which a filter keeps a part. */
const BAND = 24000;

/** What the ear makes of a pitch, as a power ratio (after BS.1770). */
const heard = (hz: number): number => {
  const low = (hz * hz) / (hz * hz + 60 * 60);
  const high = 1 + 1.5 * ((hz * hz) / (hz * hz + 1650 * 1650));
  return low * low * high;
};

const at = (from: number, to: number | undefined, share: number): number =>
  to ? from * Math.pow(Math.max(1, to) / Math.max(1, from), share) : from;

function power(layer: SfxLayer, share: number): number {
  const { filter } = layer;
  const cut = filter ? at(filter.freq, filter.to, share) : 0;
  const q = filter?.q ?? 0.7;
  if (layer.wave === 'noise') {
    if (!filter) return (1 / 3) * 2.2;
    if (filter.type === 'lowpass') return (1 / 3) * Math.min(1, cut / BAND) * heard(cut * 0.5);
    if (filter.type === 'highpass') return (1 / 3) * Math.max(0.1, 1 - cut / BAND) * heard(Math.max(cut, 3000));
    return (1 / 3) * Math.min(1, (1.57 * cut) / q / BAND) * heard(cut);
  }
  const hz = at(layer.freq ?? 440, layer.to, share);
  let kept = 1;
  if (filter?.type === 'lowpass') kept = 1 / (1 + Math.pow(hz / cut, 4));
  else if (filter?.type === 'highpass') kept = 1 / (1 + Math.pow(cut / hz, 4));
  else if (filter) kept = 1 / (1 + Math.pow(q * (hz / cut - cut / hz), 2));
  return POWER[layer.wave] * kept * heard(hz);
}

/** The reading below, moved to what the mixer gives at the default sliders. */
const AT_DEFAULT = -6.7;

/**
 * A multiplier that brings a soft effect up to where it is heard over the music
 * and leaves a loud one nearly alone, so their order never changes.
 */
export function effectBoost(loudness: number): number {
  const decibels = Math.min(10, Math.max(0, 7 - 0.4 * (loudness + 29)));
  return Math.pow(10, decibels / 20);
}

const known = new WeakMap<SfxRecipe, number>();

/** Loudest tenth of a second, in decibels at the default sliders. */
export function recipeLoudness(recipe: SfxRecipe): number {
  const before = known.get(recipe);
  if (before !== undefined) return before;
  const frames: number[] = [];
  for (const layer of recipe.layers) {
    const attack = Math.max(0.001, layer.attack ?? 0.002);
    const held = attack + (layer.hold ?? 0);
    const length = held + Math.max(0.005, layer.decay);
    const peak = Math.max(0.0002, layer.gain ?? 0.5);
    for (let t = FRAME / 4; t < Math.min(3, length); t += FRAME / 2) {
      const gain =
        t < attack
          ? 0.0001 * Math.pow(peak / 0.0001, t / attack)
          : t < held
            ? peak
            : peak * Math.pow(0.0001 / peak, (t - held) / (length - held));
      const frame = Math.floor(((layer.delay ?? 0) + t) / FRAME);
      frames[frame] = (frames[frame] ?? 0) + (gain * gain * power(layer, t / length)) / 2;
    }
  }
  let best = 1e-9;
  for (let i = 0; i < Math.max(1, frames.length - 9); i++) {
    let sum = 0;
    for (let j = i; j < i + 10; j++) sum += frames[j] ?? 0;
    best = Math.max(best, sum / 10);
  }
  const loud = AT_DEFAULT + 10 * Math.log10(best) + 20 * Math.log10(recipe.gain ?? 1);
  known.set(recipe, loud);
  return loud;
}
