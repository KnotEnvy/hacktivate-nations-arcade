import { AudioManager } from '@/services/AudioManager';
import { playRecipe, type SfxRecipe } from '@/services/sfxSynth';

const param = () => ({
  value: 0,
  setValueAtTime: jest.fn(),
  exponentialRampToValueAtTime: jest.fn(),
  setTargetAtTime: jest.fn(),
  cancelScheduledValues: jest.fn(),
});
const node = () => ({
  connect: jest.fn(),
  disconnect: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  gain: param(),
  frequency: param(),
  playbackRate: param(),
  Q: param(),
  pan: param(),
  type: '',
  loop: false,
  buffer: null,
  onended: null as null | (() => void),
});

let gains: ReturnType<typeof node>[] = [];
let sources: ReturnType<typeof node>[] = [];
const source = () => {
  const made = node();
  sources.push(made);
  return made;
};
const context = {
  state: 'running' as AudioContextState,
  currentTime: 1,
  sampleRate: 8,
  destination: {},
  resume: jest.fn(() => Promise.resolve()),
  createGain: () => {
    const made = node();
    gains.push(made);
    return made;
  },
  createOscillator: source,
  createBufferSource: source,
  createBiquadFilter: node,
  createStereoPanner: node,
  createAnalyser: node,
  createBuffer: () => ({ getChannelData: () => new Float32Array(8) }),
};

const blip: SfxRecipe = { layers: [{ wave: 'square', freq: 440, decay: 0.1 }] };

beforeEach(() => {
  gains = [];
  sources = [];
  context.state = 'running';
  localStorage.clear();
});

it('returns when the last layer ends, including delays', () => {
  const end = playRecipe(
    context as unknown as BaseAudioContext,
    node() as unknown as AudioNode,
    {
      layers: [
        { wave: 'sine', decay: 0.1 },
        { wave: 'noise', delay: 0.5, attack: 0.1, hold: 0.1, decay: 0.2 },
      ],
    },
    1
  );
  expect(end).toBeCloseTo(1.9);
});

it('never plays a repeating sound quite the same twice, and leaves others exact', () => {
  const pitches = (recipe: SfxRecipe) => {
    sources = [];
    for (let i = 0; i < 6; i++) playRecipe(context as unknown as BaseAudioContext, node() as unknown as AudioNode, recipe, 1);
    return sources.map(s => s.frequency.setValueAtTime.mock.calls[0][0] as number);
  };
  expect(new Set(pitches(blip))).toEqual(new Set([440]));
  const loose = pitches({ ...blip, repeats: true });
  expect(new Set(loose).size).toBeGreaterThan(1);
  for (const pitch of loose) expect(Math.abs(pitch / 440 - 1)).toBeLessThanOrEqual(0.03);
});

it('frees the voice once every layer has finished', () => {
  const destination = node();
  playRecipe(
    context as unknown as BaseAudioContext,
    destination as unknown as AudioNode,
    { layers: [...blip.layers, ...blip.layers] },
    1
  );
  const out = gains[0];
  sources[0].onended?.();
  expect(out.disconnect).not.toHaveBeenCalled();
  sources[1].onended?.();
  expect(out.disconnect).toHaveBeenCalled();
});

describe('AudioManager.playSfx', () => {
  const start = async () => {
    Object.defineProperty(globalThis, 'AudioContext', {
      writable: true,
      value: jest.fn(() => context),
    });
    const audio = new AudioManager();
    await audio.init();
    sources = [];
    return audio;
  };

  it('caps simultaneous voices and frees them as time passes', async () => {
    const audio = await start();
    for (let i = 0; i < 100; i++) audio.playSfx(blip);
    expect(sources).toHaveLength(32);
    context.currentTime += 1;
    audio.playSfx(blip);
    expect(sources).toHaveLength(33);
  });

  it('queues almost nothing while audio is locked', async () => {
    const audio = await start();
    context.state = 'suspended';
    for (let i = 0; i < 100; i++) audio.playSfx(blip);
    expect(sources.length).toBeLessThanOrEqual(4);
  });

  it('is silent while muted', async () => {
    const audio = await start();
    audio.setMute(true);
    audio.playSfx(blip);
    expect(sources).toHaveLength(0);
  });
});

it('keeps a loop under the effects slider and mute', async () => {
  const audio = new AudioManager();
  (globalThis as unknown as { AudioContext: unknown }).AudioContext = function () {
    return context;
  };
  await audio.init();
  const hum = { layers: [{ wave: 'sine' as const, freq: 100 }] };
  audio.setSfxVolume(0);
  audio.playLoop(hum);
  audio.setSfxVolume(1);
  audio.setMute(true);
  audio.playLoop(hum);
  expect(sources).toHaveLength(0);
  audio.setMute(false);
  audio.playLoop(hum);
  expect(sources).toHaveLength(1);
});
