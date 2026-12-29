// The sixteen heroes. The calling sets the outline (a shield and crest, a
// hood and streaming scarf, a bell robe and twin-peaked mitre, a broad hat and
// a tall staff); the bloodline sets the build (beard, ears and hair, curls and
// bare feet).

import type { ClassId } from '../../data/classes';
import type { LineageId } from '../../data/lineages';
import { Figure, INK, mix, Pen, Pose, wave } from './pen';

export interface Build {
  /** Feet to crown, world px. */
  H: number;
  /** Half the shoulder. */
  W: number;
  head: number;
}

export const BUILDS: Readonly<Record<LineageId, Build>> = {
  human: { H: 36, W: 8.5, head: 1 },
  dwarf: { H: 29, W: 11.5, head: 1.14 },
  elf: { H: 42, W: 6.8, head: 0.9 },
  halfling: { H: 26, W: 7.8, head: 1.34 },
};

type Pt = [number, number];

export interface Rig {
  lean: number;
  hipY: number;
  shY: number;
  hx: number;
  hy: number;
  r: number;
  footF: Pt;
  footB: Pt;
  shF: Pt;
  shB: Pt;
  handF: Pt;
  handB: Pt;
}

/** The joints of an upright body in a given pose. */
export function rig(o: Pose, b: Build, reach = 1): Rig {
  const { H, W } = b;
  const lean = -2.6 * o.wind + 3.4 * o.hit - 3.2 * o.hurt;
  const drop = 1.6 * o.wind + 1.2 * o.hurt + 1 * o.hit;
  const hipY = -0.33 * H + drop * 0.5 + o.bob * 0.4;
  const shY = -0.63 * H + drop + o.bob;
  const r = 0.17 * H * b.head;
  const lift = o.act === 'walk' && o.step === 0 ? 2.4 : 0;
  const footF: Pt = [W * 0.4 + o.step * 4.4 + o.hit * 3, o.f === 1 ? -lift : 0];
  const footB: Pt = [-W * 0.45 - o.step * 4.4 - o.wind * 1.5, o.f === 3 ? -lift : 0];
  const handF: Pt = [W * 1.12 + lean * 0.5 - o.step * 2.6, -0.37 * H + o.bob];
  const handB: Pt = [-W * 1.08 + lean * 0.5 + o.step * 2.6, -0.37 * H + o.bob];
  const toward = (hand: Pt, x: number, y: number, k: number): void => {
    hand[0] = mix(hand[0], x, k);
    hand[1] = mix(hand[1], y, k);
  };
  toward(handF, -W * 0.45 + lean, -0.98 * H * reach, o.wind);
  toward(handF, W * 2.0 + lean, -0.46 * H, o.hit);
  toward(handF, W * 1.55, -0.82 * H, o.hurt);
  toward(handB, -W * 1.65, -0.74 * H, o.hurt);
  return {
    lean,
    hipY,
    shY,
    hx: lean * 1.15,
    hy: shY - r * 0.86,
    r,
    footF,
    footB,
    shF: [W * 0.78 + lean, shY + 2],
    shB: [-W * 0.78 + lean, shY + 2],
    handF,
    handB,
  };
}

export type WeaponKind = 'sword' | 'dagger' | 'mace' | 'staff' | 'halberd';

export const CLASS_WEAPON: Readonly<Record<ClassId, WeaponKind>> = {
  fighter: 'sword',
  thief: 'dagger',
  cleric: 'mace',
  mage: 'staff',
};

