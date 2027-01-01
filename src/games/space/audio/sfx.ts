// The war film's soundtrack of thumps, cannon and klaxons.
import { createRng } from '@/games/shared/fx/juice';
import type { SfxOptions, SfxRecipe } from '@/services/sfxSynth';
import type { GameEvent, WeaponPath } from '../sim/types';

const cannon: SfxRecipe = {
  layers: [
    { wave: 'square', freq: 720, to: 190, decay: 0.07, gain: 0.16 },
    {
      wave: 'noise',
      decay: 0.04,
      gain: 0.12,
      filter: { type: 'highpass', freq: 2200 },
    },
  ],
};

const lance: SfxRecipe = {
  layers: [
    { wave: 'sawtooth', freq: 1100, to: 240, decay: 0.14, gain: 0.14 },
    { wave: 'sine', freq: 220, to: 90, decay: 0.12, gain: 0.3 },
  ],
};

const swarm: SfxRecipe = {
  layers: [
    { wave: 'triangle', freq: 520, to: 940, decay: 0.08, gain: 0.22 },
    {
      wave: 'noise',
      decay: 0.1,
      gain: 0.08,
      filter: { type: 'bandpass', freq: 1500, to: 3200, q: 2 },
    },
  ],
};

const tick: SfxRecipe = {
  layers: [{ wave: 'square', freq: 1900, to: 1200, decay: 0.025, gain: 0.12 }],
};

const clank: SfxRecipe = {
  layers: [
    { wave: 'triangle', freq: 2400, to: 2100, decay: 0.09, gain: 0.18 },
    { wave: 'square', freq: 320, decay: 0.03, gain: 0.1 },
  ],
};

const boom = (size: number): SfxRecipe => ({
  layers: [
    {
      wave: 'noise',
      decay: 0.22 + size * 0.4,
      gain: 0.45,
      filter: { type: 'lowpass', freq: 2200 - size * 1200, to: 90 },
    },
    {
      wave: 'sine',
      freq: 150 - size * 70,
      to: 36,
      decay: 0.2 + size * 0.35,
      gain: 0.55,
    },
  ],
});

const SMALL = boom(0);
const MEDIUM = boom(0.45);
const HUGE = boom(1);

const hurt: SfxRecipe = {
  layers: [
    ...boom(0.6).layers,
    { wave: 'square', freq: 420, to: 180, delay: 0.02, decay: 0.3, gain: 0.25 },
  ],
};

const shieldPing: SfxRecipe = {
  layers: [
    { wave: 'sine', freq: 1500, to: 900, decay: 0.2, gain: 0.3 },
    { wave: 'sine', freq: 2260, decay: 0.12, gain: 0.14 },
  ],
};

const pickup: SfxRecipe = {
  layers: [392, 523, 659, 880].map((freq, i) => ({
    wave: 'triangle' as const,
    freq,
    delay: i * 0.045,
    decay: 0.12,
    gain: 0.3,
  })),
};

const airStrike: SfxRecipe = {
  layers: [
    { wave: 'sawtooth', freq: 130, to: 420, decay: 0.5, gain: 0.2 },
    {
      wave: 'noise',
      attack: 0.12,
      hold: 0.25,
      decay: 0.9,
      gain: 0.5,
      filter: { type: 'lowpass', freq: 4200, to: 80 },
    },
    { wave: 'sine', freq: 90, to: 28, delay: 0.14, decay: 0.8, gain: 0.6 },
  ],
};

const brass = (freq: number, delay: number, decay: number) => ({
  wave: 'sawtooth' as const,
  freq,
  delay,
  attack: 0.03,
  hold: 0.08,
  decay,
  gain: 0.16,
  filter: { type: 'lowpass' as const, freq: 1800, to: 700 },
});

const waveCall: SfxRecipe = {
  layers: [brass(196, 0, 0.14), brass(294, 0.13, 0.34)],
};

const squadron: SfxRecipe = {
  layers: [brass(392, 0, 0.1), brass(523, 0.09, 0.1), brass(659, 0.18, 0.4)],
};

const siren: SfxRecipe = {
  layers: [0, 0.6, 1.2].flatMap(delay => [
    {
      wave: 'sawtooth' as const,
      freq: 330,
      to: 520,
      delay,
      hold: 0.22,
      decay: 0.2,
      gain: 0.2,
      filter: { type: 'lowpass' as const, freq: 1500 },
    },
    {
      wave: 'square' as const,
      freq: 110,
      delay,
      hold: 0.25,
      decay: 0.15,
      gain: 0.12,
    },
  ]),
};

const foeCrack: SfxRecipe = {
  layers: [{ wave: 'sawtooth', freq: 340, to: 130, decay: 0.09, gain: 0.14 }],
};

