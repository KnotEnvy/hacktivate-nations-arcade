// Rustline's sound set: struck iron (inharmonic partials) and vented steam
// (swept noise). Each weapon has its own weight.

import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';

/** A struck iron bar: partials that do not form a chord. */
const anvil = (freq: number, decay: number, gain: number, delay = 0): SfxLayer[] =>
  [1, 2.76, 5.4].map((ratio, i) => ({
    wave: i === 0 ? 'triangle' : 'sine',
    freq: freq * ratio,
    to: freq * ratio * 0.985,
    decay: decay / (1 + i * 0.7),
    gain: gain / (1 + i),
    delay,
  }));

const steam = (from: number, to: number, decay: number, gain: number, delay = 0, attack = 0.004): SfxLayer => ({
  wave: 'noise',
  attack,
  decay,
  gain,
  delay,
  filter: { type: 'bandpass', freq: from, to, q: 0.9 },
});

const thump = (from: number, to: number, decay: number, gain: number, delay = 0): SfxLayer => ({
  wave: 'sine',
  freq: from,
  to,
  decay,
  gain,
  delay,
});

const crack = (freq: number, decay: number, gain: number, delay = 0): SfxLayer => ({
  wave: 'noise',
  attack: 0.001,
  decay,
  gain,
  delay,
  filter: { type: 'highpass', freq },
});

