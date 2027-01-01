// Instruments rendered to short buffers in plain arithmetic. A note then costs
// one buffer source and one gain, however rich it sounds.

/** A repeatable random stream, so an instrument is the same on every visit. */
export function noiseStream(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
}

const TAU = Math.PI * 2;

/** Brings a tone to a set level, judged by its loudest tenth of a second. */
export function level(data: Float32Array, rate: number, rms = 0.2, peakLimit = 0.95): Float32Array {
  const size = Math.max(1, Math.floor(rate * 0.1));
  let loudest = 0;
  let peak = 1e-9;
  for (let start = 0; start < data.length; start += size) {
    let sum = 0;
    const end = Math.min(data.length, start + size);
    for (let i = start; i < end; i++) {
      sum += data[i] * data[i];
      peak = Math.max(peak, Math.abs(data[i]));
    }
    loudest = Math.max(loudest, sum / size);
  }
  const gain = Math.min(rms / Math.sqrt(loudest + 1e-12), peakLimit / peak);
  for (let i = 0; i < data.length; i++) data[i] *= gain;
  return data;
}

function fadeTail(data: Float32Array, rate: number, seconds = 0.03): void {
  const n = Math.min(data.length, Math.floor(rate * seconds));
  for (let i = 0; i < n; i++) data[data.length - 1 - i] *= i / n;
}

export interface PluckShape {
  /** Seconds to fall by 60 dB at middle C; low strings ring longer. */
  ring: number;
  /** 0 dull .. 1 bright. */
  bright: number;
  /** Where the string is struck, as a share of its length. */
  pick?: number;
  /** Loudness of the fundamental the box adds under the string. */
  body?: number;
  /** A clean string shape instead of a burst of noise: no grit on low notes. */
  clean?: boolean;
}

/** A plucked string (Karplus-Strong), tuned to a fraction of a sample. */
export function pluck(freq: number, rate: number, shape: PluckShape): Float32Array {
  const ring = shape.ring * Math.min(1.8, Math.max(0.35, Math.sqrt(262 / freq)));
  const out = new Float32Array(Math.floor(rate * Math.min(2.6, ring * 0.8)));
  const period = rate / freq;
  // The loop filter delays by `damp` samples; the rest is made up exactly.
  const damp = 0.5 - shape.bright * 0.42;
  const whole = Math.floor(period - damp);
  const part = period - damp - whole;
  const loss = Math.pow(10, (-3 * period) / rate / ring);
  const a0 = loss * (1 - part) * (1 - damp);
  const a1 = loss * (part * (1 - damp) + (1 - part) * damp);
  const a2 = loss * part * damp;

  const random = noiseStream(Math.round(freq * 10));
  const burst = new Float32Array(whole);
  let smooth = 0;
  let mean = 0;
  const open = 0.12 + shape.bright * 0.7;
  for (let i = 0; i < whole; i++) {
    smooth += (random() - smooth) * open;
    burst[i] = smooth;
    mean += smooth / whole;
  }
  const pick = shape.pick ?? 0.2;
  let comb = Math.max(1, Math.floor(whole * pick));
  if (shape.clean) {
    // The string as the finger leaves it: a bent line, its corner rounded off.
    comb = out.length;
    mean = 0;
    burst.fill(0);
    for (let h = 1; h < Math.min(24, whole / 3); h++) {
      const amp = (Math.sin(Math.PI * h * pick) / Math.pow(h, 1.9 - shape.bright)) * Math.exp((-h * freq) / 4200);
      for (let i = 0; i < whole; i++) burst[i] += amp * Math.sin((TAU * h * i) / whole);
    }
  }
  for (let i = 0; i < out.length; i++) {
    let x = 0;
    if (i < whole) x = burst[i] - mean;
    if (i >= comb && i - comb < whole) x -= burst[i - comb] - mean;
    if (i > whole + 2) x += a0 * out[i - whole] + a1 * out[i - whole - 1] + a2 * out[i - whole - 2];
    out[i] = x;
  }
  if (shape.body) {
    level(out, rate);
    const w = (TAU * freq) / rate;
    const fall = ring * 0.7;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      out[i] += 0.28 * shape.body * Math.sin(w * i) * Math.min(1, t / 0.006) * Math.pow(10, (-3 * t) / fall);
    }
  }
  fadeTail(out, rate);
  return level(out, rate);
}

/** One ringing mode: frequency ratio, loudness, seconds to fall by 60 dB. */
export type Mode = readonly [ratio: number, amp: number, ring: number];

