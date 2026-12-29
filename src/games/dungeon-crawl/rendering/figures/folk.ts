// The people of Lastlight and the hired sword: each known by what they wear or
// carry, so a counter reads before its label does.

import type { NpcId } from '../../data/npcs';
import { rig } from './heroes';
import { Figure, INK, Pen, Pose, wave } from './pen';

type Paint = Figure['paint'];
type Rig = ReturnType<typeof rig>;

const feet = (p: Pen, g: Rig, color: string, w = 4.6): void => {
  for (const [hip, foot] of [[-3, g.footB], [3, g.footF]] as const) {
    p.bar(color, hip, g.hipY, foot[0], foot[1] - 1, w, w * 0.8);
    p.poly(color, foot[0] - 2.5, foot[1] - 3, foot[0] + 2, foot[1] - 3, foot[0] + 4.6, foot[1], foot[0] - 2.5, foot[1]);
  }
};

/** A head with a jaw and two quiet eyes; folk don't burn like monsters. */
const face = (p: Pen, hx: number, hy: number, r: number): void => {
  p.gem(INK.skin, hx, hy, r, r * 1.04);
  p.poly(INK.skinShade, hx - r, hy - r * 0.3, hx - r * 0.35, hy - r * 0.9, hx - r * 0.3, hy + r * 0.85, hx - r * 0.85, hy + r * 0.55);
  p.box(INK.soot, hx + r * 0.2, hy - r * 0.2, 1.5, 2);
  p.box(INK.soot, hx + r * 0.66, hy - r * 0.16, 1.3, 1.8);
};

const smith: Paint = (p, o) => {
  const g = rig(o, { H: 37, W: 11, head: 1.04 });
  const { lean, shY, hipY, hx, hy, r } = g;
  feet(p, g, INK.leatherShade, 6);
  p.bar(INK.skinShade, g.shB[0], g.shB[1], -15, shY + 14, 6.4, 5);
  p.poly('#8a4a2a', lean - 11, shY, lean + 11, shY, 10, hipY + 3, -10, hipY + 3);
  p.poly('#5a2e18', lean - 6, shY + 4, lean + 8, shY + 4, 9, hipY + 9, -7, hipY + 9);
  p.line('#3a1c0e', 2, lean - 5, shY, lean - 5, shY + 5);
  face(p, hx, hy, r);
  p.poly('#2e2018', hx - r, hy + 1, hx + r, hy + 1, hx + r * 0.6, hy + r * 1.8, hx - r * 0.2, hy + r * 1.5);
  p.poly('#d8d2c4', hx - r, hy - r * 0.3, hx - r * 0.5, hy - r * 1.15, hx + r * 0.7, hy - r, hx + r, hy - r * 0.4);
  // The hammer, resting head-up over the shoulder.
  const hxp = 14 + lean + o.bob * 0.4;
  p.bar(INK.leather, hxp, shY + 14, hxp + 4, shY - 9, 3);
  p.poly(INK.iron, hxp - 3, shY - 15, hxp + 11, shY - 13, hxp + 10, shY - 6, hxp - 4, shY - 8);
  p.poly(INK.ironShade, hxp - 3, shY - 15, hxp + 1, shY - 14, hxp, shY - 7, hxp - 4, shY - 8);
  p.bar(INK.skin, g.shF[0], g.shF[1], hxp + 1, shY + 11, 6.6, 5.4);
};