export const SFX = {
  rivet: {
    layers: [crack(2600, 0.035, 0.32), { wave: 'square', freq: 390, to: 110, decay: 0.06, gain: 0.16, filter: { type: 'lowpass', freq: 2200 } }],
  },
  scatter: {
    gain: 0.9,
    layers: [steam(2400, 320, 0.26, 0.55), thump(150, 42, 0.2, 0.7), crack(1800, 0.05, 0.4), steam(5200, 3000, 0.22, 0.14, 0.12)],
  },
  arc: {
    layers: [
      { wave: 'sawtooth', freq: 1900, to: 260, decay: 0.11, gain: 0.14, filter: { type: 'bandpass', freq: 2400, q: 2 } },
      crack(5200, 0.09, 0.22),
      crack(4000, 0.03, 0.2, 0.05),
    ],
  },
  lance: {
    gain: 0.68,
    layers: [
      { wave: 'sawtooth', freq: 620, to: 62, decay: 0.34, gain: 0.3, filter: { type: 'lowpass', freq: 3400, to: 300 } },
      thump(96, 34, 0.4, 0.8),
      crack(1200, 0.1, 0.45),
      ...anvil(196, 0.5, 0.16, 0.03),
    ],
  },
  disc: {
    layers: [{ wave: 'square', freq: 1150, to: 720, decay: 0.12, gain: 0.08 }, ...anvil(640, 0.18, 0.2), crack(3600, 0.07, 0.16)],
  },
  bounce: { layers: [...anvil(880, 0.14, 0.18)] },
  enemyShot: {
    layers: [{ wave: 'square', freq: 250, to: 130, decay: 0.09, gain: 0.12, filter: { type: 'lowpass', freq: 1400 } }, crack(1500, 0.04, 0.12)],
  },
  hit: { layers: [crack(3400, 0.03, 0.26), thump(230, 120, 0.05, 0.22)] },
  clank: { layers: [...anvil(520, 0.16, 0.28), crack(4000, 0.02, 0.2)] },
  break: { layers: [...anvil(300, 0.5, 0.4), steam(3000, 600, 0.3, 0.3), thump(110, 40, 0.25, 0.5)] },
  kill: { layers: [thump(190, 50, 0.14, 0.55), steam(1800, 500, 0.16, 0.34), ...anvil(410, 0.12, 0.14, 0.02)] },
  explode: {
    layers: [
      { wave: 'noise', decay: 0.42, gain: 0.6, filter: { type: 'lowpass', freq: 2200, to: 90 } },
      thump(120, 32, 0.34, 0.8),
      ...anvil(150, 0.3, 0.1, 0.06),
    ],
  },
  hurt: {
    layers: [
      { wave: 'sawtooth', freq: 320, to: 70, decay: 0.24, gain: 0.4, filter: { type: 'lowpass', freq: 1700 } },
      steam(4000, 900, 0.2, 0.3),
      thump(100, 40, 0.2, 0.6),
    ],
  },
  death: {
    layers: [
      { wave: 'sawtooth', freq: 260, to: 40, decay: 0.7, gain: 0.34, filter: { type: 'lowpass', freq: 1500, to: 200 } },
      steam(3000, 250, 0.8, 0.4),
      ...anvil(130, 0.9, 0.24, 0.1),
    ],
  },
  respawn: { layers: [steam(500, 3800, 0.34, 0.32, 0, 0.1), ...anvil(523, 0.4, 0.16, 0.14)] },
  jump: { layers: [steam(900, 2600, 0.09, 0.2), thump(170, 260, 0.08, 0.16)] },
  airjump: { layers: [steam(1600, 4600, 0.14, 0.26), { wave: 'triangle', freq: 420, to: 840, decay: 0.1, gain: 0.14 }] },
  land: { layers: [thump(120, 60, 0.09, 0.3), crack(900, 0.04, 0.1), ...anvil(240, 0.06, 0.05)] },
  dash: { layers: [steam(5200, 800, 0.22, 0.44), thump(220, 90, 0.1, 0.22)] },
  hover: { layers: [steam(3800, 2400, 0.3, 0.16, 0, 0.05)] },
  melee: { layers: [steam(1400, 5200, 0.1, 0.3, 0, 0.02)] },
  reflect: { layers: [...anvil(1240, 0.36, 0.34), crack(5000, 0.03, 0.3)] },
  overheat: {
    layers: [steam(6000, 1800, 0.9, 0.42, 0, 0.02), ...anvil(220, 0.3, 0.2), { wave: 'square', freq: 700, to: 340, decay: 0.3, gain: 0.08 }],
  },
  vented: { layers: [steam(2600, 6000, 0.14, 0.22), ...anvil(780, 0.2, 0.16, 0.08)] },
  swap: { layers: [...anvil(330, 0.07, 0.2), ...anvil(470, 0.08, 0.2, 0.06)] },
  scrap: { layers: [...anvil(1050, 0.1, 0.12)] },
  health: { layers: [{ wave: 'triangle', freq: 520, decay: 0.12, gain: 0.22 }, { wave: 'triangle', freq: 780, decay: 0.2, gain: 0.22, delay: 0.08 }, steam(4000, 6000, 0.2, 0.1)] },
  weapon: { layers: [...anvil(262, 0.3, 0.26), ...anvil(392, 0.34, 0.24, 0.1), steam(1000, 3000, 0.2, 0.18)] },
  tag: { layers: [...anvil(987, 0.3, 0.2), ...anvil(1318, 0.45, 0.2, 0.09)] },
  checkpoint: { layers: [...anvil(440, 0.7, 0.24), ...anvil(659, 0.8, 0.2, 0.16)] },
  telegraph: { layers: [{ wave: 'square', freq: 660, to: 880, decay: 0.13, gain: 0.07, filter: { type: 'lowpass', freq: 3000 } }] },
  warning: { warning: true, layers: [...anvil(370, 0.18, 0.24), ...anvil(370, 0.18, 0.24, 0.16)] },
  slam: { layers: [thump(90, 30, 0.3, 0.8), { wave: 'noise', decay: 0.2, gain: 0.4, filter: { type: 'lowpass', freq: 900, to: 90 } }, ...anvil(110, 0.35, 0.16)] },
  crumble: { layers: [{ wave: 'noise', decay: 0.35, gain: 0.34, filter: { type: 'lowpass', freq: 1600, to: 200 } }, ...anvil(170, 0.2, 0.12)] },
  whistle: {
    layers: [
      { wave: 'triangle', freq: 392, attack: 0.08, hold: 0.55, decay: 0.3, gain: 0.2 },
      { wave: 'triangle', freq: 466, attack: 0.08, hold: 0.55, decay: 0.3, gain: 0.18 },
      { wave: 'triangle', freq: 554, attack: 0.1, hold: 0.5, decay: 0.3, gain: 0.12 },
      steam(2500, 2200, 0.5, 0.14, 0.05, 0.2),
    ],
  },
  bossPhase: { gain: 0.66, layers: [steam(600, 5000, 0.6, 0.45, 0, 0.3), ...anvil(98, 1.1, 0.5, 0.3), thump(70, 30, 0.6, 0.8, 0.3)] },
  bossDown: {
    gain: 0.74,
    layers: [
      { wave: 'noise', decay: 1.1, gain: 0.6, filter: { type: 'lowpass', freq: 2600, to: 70 } },
      thump(80, 26, 1, 0.9),
      ...anvil(147, 1.3, 0.3, 0.35),
      ...anvil(220, 1.4, 0.26, 0.6),
    ],
  },
  clear: { layers: [...anvil(392, 0.5, 0.28), ...anvil(523, 0.5, 0.28, 0.16), ...anvil(659, 0.9, 0.3, 0.32), steam(3000, 5000, 0.5, 0.2, 0.32)] },
  uiMove: { layers: [...anvil(720, 0.05, 0.12)] },
  uiSelect: { layers: [...anvil(480, 0.18, 0.22), steam(2000, 4500, 0.08, 0.14)] },
  uiBack: { layers: [...anvil(300, 0.1, 0.18)] },
  uiDeny: { layers: [{ wave: 'square', freq: 150, decay: 0.12, gain: 0.14, filter: { type: 'lowpass', freq: 900 } }] },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX;
