// The fairground band, made of oscillators: a gentle calliope waltz for the
// pier and a march for the contraptions that comes apart as they do. Both
// tunes are written for this gallery.

import { createRng } from '@/games/shared/fx/juice';
import type { AudioManager } from '@/services/AudioManager';
import { preferredMusic } from '@/services/musicPrefs';

export interface Tune {
  name: 'fair' | 'contraption';
  /** 0 whole .. 1 wrecked. */
  ruin: number;
  /** 0..1, turned down while shooting. */
  level: number;
}

export const FAIR: Tune = { name: 'fair', ruin: 0, level: 1 };

/** How far ahead notes are queued on the audio clock. */
const AHEAD = 0.25;

/** Semitones from the key note; a dash holds, a dot rests. */
const bars = (lines: string): number[][] =>
  lines
    .trim()
    .split('\n')
    .map(line =>
      line
        .trim()
        .split(/\s+/)
        .map(n => (n === '-' || n === '.' ? NaN : Number(n)))
    );

interface Score {
  root: number;
  /** Seconds per eighth note. */
  step: number;
  melody: number[][];
  chords: ReadonlyArray<readonly [number, number, number]>;
  /** Eighths that take the bass, the chord and the drum. */
  bass: readonly number[];
  pah: readonly number[];
  drum: readonly number[];
}

const F: [number, number, number] = [0, 4, 7];
const Bb: [number, number, number] = [5, 9, 12];
const C: [number, number, number] = [7, 11, 14];
const Dm: [number, number, number] = [9, 12, 16];
const Gm: [number, number, number] = [2, 5, 9];

const SCORES: Record<Tune['name'], Score> = {
  // A waltz in F: sixteen bars of six eighths.
  fair: {
    root: 349.23,
    step: 0.232,
    melody: bars(`
      7 - 4 - 0 -
      4 5 7 - 12 -
      9 - 5 - 9 -
      14 12 9 - - -
      11 - 14 - 7 -
      14 12 11 - 7 -
      12 - 9 - 7 -
      4 - - - 7 -
      9 - 12 - 16 -
      14 12 9 - 4 -
      5 - 9 - 14 -
      12 9 5 - 2 -
      7 9 11 - 14 -
      17 16 14 - 11 -
      12 - - - 9 7
      11 - 14 - 7 .
    `),
    chords: [F, F, Bb, Bb, C, C, F, F, Dm, Dm, Gm, Gm, C, C, F, C],
    bass: [0],
    pah: [2, 4],
    drum: [0, 4],
  },
  // A march in D minor: eight bars of eight.
  contraption: {
    root: 293.66,
    step: 0.19,
    melody: bars(`
      0 3 7 3 12 - 7 -
      8 7 5 3 7 - - -
      5 8 12 8 17 - 12 -
      14 11 7 11 14 - 19 -
      12 - 15 14 12 - 7 -
      8 12 15 12 20 - 15 -
      17 15 14 12 11 14 17 14
      12 - 7 - 0 - . .
    `),
    chords: [
      [0, 3, 7],
      [0, 3, 7],
      [5, 8, 12],
      [7, 11, 14],
      [0, 3, 7],
      [8, 12, 15],
      [7, 11, 14],
      [0, 3, 7],
    ],
    bass: [0, 4],
    pah: [2, 6],
    drum: [0, 2, 4, 6, 7],
  },
};

const ratio = (semitones: number): number => 2 ** (semitones / 12);

export class Band {
  private bus: GainNode | null = null;
  private context: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private playing: Tune['name'] | null = null;
  private next = 0;
  private step = 0;
  private rng = createRng(12);
  /** The player chose their own music for this game: leave it be. */
  private yielded = false;
  private checked = -9;
  private wound = false;

  constructor(
    private readonly audio: () => AudioManager | undefined,
    private readonly gameId: string
  ) {}