const alchemist: Paint = (p, o) => {
  const g = rig(o, { H: 36, W: 7.4, head: 0.98 });
  const { lean, shY, hx, hy, r } = g;
  // A rack of flasks taller than the head.
  p.bar(INK.leatherShade, -13, shY + 16, -14, shY - 14, 2.4);
  p.bar(INK.leatherShade, -5, shY + 16, -6, shY - 14, 2.4);
  p.box(INK.leather, -17, shY - 3, 15, 3);
  p.box(INK.leather, -17, shY + 9, 15, 3);
  for (const [dx, dy, c] of [[-14, -7, '#6fe06a'], [-7, -8, '#ff7ac8'], [-12, -17, '#7ad8ff']] as const) {
    p.gem(c, dx, shY + dy, 3.8, 3.6);
    p.box(INK.cloth, dx - 1.2, shY + dy - 7, 2.4, 3.4);
  }
  p.poly('#2f8a76', lean - 6, shY, lean + 6, shY, 9 + o.step, -2, -9 - o.step, -2);
  p.poly('#1c5446', lean - 6, shY, lean - 1, shY + 2, -3, -2, -9 - o.step, -2);
  p.box(INK.soot, -7, -2, 5, 2);
  p.box(INK.soot, 3, -2, 6, 2);
  face(p, hx, hy, r);
  p.ring(INK.brass, hx + r * 0.3, hy - r * 0.15, 2.8, 1.4);
  p.ring(INK.brass, hx + r * 1.05, hy - r * 0.1, 2.2, 1.2);
  p.poly('#e8e2d0', hx - r * 1.1, hy - r * 0.2, hx - r * 1.3, hy - r * 1.3, hx - r * 0.3, hy - r * 0.95, hx + r * 0.1, hy - r * 1.6, hx + r * 0.7, hy - r * 0.8, hx + r * 0.2, hy - r * 0.7);
  p.bar('#2f8a76', g.shF[0], g.shF[1], 12 + lean, shY + 9, 4.6, 3.8);
  p.gem('#ffb347', 14 + lean, shY + 6 + wave(o.t), 3.4, 3.4);
  p.box(INK.cloth, 12.8 + lean, shY - 0.4 + wave(o.t), 2.4, 3.4);
};

const hollis: Paint = (p, o) => {
  const g = rig(o, { H: 36, W: 10, head: 1.08 });
  const { lean, shY, hipY, hx, hy, r } = g;
  feet(p, g, INK.leatherShade, 6);
  // A round belly, an apron across it, and a mug.
  p.poly('#b5651d', lean - 9, shY, lean + 9, shY, 14, shY + 9, 13, hipY + 2, -12, hipY + 2, -12, shY + 9);
  p.poly(INK.cloth, -3, shY + 7, 13.4, shY + 8, 13, hipY + 3, -2, hipY + 6);
  p.poly(INK.clothShade, -3, shY + 7, 1, shY + 7.4, 1, hipY + 5, -2, hipY + 6);
  face(p, hx, hy, r);
  p.poly('#c8501e', hx - r, hy - r * 0.2, hx - r * 0.9, hy - r * 0.9, hx - r * 0.2, hy - r * 0.6);
  p.poly('#c8501e', hx - r * 0.2, hy + r * 0.45, hx + r * 1.2, hy + r * 0.2, hx + r * 0.9, hy + r * 0.85, hx + r * 0.2, hy + r * 0.7);
  p.bar('#b5651d', g.shF[0], g.shF[1], 13 + lean, shY + 6 + o.bob, 5.6, 4.6);
  const my = shY + 4 + o.bob;
  p.box('#c99a58', 13 + lean, my - 4, 8, 9);
  p.box(INK.brassShade, 13 + lean, my - 0.6, 8, 2);
  p.poly(INK.white, 12 + lean, my - 4, 14 + lean, my - 7.4, 17 + lean, my - 5.6, 20 + lean, my - 7, 22 + lean, my - 4);
};

const temple: Paint = (p, o) => {
  const g = rig(o, { H: 39, W: 8, head: 0.94 });
  const { lean, shY, hx, hy, r } = g;
  // A sun ring standing behind the head.
  p.ring(INK.brass, hx - 1, hy - 1, r * 2.2, 2.6);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    p.bar(INK.brass, hx - 1 + Math.cos(a) * r * 2.2, hy - 1 + Math.sin(a) * r * 2.2, hx - 1 + Math.cos(a) * r * 3.1, hy - 1 + Math.sin(a) * r * 3.1, 2.4, 0.6);
  }
  p.poly('#efe6cf', lean - 7, shY, lean + 7, shY, 10, 0, -10, 0);
  p.poly(INK.clothShade, lean - 7, shY, lean - 2, shY + 2, -4, 0, -10, 0);
  p.poly(INK.brass, lean - 1, shY + 1, lean + 3, shY + 1, 4, -2, 0, -2);
  face(p, hx, hy, r);
  p.poly(INK.cloth, hx - r * 1.15, hy + r * 0.5, hx - r, hy - r * 0.9, hx + r * 0.3, hy - r * 1.2, hx + r, hy - r * 0.5, hx - r * 0.2, hy - r * 0.5);
  p.bar('#efe6cf', lean - 4, shY + 4, lean + 5, shY + 12, 6, 4.6);
  p.bar('#efe6cf', lean + 4, shY + 4, lean + 7, shY + 11, 5, 4);
  p.gem(INK.skin, lean + 7, shY + 12, 2.8, 2.8, 6);
};