export interface StruckShape {
  modes: readonly Mode[];
  /** Loudness and length of the knock that starts it. */
  knock?: readonly [amp: number, seconds: number];
  /** Depth and rate of a motor tremolo. */
  tremolo?: readonly [depth: number, rate: number];
}

/** A struck bar, bell or key: a handful of decaying sines. */
export function struck(freq: number, rate: number, shape: StruckShape): Float32Array {
  const scale = Math.min(1.5, Math.max(0.4, Math.sqrt(440 / freq)));
  const longest = Math.max(...shape.modes.map(mode => mode[2])) * scale;
  const out = new Float32Array(Math.floor(rate * Math.min(3, longest * 0.75)));
  for (const [ratio, amp, ring] of shape.modes) {
    const f = freq * ratio;
    if (f > rate * 0.45) continue;
    // A turning phasor is far cheaper than a sine per sample.
    const fall = Math.pow(10, -3 / (ring * scale * rate));
    const c = Math.cos((TAU * f) / rate) * fall;
    const s = Math.sin((TAU * f) / rate) * fall;
    let re = amp;
    let im = 0;
    for (let i = 0; i < out.length; i++) {
      out[i] += im;
      const next = re * c - im * s;
      im = re * s + im * c;
      re = next;
      if (i > 4000 && Math.abs(re) + Math.abs(im) < 1e-5) break;
    }
  }
  if (shape.knock) {
    const random = noiseStream(97);
    const [amp, seconds] = shape.knock;
    const n = Math.min(out.length, Math.floor(rate * seconds * 4));
    let smooth = 0;
    for (let i = 0; i < n; i++) {
      smooth += (random() - smooth) * 0.4;
      out[i] += smooth * amp * Math.exp(-i / (rate * seconds));
    }
  }
  if (shape.tremolo) {
    const [depth, speed] = shape.tremolo;
    for (let i = 0; i < out.length; i++) {
      out[i] *= 1 - depth * (0.5 - 0.5 * Math.cos((TAU * speed * i) / rate));
    }
  }
  const soft = Math.floor(rate * 0.0015);
  for (let i = 0; i < soft && i < out.length; i++) out[i] *= i / soft;
  fadeTail(out, rate);
  return level(out, rate);
}

export interface KeyedShape {
  /** Modulator frequency against the note. */
  ratio: number;
  /** Brightness at the strike, and seconds for it to mellow. */
  index: number;
  mellow: number;
  /** Seconds to fall by 60 dB. */
  ring: number;
  /** A second carrier this many cents away. */
  spread?: number;
}

/** Two-operator FM keys: electric pianos, clavs and glassy plucks. */
export function keyed(freq: number, rate: number, shape: KeyedShape): Float32Array {
  const scale = Math.min(1.5, Math.max(0.5, Math.sqrt(330 / freq)));
  const ring = shape.ring * scale;
  const out = new Float32Array(Math.floor(rate * Math.min(2.8, ring * 0.75)));
  const w = (TAU * freq) / rate;
  const w2 = w * Math.pow(2, (shape.spread ?? 0) / 1200);
  // High notes get less modulation, or they turn to glass.
  const index = shape.index * Math.min(1, Math.sqrt(500 / freq));
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const bend = index * Math.exp(-t / shape.mellow) * Math.sin(w * shape.ratio * i);
    const tone = Math.sin(w * i + bend) + (shape.spread ? 0.6 * Math.sin(w2 * i + bend * 0.7) : 0);
    out[i] = tone * Math.pow(10, (-3 * t) / ring) * Math.min(1, t / 0.002);
  }
  fadeTail(out, rate);
  return level(out, rate);
}

/** In-place radix-2 transform. */
function transform(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const c = Math.cos(TAU / size);
    const s = Math.sin(TAU / size);
    for (let start = 0; start < n; start += size) {
      let wr = 1;
      let wi = 0;
      for (let k = start; k < start + half; k++) {
        const r = re[k + half] * wr - im[k + half] * wi;
        const q = re[k + half] * wi + im[k + half] * wr;
        re[k + half] = re[k] - r;
        im[k + half] = im[k] - q;
        re[k] += r;
        im[k] += q;
        const next = wr * c - wi * s;
        wi = wr * s + wi * c;
        wr = next;
      }
    }
  }
}

