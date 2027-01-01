// The cabinet's voice: frame drums, cloth and wood, a crowd that answers
// spectacle. All synthesised from recipes.

import type { AudioManager } from '@/services/AudioManager';
import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';
import type { SimEvent, SwingSound, World } from '../sim/types';

const tone = (
  wave: OscillatorType,
  freq: number,
  to: number,
  decay: number,
  gain: number,
  delay = 0
): SfxLayer => ({ wave, freq, to, decay, gain, delay });

const hiss = (
  type: BiquadFilterType,
  freq: number,
  to: number,
  decay: number,
  gain: number,
  extra: Partial<SfxLayer> = {}
): SfxLayer => ({
  wave: 'noise',
  decay,
  gain,
  filter: { type, freq, to, q: 1.1 },
  ...extra,
});

const note = (freq: number, delay: number, decay = 0.22): SfxLayer => ({
  wave: 'triangle',
  freq,
  delay,
  attack: 0.01,
  hold: 0.06,
  decay,
  gain: 0.32,
});

export const RECIPES = {
  drumLow: {
    layers: [
      tone('sine', 112, 58, 0.3, 0.8),
      hiss('lowpass', 700, 200, 0.07, 0.3),
    ],
  },
  drumSlap: {
    layers: [
      hiss('bandpass', 1500, 900, 0.08, 0.45),
      tone('triangle', 210, 150, 0.1, 0.3),
    ],
  },
  drumTip: { layers: [hiss('highpass', 3800, 3000, 0.03, 0.22)] },
  swishBlade: {
    repeats: true,
    layers: [
      hiss('bandpass', 950, 3000, 0.12, 0.62, { attack: 0.02 }),
      hiss('lowpass', 420, 700, 0.1, 0.3, { attack: 0.03 }),
    ],
  },
  swishHeavy: {
    layers: [
      hiss('bandpass', 260, 1000, 0.24, 0.95, { attack: 0.06 }),
      tone('sine', 92, 128, 0.18, 0.2),
    ],
  },
  swishThrust: {
    repeats: true,
    layers: [
      hiss('bandpass', 1700, 3400, 0.09, 0.52, { attack: 0.01 }),
      hiss('bandpass', 600, 900, 0.07, 0.26, { attack: 0.01 }),
    ],
  },
  swishChain: {
    layers: [
      hiss('bandpass', 480, 1500, 0.17, 0.56, { attack: 0.04 }),
      tone('triangle', 1650, 1250, 0.04, 0.14),
      tone('triangle', 1380, 1100, 0.04, 0.12, 0.05),
    ],
  },
  swishPunch: {
    repeats: true,
    layers: [
      hiss('lowpass', 1500, 500, 0.09, 0.62, { attack: 0.01 }),
      tone('sine', 150, 210, 0.07, 0.16),
    ],
  },
  hit: {
    repeats: true,
    layers: [
      tone('triangle', 330, 150, 0.08, 0.5),
      hiss('bandpass', 1300, 500, 0.06, 0.55),
    ],
  },
  heavyHit: {
    layers: [
      tone('sine', 140, 42, 0.26, 0.9),
      tone('triangle', 230, 80, 0.12, 0.45),
      hiss('lowpass', 1400, 250, 0.16, 0.65),
    ],
  },
  hurt: {
    layers: [
      { ...tone('sawtooth', 165, 92, 0.11, 0.3), filter: { type: 'lowpass', freq: 620 } },
      tone('sine', 150, 70, 0.12, 0.34),
      hiss('lowpass', 900, 300, 0.09, 0.5),
    ],
  },
  // Two edges meeting: a struck bell, never a buzz.
  parry: {
    layers: [
      tone('sine', 1244, 1236, 0.34, 0.3),
      tone('sine', 1865, 1855, 0.26, 0.17),
      tone('triangle', 2793, 2770, 0.22, 0.09),
      hiss('bandpass', 3200, 2400, 0.05, 0.4),
      tone('sine', 190, 90, 0.1, 0.34),
    ],
  },
  /** A blow taken on the guard: the shield's iron rim, then its wood. */
  guard: {
    repeats: true,
    layers: [
      // Steel on the rim: partials that clash and are damped at once.
      tone('triangle', 1330, 1300, 0.08, 0.3),
      tone('sine', 1910, 1880, 0.07, 0.22),
      tone('sine', 2730, 2690, 0.045, 0.13),
      hiss('bandpass', 2300, 1500, 0.035, 0.5),
      tone('triangle', 255, 150, 0.1, 0.42),
      tone('sine', 128, 60, 0.13, 0.42),
      hiss('bandpass', 980, 520, 0.06, 0.36),
    ],
  },
  // Cloth and air, then the feet catching on the sand.
  dodge: {
    layers: [
      hiss('bandpass', 480, 1650, 0.17, 0.6, { attack: 0.03 }),
      hiss('lowpass', 900, 350, 0.1, 0.34, { delay: 0.13 }),
    ],
  },
  /** One footfall on packed sand. */
  step: {
    repeats: true,
    layers: [
      hiss('bandpass', 820, 430, 0.05, 0.34),
      tone('sine', 125, 72, 0.05, 0.3),
    ],
  },
  perfect: {
    layers: [note(784, 0, 0.18), note(1175, 0.05, 0.24)],
  },
  // Knocked off balance: two hollow wooden thuds, not a falling siren.
  stagger: {
    layers: [
      tone('triangle', 236, 168, 0.13, 0.7),
      tone('triangle', 178, 120, 0.17, 0.62, 0.11),
      hiss('lowpass', 800, 260, 0.16, 0.5, { delay: 0.02 }),
    ],
  },
  wall: {
    layers: [
      tone('sine', 96, 38, 0.3, 0.8),
      hiss('lowpass', 600, 120, 0.3, 0.75),
    ],
  },
  ko: {
    gain: 0.55,
    layers: [
      tone('sine', 160, 34, 0.55, 0.9),
      hiss('lowpass', 2200, 150, 0.42, 0.7),
      tone('triangle', 620, 300, 0.12, 0.3),
    ],
  },
  crowd: {
    layers: [
      hiss('bandpass', 620, 880, 0.9, 0.5, { attack: 0.3, hold: 0.35 }),
      hiss('bandpass', 1350, 1500, 0.8, 0.22, { attack: 0.4, hold: 0.25 }),
    ],
  },
  gasp: {
    layers: [hiss('bandpass', 900, 1400, 0.4, 0.3, { attack: 0.12 })],
  },
  quake: {
    gain: 0.6,
    layers: [tone('sine', 82, 30, 0.6, 1), hiss('lowpass', 900, 90, 0.5, 0.8)],
  },
  special: {
    layers: [
      note(294, 0),
      note(440, 0.07),
      note(587, 0.14, 0.34),
      hiss('bandpass', 700, 2600, 0.3, 0.3, { attack: 0.12 }),
    ],
  },
  trap: {
    layers: [
      tone('square', 240, 110, 0.09, 0.2),
      hiss('highpass', 2500, 1200, 0.12, 0.3),
    ],
  },
  horn: {
    layers: [
      note(294, 0, 0.2),
      note(392, 0.18, 0.2),
      note(440, 0.36, 0.2),
      note(587, 0.54, 0.6),
      note(294, 0.54, 0.6),
    ],
  },
  fall: {
    layers: [note(392, 0, 0.3), note(330, 0.24, 0.3), note(247, 0.48, 0.8)],
  },
  gong: {
    gain: 0.6,
    layers: [
      tone('sine', 98, 96, 1.4, 0.55),
      tone('sine', 147.5, 146, 1.1, 0.35),
      tone('sine', 263, 260, 0.8, 0.2),
      hiss('bandpass', 420, 300, 0.5, 0.25),
    ],
  },
  taunt: {
    layers: [
      tone('triangle', 440, 660, 0.12, 0.3),
      tone('triangle', 660, 880, 0.16, 0.3, 0.12),
    ],
  },
  gift: {
    layers: [note(659, 0, 0.1), note(880, 0.07, 0.1), note(1319, 0.14, 0.28)],
  },
  move: { layers: [tone('triangle', 520, 430, 0.05, 0.25)] },
  choose: {
    layers: [
      tone('triangle', 440, 660, 0.08, 0.3),
      hiss('bandpass', 1400, 900, 0.05, 0.25),
    ],
  },
} satisfies Record<string, SfxRecipe>;