const merchant: Paint = (p, o) => {
  const g = rig(o, { H: 34, W: 8, head: 1 });
  const { lean, shY, hx, hy, r } = g;
  // A pack piled higher than its owner, and a lantern on a pole.
  p.poly(INK.leather, -22, shY + 14, -23, shY - 8, -16, shY - 17, -5, shY - 14, -2, shY + 16);
  p.poly(INK.leatherShade, -22, shY + 14, -23, shY - 8, -16, shY - 17, -15, shY + 15);
  p.gem('#7a8a4a', -14, shY - 19, 8, 4.4);
  p.line(INK.boneShade, 1.6, -22, shY - 4, -3, shY - 2);
  p.gem(INK.brass, -19, shY + 17 + wave(o.t), 3, 3.4);
  p.poly('#4c3870', lean - 7, shY, lean + 7, shY, 10, 0, -9, 0);
  p.poly('#2e2148', lean - 7, shY, lean - 2, shY + 3, -3, 0, -9, 0);
  p.gem('#241a38', hx, hy, r * 1.25, r * 1.25);
  p.poly('#241a38', hx - r, hy - r, hx - r * 0.4, hy - r * 1.9, hx + r * 0.6, hy - r);
  p.gem(INK.soot, hx + r * 0.35, hy + r * 0.1, r * 0.8, r * 0.8);
  p.eye(INK.flame, hx + r * 0.2, hy, 2.6, 1.8);
  p.eye(INK.flame, hx + r * 0.9, hy + 0.2, 2.2, 1.6);
  p.bar(INK.leatherShade, 14, 0, 13, shY - 20, 2.6);
  p.line(INK.leatherShade, 2, 13, shY - 19, 20, shY - 17, 20, shY - 13);
  p.box(INK.brassShade, 16.4, shY - 13, 7.4, 10);
  p.box(INK.flame, 18, shY - 11, 4.2, 6.4);
  p.bar('#4c3870', lean + 5, shY + 4, 13.4, shY + 6, 5, 3.6);
};

// ------------------------------------------------------- the tavern's patrons

const tallow: Paint = (p, o) => {
  const g = rig(o, { H: 30, W: 8, head: 1.1 });
  const { lean, shY, hx, hy, r } = g;
  p.poly('#8a4a6a', lean - 6, shY, lean + 4, shY - 2, 10, 0, -12, 0, -11, shY + 8);
  p.poly('#5c2c46', lean - 6, shY, -11, shY + 8, -12, 0, -4, 0);
  face(p, hx, hy, r);
  p.poly(INK.clothShade, hx - r, hy, hx - r * 1.5, hy + r * 1.3, hx - r * 0.3, hy + r * 0.8);
  p.poly('#6a5038', hx - r * 1.9, hy - r * 0.5, hx - r, hy - r * 1.35, hx + r, hy - r * 1.35, hx + r * 1.9, hy - r * 0.5);
  // Candles stuck in the brim, each with its own flame.
  for (const [dx, h] of [[-1.3, 6], [-0.2, 9], [1, 7]]) {
    p.box(INK.cloth, hx + dx * r - 1.4, hy - r * 1.35 - h, 2.8, h);
    p.flame(hx + dx * r, hy - r * 1.35 - h, 3.4, 5.6, wave(o.t, dx) * 1.2);
  }
  p.bar(INK.leatherShade, 12, 0, 10, shY - 2, 2.6);
  p.bar('#8a4a6a', lean + 2, shY + 3, 10.6, shY + 6, 4.6, 3.4);
};

