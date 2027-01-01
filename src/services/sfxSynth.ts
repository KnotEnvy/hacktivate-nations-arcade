// Original sound effects as data. A recipe is a few oscillator or noise layers;
// each game keeps its own recipes so cabinets do not share a sound palette.

export interface SfxLayer {
  wave: OscillatorType | 'noise';
  /** Start frequency in Hz. Ignored for noise. */
  freq?: number;
  /** Frequency the layer glides to over its length. */
  to?: number;
  /** Seconds before this layer starts. */
  delay?: number;
  attack?: number;
  hold?: number;
  decay: number;
  /** Peak level, 0..1. */
  gain?: number;
  filter?: { type: BiquadFilterType; freq: number; to?: number; q?: number };
}

export interface SfxRecipe {
  layers: SfxLayer[];
  gain?: number;
  /** A danger the player must hear: it dips other effects and is not crowded out. */
  warning?: boolean;
  /**
   * Heard over and over: no two plays are quite alike in pitch, brightness,
   * length and level, so a long run of them does not sound stamped out.
   */
  repeats?: boolean;
}

export interface SfxOptions {
  /** 0..1, multiplied into the player's effects volume. */
  volume?: number;
  /** Playback pitch multiplier. */
  rate?: number;
  /** -1 (left) .. 1 (right). */
  pan?: number;
  /** AudioContext time to start at; defaults to now. */
  when?: number;
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function noise(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

/** 1, give or take `spread`. */
const about = (spread: number): number => 1 + (Math.random() * 2 - 1) * spread;

/** Schedules a recipe and returns the time its last layer ends. */
export function playRecipe(
  ctx: BaseAudioContext,
  destination: AudioNode,
  recipe: SfxRecipe,
  level: number,
  options: SfxOptions = {}
): number {
  const start = Math.max(ctx.currentTime, options.when ?? 0);
  const loose = recipe.repeats ? 1 : 0;
  const rate = (options.rate ?? 1) * about(0.03 * loose);
  const bright = about(0.15 * loose);
  const length = about(0.12 * loose);
  const out = ctx.createGain();
  out.gain.value = level * (recipe.gain ?? 1) * about(0.17 * loose);
  let tail: AudioNode = out;
  if (options.pan) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, options.pan));
    out.connect(panner);
    tail = panner;
  }
  tail.connect(destination);

  let end = start;
  let live = recipe.layers.length;
  for (const layer of recipe.layers) {
    const t0 = start + (layer.delay ?? 0);
    const attack = Math.max(0.001, layer.attack ?? 0.002);
    const t1 = t0 + attack + (layer.hold ?? 0);
    const t2 = t1 + Math.max(0.005, layer.decay * length);
    end = Math.max(end, t2);

    let source: AudioScheduledSourceNode;
    if (layer.wave === 'noise') {
      const node = ctx.createBufferSource();
      node.buffer = noise(ctx);
      node.loop = true;
      node.playbackRate.value = rate;
      source = node;
    } else {
      const node = ctx.createOscillator();
      node.type = layer.wave;
      const f = Math.max(1, (layer.freq ?? 440) * rate);
      node.frequency.setValueAtTime(f, t0);
      if (layer.to) {
        node.frequency.exponentialRampToValueAtTime(
          Math.max(1, layer.to * rate),
          t2
        );
      }
      source = node;
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, layer.gain ?? 0.5),
      t0 + attack
    );
    env.gain.setValueAtTime(Math.max(0.0002, layer.gain ?? 0.5), t1);
    env.gain.exponentialRampToValueAtTime(0.0001, t2);

    if (layer.filter) {
      const filter = ctx.createBiquadFilter();
      filter.type = layer.filter.type;
      filter.frequency.setValueAtTime(layer.filter.freq * bright, t0);
      if (layer.filter.to) {
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(20, layer.filter.to * bright),
          t2
        );
      }
      filter.Q.value = layer.filter.q ?? 0.7;
      source.connect(filter);
      filter.connect(env);
    } else {
      source.connect(env);
    }
    env.connect(out);
    source.onended = () => {
      env.disconnect();
      if (--live === 0) tail.disconnect();
    };
    // Start noise at a random point so repeats do not sound stamped out.
    if (layer.wave === 'noise') {
      (source as AudioBufferSourceNode).start(t0, Math.random() * 0.5);
    } else {
      source.start(t0);
    }
    source.stop(t2 + 0.02);
  }
  return end;
}