export type SoundId = keyof typeof RECIPES;

const SWINGS: Record<SwingSound, SoundId> = {
  blade: 'swishBlade',
  heavy: 'swishHeavy',
  thrust: 'swishThrust',
  chain: 'swishChain',
  punch: 'swishPunch',
};

/** Arena units between footfalls. */
const STRIDE = 58;

const BEAT = 60 / 102 / 4;
/** Which drum sounds on which sixteenth, and from what excitement. */
const PATTERN: Array<[number, SoundId, number, number]> = [
  [0, 'drumLow', 0, 1],
  [6, 'drumLow', 0, 0.6],
  [10, 'drumLow', 0, 0.8],
  [4, 'drumSlap', 1, 0.8],
  [12, 'drumSlap', 1, 0.9],
  [15, 'drumSlap', 2, 0.45],
  [2, 'drumTip', 2, 0.8],
  [8, 'drumTip', 1, 0.7],
  [14, 'drumTip', 2, 0.9],
];

export class Sound {
  private nextBeat = 0;
  private step = 0;
  private walked = 0;
  private leftFoot = false;
  private audio: AudioManager | null = null;

  attach(audio: AudioManager): void {
    this.audio = audio;
  }

  play(id: SoundId, volume = 1, x = 0, rate = 1, when?: number): void {
    this.audio?.playSfx?.(RECIPES[id], {
      volume,
      pan: Math.max(-0.7, Math.min(0.7, x / 420)),
      // Repeats never sound stamped out.
      rate: when === undefined ? rate * (0.93 + Math.random() * 0.14) : rate,
      when,
    });
  }

