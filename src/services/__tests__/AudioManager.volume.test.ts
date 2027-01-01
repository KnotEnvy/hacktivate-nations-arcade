// How loud effects are against the player's settings, and that a warning is
// still heard when the scene is busy.

import { AudioManager } from '@/services/AudioManager';
import { effectBoost, recipeLoudness } from '@/services/music/loudness';
import type { SfxRecipe } from '@/services/sfxSynth';

interface Param {
  value: number;
  setValueAtTime: jest.Mock;
  linearRampToValueAtTime: jest.Mock;
  exponentialRampToValueAtTime: jest.Mock;
  setTargetAtTime: jest.Mock;
  cancelScheduledValues: jest.Mock;
}

const param = (value = 1): Param => ({
  value,
  setValueAtTime: jest.fn(),
  linearRampToValueAtTime: jest.fn(),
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
  frequency: param(440),
  Q: { value: 1 },
  playbackRate: { value: 1 },
  buffer: null,
  type: 'sine',
  onended: null,
});

let gains: ReturnType<typeof node>[] = [];
let sources = 0;

const context = {
  currentTime: 0,
  state: 'running',
  sampleRate: 100,
  destination: {},
  resume: () => Promise.resolve(),
  createGain: () => {
    const gain = node();
    gains.push(gain);
    return gain;
  },
  createOscillator: () => {
    sources++;
    return node();
  },
  createBufferSource: () => {
    sources++;
    return node();
  },
  createBiquadFilter: () => node(),
  createStereoPanner: () => ({ ...node(), pan: { value: 0 } }),
  createAnalyser: () => ({ ...node(), frequencyBinCount: 1 }),
  createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
};

const ordinary: SfxRecipe = { layers: [{ wave: 'sine', freq: 440, decay: 1, gain: 0.5 }] };
const warning: SfxRecipe = { ...ordinary, warning: true };
/** The coin's own peak, and the lift that brings it clear of the music. */
const COIN = 0.4 * effectBoost(-19.7);

async function setup(master: number) {
  localStorage.clear();
  (globalThis as { AudioContext: unknown }).AudioContext = jest.fn(() => context);
  gains = [];
  const audio = new AudioManager();
  await audio.init();
  // init() makes the master bus first, then the effects bus.
  const [masterBus, effectsBus] = gains;
  audio.setMasterVolume(master);
  gains = [];
  sources = 0;
  return { audio, masterBus, effectsBus };
}

/** The loudest level the built-in coin is asked to reach on its own nodes. */
const coinPeak = () =>
  Math.max(
    ...gains.flatMap(g =>
      [...g.gain.linearRampToValueAtTime.mock.calls, ...g.gain.setValueAtTime.mock.calls].map(
        call => call[0] as number
      )
    )
  );

describe('effect volume', () => {
  it.each([1, 0.5])('applies a master level of %p once, on the master bus', async master => {
    const { audio, masterBus } = await setup(master);
    audio.playSound('coin');
    // The same peak at any master level.
    expect(coinPeak()).toBeCloseTo(COIN);
    expect(masterBus.gain.value).toBe(master);
  });

  it('gives a recipe its lift and no share of the master level of its own', async () => {
    const { audio } = await setup(0.5);
    audio.playSfx(ordinary);
    expect(gains[0].gain.value).toBeCloseTo(effectBoost(recipeLoudness(ordinary)));
  });

  it('lifts a soft effect more than a loud one, and never past it', () => {
    const at = (gain: number): SfxRecipe => ({ layers: [{ wave: 'sine', freq: 880, decay: 0.15, gain }] });
    const loudness = [0.02, 0.05, 0.12, 0.3, 0.6, 1].map(gain => recipeLoudness(at(gain)));
    const lifts = loudness.map(effectBoost);
    const heard = loudness.map((value, i) => value + 20 * Math.log10(lifts[i]));
    for (let i = 1; i < heard.length; i++) {
      expect(lifts[i]).toBeLessThanOrEqual(lifts[i - 1]);
      expect(heard[i]).toBeGreaterThan(heard[i - 1]);
    }
    expect(Math.min(...lifts)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...lifts)).toBeLessThanOrEqual(3.17);
  });

  it('still follows the effects slider', async () => {
    const { audio } = await setup(0.5);
    audio.setSfxVolume(0.5);
    audio.playSound('coin');
    expect(coinPeak()).toBeCloseTo(COIN / 2);
  });

  it('plays nothing at all when muted, warnings included', async () => {
    const { audio, masterBus } = await setup(0.5);
    audio.setMute(true);
    audio.playSound('coin');
    audio.playSound('error');
    audio.playSfx(ordinary);
    audio.playSfx(warning);
    expect(sources).toBe(0);
    expect(masterBus.gain.value).toBe(0);
    audio.setMute(false);
    expect(masterBus.gain.value).toBe(0.5);
  });
});

describe('warnings', () => {
  it('go round the effects bus and dip it', async () => {
    const { audio, masterBus, effectsBus } = await setup(0.5);
    audio.playSfx(ordinary);
    expect(gains[0].connect).toHaveBeenCalledWith(effectsBus);
    expect(effectsBus.gain.setTargetAtTime).not.toHaveBeenCalled();

    gains = [];
    audio.playSfx(warning);
    expect(gains[0].connect).toHaveBeenCalledWith(masterBus);
    expect(effectsBus.gain.setTargetAtTime.mock.calls[0][0]).toBeLessThan(1);
    // And back again once it has sounded.
    expect(effectsBus.gain.setTargetAtTime.mock.calls[1][0]).toBe(1);
  });

  it('are heard when every ordinary voice is busy', async () => {
    const { audio } = await setup(0.5);
    for (let i = 0; i < 100; i++) audio.playSfx(ordinary);
    const busy = sources;
    expect(busy).toBeLessThan(100);
    audio.playSfx(ordinary);
    expect(sources).toBe(busy);
    audio.playSfx(warning);
    expect(sources).toBe(busy + 1);
  });

  it('include the built-in warning buzz', async () => {
    const { audio, masterBus, effectsBus } = await setup(1);
    audio.playSound('error');
    expect(gains.some(g => g.connect.mock.calls.some(call => call[0] === masterBus))).toBe(true);
    expect(effectsBus.gain.setTargetAtTime).toHaveBeenCalled();

    gains = [];
    audio.playSound('click');
    expect(gains.every(g => g.connect.mock.calls.every(call => call[0] === effectsBus))).toBe(true);
  });
});

describe('a game that makes its own music', () => {
  it('plays straight into the master bus unless it needs lifting', async () => {
    const { audio, masterBus } = await setup(0.5);
    audio.playGameMusic('rhythm-challenge');
    expect(audio.getOutput()?.destination).toBe(masterBus);
  });

  it('is lifted to sit with the others, through one bus it keeps', async () => {
    const { audio, masterBus } = await setup(0.5);
    audio.playGameMusic('target-shooter');
    const bus = audio.getOutput()!.destination as unknown as ReturnType<typeof node>;
    expect(bus.gain.value).toBeGreaterThan(1);
    expect(bus.connect).toHaveBeenCalledWith(masterBus);
    expect(audio.getOutput()!.destination).toBe(bus);
  });
});