export interface EnsembleShape {
  /** Loudness of harmonic `h`, which sounds at `hz`. */
  harmonic: (h: number, hz: number) => number;
  /** How far the players are out of tune with each other, in cents. */
  spread: number;
}

/** A seamless loop of many players on one note: strings, voices, breath. */
export function ensemble(freq: number, rate: number, shape: EnsembleShape, size = 32768): Float32Array {
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const random = noiseStream(Math.round(freq * 7) + 13);
  const bin = rate / size;
  for (let h = 1; h * freq < rate * 0.42 && h <= 48; h++) {
    const hz = h * freq;
    const amp = shape.harmonic(h, hz);
    if (amp < 1e-4) continue;
    const width = Math.max(bin * 0.6, hz * (Math.pow(2, shape.spread / 1200) - 1));
    const reach = Math.ceil((width * 2.5) / bin);
    const centre = Math.round(hz / bin);
    for (let k = Math.max(1, centre - reach); k <= centre + reach && k < size / 2; k++) {
      const off = (k * bin - hz) / width;
      const a = (amp * Math.exp(-off * off)) / Math.sqrt(width);
      const phase = random() * Math.PI;
      re[k] += a * Math.cos(phase);
      im[k] += a * Math.sin(phase);
    }
  }
  transform(re, im);
  return level(Float32Array.from(re), rate);
}

export interface DrumShape {
  seconds: number;
  /** Start Hz, end Hz, seconds to glide, loudness, seconds to fade. */
  tones?: ReadonlyArray<readonly [number, number, number, number, number]>;
  noise?: ReadonlyArray<{
    pass: 'low' | 'high' | 'band';
    hz: number;
    q?: number;
    amp: number;
    fade: number;
    attack?: number;
    /** Times at which the burst is struck again, for claps and scrapes. */
    again?: readonly number[];
  }>;
  /** 0 clean .. 3 heavily driven. */
  drive?: number;
  peak?: number;
}

export function drum(rate: number, shape: DrumShape, seed: number): Float32Array {
  const out = new Float32Array(Math.floor(rate * shape.seconds));
  for (const [from, to, glide, amp, fade] of shape.tones ?? []) {
    let phase = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      phase += (TAU * (to + (from - to) * Math.exp(-t / glide))) / rate;
      out[i] += Math.sin(phase) * amp * Math.exp(-t / fade) * Math.min(1, t / 0.0008);
    }
  }
  const random = noiseStream(seed * 101 + 7);
  for (const layer of shape.noise ?? []) {
    // A state-variable filter, run twice a sample so that it stays stable up high.
    const f = 2 * Math.sin((Math.PI * Math.min(0.3, layer.hz / rate)) / 2);
    const damp = 1 / (layer.q ?? 0.8);
    const strikes = [0, ...(layer.again ?? [])];
    let low = 0;
    let band = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      const input = random();
      let high = 0;
      for (let twice = 0; twice < 2; twice++) {
        high = input - low - damp * band;
        band += f * high;
        low += f * band;
      }
      let env = 0;
      for (const at of strikes) {
        if (t < at) break;
        const since = t - at;
        env = Math.min(1, since / (layer.attack ?? 0.0006)) * Math.exp(-since / layer.fade);
      }
      const value = layer.pass === 'low' ? low : layer.pass === 'high' ? high : band;
      out[i] += value * layer.amp * env;
    }
  }
  if (shape.drive) {
    const push = 1 + shape.drive;
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * push);
  }
  let peak = 1e-9;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  const gain = (shape.peak ?? 0.8) / peak;
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  fadeTail(out, rate, 0.01);
  return out;
}

/** A room to play in: two channels of thinning, darkening noise. */
export function room(rate: number, seconds: number, dark: number, channel: number): Float32Array {
  const out = new Float32Array(Math.floor(rate * seconds));
  const random = noiseStream(1000 + channel * 17);
  const gap = Math.floor(rate * (0.008 + channel * 0.003));
  const fall = Math.pow(10, -3 / (rate * seconds));
  let env = 1;
  let smooth = 0;
  let energy = 0;
  for (let i = gap; i < out.length; i++) {
    const open = Math.max(0.04, (1 - dark) * (1 - i / out.length) + 0.05);
    smooth += (random() - smooth) * open;
    out[i] = smooth * env;
    env *= fall;
    energy += out[i] * out[i];
  }
  // Every room returns the same energy, so a send level means one thing.
  const gain = 1 / Math.sqrt(energy + 1e-12);
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return out;
}