const foeThud: SfxRecipe = {
  layers: [
    { wave: 'square', freq: 170, to: 60, decay: 0.14, gain: 0.18 },
    {
      wave: 'noise',
      decay: 0.09,
      gain: 0.14,
      filter: { type: 'lowpass', freq: 900 },
    },
  ],
};

const warnBeep: SfxRecipe = {
  layers: [
    { wave: 'square', freq: 940, decay: 0.07, gain: 0.14 },
    { wave: 'square', freq: 940, delay: 0.14, decay: 0.07, gain: 0.14 },
  ],
};

const zap: SfxRecipe = {
  layers: [
    {
      wave: 'noise',
      decay: 0.28,
      gain: 0.4,
      filter: { type: 'bandpass', freq: 3800, to: 500, q: 1.4 },
    },
    { wave: 'sawtooth', freq: 1800, to: 70, decay: 0.2, gain: 0.2 },
  ],
};

const uiMove: SfxRecipe = {
  layers: [{ wave: 'square', freq: 660, decay: 0.03, gain: 0.12 }],
};

const uiFit: SfxRecipe = {
  layers: [
    ...clank.layers,
    {
      wave: 'triangle',
      freq: 440,
      to: 880,
      delay: 0.06,
      decay: 0.2,
      gain: 0.3,
    },
  ],
};

const uiNo: SfxRecipe = {
  layers: [{ wave: 'sawtooth', freq: 140, to: 100, decay: 0.16, gain: 0.2 }],
};

export interface AudioOut {
  playSfx(recipe: SfxRecipe, options?: SfxOptions): void;
}

const GUN: Record<WeaponPath, SfxRecipe> = { spread: cannon, lance, swarm };

export class Sound {
  private readonly rng = createRng(17);
  private time = 0;
  private readonly quietUntil = new Map<string, number>();

  constructor(private readonly audio: AudioOut | undefined) {}

  update(dt: number): void {
    this.time += dt;
  }

  private play(recipe: SfxRecipe, options: SfxOptions = {}): void {
    const rate = (options.rate ?? 1) * (0.94 + this.rng() * 0.12);
    this.audio?.playSfx?.(recipe, { ...options, rate });
  }

  /** Plays at most once per `gap` seconds for a given key. */
  private sparse(
    key: string,
    gap: number,
    recipe: SfxRecipe,
    options: SfxOptions
  ): void {
    if ((this.quietUntil.get(key) ?? 0) > this.time) return;
    this.quietUntil.set(key, this.time + gap);
    this.play(recipe, options);
  }

  private pan(x: number): number {
    return Math.max(-0.8, Math.min(0.8, (x - 400) / 420));
  }

  menu(kind: 'move' | 'fit' | 'no'): void {
    this.play(kind === 'move' ? uiMove : kind === 'fit' ? uiFit : uiNo);
  }

  handle(event: GameEvent): void {
    switch (event.type) {
      case 'fire':
        this.sparse('gun', 0.085, GUN[event.path], { volume: 0.55 });
        break;
      case 'hit':
        this.sparse('hit', 0.06, event.armoured ? clank : tick, {
          volume: 0.6,
          pan: this.pan(event.x),
        });
        break;
      case 'kill':
        this.sparse('kill', 0.045, event.r > 25 ? MEDIUM : SMALL, {
          pan: this.pan(event.x),
          volume: event.elite ? 1 : 0.7,
        });
        break;
      case 'hurt':
        this.play(hurt);
        break;
      case 'shielded':
        this.sparse('shield', 0.15, shieldPing, {});
        break;
      case 'wingLost':
        this.play(MEDIUM, { rate: 1.4, pan: this.pan(event.x) });
        break;
      case 'pickup':
        this.play(pickup);
        break;
      case 'bomb':
        this.play(airStrike);
        break;
      case 'wave':
        this.play(waveCall, { volume: 0.8 });
        break;
      case 'groupClear':
        this.play(squadron, { volume: 0.7 });
        break;
      case 'enemyFire':
        this.sparse('foe', 0.16, event.heavy ? foeThud : foeCrack, {
          volume: 0.55,
          pan: this.pan(event.x),
        });
        break;
      case 'warn':
        this.sparse('warn', 0.3, warnBeep, { pan: this.pan(event.x) });
        break;
      case 'strike':
        this.sparse('strike', 0.12, zap, { pan: this.pan(event.x) });
        break;
      case 'bossWarning':
        this.play(siren);
        break;
      case 'bossPhase':
      case 'partDown':
        this.play(HUGE, { rate: 1.2 });
        break;
      case 'bossDown':
        this.play(HUGE);
        this.play(HUGE, { rate: 0.7, volume: 0.8 });
        break;
      case 'blast':
        this.sparse('blast', 0.08, MEDIUM, { pan: this.pan(event.x) });
        break;
      case 'death':
        this.play(HUGE, { rate: 0.8 });
        this.play(hurt, { rate: 0.6 });
        break;
      case 'popup':
        break;
    }
  }
}