  /** Schedules drum hits a little ahead on the audio clock. */
  drums(excitement: number, quiet: boolean): void {
    const now = this.audio?.getAudioTime?.() ?? 0;
    if (this.nextBeat < now - 0.3 || this.nextBeat > now + 1) {
      this.nextBeat = now + 0.05;
    }
    while (this.nextBeat < now + 0.16) {
      const beat = this.step % 16;
      const layer = excitement >= 67 ? 2 : excitement >= 34 ? 1 : 0;
      for (const [at, id, needs, level] of PATTERN) {
        if (at !== beat || needs > layer) continue;
        this.play(id, level * (quiet ? 0.14 : 0.27), 0, 1, this.nextBeat);
      }
      this.step += 1;
      this.nextBeat += BEAT;
    }
  }

  /** The player's own feet on the sand, one fall for every stride walked. */
  feet(w: World, dt: number): void {
    const me = w.fighters.find(f => f.isPlayer);
    if (!me || me.state !== 'free') return;
    this.walked += Math.hypot(me.vx, me.vy) * dt;
    if (this.walked < STRIDE) return;
    this.walked = 0;
    this.leftFoot = !this.leftFoot;
    this.play('step', 0.6, me.x, this.leftFoot ? 0.94 : 1.05);
  }

  react(e: SimEvent, w: World): void {
    switch (e.t) {
      case 'swing':
        this.play(SWINGS[e.sound], e.player ? 0.72 : 0.2, e.x);
        break;
      case 'hit':
        this.play(e.heavy ? 'heavyHit' : 'hit', e.player ? 0.85 : 0.35, e.x);
        if (e.sweet) this.play('drumSlap', 0.6, e.x, 1.6);
        if (w.fighters.find(f => f.id === e.to)?.isPlayer) {
          this.play('hurt', 0.7, e.x);
        }
        break;
      case 'block':
        this.play('guard', e.player ? 0.75 : 0.3, e.x);
        break;
      case 'break':
        this.play('wall', 0.6, e.x, 1.5);
        this.play('stagger', 0.55, e.x);
        break;
      case 'phase':
        this.play('gong', 0.75, e.x);
        this.play('crowd', 0.7);
        break;
      case 'banner':
        this.play(e.tone === 'red' ? 'gong' : 'drumLow', 0.6, 0, 1.2);
        break;
      case 'parry':
        this.play('parry', e.player ? 0.8 : 0.35, e.x);
        if (e.player) this.play('gasp', 0.6);
        break;
      case 'dodge':
        this.play('dodge', e.player ? 1 : 0.16, e.x);
        break;
      case 'perfect':
        if (e.player) this.play('perfect', 0.55, e.x);
        break;
      case 'stagger':
        this.play('stagger', 0.45, e.x);
        break;
      case 'down':
        this.play('wall', 0.35, e.x, 1.3);
        break;
      case 'ko':
        this.play('ko', e.byPlayer || e.player ? 0.85 : 0.45, e.x);
        this.play('crowd', e.byPlayer ? 0.8 : 0.4);
        break;
      case 'wall':
        this.play('wall', e.player ? 0.7 : 0.3, e.x);
        break;
      case 'hazard':
        this.play(e.kind === 'stone' ? 'quake' : 'trap', 0.35, e.x);
        break;
      case 'script':
        this.play('special', e.player ? 0.75 : 0.4, e.x);
        break;
      case 'strike':
        this.play(e.r > 70 ? 'quake' : 'swishHeavy', 0.45, e.x);
        break;
      case 'charge':
        this.play('swishHeavy', e.player ? 0.4 : 0.2, e.x, 0.7);
        break;
      case 'taunt':
        this.play('taunt', 0.6, e.x);
        this.play('crowd', 0.6);
        break;
      case 'gift':
        this.play('gift', 0.6, e.x);
        break;
      case 'ring':
        this.play('gong', 0.7);
        break;
      case 'favour':
        this.play('crowd', 0.45 + e.level * 0.18);
        break;
    }
  }
}
