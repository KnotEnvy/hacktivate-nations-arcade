/**
 * A scripted night on stage: one fake timer drives the audio clock, a stand-in
 * audio graph notes when every sound is due, and the player strikes through
 * real keyboard events carrying the moment of the strike.
 */
import { TextEncoder } from 'util';
import { createRng } from '@/games/shared/fx/juice';
import {
  makeCanvas,
  makeCtx,
  makeStubServices,
} from '@/games/shared/gameTestHarness';
import type { Services } from '@/lib/types';
import { MIX_DELAY } from '../audio/synth';
import { compileChart } from '../chart/compile';
import type { ChartNote, Difficulty } from '../chart/types';
import { beatSeconds, compileSong } from '../content/compile';
import { laneCenter, laneLayout } from '../render/highway';
import { songById } from '../content/songs';
import { RhythmGame } from '../RhythmGame';

// Saving measures itself with this; jsdom leaves it out.
Object.assign(globalThis, { TextEncoder });

/** Audio time minus timer time. */
const EPOCH = 5;
/** `currentTime` only moves in render blocks. */
const BLOCK = 128 / 48000;
/** Wireless headphones: large enough that ignoring it would show. */
export const OUTPUT_LATENCY = 0.12;
export const LANE_KEYS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];

export function chartOf(songId: string, difficulty: Difficulty) {
  const song = songById(songId);
  const timeline = compileSong(song);
  const notes = compileChart(timeline, difficulty, {
    lanes: span => song.sections[span.id].lanes?.[difficulty],
  });
  return { song, timeline, notes, beat: beatSeconds(song) };
}

