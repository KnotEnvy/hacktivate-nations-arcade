/**
 * The band. Everything here is scheduled on a BaseAudioContext, so the same
 * code plays live and renders offline for level checks.
 */
import { frequencyOf } from '../content/theory';
import type {
  BassPatch,
  CompPatch,
  DrumKind,
  LeadPatch,
  PadPatch,
} from '../content/types';

/** Chrome's compressor looks ahead this far, so music arrives this much late. */
export const MIX_DELAY = 0.006;

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Seeded, so two renders of a song are the same. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let a = 0x2f6e2b1;
    for (let i = 0; i < data.length; i++) {
      a ^= a << 13;
      a ^= a >>> 17;
      a ^= a << 5;
      data[i] = ((a >>> 0) / 4294967296) * 2 - 1;
    }
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

function curve(shape: (x: number) => number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(1024);
  for (let i = 0; i < out.length; i++) out[i] = shape((i / 1023) * 2 - 1);
  return out;
}

/** Straight up to 0.75, then bends so the output never passes 0.95. */
const softLimit = curve(x => {
  const a = Math.abs(x);
  if (a <= 0.75) return x;
  return Math.sign(x) * (0.75 + 0.2 * Math.tanh((a - 0.75) / 0.2));
});

const drive = curve(x => Math.tanh(x * 5) * 0.7);

function reverbImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const noise = noiseBuffer(ctx).getChannelData(0);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const n = noise[(i * (channel ? 7 : 3) + channel * 977) % noise.length];
      data[i] = n * Math.pow(1 - i / length, 3);
    }
  }
  return buffer;
}

type Channel = 'drums' | 'bass' | 'lead' | 'comp' | 'pad' | 'arp' | 'drive';

const CHANNEL_GAIN: Record<Channel, number> = {
  drums: 0.85,
  bass: 0.8,
  lead: 0.9,
  comp: 0.8,
  pad: 0.75,
  arp: 0.7,
  drive: 0.45,
};

interface Env {
  attack?: number;
  /** Seconds the peak is held before release. */
  hold?: number;
  release: number;
  peak: number;
  /** Level the note sags to while held, as a fraction of the peak. */
  sustain?: number;
}

export class Synth {
  private readonly ctx: BaseAudioContext;
  private readonly output: GainNode;
  private readonly mix: GainNode;
  private readonly channels = {} as Record<Channel, GainNode>;
  private readonly reverbSend: GainNode;
  private readonly delaySend: GainNode;
  private readonly delay: DelayNode;
  private level = 1;
  private closed = false;

  constructor(
    ctx: BaseAudioContext,
    destination: AudioNode,
    { volume = 1, reverb = true } = {}
  ) {
    this.ctx = ctx;
    this.level = volume;

    this.mix = ctx.createGain();
    this.mix.gain.value = 0.62;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 8;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.16;
    const limiter = ctx.createWaveShaper();
    limiter.curve = softLimit;
    this.output = ctx.createGain();
    this.output.gain.value = volume;
    this.mix.connect(compressor);
    compressor.connect(limiter);
    limiter.connect(this.output);
    this.output.connect(destination);

    for (const name of Object.keys(CHANNEL_GAIN) as Channel[]) {
      const gain = ctx.createGain();
      gain.gain.value = CHANNEL_GAIN[name];
      this.channels[name] = gain;
      if (name !== 'drive') gain.connect(this.mix);
    }
    const shaper = ctx.createWaveShaper();
    shaper.curve = drive;
    const cabinet = ctx.createBiquadFilter();
    cabinet.type = 'lowpass';
    cabinet.frequency.value = 3200;
    this.channels.drive.connect(shaper);
    shaper.connect(cabinet);
    const driveLevel = ctx.createGain();
    driveLevel.gain.value = 0.3;
    cabinet.connect(driveLevel);
    driveLevel.connect(this.mix);

    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.5;
    if (reverb) {
      const convolver = ctx.createConvolver();
      convolver.buffer = reverbImpulse(ctx, 1.3);
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      this.reverbSend.connect(convolver);
      convolver.connect(wet);
      wet.connect(this.mix);
    }

    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.22;
    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = 0.3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.28;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;
    this.delaySend.connect(this.delay);
    this.delay.connect(damp);
    damp.connect(feedback);
    feedback.connect(this.delay);
    damp.connect(this.mix);
  }

