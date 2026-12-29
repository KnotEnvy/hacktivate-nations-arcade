// The loose pieces: guards held out in front, a hero's weapon mid-swing, and
// the marks on the floor and air around a figure.

import type { EnemyTypeId } from '../../data/enemies';
import { weapon, WeaponKind } from './heroes';
import { Figure, INK, Pen } from './pen';

const made = new Map<string, Figure>();

function once(id: string, make: () => Omit<Figure, 'id' | 'death'>): Figure {
  let figure = made.get(id);
  if (!figure) {
    figure = { id, death: 'melt', ...make() };
    made.set(id, figure);
  }
  return figure;
}

type Paint = (p: Pen) => void;

/** The frontal blockers' guards, painted round their own centre. */
const GUARDS: Partial<Record<EnemyTypeId, Paint>> = {
  knight: p => {
    p.poly('#c9d2e2', -6, -9, 6, -9, 6, 1, 0, 10, -6, 1);
    p.poly('#c22f2f', -1.6, -7, 1.6, -7, 1.6, 5, 0, 7, -1.6, 5);
    p.box('#c22f2f', -4.4, -4, 8.8, 3);
  },
  'ember-wight': p => {
    p.gem('#3a241a', 0, 0, 7.6, 8.6, 7, 0.2);
    p.line(INK.ember, 1.6, -5, -4, -1, 0, -3, 5);
    p.gem(INK.flame, 1.4, 0, 2.4, 2.4, 6);
  },
  'slag-thrall': p => {
    p.poly('#7d655a', -7, -10, 6, -8, 8, 4, 2, 10, -7, 7);
    p.line(INK.ember, 1.8, -3, -7, 1, -1, -2, 6);
  },
  'brass-warden': p => {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      p.bar(INK.brass, 0, 0, Math.cos(a) * 10, Math.sin(a) * 10, 3.4);
    }
    p.gem(INK.brass, 0, 0, 7.4, 7.4);
    p.gem(INK.soot, 0, 0, 3, 3, 6);
    p.gem('#ffd98a', 0, 0, 1.4, 1.4, 6);
  },
  'bone-raker': p => {
    p.poly('#dfe4ff', -6, -8, 0, -11, 6, -8, 4, 3, 0, 11, -4, 3);
    p.line('#4a5aa0', 1.4, 0, -8, 0, 7);
    p.line('#4a5aa0', 1.4, -4, -4, 4, -4);
  },
  'barbed-sentinel': p => {
    p.gem('#8a3a30', 0, 0, 7, 9, 6, 0);
    for (const [x, y] of [[0, -12], [9, -5], [9, 6], [0, 12], [-9, 6], [-9, -5]]) p.poly('#e8c8a0', x * 0.55 - 2, y * 0.55, x, y, x * 0.55 + 2, y * 0.55);
    p.gem('#e8c8a0', 0, 0, 2.2, 2.2, 6);
  },
  'star-husk': p => {
    p.poly('#525c72', 0, -11, 7, 0, 0, 11, -7, 0);
    p.poly('#cfe3ff', 0, -6, 1.8, -1.4, 5, 0, 1.8, 1.4, 0, 6, -1.8, 1.4, -5, 0, -1.8, -1.4);
  },
};

export function guardFigure(id: EnemyTypeId): Figure | null {
  const paint = GUARDS[id];
  return paint ? once(`guard:${id}`, () => ({ w: 13, h: 14, d: 14, paint })) : null;
}

/** Sixteenths of a half turn: fine enough to sweep, few enough to cache. */
export const SWING_STEP = Math.PI / 16;

export function swingFigure(kind: WeaponKind, angle: number): Figure {
  const step = ((Math.round(angle / SWING_STEP) % 32) + 32) % 32;
  return once(`swing:${kind}:${step}`, () => ({
    w: 34,
    h: 34,
    d: 34,
    paint: p => {
      weapon(p, kind, 0, 0, step * SWING_STEP);
      p.gem(INK.skin, 0, 0, 3, 3, 6);
    },
  }));
}

/** The footprint under a figure: as wide as its hitbox. */
export function shadowFigure(half: number): Figure {
  const r = Math.round(half);
  return once(`shadow:${r}`, () => ({
    w: r + 3,
    h: r,
    d: r,
    raw: true,
    paint: p => {
      p.gem('rgba(0, 0, 0, 0.22)', 0, 0, r + 1.5, r * 0.5 + 1, 14, 0);
      p.gem('rgba(0, 0, 0, 0.3)', 0, 0, r * 0.8, r * 0.34, 12, 0);
    },
  }));
}

/** An elite's ground ring, in its trait's colour. */
export function auraFigure(color: string, half: number): Figure {
  const r = Math.round(half) + 6;
  return once(`aura:${color}:${r}`, () => ({
    w: r + 3,
    h: r,
    d: r,
    raw: true,
    paint: p => {
      const at: number[] = [];
      for (let i = 0; i <= 20; i++) {
        const a = (i * Math.PI) / 10;
        at.push(Math.cos(a) * r, Math.sin(a) * r * 0.5);
      }
      p.line(color, 2.4, ...at);
    },
  }));
}

/** The shard that circles an elite's head. */
export function shardFigure(color: string): Figure {
  return once(`shard:${color}`, () => ({
    w: 5,
    h: 6,
    d: 6,
    paint: p => p.poly(color, 0, -4.6, 2.8, 0, 0, 4.6, -2.8, 0),
  }));
}