/** A weapon held at (gx, gy), pointing along `a` (0 is ahead, -90° is up). */
export function weapon(p: Pen, kind: WeaponKind, gx: number, gy: number, a: number): void {
  const cx = Math.cos(a);
  const cy = Math.sin(a);
  const at = (d: number, off = 0): Pt => [gx + cx * d - cy * off, gy + cy * d + cx * off];
  switch (kind) {
    case 'sword':
      p.bar(INK.leatherShade, ...at(-4), ...at(2), 2.4);
      p.dot(INK.brass, ...at(-4.6), 1.7);
      p.poly(INK.iron, ...at(3, -2.5), ...at(17, -2.3), ...at(22, 0), ...at(3, 0));
      p.poly(INK.ironShade, ...at(3, 0), ...at(22, 0), ...at(17, 2.3), ...at(3, 2.5));
      p.bar(INK.brass, ...at(2.4, -5), ...at(2.4, 5), 2.4);
      break;
    case 'dagger':
      p.bar(INK.leatherShade, ...at(-3), ...at(1.5), 2.2);
      p.poly(INK.iron, ...at(2, -1.9), ...at(9, -1.6), ...at(13, 0.4), ...at(2, 0));
      p.poly(INK.ironShade, ...at(2, 0), ...at(13, 0.4), ...at(2, 1.8));
      p.bar(INK.brass, ...at(1.8, -3.2), ...at(1.8, 3.2), 1.8);
      break;
    case 'mace': {
      p.bar(INK.leather, ...at(-4), ...at(12), 2.6);
      p.bar(INK.brassShade, ...at(10), ...at(12), 3.6);
      p.poly(INK.iron, ...at(12, -2.5), ...at(14, -6.4), ...at(17, -2.8), ...at(21.5, 0), ...at(17, 0));
      p.poly(INK.ironShade, ...at(17, 0), ...at(21.5, 0), ...at(17, 2.8), ...at(14, 6.4), ...at(12, 2.5));
      p.gem(INK.brass, ...at(15.5), 3, 3, 6);
      break;
    }
    case 'staff':
      p.bar(INK.leather, ...at(-15), ...at(19), 2.4);
      p.poly(INK.leather, ...at(17, -1), ...at(23, -4.4), ...at(28, -2.6), ...at(23, -2.2), ...at(20, 0));
      p.poly(INK.leather, ...at(17, 1), ...at(23, 4.4), ...at(28, 2.6), ...at(23, 2.2), ...at(20, 0));
      p.gem('#4f95f2', ...at(24), 3.6, 3.6, 6);
      p.gem('#d6ecff', ...at(24.8, -0.8), 1.5, 1.5, 5);
      break;
    case 'halberd':
      p.bar(INK.leather, ...at(-17), ...at(24), 2.4);
      p.poly(INK.iron, ...at(16, 1), ...at(17, 7.5), ...at(21, 5), ...at(25, 7.5), ...at(23, 1));
      p.poly(INK.ironShade, ...at(20, -1), ...at(19, -5), ...at(23.5, -1));
      p.poly(INK.iron, ...at(23, -1.8), ...at(31, 0), ...at(23, 1.8));
      break;
  }
}

/** Upper arm and forearm with a soft bend, and the fist on the end. */
function arm(p: Pen, sh: Pt, hand: Pt, sleeve: string, fist: string, w: number): void {
  const ex = (sh[0] + hand[0]) / 2 - (hand[1] - sh[1]) * 0.14;
  const ey = (sh[1] + hand[1]) / 2 + Math.abs(hand[0] - sh[0]) * 0.14;
  p.bar(sleeve, sh[0], sh[1], ex, ey, w, w * 0.85);
  p.bar(sleeve, ex, ey, hand[0], hand[1], w * 0.85, w * 0.7);
  p.gem(fist, hand[0], hand[1], w * 0.55, w * 0.55, 6);
}

function leg(p: Pen, hipX: number, hipY: number, foot: Pt, cloth: string, boot: string, w: number): void {
  p.bar(cloth, hipX, hipY, foot[0], foot[1] - 3, w, w * 0.8);
  p.poly(boot, foot[0] - w * 0.55, foot[1] - 4.5, foot[0] + w * 0.45, foot[1] - 4.5, foot[0] + w * 1.05, foot[1], foot[0] - w * 0.55, foot[1]);
}

const AUBURN = '#cf6a2c';
const AUBURN_SHADE = '#8a3d17';
const HAIR_GOLD = '#f0d884';
const CURL = '#8a4f22';

/** What the bloodline adds behind the body. */
function bloodBack(p: Pen, line: LineageId, r: Rig, o: Pose): void {
  if (line !== 'elf') return;
  const sway = wave(o.t) * 1.4 - o.step * 1.5;
  const { hx, hy } = r;
  p.poly(HAIR_GOLD, hx - r.r * 0.2, hy - r.r, hx - r.r * 1.7, hy, hx - r.r * 2.5 + sway, hy + r.r * 3.6, hx - r.r * 0.8 + sway, hy + r.r * 3, hx - r.r * 0.2, hy + r.r);
}