const cask: Paint = (p, o) => {
  const g = rig(o, { H: 38, W: 10, head: 1 });
  const { lean, shY, hipY, hx, hy, r } = g;
  feet(p, g, INK.soot, 6);
  p.poly('#3f5a78', lean - 11, shY, lean + 11, shY, 9, hipY + 8, -10, hipY + 8);
  p.poly('#2a3d56', lean - 11, shY, lean - 2, shY + 2, -3, hipY + 8, -10, hipY + 8);
  p.box(INK.brass, -9, hipY - 2, 18, 3);
  face(p, hx, hy, r);
  p.line(INK.soot, 2, hx - r, hy - r * 0.6, hx + r, hy + r * 0.1);
  p.gem(INK.soot, hx + r * 0.3, hy - r * 0.1, 2.6, 2.4, 6);
  p.poly('#b8b4ac', hx - r, hy - r * 0.2, hx - r * 0.7, hy - r * 1.1, hx + r * 0.6, hy - r * 1.1, hx + r, hy - r * 0.5);
  // One long grey braid down the front.
  for (let i = 0; i < 4; i++) p.gem(i % 2 ? '#8d8a84' : '#c8c4ba', hx - r * 0.9 - i * 0.6, hy + r * 0.8 + i * 4.4, 2.8 - i * 0.3, 2.8, 6);
  p.poly('#b8b4ac', hx, hy + r * 0.6, hx + r * 1.1, hy + r * 0.3, hx + r * 0.5, hy + r * 1.6);
  p.bar('#3f5a78', g.shF[0], g.shF[1], 12, shY + 13, 6, 4.6);
  p.gem(INK.skin, 12, shY + 14, 3, 3, 6);
};

const pip: Paint = (p, o) => {
  const g = rig(o, { H: 25, W: 6, head: 1.3 });
  const { lean, shY, hipY, hx, hy, r } = g;
  feet(p, g, INK.leatherShade, 4);
  p.poly('#7a8a3a', lean - 6, shY, lean + 6, shY, 7, hipY + 4, -7, hipY + 4);
  face(p, hx, hy, r);
  // A cap far too big, and a jug in both arms.
  p.poly('#c0503a', hx - r * 1.6, hy - r * 0.4, hx - r * 1.4, hy - r * 1.5, hx - r * 0.2, hy - r * 2.1, hx + r, hy - r * 1.5, hx + r * 1.9, hy - r * 0.5, hx + r * 0.5, hy - r * 0.7);
  p.dot(INK.cloth, hx - r * 0.2, hy - r * 2.1, 2.2);
  const jx = 10 + lean;
  const jy = shY + 9 + o.bob;
  p.gem('#a8642e', jx, jy, 6.4, 7);
  p.box('#a8642e', jx - 2.4, jy - 11, 4.8, 5);
  p.ring('#7a4418', jx + 5.4, jy - 4, 3.6, 2);
  p.bar('#7a8a3a', g.shF[0], g.shF[1], jx - 1, jy + 3, 4.4, 3.4);
};

const scribe: Paint = (p, o) => {
  const g = rig(o, { H: 37, W: 7, head: 0.96 });
  const { lean, shY, hx, hy, r } = g;
  // A quill as long as an arm.
  const sway = wave(o.t) * 1.4;
  p.bar(INK.boneShade, 9, shY + 14, 19 + sway, shY - 14, 1.6);
  p.poly(INK.cloth, 13 + sway * 0.4, shY + 2, 12 + sway, shY - 10, 20 + sway, shY - 21, 24 + sway, shY - 14, 19 + sway * 0.6, shY - 2);
  p.poly('#4a4660', lean - 7, shY, lean + 6, shY, 8, 0, -10, 0);
  p.poly('#2e2b42', lean - 7, shY, lean - 2, shY + 3, -3, 0, -10, 0);
  p.poly('#2e2b42', hx - r * 1.3, hy + r, hx - r * 1.2, hy - r, hx - r * 2.1, hy - r * 1.8, hx - r * 0.2, hy - r * 1.6, hx + r * 1.1, hy - r * 0.8, hx + r, hy + r * 0.9);
  p.gem(INK.skin, hx + r * 0.2, hy + r * 0.15, r * 0.82, r * 0.86);
  p.ring(INK.white, hx + r * 0.35, hy, 2.4, 1.1);
  p.ring(INK.white, hx + r * 1.15, hy + 0.2, 1.9, 1);
  p.bar('#4a4660', lean + 4, shY + 4, 11, shY + 11, 4.6, 3.4);
  p.gem(INK.skin, 11.4, shY + 11.4, 2.4, 2.4, 6);
};