  /** Queue whatever falls in the next moment. Call once a frame. */
  update(tune: Tune): void {
    const manager = this.audio();
    const output = manager?.getOutput?.();
    if (!manager || !output || output.context.state !== 'running') return;
    const ctx = output.context;
    const now = ctx.currentTime;

    if (now - this.checked > 1 || now < this.checked) {
      this.checked = now;
      this.yielded = preferredMusic(this.gameId) !== null;
    }
    if (this.yielded) {
      this.stop();
      return;
    }
    // The platform's own track gives way to the fair's.
    if (manager.getCurrentTrackName?.()) manager.stopMusic?.(0.2);

    if (!this.bus || this.context !== ctx) this.open(ctx, output.destination);
    const bus = this.bus!;
    const volume = (manager.getMusicVolume?.() ?? 0.4) * 0.5 * tune.level;
    bus.gain.setTargetAtTime?.(volume, now, 0.25);

    if (tune.name !== this.playing) {
      this.playing = tune.name;
      this.step = 0;
      this.next = now + 0.08;
      this.wound = false;
    }
    if (tune.ruin >= 1) {
      if (!this.wound) this.windDown(now);
      return;
    }
    this.wound = false;
    // Never try to catch up after a stall.
    if (this.next < now) this.next = now + 0.05;
    while (this.next < now + AHEAD) {
      this.playStep(SCORES[tune.name], tune.ruin, this.next);
      const limp = 1 + tune.ruin * 0.4 + (this.rng() - 0.5) * tune.ruin * 0.5;
      this.next += SCORES[tune.name].step * limp;
      this.step += 1;
    }
  }

  private open(ctx: AudioContext, destination: AudioNode): void {
    this.bus?.disconnect();
    this.context = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(destination);
    this.playing = null;
    const buffer = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = this.rng() * 2 - 1;
    this.noise = buffer;
  }

  private playStep(score: Score, ruin: number, at: number): void {
    const bar = Math.floor(this.step / score.melody[0].length);
    const beat = this.step % score.melody[0].length;
    const index = bar % score.melody.length;
    const chord = score.chords[index];
    const off = () => (this.rng() - 0.5) * ruin * ruin * 160;

    // Voices give out one by one: drum, chords, bass, then only the tune.
    const note = score.melody[index][beat];
    if (!Number.isNaN(note) && this.rng() > ruin * 0.4) {
      let held = 1;
      const line = score.melody[index];
      while (beat + held < line.length && Number.isNaN(line[beat + held])) {
        held += 1;
      }
      const freq = score.root * ratio(note);
      const length = held * score.step * 0.9;
      this.voice('square', freq, at, length, 0.09, 2600, off());
      this.voice('triangle', freq * 2.005, at, length, 0.07, 6000, off());
    }
    if (score.bass.includes(beat) && ruin < 0.8) {
      const low = beat === 0 && bar % 2 === 0 ? chord[0] : chord[2] - 12;
      const freq = score.root * ratio(low - 24);
      this.voice('triangle', freq, at, score.step * 1.7, 0.3, 900, off());
    }
    if (score.pah.includes(beat) && ruin < 0.55) {
      for (const tone of chord) {
        const freq = score.root * ratio(tone - 12);
        this.voice('square', freq, at, score.step * 0.6, 0.028, 1500, off());
      }
    }
    if (score.drum.includes(beat) && (ruin < 0.35 || this.rng() > ruin)) {
      this.brush(at, beat === 0 ? 700 : 5200, beat === 0 ? 0.22 : 0.07);
    }
    // A wheeze from a split bellows.
    if (ruin > 0.45 && this.rng() < ruin * 0.08) this.brush(at, 1800, 0.2);
  }

  private voice(
    type: OscillatorType,
    freq: number,
    at: number,
    length: number,
    peak: number,
    cutoff: number,
    cents: number
  ): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = cents;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.02);
    gain.gain.setValueAtTime(peak * 0.8, at + Math.max(0.03, length - 0.05));
    gain.gain.linearRampToValueAtTime(0, at + length + 0.03);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus!);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  private brush(at: number, freq: number, peak: number): void {
    const ctx = this.context!;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, at);
    gain.gain.linearRampToValueAtTime(0, at + 0.09);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus!);
    source.start(at);
    source.stop(at + 0.12);
  }

  /** The last gasp of a beaten machine: a chord that sags to nothing. */
  private windDown(now: number): void {
    this.wound = true;
    const ctx = this.context!;
    for (const tone of [0, 3, 7, 12]) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      const freq = SCORES.contraption.root * ratio(tone - 12);
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.3, now + 1.7);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.linearRampToValueAtTime(0, now + 1.8);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.bus!);
      osc.start(now);
      osc.stop(now + 1.85);
    }
  }

  /** Fade out and let go. The next update starts afresh. */
  stop(): void {
    const bus = this.bus;
    if (!bus || !this.context) return;
    const now = this.context.currentTime;
    bus.gain.cancelScheduledValues?.(now);
    bus.gain.setTargetAtTime?.(0, now, 0.05);
    this.bus = null;
    this.playing = null;
  }

  destroy(): void {
    this.stop();
    this.bus = null;
    this.context = null;
  }
}
