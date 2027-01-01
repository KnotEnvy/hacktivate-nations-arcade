// The score player against a clock: it keeps time, holds its place, and leaves
// nothing behind.

import { ScorePlayer } from '@/services/music/ScorePlayer';
import { THEMES } from '@/services/music/themes';

type Call = { at: number };

function makeContext() {
  const starts: Call[] = [];
  const linked = new Set<object>();
  const param = () => {
    const p: Record<string, unknown> = { value: 1 };
    for (const name of [
      'setValueAtTime',
      'linearRampToValueAtTime',
      'exponentialRampToValueAtTime',
      'setTargetAtTime',
    ])
      p[name] = (value: number, at: number) => {
        if (!Number.isFinite(value) || !Number.isFinite(at)) throw new Error(`${name} ${value} ${at}`);
      };
    return p;
  };
  const node = () => {
    const made = {
      gain: param(),
      frequency: param(),
      detune: param(),
      Q: param(),
      pan: param(),
      delayTime: param(),
      playbackRate: param(),
      connect: () => linked.add(made),
      disconnect: () => linked.delete(made),
      setPeriodicWave: () => {},
      start: (at = 0) => starts.push({ at }),
      stop: () => {},
    };
    return made;
  };
  const context = {
    sampleRate: 8000,
    createBuffer: (_: number, length: number, rate: number) => {
      const data = new Float32Array(length);
      return { duration: length / rate, getChannelData: () => data };
    },
    createPeriodicWave: () => ({}),
  } as Record<string, unknown>;
  for (const kind of [
    'Gain', 'Oscillator', 'BufferSource', 'BiquadFilter', 'StereoPanner', 'Convolver', 'Delay', 'WaveShaper',
  ])
    context[`create${kind}`] = node;
  return { context: context as unknown as BaseAudioContext, starts, linked };
}

const score = THEMES.theme_bowling.score!;
const BPM = 100;

function band(plays = () => true) {
  const { context, starts, linked } = makeContext();
  const player = new ScorePlayer(context, score, { out: {} as AudioNode, plays }, BPM);
  while (!player.prepare(50));
  return { player, starts, linked };
}
/** Pumps like the engine does, from one moment to another. */
const run = (player: ScorePlayer, from: number, to: number) => {
  for (let now = from; now < to; now += 0.05) player.pump(now, now + 0.2);
};

jest.setTimeout(30000);

it('makes its instruments first and plays nothing until told to', () => {
  const { player, starts } = band();
  player.pump(0, 5);
  expect(starts).toHaveLength(0);
  player.start(1);
  run(player, 0.9, 6);
  expect(starts.length).toBeGreaterThan(5);
  expect(Math.min(...starts.filter(s => s.at > 0).map(s => s.at))).toBeGreaterThanOrEqual(0.99);
});

it('picks the tune up where it was left, without the notes it missed', () => {
  const { player, starts } = band();
  player.start(0);
  run(player, 0, 8);
  const beat = player.beat(8);
  const before = starts.length;
  player.resume(60);
  run(player, 60, 61);
  expect(Math.abs(player.beat(60.05) - beat)).toBeLessThanOrEqual(1);
  // A second of music, not the 52 that passed.
  expect(starts.length - before).toBeLessThan(40);
});

it('does not rush to catch up after a stall', () => {
  const { player, starts } = band();
  player.start(0);
  run(player, 0, 4);
  const before = starts.length;
  player.pump(34, 34.2);
  expect(starts.length - before).toBeLessThan(15);
});

it('keeps its place in the bar when the tempo changes', () => {
  const { player } = band();
  player.start(0);
  run(player, 0, 6);
  const beat = player.beat(6.5);
  player.setBpm(BPM * 1.5, 6);
  expect(player.beat(6.5)).toBe(beat);
  expect(player.beat(8.5) - beat).toBeGreaterThanOrEqual(4);
});

it('leaves out layers that are switched off', () => {
  const { player, starts } = band(() => false);
  player.start(0);
  run(player, 0, 6);
  expect(starts).toHaveLength(0);
});

it('lets go of everything it holds when stopped', () => {
  const { player, linked } = band();
  player.start(0);
  run(player, 0, 6);
  // Notes unhook themselves as they end; what is left is the band's own.
  const held = linked.size;
  player.stop();
  expect(linked.size).toBeLessThan(held);
  const stopped = linked.size;
  player.pump(7, 9);
  expect(linked.size).toBe(stopped);
});