  /** Echoes follow the song: three sixteenths behind. */
  setTempo(beatSeconds: number, when: number): void {
    this.delay.delayTime.setValueAtTime(
      Math.min(1.4, beatSeconds * 0.75),
      Math.max(when, this.ctx.currentTime)
    );
  }

  setVolume(volume: number): void {
    this.level = volume;
    this.output.gain.setValueAtTime(volume, this.ctx.currentTime);
  }

  /** The melody drops away when a note is missed and returns on the next hit. */
  duckLead(ducked: boolean): void {
    this.channels.lead.gain.setTargetAtTime(
      CHANNEL_GAIN.lead * (ducked ? 0.18 : 1),
      this.ctx.currentTime,
      ducked ? 0.02 : 0.015
    );
  }

  /** Fade out and unplug. Notes already scheduled are never heard. */
  close(fade = 0.04): void {
    if (this.closed) return;
    this.closed = true;
    const now = this.ctx.currentTime;
    this.output.gain.setValueAtTime(this.level, now);
    this.output.gain.linearRampToValueAtTime(0, now + fade);
    // A silent source ending is the audio clock's own timer.
    const timer = this.ctx.createBufferSource();
    timer.buffer = this.ctx.createBuffer(1, 8, this.ctx.sampleRate);
    timer.connect(this.output);
    timer.onended = () => this.output.disconnect();
    timer.start(now + fade + 0.02);
  }

  private envelope(t: number, env: Env): { node: GainNode; end: number } {
    const node = this.ctx.createGain();
    const attack = env.attack ?? 0.004;
    const hold = Math.max(0, env.hold ?? 0);
    const g = node.gain;
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(env.peak, t + attack);
    const sustain = env.peak * (env.sustain ?? 1);
    if (hold > 0) g.exponentialRampToValueAtTime(sustain, t + attack + hold);
    const end = t + attack + hold + env.release;
    g.exponentialRampToValueAtTime(0.0001, end);
    return { node, end };
  }

  private osc(
    type: OscillatorType,
    freq: number,
    t: number,
    end: number,
    into: AudioNode,
    detune = 0
  ): OscillatorNode {
    const node = this.ctx.createOscillator();
    node.type = type;
    node.frequency.setValueAtTime(freq, t);
    if (detune) node.detune.setValueAtTime(detune, t);
    node.connect(into);
    node.start(t);
    node.stop(end + 0.02);
    return node;
  }

  private filter(
    type: BiquadFilterType,
    freq: number,
    into: AudioNode,
    q = 0.7
  ): BiquadFilterNode {
    const node = this.ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = freq;
    node.Q.value = q;
    node.connect(into);
    return node;
  }

  private noise(t: number, end: number, into: AudioNode): void {
    const node = this.ctx.createBufferSource();
    node.buffer = noiseBuffer(this.ctx);
    node.loop = true;
    node.connect(into);
    // Start somewhere different each time so bursts do not sound cloned.
    node.start(t, (t * 7.31) % 0.9);
    node.stop(end + 0.02);
  }