/** What the bloodline adds to the face, over the headgear. */
function bloodFace(p: Pen, line: LineageId, rg: Rig): void {
  const { hx, hy, r } = rg;
  if (line === 'dwarf') {
    p.poly(AUBURN_SHADE, hx - r * 0.95, hy + r * 0.15, hx + r * 0.3, hy + r * 0.45, hx + r * 0.1, hy + r * 2.9, hx - r * 0.55, hy + r * 1.9, hx - r * 1.35, hy + r * 2.4);
    p.poly(AUBURN, hx - r * 0.3, hy + r * 0.45, hx + r * 1.15, hy + r * 0.25, hx + r * 2.0, hy + r * 1.7, hx + r * 1.35, hy + r * 3.1, hx + r * 0.85, hy + r * 2.1, hx + r * 0.1, hy + r * 2.9);
    p.box(INK.brass, hx + r * 0.95, hy + r * 1.95, r * 0.7, 1.6);
    p.box(INK.brass, hx - r * 0.2, hy + r * 1.9, r * 0.55, 1.6);
    p.poly(AUBURN, hx + r * 0.1, hy + r * 0.2, hx + r * 1.7, hy + r * 0.55, hx + r * 0.5, hy + r * 0.75);
  } else if (line === 'elf') {
    // Long ears, well clear of any hat.
    p.poly(INK.skin, hx - r * 0.7, hy - r * 0.15, hx - r * 2.75, hy - r * 1.15, hx - r * 0.75, hy + r * 0.55);
    p.poly(INK.skinShade, hx - r * 0.9, hy + r * 0.1, hx - r * 2.3, hy - r * 0.85, hx - r * 0.95, hy + r * 0.35);
    p.poly(INK.skin, hx + r * 0.85, hy - r * 0.05, hx + r * 2.15, hy - r * 1.05, hx + r * 0.9, hy + r * 0.5);
  } else if (line === 'halfling') {
    for (const [x, y, s] of [[-1.05, -0.25, 0.55], [-0.95, 0.5, 0.5], [0.35, -0.92, 0.34]]) {
      p.gem(CURL, hx + r * x, hy + r * y, r * s, r * s, 7);
    }
  }
}

/** Legs and boots; a halfling goes barefoot and wide. */
function legs(p: Pen, line: LineageId, b: Build, rg: Rig, cloth: string, shade: string, boot: string): void {
  const w = b.W * 0.55;
  for (const [hip, foot, colour] of [
    [-b.W * 0.35, rg.footB, shade],
    [b.W * 0.35, rg.footF, cloth],
  ] as const) {
    if (line !== 'halfling') {
      leg(p, hip, rg.hipY, foot, colour, boot, w);
      continue;
    }
    p.bar(colour, hip, rg.hipY, foot[0], foot[1] - 2.5, w, w * 0.8);
    p.poly(INK.skin, foot[0] - 3, foot[1] - 3.4, foot[0] + 3.5, foot[1] - 3.2, foot[0] + 8, foot[1] - 1.4, foot[0] + 8, foot[1], foot[0] - 3, foot[1]);
    p.poly(CURL, foot[0] - 1, foot[1] - 3, foot[0] + 1.5, foot[1] - 6, foot[0] + 3.5, foot[1] - 3);
  }
}