/** A graph that accepts everything a real one would, and no more. */
function fakeContext(now: () => number, starts: number[]) {
  const finite = (...values: number[]) => {
    if (!values.every(Number.isFinite)) throw new TypeError('not finite');
  };
  const param = () => ({
    value: 0,
    setValueAtTime: (v: number, t: number) => finite(v, t),
    linearRampToValueAtTime: (v: number, t: number) => finite(v, t),
    setTargetAtTime: (v: number, t: number, c: number) => finite(v, t, c),
    exponentialRampToValueAtTime: (v: number, t: number) => {
      finite(v, t);
      if (v <= 0) throw new RangeError('exponential ramp to zero');
    },
  });
  const node = () => ({
    gain: param(),
    frequency: param(),
    Q: param(),
    detune: param(),
    delayTime: param(),
    threshold: param(),
    knee: param(),
    ratio: param(),
    attack: param(),
    release: param(),
    connect: () => {},
    disconnect: () => {},
    start: (t = 0) => {
      finite(t);
      starts.push(t);
    },
    stop: (t = 0) => finite(t),
  });
  const context = {
    get currentTime() {
      return now();
    },
    sampleRate: 8000,
    state: 'running',
    destination: node(),
    createGain: node,
    createOscillator: node,
    createBufferSource: node,
    createBiquadFilter: node,
    createDynamicsCompressor: node,
    createWaveShaper: node,
    createDelay: node,
    createConvolver: node,
    createBuffer: (_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
  };
  return context as unknown as AudioContext;
}

interface Strike {
  at: number;
  code: string;
  down: boolean;
}

export function key(code: string, down: boolean, at: number): void {
  const event = new KeyboardEvent(down ? 'keydown' : 'keyup', { code });
  Object.defineProperty(event, 'timeStamp', { value: at * 1000 });
  document.dispatchEvent(event);
}

export class Stage {
  perf = 100;
  readonly canvas = makeCanvas();
  readonly ctx = makeCtx(this.canvas);
  readonly services: Services = makeStubServices();
  readonly game = new RhythmGame({ now: () => this.perf, seed: 1 });
  /** Audio times the metronome was asked to click at. */
  readonly clicks: number[] = [];
  /** Audio times the band's sounds were queued at. */
  readonly sounds: number[] = [];
  private queue: Strike[] = [];
  private readonly rng = createRng(7);
  private frame = 0;
  /** Strike the thumb pads instead of the keys. */
  thumbs = false;
  private readonly audioTime = () =>
    Math.floor((this.perf + EPOCH) / BLOCK) * BLOCK;

  constructor() {
    const context = fakeContext(this.audioTime, this.sounds);
    Object.assign(this.services.audio, {
      getAudioTime: this.audioTime,
      getOutputLatency: () => OUTPUT_LATENCY,
      getOutput: () => ({ context, destination: context.destination }),
      playSfx: (_recipe: unknown, options?: { when?: number }) => {
        if (options?.when !== undefined) this.clicks.push(options.when);
      },
    });
    this.game.init(this.canvas, this.services);
  }

  /** Uneven frames between 125 and 20 a second. */
  readonly jitter = () => 0.008 + this.rng() * 0.042;

  run(seconds: number, frameTime: () => number = () => 1 / 60): void {
    const end = this.perf + seconds;
    while (this.perf < end - 1e-9) {
      const dt = Math.min(frameTime(), end - this.perf);
      this.perf += dt;
      while (this.queue.length && this.queue[0].at <= this.perf) {
        const s = this.queue.shift() as Strike;
        if (this.thumbs) this.thumb(s);
        else key(s.code, s.down, s.at);
      }
      this.game.update(dt);
      if (this.frame++ % 9 === 0) this.game.render(this.ctx);
    }
  }

  /** A finger on, or off, the pad under a key's lane. */
  private thumb({ code, down, at }: Strike): void {
    const lane = LANE_KEYS.indexOf(code);
    const layout = laneLayout(true, this.canvas.height);
    const event = new Event(down ? 'touchstart' : 'touchend');
    const finger = {
      identifier: lane,
      clientX: laneCenter(layout, lane),
      clientY: layout.height - 100,
    };
    Object.defineProperties(event, {
      timeStamp: { value: at * 1000 },
      changedTouches: { value: [finger] },
    });
    this.canvas.dispatchEvent(event);
  }

  /** A quick press on a menu, after the screen has settled. */
  press(code: string): void {
    this.run(0.9);
    key(code, true, this.perf);
    this.run(0.05);
    key(code, false, this.perf);
    this.run(0.05);
  }

  /**
   * Strike every note from song time `from` exactly as it is heard, `habit`
   * seconds late. `origin` is the audio time of the song's first beat.
   */
  perform(
    notes: ChartNote[],
    origin: number,
    habit: number,
    from = -Infinity
  ): void {
    const heard = (t: number) =>
      origin + t + OUTPUT_LATENCY + MIX_DELAY + habit - EPOCH;
    const queue: Strike[] = [];
    const add = (t: number, lane: number, down: boolean) =>
      queue.push({ at: heard(t), code: LANE_KEYS[lane], down });
    for (const note of notes) {
      if (note.end < from) continue;
      // A head already past is only taken up again if it is being held.
      if (note.t < from && note.kind === 'tap') continue;
      let lane = note.lane;
      for (const p of note.path) if (p.t < from) lane = p.lane;
      add(Math.max(note.t, from), lane, true);
      for (const p of note.path) {
        if (p.t < from) continue;
        add(p.t, p.lane, true);
        add(p.t + 0.01, lane, false);
        lane = p.lane;
      }
      add(note.end + (note.kind === 'tap' ? 0.05 : 0.02), lane, false);
    }
    this.queue = queue.sort(
      (a, b) => a.at - b.at || Number(a.down) - Number(b.down)
    );
  }

  /** The player takes their hands away. */
  stopPlaying(): void {
    this.queue = [];
    for (const code of LANE_KEYS) key(code, false, this.perf);
  }

  /** Song time of the last frame, for a song whose origin is known. */
  songTime(origin: number): number {
    return this.perf + EPOCH - origin;
  }
}
