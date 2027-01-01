// Vector-era noises: square-wave shots, filtered-noise rock, a sonar that
// quickens as the sector empties.
import { createRng } from '@/games/shared/fx/juice';
import type { LoopOptions, LoopRecipe } from '@/services/sfxLoop';
import type { SfxOptions, SfxRecipe } from '@/services/sfxSynth';
import type { GameEvent } from '../sim/types';
import type { World } from '../sim/world';

const shot: SfxRecipe = {
  repeats: true,
  layers: [{ wave: 'square', freq: 940, to: 230, decay: 0.07, gain: 0.13 }],
};

/** The drive, for as long as it burns. */
export const THRUST: LoopRecipe = {
  layers: [
    { wave: 'noise', gain: 0.42, filter: { type: 'lowpass', freq: 640, q: 0.6 } },
    { wave: 'noise', gain: 0.7, filter: { type: 'lowpass', freq: 230 }, throb: { hz: 5.3, depth: 0.22 } },
    { wave: 'triangle', freq: 88, gain: 0.16, throb: { hz: 7.9, depth: 0.25 } },
  ],
};

const crack = (size: number): SfxRecipe => ({
  layers: [
    {
      wave: 'noise',
      decay: 0.14 + size * 0.34,
      gain: 0.4,
      filter: { type: 'lowpass', freq: 1900 - size * 1300, to: 80 },
    },
    {
      wave: 'triangle',
      freq: 190 - size * 110,
      to: 34,
      decay: 0.12 + size * 0.3,
      gain: 0.45,
    },
  ],
});

const ROCK = { small: crack(0), medium: crack(0.45), large: crack(1) };

const glass: SfxRecipe = {
  layers: [
    { wave: 'triangle', freq: 2300, to: 1400, decay: 0.16, gain: 0.18 },
    {
      wave: 'triangle',
      freq: 1720,
      to: 900,
      delay: 0.04,
      decay: 0.2,
      gain: 0.14,
    },
    ...crack(0.2).layers,
  ],
};

const knock: SfxRecipe = {
  repeats: true,
  layers: [{ wave: 'square', freq: 260, to: 150, decay: 0.04, gain: 0.16 }],
};

const warble = (low: number, high: number): SfxRecipe => ({
  layers: [
    { wave: 'sine', freq: low, to: high, attack: 0.02, decay: 0.1, gain: 0.14 },
    { wave: 'sine', freq: high, to: low, delay: 0.11, decay: 0.1, gain: 0.14 },
  ],
});

const CALL = {
  drifter: warble(420, 520),
  hunter: warble(880, 1180),
  thief: warble(660, 440),
};

const foe: SfxRecipe = {
  layers: [{ wave: 'sawtooth', freq: 340, to: 90, decay: 0.16, gain: 0.14 }],
};

const sonar: SfxRecipe = {
  layers: [
    { wave: 'sine', freq: 620, decay: 0.16, gain: 0.13 },
    { wave: 'sine', freq: 620, delay: 0.17, decay: 0.12, gain: 0.045 },
  ],
};

const warp: SfxRecipe = {
  layers: [
    { wave: 'sine', freq: 180, to: 1700, decay: 0.2, gain: 0.25 },
    {
      wave: 'noise',
      decay: 0.22,
      gain: 0.14,
      filter: { type: 'bandpass', freq: 600, to: 3600, q: 3 },
    },
  ],
};

const notes = (freqs: number[], step: number, gain = 0.2): SfxRecipe => ({
  layers: freqs.map((freq, i) => ({
    wave: 'triangle' as const,
    freq,
    delay: i * step,
    decay: 0.16,
    gain,
  })),
});

const pickup = notes([740, 988, 1480], 0.05);
const extra = notes([392, 523, 659, 1047], 0.09, 0.24);
const cleared = notes([330, 494, 660], 0.11);
const fitted = notes([523, 784, 1175], 0.06, 0.22);
const armed = notes([1320, 1320], 0.12, 0.14);
const inbound = notes([587, 880], 0.09, 0.13);
const found = notes([987, 740, 987, 740], 0.09, 0.2);
const deflected = notes([1568, 2093], 0.03, 0.2);
const select = notes([880], 0, 0.12);