function fighter(p: Pen, o: Pose, b: Build, line: LineageId): void {
  const g = rig(o, b);
  const { W, H } = b;
  const { lean, shY, hipY, hx, hy, r } = g;
  const flap = o.act === 'walk' ? 2.4 + wave(o.t) * 1.6 : wave(o.t) * 0.7;
  p.poly(INK.crimsonShade, lean - W * 0.7, shY + 1, lean + W * 0.2, shY + 1, -W * 0.5 - flap, -H * 0.1, -W * 1.55 - flap * 1.5, -H * 0.14);
  bloodBack(p, line, g, o);
  legs(p, line, b, g, INK.iron, INK.ironShade, INK.leatherShade);
  arm(p, g.shB, g.handB, INK.ironShade, INK.leatherShade, W * 0.5);
  // Cuirass, tabard and belt.
  p.poly(INK.iron, lean - W * 1.1, shY, lean + W * 1.1, shY, W * 0.78, hipY + 2, -W * 0.78, hipY + 2);
  p.poly(INK.ironShade, lean - W * 1.1, shY, lean - W * 0.35, shY, -W * 0.2, hipY + 2, -W * 0.78, hipY + 2);
  p.poly(INK.crimson, lean - W * 0.25, shY + 1, lean + W * 0.55, shY + 1, W * 0.5, hipY + 5, W * 0.15, hipY + 8, -W * 0.25, hipY + 4);
  p.box(INK.leatherShade, -W * 0.82, hipY - 0.5, W * 1.64, 2.6);
  p.box(INK.brass, W * 0.05, hipY - 0.8, 3, 3.2);
  // The round shield: the fighter's mark.
  const sx = lean * 0.6 - W * 1.22 - o.hit * 2 + o.wind * 2.5;
  const sy = -H * 0.42 + o.bob;
  const sr = W * 0.98;
  p.gem(INK.iron, sx, sy, sr, sr * 1.04, 10);
  p.gem(INK.crimsonShade, sx, sy, sr * 0.74, sr * 0.78, 10);
  p.poly(INK.crimson, sx, sy - sr * 0.78, sx + sr * 0.6, sy - sr * 0.45, sx + sr * 0.7, sy + sr * 0.3, sx, sy);
  p.gem(INK.brass, sx, sy, sr * 0.3, sr * 0.3, 6);
  // Face in an open helm under a tall comb.
  p.gem(INK.skin, hx + r * 0.12, hy + r * 0.12, r * 0.86, r * 0.92);
  p.poly(INK.crimson, hx + r * 1.0, hy - r * 0.85, hx + r * 0.55, hy - r * 2.15, hx - r * 0.1, hy - r * 1.75, hx - r * 0.45, hy - r * 2.3, hx - r * 1.0, hy - r * 1.6, hx - r * 1.5, hy - r * 1.75, hx - r * 1.55, hy - r * 0.2, hx - r * 0.5, hy - r * 0.8);
  p.poly(INK.iron, hx - r * 1.05, hy - r * 0.05, hx - r * 0.8, hy - r * 0.95, hx + r * 0.05, hy - r * 1.3, hx + r * 0.95, hy - r * 0.9, hx + r * 1.2, hy - r * 0.22, hx + r * 0.1, hy - r * 0.28, hx - r * 0.2, hy + r * 0.85, hx - r * 0.95, hy + r * 0.7);
  p.poly(INK.ironShade, hx - r * 1.05, hy - r * 0.05, hx - r * 0.8, hy - r * 0.95, hx - r * 0.3, hy - r * 1.1, hx - r * 0.5, hy + r * 0.78, hx - r * 0.95, hy + r * 0.7);
  p.box(INK.brass, hx - r * 0.95, hy - r * 0.45, r * 2.1, 1.5);
  p.eye(INK.soot, hx + r * 0.6, hy + r * 0.12, r * 0.55, r * 0.3);
  bloodFace(p, line, g);
  // Pauldron over the sword arm.
  arm(p, g.shF, g.handF, INK.iron, INK.leather, W * 0.55);
  p.gem(INK.iron, g.shF[0], g.shF[1], W * 0.55, W * 0.46);
  p.gem(INK.brass, g.shF[0] + 0.6, g.shF[1] - 0.6, W * 0.18, W * 0.18, 5);
  if (o.armed) weapon(p, 'sword', g.handF[0], g.handF[1], -Math.PI / 2 + 0.34);
}