  private burst(
    t: number,
    env: Env,
    type: BiquadFilterType,
    freq: number,
    into: AudioNode,
    q = 0.7
  ): void {
    const { node, end } = this.envelope(t, env);
    node.connect(into);
    this.noise(t, end, this.filter(type, freq, node, q));
  }

  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    glide: number,
    t: number,
    env: Env,
    into: AudioNode
  ): void {
    const { node, end } = this.envelope(t, env);
    node.connect(into);
    const osc = this.osc(type, from, t, end, node);
    osc.frequency.exponentialRampToValueAtTime(to, t + glide);
  }

  private vibrato(
    oscs: OscillatorNode[],
    t: number,
    end: number,
    rate: number,
    cents: number,
    delay = 0.18
  ): void {
    if (end - t < delay + 0.1) return;
    const depth = this.ctx.createGain();
    depth.gain.setValueAtTime(0, t + delay);
    depth.gain.linearRampToValueAtTime(cents, t + delay + 0.15);
    const lfo = this.osc('sine', rate, t + delay, end, depth);
    for (const osc of oscs) depth.connect(osc.detune);
    lfo.onended = () => depth.disconnect();
  }

  drum(kind: DrumKind, t: number, vel: number): void {
    const out = this.channels.drums;
    const v = Math.max(0.05, vel);
    switch (kind) {
      case 'kick':
        this.tone(
          'sine',
          160,
          46,
          0.09,
          t,
          { peak: 0.95 * v, release: 0.26 },
          out
        );
        this.burst(t, { peak: 0.14 * v, release: 0.012 }, 'lowpass', 2500, out);
        break;
      case 'snare':
        this.burst(
          t,
          { peak: 0.5 * v, release: 0.15 },
          'bandpass',
          2100,
          out,
          0.6
        );
        this.tone(
          'triangle',
          230,
          165,
          0.05,
          t,
          { peak: 0.34 * v, release: 0.09 },
          out
        );
        this.send(t, 0.12 * v, 0.12);
        break;
      case 'clap':
        for (const [delay, level] of [
          [0, 0.3],
          [0.012, 0.26],
          [0.024, 0.42],
        ]) {
          this.burst(
            t + delay,
            { peak: level * v, release: delay < 0.02 ? 0.012 : 0.13 },
            'bandpass',
            1400,
            out,
            1.1
          );
        }
        break;
      case 'rim':
        this.tone(
          'square',
          1750,
          1600,
          0.02,
          t,
          { peak: 0.14 * v, release: 0.025 },
          out
        );
        this.burst(
          t,
          { peak: 0.16 * v, release: 0.02 },
          'bandpass',
          3200,
          out,
          2
        );
        break;
      case 'hat':
        this.burst(t, { peak: 0.2 * v, release: 0.035 }, 'highpass', 7600, out);
        break;
      case 'open':
        this.burst(t, { peak: 0.19 * v, release: 0.2 }, 'highpass', 6800, out);
        break;
      case 'ride': {
        const bell = this.filter('highpass', 5200, out);
        for (const f of [3120, 4490, 5710]) {
          this.tone(
            'square',
            f,
            f,
            0.01,
            t,
            { peak: 0.035 * v, release: 0.22 },
            bell
          );
        }
        this.burst(t, { peak: 0.07 * v, release: 0.16 }, 'highpass', 8000, out);
        break;
      }
      case 'crash':
        this.burst(t, { peak: 0.3 * v, release: 1.1 }, 'highpass', 3800, out);
        this.burst(
          t,
          { peak: 0.12 * v, release: 0.6 },
          'bandpass',
          2600,
          out,
          0.8
        );
        break;
      case 'tom':
      case 'tomLow': {
        const f = kind === 'tom' ? 215 : 135;
        this.tone(
          'sine',
          f,
          f * 0.66,
          0.16,
          t,
          { peak: 0.6 * v, release: 0.22 },
          out
        );
        this.burst(t, { peak: 0.09 * v, release: 0.05 }, 'lowpass', 1800, out);
        break;
      }
      case 'shaker':
        this.burst(
          t,
          { peak: 0.09 * v, attack: 0.018, release: 0.045 },
          'bandpass',
          6200,
          out,
          1.4
        );
        break;
      case 'cowbell': {
        const band = this.filter('bandpass', 700, out, 1.2);
        for (const f of [562, 845]) {
          this.tone(
            'square',
            f,
            f,
            0.01,
            t,
            { peak: 0.16 * v, release: 0.14 },
            band
          );
        }
        break;
      }
    }
  }

  /** A short reverb tail for a drum, without tapping the whole kit. */
  private send(t: number, level: number, release: number): void {
    this.burst(t, { peak: level, release }, 'bandpass', 2400, this.reverbSend);
  }

  lead(
    patch: LeadPatch,
    midi: number,
    t: number,
    dur: number,
    vel: number
  ): void {
    const f = frequencyOf(midi);
    const out = this.channels.lead;
    const hold = Math.max(0, dur - 0.05);
    const v = vel;
    switch (patch) {
      case 'bell': {
        const length = Math.max(0.5, Math.min(1.8, dur * 1.4));
        const { node, end } = this.envelope(t, {
          peak: 0.3 * v,
          release: length,
        });
        node.connect(out);
        node.connect(this.reverbSend);
        const carrier = this.osc('sine', f, t, end, node);
        const index = this.ctx.createGain();
        index.gain.setValueAtTime(f * 1.6, t);
        index.gain.exponentialRampToValueAtTime(f * 0.05, t + length * 0.6);
        index.connect(carrier.frequency);
        this.osc('sine', f * 3.5, t, end, index);
        this.tone(
          'triangle',
          f,
          f,
          0.01,
          t,
          { peak: 0.16 * v, release: length * 0.8 },
          out
        );
        break;
      }
      case 'super': {
        const { node, end } = this.envelope(t, {
          peak: 0.13 * v,
          hold,
          sustain: 0.45,
          release: 0.1,
        });
        node.connect(out);
        node.connect(this.delaySend);
        const low = this.filter('lowpass', 5200, node, 1);
        for (const detune of [-13, 0, 13])
          this.osc('sawtooth', f, t, end, low, detune);
        break;
      }
      case 'reed': {
        const { node, end } = this.envelope(t, {
          attack: 0.018,
          peak: 0.17 * v,
          hold,
          sustain: 0.8,
          release: 0.07,
        });
        node.connect(out);
        node.connect(this.reverbSend);
        const low = this.filter('lowpass', 2600, node, 1.2);
        const a = this.osc('square', f, t, end, low);
        const b = this.osc('triangle', f, t, end, low, 5);
        this.vibrato([a, b], t, end, 5.6, 14);
        break;
      }
      case 'flute': {
        const { node, end } = this.envelope(t, {
          attack: 0.045,
          peak: 0.27 * v,
          hold,
          sustain: 0.85,
          release: 0.12,
        });
        node.connect(out);
        node.connect(this.reverbSend);
        const a = this.osc('sine', f, t, end, node);
        const air = this.ctx.createGain();
        air.gain.value = 0.16;
        air.connect(node);
        const b = this.osc('triangle', f * 2, t, end, air);
        this.vibrato([a, b], t, end, 5, 16, 0.22);
        this.burst(
          t,
          { attack: 0.02, peak: 0.035 * v, release: 0.14 },
          'bandpass',
          f * 2,
          out,
          3
        );
        break;
      }
      case 'guitar': {
        const { node, end } = this.envelope(t, {
          peak: 0.2 * v,
          hold,
          sustain: 0.3,
          release: 0.08,
        });
        node.connect(this.channels.drive);
        node.connect(this.delaySend);
        const low = this.filter('lowpass', 3000, node);
        const a = this.osc('sawtooth', f, t, end, low, -6);
        const b = this.osc('square', f, t, end, low, 6);
        this.vibrato([a, b], t, end, 6, 18, 0.25);
        const clean = this.envelope(t, {
          peak: 0.09 * v,
          hold,
          sustain: 0.35,
          release: 0.08,
        });
        clean.node.connect(out);
        this.osc(
          'square',
          f,
          t,
          clean.end,
          this.filter('lowpass', 3800, clean.node)
        );
        break;
      }
      case 'pluck': {
        const { node, end } = this.envelope(t, {
          peak: 0.24 * v,
          release: Math.max(0.22, Math.min(1.1, dur)),
        });
        node.connect(out);
        node.connect(this.delaySend);
        const low = this.filter('lowpass', 6500, node, 2);
        low.frequency.setValueAtTime(6500, t);
        low.frequency.exponentialRampToValueAtTime(900, t + 0.22);
        this.osc('sawtooth', f, t, end, low, 4);
        this.osc('square', f, t, end, low, -4);
        this.tone(
          'sine',
          f,
          f,
          0.01,
          t,
          { peak: 0.13 * v, hold: hold * 0.6, release: 0.1 },
          out
        );
        break;
      }
      case 'fiddle': {
        const { node, end } = this.envelope(t, {
          attack: 0.022,
          peak: 0.19 * v,
          hold,
          sustain: 0.85,
          release: 0.06,
        });
        node.connect(out);
        node.connect(this.reverbSend);
        const low = this.filter('lowpass', 3600, node, 1.4);
        const high = this.filter('highpass', 280, low);
        const a = this.osc('sawtooth', f, t, end, high);
        const b = this.osc('sawtooth', f, t, end, high, 8);
        this.vibrato([a, b], t, end, 6.2, 20, 0.12);
        break;
      }
      case 'chip': {
        const { node, end } = this.envelope(t, {
          peak: 0.12 * v,
          hold,
          sustain: 0.45,
          release: 0.03,
        });
        node.connect(out);
        node.connect(this.delaySend);
        const a = this.osc(
          'square',
          f,
          t,
          end,
          this.filter('lowpass', 7000, node)
        );
        this.vibrato([a], t, end, 7, 22, 0.24);
        break;
      }
      case 'brass': {
        const { node, end } = this.envelope(t, {
          attack: 0.022,
          peak: 0.17 * v,
          hold,
          sustain: 0.45,
          release: 0.08,
        });
        node.connect(out);
        node.connect(this.reverbSend);
        const low = this.filter('lowpass', 900, node, 2.2);
        low.frequency.setValueAtTime(700, t);
        low.frequency.exponentialRampToValueAtTime(3800, t + 0.06);
        low.frequency.exponentialRampToValueAtTime(2200, t + 0.25);
        const a = this.osc('sawtooth', f, t, end, low, -7);
        const b = this.osc('sawtooth', f, t, end, low, 7);
        this.vibrato([a, b], t, end, 5.4, 16, 0.25);
        break;
      }
    }
  }

  bass(
    patch: BassPatch,
    midi: number,
    t: number,
    dur: number,
    vel: number
  ): void {
    const f = frequencyOf(midi);
    const out = this.channels.bass;
    const hold = Math.max(0, dur * 0.92 - 0.03);
    const v = vel;
    const env = (peak: number, release = 0.06, sustain = 0.45) =>
      this.envelope(t, { peak: peak * v, hold, sustain, release });
    switch (patch) {
      case 'round':
      case 'nylon':
      case 'upright': {
        const short = patch !== 'round';
        const { node, end } = env(
          0.42,
          short ? 0.09 : 0.14,
          short ? 0.25 : 0.45
        );
        node.connect(out);
        const low = this.filter('lowpass', 900, node);
        const osc = this.osc('triangle', f, t, end, low);
        this.osc('sine', f, t, end, node);
        if (patch === 'upright') {
          osc.frequency.setValueAtTime(f * 0.94, t);
          osc.frequency.exponentialRampToValueAtTime(f, t + 0.05);
          this.burst(
            t,
            { peak: 0.08 * v, release: 0.025 },
            'bandpass',
            900,
            out
          );
        }
        break;
      }
      case 'synth':
      case 'pick': {
        const { node, end } = env(patch === 'pick' ? 0.3 : 0.34);
        node.connect(out);
        const low = this.filter('lowpass', 2000, node, 3);
        low.frequency.setValueAtTime(patch === 'pick' ? 1800 : 2400, t);
        low.frequency.exponentialRampToValueAtTime(320, t + 0.16);
        this.osc('sawtooth', f, t, end, low);
        const sub = env(0.3);
        sub.node.connect(out);
        this.osc('sine', f, t, sub.end, sub.node);
        break;
      }
      case 'reese': {
        const { node, end } = env(0.2, 0.08, 0.9);
        node.connect(out);
        const low = this.filter('lowpass', 620, node, 2);
        this.osc('sawtooth', f, t, end, low, -18);
        this.osc('sawtooth', f, t, end, low, 18);
        const sub = env(0.45, 0.08, 0.9);
        sub.node.connect(out);
        this.osc('sine', f, t, sub.end, sub.node);
        break;
      }
      case 'chip': {
        const { node, end } = env(0.42, 0.02, 0.9);
        node.connect(out);
        this.osc('triangle', f, t, end, node);
        break;
      }
      case 'slap': {
        const { node, end } = env(0.34, 0.05, 0.3);
        node.connect(out);
        const low = this.filter('lowpass', 3600, node, 6);
        low.frequency.setValueAtTime(3800, t);
        low.frequency.exponentialRampToValueAtTime(260, t + 0.09);
        this.osc('sawtooth', f, t, end, low);
        this.osc('square', f * 2, t, end, low);
        this.burst(t, { peak: 0.1 * v, release: 0.014 }, 'highpass', 2500, out);
        const sub = env(0.4, 0.05, 0.5);
        sub.node.connect(out);
        this.osc('sine', f, t, sub.end, sub.node);
        break;
      }
    }
  }

  /** `voice` is the note's place in the chord, used to strum. */
  comp(
    patch: CompPatch,
    midi: number,
    at: number,
    dur: number,
    vel: number,
    voice: number
  ): void {
    const f = frequencyOf(midi);
    const out = this.channels.comp;
    const v = vel;
    switch (patch) {
      case 'epiano': {
        const length = Math.max(0.35, Math.min(1.6, dur));
        const { node, end } = this.envelope(at + voice * 0.012, {
          peak: 0.1 * v,
          release: length,
        });
        node.connect(out);
        node.connect(this.reverbSend);
        const carrier = this.osc('sine', f, at, end, node);
        const index = this.ctx.createGain();
        index.gain.setValueAtTime(f * 1.2, at);
        index.gain.exponentialRampToValueAtTime(f * 0.08, at + 0.35);
        index.connect(carrier.frequency);
        this.osc('sine', f, at, end, index);
        break;
      }
      case 'nylon':
      case 'strum': {
        const t = at + voice * (patch === 'strum' ? 0.016 : 0.009);
        const { node, end } = this.envelope(t, {
          peak: 0.1 * v,
          release: patch === 'strum' ? 0.24 : 0.5,
        });
        node.connect(out);
        node.connect(this.reverbSend);
        const low = this.filter('lowpass', 3800, node);
        low.frequency.setValueAtTime(4200, t);
        low.frequency.exponentialRampToValueAtTime(900, t + 0.25);
        this.osc('triangle', f, t, end, low);
        this.osc('sawtooth', f, t, end, low, 3);
        break;
      }
      case 'stab':
      case 'brass': {
        const brass = patch === 'brass';
        const { node, end } = this.envelope(at, {
          attack: brass ? 0.02 : 0.004,
          peak: 0.062 * v,
          hold: Math.min(0.16, dur),
          sustain: 0.5,
          release: 0.08,
        });
        node.connect(out);
        node.connect(this.reverbSend);
        const low = this.filter('lowpass', 3000, node, brass ? 2 : 1);
        if (brass) {
          low.frequency.setValueAtTime(800, at);
          low.frequency.exponentialRampToValueAtTime(3400, at + 0.05);
        }
        this.osc('sawtooth', f, at, end, low, -8);
        this.osc('sawtooth', f, at, end, low, 8);
        break;
      }
      case 'power': {
        // One root and fifth sounds like a power chord; thirds turn to mud.
        if (voice !== 0 && voice !== 2) return;
        const long = dur > 0.3;
        const { node, end } = this.envelope(at, {
          peak: 0.22 * v,
          hold: long ? dur - 0.06 : 0.02,
          sustain: 0.25,
          release: long ? 0.1 : 0.09,
        });
        node.connect(this.channels.drive);
        const low = this.filter('lowpass', long ? 2800 : 1400, node);
        this.osc('sawtooth', f / 2, at, end, low, -5);
        this.osc('sawtooth', f, at, end, low, 5);
        break;
      }
      case 'clav': {
        const { node, end } = this.envelope(at, {
          peak: 0.085 * v,
          release: 0.09,
        });
        node.connect(out);
        const high = this.filter('highpass', 600, node);
        const low = this.filter('lowpass', 4200, high, 3);
        this.osc('square', f, at, end, low);
        break;
      }
      case 'chip': {
        const { node, end } = this.envelope(at, {
          peak: 0.04 * v,
          release: 0.1,
        });
        node.connect(out);
        this.osc('square', f, at, end, node);
        break;
      }
    }
  }

  pad(patch: PadPatch, midi: number, t: number, dur: number, gain = 1): void {
    const f = frequencyOf(midi);
    const out = this.channels.pad;
    const attack = patch === 'strings' ? 0.18 : 0.35;
    const { node, end } = this.envelope(t, {
      attack: Math.min(attack, dur / 2),
      peak:
        gain * (patch === 'air' ? 0.055 : patch === 'drone' ? 0.035 : 0.028),
      hold: Math.max(0, dur - attack),
      release: 0.35,
    });
    node.connect(out);
    node.connect(this.reverbSend);
    if (patch === 'air') {
      this.osc('triangle', f, t, end, node, -4);
      this.osc('sine', f * 2, t, end, node, 4);
      return;
    }
    const low = this.filter('lowpass', patch === 'strings' ? 2600 : 1100, node);
    this.osc('sawtooth', f, t, end, low, -9);
    this.osc('sawtooth', f, t, end, low, 9);
    if (patch === 'drone') this.osc('square', f / 2, t, end, low);
  }

  arp(midi: number, t: number, dur: number, chip: boolean, gain = 1): void {
    const f = frequencyOf(midi);
    const { node, end } = this.envelope(t, {
      peak: 0.05 * gain,
      release: Math.max(0.09, dur * 1.1),
    });
    node.connect(this.channels.arp);
    node.connect(this.delaySend);
    const low = this.filter('lowpass', chip ? 6000 : 3200, node);
    this.osc(chip ? 'square' : 'triangle', f, t, end, low);
    if (!chip) this.osc('sine', f * 2, t, end, low);
  }
}
