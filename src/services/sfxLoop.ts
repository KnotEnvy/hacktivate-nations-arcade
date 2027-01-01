// Sounds that last as long as something does: an engine, a rolling ball, a
// skid. The game feeds one while it updates. It keeps no switch to turn off:
// each feed also books the fade-out, so a pause, an ending or a hidden tab
// silences it on the audio clock and its nodes free themselves.

export interface LoopLayer {
  wave: OscillatorType | 'noise';
  /** Hz at rate 1. Ignored for noise. */
  freq?: number;
  /** Peak level, 0..1. */
  gain?: number;
  /** The cut-off follows the rate too, so faster is also brighter. */
  filter?: { type: BiquadFilterType; freq: number; q?: number };
  /** A beat in the loudness: turns of a ball, strokes of an engine. Hz at rate 1. */
  throb?: { hz: number; depth: number };
}

export interface LoopRecipe {
  layers: LoopLayer[];
}

export interface LoopOptions {
  /** 0..1, multiplied into the player's effects volume. */
  volume?: number;
  /** Multiplies every pitch, filter and throb. */
  rate?: number;
  /** -1 (left) .. 1 (right). */
  pan?: number;
}

/** Seconds between updates that reach the audio graph. */
const FEED = 0.05;
/** Seconds without a feed before the sound starts to fade. */
const HOLD = 0.25;
const GLIDE = 0.05;
/** Seconds without a feed before the nodes are gone. */
const LIFE = 0.8;
/** Long enough that its repeat is not heard as a beat. */
const NOISE_SECONDS = 7;

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function noise(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

export class SfxLoop {
  private out: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  /** Every pitch, cut-off and throb, with its value at rate 1. */
  private tuned: { param: AudioParam; base: number }[] = [];
  private fedAt = -1;
  private endsAt = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly destination: AudioNode,
    private readonly recipe: LoopRecipe
  ) {}

  /** Call every frame while the sound should be heard. */
  feed(level: number, rate = 1, pan = 0): void {
    const now = this.ctx.currentTime;
    const fresh = !this.out || now > this.endsAt - 0.1;
    if (!fresh && now - this.fedAt < FEED) return;
    if (fresh) {
      if (level <= 0) return;
      this.build(now, rate);
    }
    this.fedAt = now;
    this.endsAt = now + LIFE;
    const gain = this.out!.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(level, now, GLIDE);
    gain.setTargetAtTime(0, now + HOLD, GLIDE);
    for (const { param, base } of this.tuned) param.setTargetAtTime(base * rate, now, GLIDE);
    this.panner?.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, GLIDE);
    for (const source of this.sources) source.stop(this.endsAt);
  }

  private build(now: number, rate: number): void {
    const { ctx } = this;
    const out = ctx.createGain();
    const panner = ctx.createStereoPanner();
    out.gain.setValueAtTime(0, now);
    out.connect(panner);
    panner.connect(this.destination);
    const sources: AudioScheduledSourceNode[] = [];
    /** Where each layer begins in the shared noise, so no two run in step. */
    const offsets = new Map<AudioScheduledSourceNode, number>();
    const tuned: { param: AudioParam; base: number }[] = [];
    const tune = (param: AudioParam, base: number) => {
      param.setValueAtTime(base * rate, now);
      tuned.push({ param, base });
    };
    const oscillator = (type: OscillatorType, hz: number): OscillatorNode => {
      const node = ctx.createOscillator();
      node.type = type;
      tune(node.frequency, hz);
      sources.push(node);
      return node;
    };
    for (const layer of this.recipe.layers) {
      let tail: AudioNode;
      if (layer.wave === 'noise') {
        const node = ctx.createBufferSource();
        node.buffer = noise(ctx);
        node.loop = true;
        offsets.set(node, Math.random() * NOISE_SECONDS);
        sources.push(node);
        tail = node;
      } else {
        tail = oscillator(layer.wave, layer.freq ?? 220);
      }
      if (layer.filter) {
        const filter = ctx.createBiquadFilter();
        filter.type = layer.filter.type;
        filter.Q.value = layer.filter.q ?? 0.7;
        tune(filter.frequency, layer.filter.freq);
        tail.connect(filter);
        tail = filter;
      }
      const level = ctx.createGain();
      level.gain.value = layer.gain ?? 0.5;
      if (layer.throb) {
        const swing = ctx.createGain();
        swing.gain.value = (layer.gain ?? 0.5) * layer.throb.depth;
        oscillator('sine', layer.throb.hz).connect(swing);
        swing.connect(level.gain);
      }
      tail.connect(level);
      level.connect(out);
    }
    sources[0].onended = () => {
      out.disconnect();
      panner.disconnect();
    };
    for (const source of sources) {
      const offset = offsets.get(source);
      if (offset === undefined) source.start(now);
      else (source as AudioBufferSourceNode).start(now, offset);
    }
    this.out = out;
    this.panner = panner;
    this.sources = sources;
    this.tuned = tuned;
  }
}