// ------------------------------------------------------------- the sellsword

const hireling: Paint = (p, o) => {
  const g = rig(o, { H: 37, W: 8.6, head: 1 });
  const { lean, shY, hipY, hx, hy, r } = g;
  p.poly('#6c7686', lean - 4, shY, lean - 14, shY + 7, -15, hipY + 9, -8, hipY + 5, -4, hipY + 10, -2, hipY);
  feet(p, g, INK.leatherShade, 5);
  p.poly('#7e5a30', lean - 8, shY, lean + 8, shY, 7, hipY + 4, -7, hipY + 4);
  p.line(INK.brassShade, 2.4, lean - 7, shY + 2, 6, hipY);
  face(p, hx, hy, r);
  p.poly('#4a3420', hx - r, hy + r * 0.3, hx + r * 0.8, hy + r * 0.7, hx + r * 0.2, hy + r * 1.4);
  // A wide-brimmed kettle helm.
  p.poly(INK.iron, hx - r * 0.9, hy - r * 0.6, hx - r * 0.6, hy - r * 1.6, hx + r * 0.6, hy - r * 1.7, hx + r, hy - r * 0.7);
  p.poly(INK.iron, hx - r * 2, hy - r * 0.2, hx - r * 0.9, hy - r * 0.95, hx + r, hy - r * 0.95, hx + r * 2.1, hy - r * 0.2);
  p.poly(INK.ironShade, hx - r * 2, hy - r * 0.2, hx - r * 0.9, hy - r * 0.95, hx - r * 0.5, hy - r * 0.2);
  // A halberd, grounded at rest and swung on the strike.
  const a = o.act === 'strike' ? 0.1 : o.act === 'windup' ? -2.1 : -1.48;
  const x = g.handF[0] + (o.act === 'strike' || o.act === 'windup' ? 0 : 5);
  const y = g.handF[1];
  const at = (d: number, off = 0): [number, number] => [x + Math.cos(a) * d - Math.sin(a) * off, y + Math.sin(a) * d + Math.cos(a) * off];
  p.bar(INK.leather, ...at(-14), ...at(27), 2.6);
  p.poly(INK.iron, ...at(19, -1), ...at(22, -9), ...at(28, -7), ...at(27, -1));
  p.poly(INK.iron, ...at(26, -1.8), ...at(37, 0), ...at(26, 1.8));
  p.poly(INK.ironShade, ...at(21, 1), ...at(24, 6), ...at(25, 1));
  p.bar('#7e5a30', g.shF[0], g.shF[1], x, y, 5, 3.8);
  p.gem(INK.skin, x, y, 2.8, 2.8, 6);
};

const folk = (id: string, w: number, h: number, paint: Paint): Figure => ({
  id: `folk:${id}`,
  w,
  h,
  death: 'topple',
  paint: (p: Pen, o: Pose) => paint(p, o),
});

export type VendorId = 'smith' | 'alchemist' | 'inn' | 'temple' | 'merchant';

export const VENDORS: Readonly<Record<VendorId, Figure>> = {
  smith: folk('smith', 32, 60, smith),
  alchemist: folk('alchemist', 30, 60, alchemist),
  inn: folk('inn', 30, 52, hollis),
  temple: folk('temple', 32, 68, temple),
  merchant: folk('merchant', 32, 58, merchant),
};

export const PATRONS: Readonly<Record<NpcId, Figure>> = {
  hollis: VENDORS.inn,
  'mother-tallow': folk('mother-tallow', 30, 60, tallow),
  cask: folk('cask', 28, 56, cask),
  pip: folk('pip', 26, 48, pip),
  'the-quiet-scribe': folk('the-quiet-scribe', 30, 56, scribe),
};

export const SELLSWORD: Figure = folk('hireling', 42, 66, hireling);