const lost: SfxRecipe = {
  layers: [
    ...crack(1).layers,
    { wave: 'sawtooth', freq: 260, to: 34, delay: 0.05, decay: 0.8, gain: 0.3 },
  ],
};

const huge: SfxRecipe = {
  layers: [
    ...crack(1).layers,
    {
      wave: 'noise',
      delay: 0.12,
      decay: 0.8,
      gain: 0.35,
      filter: { type: 'lowpass', freq: 900, to: 60 },
    },
    { wave: 'sine', freq: 90, to: 28, delay: 0.1, decay: 0.9, gain: 0.55 },
  ],
};

interface Audio {
  playSfx(recipe: SfxRecipe, options?: SfxOptions): void;
  playLoop?(recipe: LoopRecipe, options?: LoopOptions): void;
}

const pan = (x: number) => Math.max(-0.8, Math.min(0.8, (x - 400) / 500));

export class Sound {
  private readonly rng = createRng(5);
  private burn = 0;
  private callClock = 0;
  private pingClock = 1;

  constructor(private readonly audio: Audio | undefined) {}

  private play(recipe: SfxRecipe, options: SfxOptions = {}): void {
    this.audio?.playSfx?.(recipe, {
      rate: 0.95 + this.rng() * 0.1,
      ...options,
    });
  }

  choose(): void {
    this.play(fitted);
  }

  move(): void {
    this.play(select, { volume: 0.6 });
  }

  /** The sounds that run for as long as something is true. */
  loop(dt: number, w: World): void {
    if (w.phase !== 'wave') return;
    // The note rises while the drive is held open.
    const burning = w.ship.alive && w.ship.thrusting;
    this.burn = burning ? Math.min(1, this.burn + dt * 1.6) : 0;
    if (burning) {
      this.audio?.playLoop?.(THRUST, { volume: 0.34, rate: 0.85 + this.burn * 0.35, pan: pan(w.ship.x) * 0.6 });
    }
    this.callClock -= dt;
    const caller = w.saucers[0];
    if (caller && this.callClock <= 0) {
      this.callClock = caller.kind === 'hunter' ? 0.42 : 0.7;
      this.play(CALL[caller.kind], { pan: pan(caller.x), rate: 1 });
    }
    this.pingClock -= dt;
    if (this.pingClock <= 0) {
      const left = w.rocks.length + w.saucers.length + w.mines.length;
      this.pingClock = Math.max(0.4, Math.min(1.5, 0.3 + left * 0.1));
      this.play(sonar, { rate: 1, volume: 0.8 });
    }
  }

  event(event: GameEvent): void {
    switch (event.type) {
      case 'incoming':
        this.play(inbound, { pan: pan(event.x) });
        break;
      case 'camper':
        this.play(found);
        break;
      case 'fire':
        this.play(shot, { volume: 0.7 });
        break;
      case 'hit':
        this.play(knock, { pan: pan(event.x) });
        break;
      case 'rock':
        this.play(event.crystal ? glass : ROCK[event.size], {
          pan: pan(event.x),
        });
        break;
      case 'monolith':
      case 'mothershipDown':
        this.play(huge);
        break;
      case 'saucer':
      case 'nodeDown':
        this.play(ROCK.medium, { pan: pan(event.x) });
        this.play(deflected, { pan: pan(event.x), volume: 0.6 });
        break;
      case 'saucerIn':
        this.callClock = 0;
        break;
      case 'foeFire':
        this.play(foe, { pan: pan(event.x) });
        break;
      case 'armed':
        this.play(armed, { pan: pan(event.x) });
        break;
      case 'blast':
        this.play(ROCK.large, { pan: pan(event.x), rate: 1.3 });
        break;
      case 'warp':
        this.play(warp, { pan: pan(event.to.x) });
        break;
      case 'deflect':
        this.play(deflected);
        break;
      case 'death':
        this.play(lost);
        break;
      case 'respawn':
        this.play(warp, { rate: 0.7, volume: 0.6 });
        break;
      case 'collect':
        this.play(pickup);
        break;
      case 'stolen':
        this.play(cleared, { rate: 0.6 });
        break;
      case 'bomb':
        this.play(huge, { rate: 1.4 });
        break;
      case 'extraShip':
        this.play(extra, { rate: 1 });
        break;
      case 'clear':
        this.play(cleared, { rate: 1 });
        break;
    }
  }
}
