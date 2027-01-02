import { SfxLoop, type LoopRecipe } from '@/services/sfxLoop';

const param = () => ({ value: 0, setValueAtTime: jest.fn(), setTargetAtTime: jest.fn(), cancelScheduledValues: jest.fn() });
const node = () => ({
  connect: jest.fn(),
  disconnect: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  gain: param(),
  frequency: param(),
  Q: param(),
  pan: param(),
  onended: null as null | (() => void),
});
type Node = ReturnType<typeof node>;

let gains: Node[] = [];
let sources: Node[] = [];
const kept = (list: Node[]) => () => {
  const made = node();
  list.push(made);
  return made;
};
const context = { currentTime: 0, sampleRate: 8 } as Record<string, unknown> & { currentTime: number };

const engine: LoopRecipe = {
  layers: [
    { wave: 'sawtooth', freq: 60, gain: 0.4, throb: { hz: 20, depth: 0.5 } },
    { wave: 'noise', gain: 0.1, filter: { type: 'bandpass', freq: 500 } },
  ],
};
const loop = () => new SfxLoop(context as unknown as BaseAudioContext, node() as unknown as AudioNode, engine);

beforeEach(() => {
  gains = [];
  sources = [];
  Object.assign(context, {
    currentTime: 1,
    createGain: kept(gains),
    createOscillator: kept(sources),
    createBufferSource: kept(sources),
    createBiquadFilter: node,
    createStereoPanner: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(8) }),
  });
});

it('books its own fade and stop at every feed, so silence needs no call', () => {
  const sound = loop();
  sound.feed(0.5);
  expect(gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 1.25, expect.any(Number));
  for (const source of sources) expect(source.stop).toHaveBeenLastCalledWith(1.8);
  context.currentTime = 1.5;
  sound.feed(0.5);
  expect(gains[0].gain.cancelScheduledValues).toHaveBeenLastCalledWith(1.5);
  for (const source of sources) expect(source.stop).toHaveBeenLastCalledWith(2.3);
});

it('keeps one set of nodes while it is fed every frame', () => {
  const sound = loop();
  for (let i = 0; i < 600; i++) {
    context.currentTime = 1 + i / 60;
    sound.feed(0.5, 1 + i / 600);
  }
  expect(sources).toHaveLength(3);
  // Twenty updates a second reach the audio graph, not sixty.
  expect(sources[0].stop.mock.calls.length).toBeLessThan(210);
});

it('moves every pitch with the rate', () => {
  const sound = loop();
  sound.feed(0.5, 1);
  context.currentTime = 1.1;
  sound.feed(0.5, 2);
  expect(sources.map(s => s.frequency.setTargetAtTime.mock.lastCall?.[0])).toEqual([120, 40, undefined]);
});

it('frees its nodes when it ends and starts anew when fed again', () => {
  const sound = loop();
  sound.feed(0.5);
  sources[0].onended?.();
  expect(gains[0].disconnect).toHaveBeenCalled();
  context.currentTime = 5;
  sound.feed(0.5);
  expect(sources).toHaveLength(6);
});

it('makes nothing for a sound that is turned down', () => {
  loop().feed(0);
  expect(sources).toHaveLength(0);
});