function thief(p: Pen, o: Pose, b: Build, line: LineageId): void {
  // Always low and forward: the whole body is an arrowhead.
  const g = rig(o, b);
  const { W, H } = b;
  const crouch = H * 0.07;
  const shY = g.shY + crouch;
  const hipY = g.hipY + crouch * 0.5;
  const lean = g.lean + W * 0.42;
  const hx = lean * 1.12;
  const r = g.r;
  const hy = shY - r * 0.72;
  const flutter = wave(o.t) * 1.8;
  const fly = o.act === 'walk' || o.act === 'strike' ? 1 : 0;
  // Two long tails of the scarf, streaming behind.
  p.poly('#7a58d8', lean - W * 0.3, shY, lean - W * 1.6, shY - 4 - flutter - fly * 2, -W * 2.55, shY - 2 + flutter, -W * 3.05, shY - 6 + flutter * 1.4, -W * 2.7, shY + 2 + flutter, -W * 1.4, shY + 1 - flutter * 0.5, lean - W * 0.2, shY + 5);
  p.poly('#a98cff', lean - W * 0.4, shY + 3, lean - W * 1.45, shY + 4 + flutter, -W * 2.35, shY + 9 - flutter - fly * 3, -W * 1.5, shY + 8, lean - W * 0.6, shY + 7);
  bloodBack(p, line, { ...g, hx, hy }, o);
  const back: Pt = [-W * 1.15 + g.lean * 0.4 - o.hurt * 3, -H * 0.36 + o.bob];
  legs(p, line, b, { ...g, hipY }, '#54506e', '#38354c', '#221f2e');
  arm(p, [lean - W * 0.6, shY + 2], back, '#38354c', INK.leatherShade, W * 0.46);
  weapon(p, 'dagger', back[0], back[1], Math.PI * 0.8);
  p.poly('#5d5880', lean - W * 0.9, shY, lean + W * 0.85, shY + 1, W * 0.75, hipY + 2, -W * 0.8, hipY + 2);
  p.poly('#3f3b58', lean - W * 0.9, shY, lean - W * 0.15, shY, -W * 0.2, hipY + 2, -W * 0.8, hipY + 2);
  p.bar(INK.leather, lean + W * 0.7, shY + 2, -W * 0.6, hipY, 2.4);
  p.box(INK.leatherShade, -W * 0.85, hipY - 1, W * 1.65, 2.8);
  p.box(INK.leather, -W * 0.85, hipY, 3.6, 4.4);
  // The hood, drawn to a point behind.
  p.poly('#4a456a', hx - r * 2.25, hy - r * 0.85, hx - r * 0.7, hy - r * 1.3, hx + r * 0.45, hy - r * 1.35, hx + r * 1.35, hy - r * 0.35, hx + r * 1.05, hy + r * 0.95, hx - r * 0.9, hy + r * 1.1, hx - r * 1.2, hy);
  p.poly('#6a6496', hx - r * 0.7, hy - r * 1.3, hx + r * 0.45, hy - r * 1.35, hx + r * 1.35, hy - r * 0.35, hx + r * 0.75, hy - r * 0.45, hx - r * 0.1, hy - r * 0.75);
  p.poly('#17121f', hx - r * 0.05, hy - r * 0.6, hx + r * 1.05, hy - r * 0.3, hx + r * 0.9, hy + r * 0.75, hx + r * 0.05, hy + r * 0.8);
  p.poly(INK.skinShade, hx + r * 0.2, hy + r * 0.25, hx + r * 0.98, hy + r * 0.2, hx + r * 0.85, hy + r * 0.72, hx + r * 0.2, hy + r * 0.75);
  p.eye('#d9c8ff', hx + r * 0.66, hy - r * 0.06, r * 0.6, r * 0.34);
  bloodFace(p, line, { ...g, hx, hy, r: r * 0.95 });
  const front: Pt = [g.handF[0] + 1, g.handF[1] + (o.act === 'idle' || o.act === 'walk' ? 2 : 0)];
  arm(p, [lean + W * 0.55, shY + 2.5], front, '#5d5880', INK.leather, W * 0.48);
  if (o.armed) weapon(p, 'dagger', front[0], front[1], 0.42);
}

function cleric(p: Pen, o: Pose, b: Build, line: LineageId): void {
  const g = rig(o, b);
  const { W, H } = b;
  const { lean, shY, hx, hy, r } = g;
  const sway = o.step * 1.7;
  bloodBack(p, line, g, o);
  if (line === 'halfling') {
    for (const foot of [g.footB, g.footF]) p.poly(INK.skin, foot[0] - 2, foot[1] - 3, foot[0] + 3, foot[1] - 3, foot[0] + 7.5, foot[1], foot[0] - 2, foot[1]);
  } else {
    for (const foot of [g.footB, g.footF]) p.poly(INK.leatherShade, foot[0] - 2.5, foot[1] - 4, foot[0] + 2, foot[1] - 4, foot[0] + 5, foot[1], foot[0] - 2.5, foot[1]);
  }
  arm(p, g.shB, g.handB, INK.clothShade, INK.skinShade, W * 0.55);
  // A bell of a vestment, to the ground.
  const hem = -2.2;
  p.poly(INK.cloth, lean - W * 0.92, shY, lean + W * 0.92, shY, W * 1.72 + sway, hem, W * 0.9 + sway, hem + 1.8, W * 0.2, hem - 0.6, -W * 0.8 + sway, hem + 1.8, -W * 1.72 + sway, hem);
  p.poly(INK.clothShade, lean - W * 0.92, shY, lean - W * 0.3, shY, -W * 0.7 + sway, hem + 1.2, -W * 1.72 + sway, hem);
  p.poly(INK.brass, lean - W * 0.18, shY, lean + W * 0.55, shY, W * 0.75 + sway, hem + 0.4, W * 0.1 + sway, hem - 0.4);
  p.gem(INK.brassShade, lean * 0.6 + W * 0.22, shY + H * 0.14, W * 0.42, W * 0.42);
  p.gem(INK.flame, lean * 0.6 + W * 0.22, shY + H * 0.14, W * 0.22, W * 0.22, 6);
  p.poly(INK.brassShade, lean - W * 0.95, shY, lean + W * 0.95, shY, lean + W * 0.55, shY + 4, lean - W * 0.55, shY + 4);
  // Face under a mitre with two peaks.
  p.gem(INK.skin, hx + r * 0.08, hy + r * 0.12, r * 0.88, r * 0.94);
  p.eye(INK.soot, hx + r * 0.6, hy + r * 0.1, r * 0.5, r * 0.3);
  p.poly(INK.cloth, hx - r * 1.05, hy - r * 0.35, hx - r * 1.3, hy - r * 2.3, hx - r * 0.1, hy - r * 1.35, hx + r * 1.0, hy - r * 2.55, hx + r * 1.12, hy - r * 0.45);
  p.poly(INK.clothShade, hx - r * 1.05, hy - r * 0.35, hx - r * 1.3, hy - r * 2.3, hx - r * 0.55, hy - r * 1.7, hx - r * 0.45, hy - r * 0.4);
  p.poly(INK.brass, hx - r * 1.1, hy - r * 0.75, hx + r * 1.12, hy - r * 0.85, hx + r * 1.12, hy - r * 0.35, hx - r * 1.05, hy - r * 0.25);
  p.bar(INK.brass, hx + r * 0.15, hy - r * 0.6, hx + r * 0.15, hy - r * 1.55, 1.6);
  bloodFace(p, line, g);
  // Wide sleeve and the mace held high.
  const [ax, ay] = g.handF;
  p.poly(INK.cloth, g.shF[0] - W * 0.25, g.shF[1] - 1, g.shF[0] + W * 0.45, g.shF[1], ax + 1.5, ay - 3.5, ax - 0.5, ay + 5);
  p.gem(INK.skin, ax, ay, W * 0.3, W * 0.3, 6);
  if (o.armed) weapon(p, 'mace', ax, ay, -Math.PI / 2 + 0.2);
}

function mage(p: Pen, o: Pose, b: Build, line: LineageId): void {
  const g = rig(o, b, 0.9);
  const { W } = b;
  const { lean, shY, hipY, hx, hy, r } = g;
  const sway = o.step * 1.5;
  bloodBack(p, line, g, o);
  if (line === 'halfling') {
    for (const foot of [g.footB, g.footF]) p.poly(INK.skin, foot[0] - 2, foot[1] - 3, foot[0] + 3, foot[1] - 3, foot[0] + 7.5, foot[1], foot[0] - 2, foot[1]);
  } else {
    for (const foot of [g.footB, g.footF]) p.poly('#1d2350', foot[0] - 2.5, foot[1] - 4, foot[0] + 2, foot[1] - 4, foot[0] + 6, foot[1], foot[0] - 2.5, foot[1]);
  }
  arm(p, g.shB, g.handB, '#2c3a80', INK.skinShade, W * 0.52);
  // A narrow indigo robe, cut in points at the hem.
  p.poly('#4a62c8', lean - W * 0.78, shY, lean + W * 0.78, shY, W * 1.18 + sway, -2, W * 0.55 + sway, -4, W * 0.1 + sway, -1, -W * 0.5 + sway, -4.4, -W * 1.4 + sway, -1.4);
  p.poly('#31428f', lean - W * 0.78, shY, lean - W * 0.2, shY, -W * 0.4 + sway, -3.6, -W * 1.4 + sway, -1.4);
  p.poly(INK.ember, lean - W * 0.74, hipY - 1, W * 0.85, hipY - 2.6, W * 0.9, hipY + 1.4, -W * 0.82, hipY + 2.6);
  p.poly(INK.ember, W * 0.2, hipY, W * 0.7, hipY + 8, W * 0.05, hipY + 7);
  p.gem(INK.skin, hx + r * 0.08, hy + r * 0.16, r * 0.82, r * 0.86);
  p.eye(INK.soot, hx + r * 0.55, hy + r * 0.12, r * 0.5, r * 0.3);
  if (line === 'human' || line === 'elf') {
    p.poly(INK.white, hx - r * 0.05, hy + r * 0.7, hx + r * 0.95, hy + r * 0.55, hx + r * 0.85, hy + r * (line === 'human' ? 2.1 : 1.3));
  }
  // The hat: a broad brim and a tall cone with a broken tip.
  const by = hy - r * 0.42;
  p.poly('#31428f', hx - r * 1.15, by, hx - r * 0.55, by - r * 2.1, hx - r * 2.25, by - r * 2.75 + wave(o.t), hx - r * 0.75, by - r * 3.45, hx + r * 0.45, by - r * 2.4, hx + r * 1.15, by);
  p.poly('#4a62c8', hx - r * 0.1, by, hx - r * 0.55, by - r * 2.1, hx - r * 0.75, by - r * 3.45, hx + r * 0.45, by - r * 2.4, hx + r * 1.15, by);
  p.poly(INK.brass, hx - r * 1.1, by - r * 0.1, hx - r * 0.95, by - r * 0.62, hx + r * 1.02, by - r * 0.62, hx + r * 1.15, by - r * 0.1);
  p.poly('#2b3a80', hx - r * 2.55, by + r * 0.28, hx - r * 1.1, by - r * 0.3, hx + r * 1.1, by - r * 0.3, hx + r * 2.45, by - r * 0.22, hx + r * 1.2, by + r * 0.3, hx - r * 0.9, by + r * 0.34);
  bloodFace(p, line, g);
  const [ax, ay] = g.handF;
  // Gripped high enough that the butt of it never goes into the floor.
  if (o.armed) weapon(p, 'staff', ax, Math.min(ay, -16), -Math.PI / 2 + 0.1);
  p.poly('#4a62c8', g.shF[0] - W * 0.25, g.shF[1] - 1, g.shF[0] + W * 0.4, g.shF[1], ax + 1, ay - 3, ax - 1, ay + 4.5);
  p.gem(INK.skin, ax, ay, W * 0.3, W * 0.3, 6);
}

const PAINTERS: Readonly<Record<ClassId, typeof fighter>> = { fighter, thief, cleric, mage };

const cache = new Map<string, Figure>();

export function heroFigure(classId: ClassId, line: LineageId): Figure {
  const id = `hero:${classId}:${line}`;
  let figure = cache.get(id);
  if (!figure) {
    const b = BUILDS[line];
    figure = {
      id,
      w: 42,
      h: b.H * 1.5 + 12,
      death: 'topple',
      paint: (p, o) => PAINTERS[classId](p, o, b, line),
    };
    cache.set(id, figure);
  }
  return figure;
}

/** Where the weapon hand is as a swing passes through `angle`, from the feet. */
export function swingGrip(line: LineageId, angle: number): [number, number] {
  const b = BUILDS[line];
  return [Math.cos(angle) * (b.W + 1), -b.H * 0.46 + Math.sin(angle) * b.W * 0.7];
}
