// The restless: bone, rot, water, ash and shadow, and the chest that bites.

import { rig } from './heroes';
import { Figure, INK, mix, Pen, Pose, wave } from './pen';

type Paint = Figure['paint'];

/** Jointed bone limb: two thin shafts and a knob between. */
function bony(p: Pen, x1: number, y1: number, x2: number, y2: number, bend: number, lit: string): void {
  const ex = (x1 + x2) / 2 + bend;
  const ey = (y1 + y2) / 2;
  p.bar(lit, x1, y1, ex, ey, 2.6, 2);
  p.bar(lit, ex, ey, x2, y2, 2, 2.2);
  p.gem(lit, ex, ey, 1.7, 1.7, 6);
}

/** A skull with a hanging jaw; the sockets carry an ember. */
function skull(p: Pen, hx: number, hy: number, r: number, glow: string, gape = 0): void {
  p.gem(INK.bone, hx, hy - r * 0.1, r * 1.05, r);
  p.poly(INK.boneShade, hx - r, hy - r * 0.3, hx - r * 0.45, hy - r * 0.95, hx - r * 0.3, hy + r * 0.75, hx - r * 0.8, hy + r * 0.6);
  p.poly(INK.bone, hx - r * 0.2, hy + r * 0.95 + gape, hx + r * 0.95, hy + r * 0.8 + gape, hx + r * 0.75, hy + r * 1.45 + gape, hx, hy + r * 1.4 + gape);
  p.gem(INK.soot, hx + r * 0.5, hy - r * 0.05, r * 0.34, r * 0.36, 6);
  p.gem(INK.soot, hx - r * 0.18, hy - r * 0.02, r * 0.26, r * 0.3, 6);
  p.dot(glow, hx + r * 0.56, hy, r * 0.14);
  p.poly(INK.soot, hx + r * 0.95, hy + r * 0.3, hx + r * 0.75, hy + r * 0.6, hx + r * 1.05, hy + r * 0.6);
}

/** Spine, three ribs with the dark showing between, and a pelvis. */
function ribs(p: Pen, lean: number, shY: number, hipY: number, w: number): void {
  p.bar(INK.boneShade, lean * 0.9 - 1, shY, -1, hipY, 2.4);
  const span = hipY - shY - 3;
  for (let i = 0; i < 3; i++) {
    const y = shY + (span * i) / 3;
    const x = lean * (1 - i * 0.3);
    const half = w * (1 - i * 0.14);
    p.poly(INK.bone, x - half, y + 1.5, x - half * 0.3, y, x + half, y + 0.4, x + half * 0.9, y + 3, x + half * 0.6, y + 2.2, x - half * 0.8, y + 3);
  }
  p.poly(INK.bone, -w * 0.75, hipY - 2.5, w * 0.75, hipY - 2.5, w * 0.35, hipY + 2, -w * 0.35, hipY + 2);
}

const SWING: Record<Pose['act'], number> = { idle: -1.05, walk: -0.95, windup: -2.3, strike: 0.25, hurt: -0.35 };

const skeleton: Paint = (p, o) => {
  const g = rig(o, { H: 35, W: 7.4, head: 1.14 });
  bony(p, -2, g.hipY, g.footB[0], g.footB[1] - 1, 1.6, INK.boneShade);
  p.box(INK.boneShade, g.footB[0] - 1.5, g.footB[1] - 2, 5, 2);
  bony(p, g.shB[0], g.shB[1], g.handB[0], g.handB[1], -2, INK.boneShade);
  ribs(p, g.lean, g.shY, g.hipY, 7.2);
  skull(p, g.hx + 0.5, g.hy, g.r, '#ff6a3a', o.act === 'strike' || o.act === 'hurt' ? 1.6 : 0);
  bony(p, 2, g.hipY, g.footF[0], g.footF[1] - 1, 1.8, INK.bone);
  p.box(INK.bone, g.footF[0] - 1.5, g.footF[1] - 2, 5.5, 2);
  bony(p, g.shF[0], g.shF[1], g.handF[0], g.handF[1], -1.5, INK.bone);
  // A notched, hooked sword.
  const a = SWING[o.act];
  const [x, y] = g.handF;
  const at = (d: number, off = 0): [number, number] => [x + Math.cos(a) * d - Math.sin(a) * off, y + Math.sin(a) * d + Math.cos(a) * off];
  p.bar(INK.leatherShade, ...at(-3), ...at(2), 2.2);
  p.poly('#9aa08f', ...at(2, -1.6), ...at(10, -1.6), ...at(11, -0.2), ...at(12.5, -2), ...at(17, -4.6), ...at(16, 0), ...at(10, 2), ...at(2, 1.6));
  p.bar(INK.brassShade, ...at(2, -3.4), ...at(2, 3.4), 1.8);
};

const boneArcher: Paint = (p, o) => {
  const g = rig(o, { H: 35, W: 6.6, head: 1.05 });
  const { lean, shY, hipY, hx, hy, r } = g;
  // Quiver: a fan of flights over the back.
  for (const [dx, dy] of [[-12, -13], [-8.5, -15.5], [-14.5, -9]]) {
    p.bar(INK.leather, lean - 4, shY + 8, lean + dx, shY + dy, 1.4);
    p.poly('#d8463a', lean + dx - 2.4, shY + dy + 0.5, lean + dx - 0.6, shY + dy - 4, lean + dx + 2.2, shY + dy - 1);
  }
  p.poly(INK.leatherShade, lean - 8, shY, lean - 3, shY - 2, lean + 1, shY + 12, lean - 3, shY + 13);
  bony(p, -2, hipY, g.footB[0], g.footB[1] - 1, 1.5, INK.boneShade);
  ribs(p, lean, shY, hipY, 6.4);
  skull(p, hx + 0.5, hy, r, '#ffcf6a');
  // A torn red hood, to a point.
  p.poly('#a63a32', hx - r * 1.9, hy + r * 0.2, hx - r * 0.9, hy - r * 1.15, hx + r * 0.7, hy - r * 1.3, hx + r * 1.25, hy - r * 0.55, hx + r * 0.1, hy - r * 0.6, hx - r * 0.65, hy + r * 0.2, hx - r * 0.8, hy + r * 1.4);
  bony(p, 2, hipY, g.footF[0], g.footF[1] - 1, 1.5, INK.bone);
  // The great bow, and the string drawn back to the jaw before it looses.
  const bx = 11 + lean * 0.4;
  const by = shY + 3;
  const drawn = o.act === 'windup' ? 9 + o.wind * 4 : 0;
  const bow = o.act === 'windup' ? 1.6 : 0;
  p.line('#8a5526', 3, bx - 3 - bow, by - 17 + bow, bx + 3, by - 12, bx + 5 + bow, by - 4, bx + 3.4 + bow, by, bx + 5 + bow, by + 4, bx + 3, by + 12, bx - 3 - bow, by + 17 - bow);
  p.line('#e9e2cf', 1, bx - 3 - bow, by - 17 + bow, bx - 3 - drawn, by, bx - 3 - bow, by + 17 - bow);
  bony(p, g.shB[0], g.shB[1], bx + 3, by, 1, INK.boneShade);
  if (o.act !== 'strike') {
    const nock = bx - 3 - drawn;
    p.bar(INK.leather, nock, by, nock + 17, by, 1.4);
    p.poly(INK.iron, nock + 16, by - 2.6, nock + 22, by, nock + 16, by + 2.6);
    if (o.act === 'windup') p.flame(nock + 20, by + 2, 6 + o.wind * 3, 9 + o.wind * 4, -2);
  }
  bony(p, g.shF[0], g.shF[1], bx - 3 - drawn, by, o.act === 'windup' ? -5 : -1, INK.bone);
};

const zombie: Paint = (p, o) => {
  const skin = '#98b672';
  const dim = '#62794a';
  const sway = wave(o.t) * 1.2;
  const lurch = -3 * o.wind + 4 * o.hit - 3 * o.hurt;
  const bob = o.bob * 0.7;
  const drag = o.step * 3.4;
  const reach = o.act === 'windup' ? -19 * o.wind : o.act === 'strike' ? 7 * o.hit : 0;
  p.bar('#4e3d2e', -3, -12, -6 - drag * 0.5, -2, 5.4, 4);
  p.poly('#2e2318', -10 - drag * 0.5, -3, -4 - drag * 0.5, -3, -3 - drag * 0.5, 0, -10 - drag * 0.5, 0);
  // Far arm, straight out ahead.
  p.bar(dim, lurch - 1, -23 + bob, lurch + 12, -22 + bob + reach - sway, 4, 2.8);
  p.gem(dim, lurch + 13, -22 + bob + reach - sway, 2.4, 2.4, 6);
  p.bar('#6b5540', 3, -12, 6 + drag, -2, 5.6, 4.2);
  p.poly('#3a2c1e', 3 + drag, -3, 9 + drag, -3, 11 + drag, 0, 3 + drag, 0);
  // Humped back and a torn shirt.
  p.poly('#8a7a58', -9, -12, -10 + lurch * 0.5, -23 + bob, -4 + lurch, -28 + bob, 6 + lurch, -26 + bob, 7, -12);
  p.poly('#5e5038', -9, -12, -10 + lurch * 0.5, -23 + bob, -4 + lurch, -28 + bob, -2 + lurch * 0.5, -12);
  p.poly('#8a7a58', -8, -13, -5, -8, -3, -13);
  p.poly('#8a7a58', 1, -13, 4, -7, 6, -13);
  p.poly(skin, -4 + lurch * 0.6, -21 + bob, -1 + lurch * 0.6, -23 + bob, 0, -18 + bob, -3, -17 + bob);
  // Head hung low and forward.
  const hx = 8 + lurch * 1.3 - o.hurt * 4;
  const hy = -26 + bob + o.hurt * -2 + o.wind * -2;
  p.gem(skin, hx, hy, 6.4, 6.2);
  p.poly(dim, hx - 6, hy - 2, hx - 2, hy - 6, hx - 1.5, hy + 5, hx - 5, hy + 3);
  p.poly('#3b2f22', hx - 5, hy - 4, hx - 3, hy - 9, hx - 1, hy - 5.5, hx + 1, hy - 8.4, hx + 2, hy - 5.4);
  p.dot(INK.white, hx + 3.2, hy - 0.6, 1.5);
  p.poly(INK.soot, hx + 1.4, hy + 2.6, hx + 5.6, hy + 2, hx + 4.4, hy + 4.6 + (o.act === 'strike' ? 2 : 0), hx + 2, hy + 4.4);
  p.bar(skin, lurch + 2, -21 + bob, lurch + 16, -18 + bob + reach + sway, 4.6, 3);
  const cx = lurch + 17;
  const cy = -18 + bob + reach + sway;
  p.poly(skin, cx - 2, cy - 2.6, cx + 3, cy - 2, cx + 4.6, cy + 1.6, cx + 2, cy + 0.6, cx + 2.2, cy + 3.8, cx - 1.6, cy + 2.4);
};

const ghoul: Paint = (p, o) => {
  const skin = '#c2d3a4';
  const dim = '#839668';
  const rise = -10 * o.wind - 1 * o.hurt;
  const lunge = 5.5 * o.hit - 4 * o.hurt - 2 * o.wind;
  const gait = o.step * 3.5;
  const bob = o.bob * 0.6;
  // Haunch folded high.
  p.bar(dim, -8, -12 + bob, -15 - gait, -8, 6, 4);
  p.bar(dim, -15 - gait, -8, -9 - gait, -1, 3.6, 2.8);
  p.bar(dim, 4 + lunge, -14 + bob, 10 + lunge - gait, 0, 4, 2.4);
  // Arched back with a ridge of spines.
  for (const [x, y, h] of [[-9, -17, 6], [-3, -21, 7], [3, -20, 6]]) {
    p.poly(INK.bone, x - 2.4 + lunge * 0.5, y + bob + rise * 0.3 + 2, x - 3 + lunge * 0.5, y - h + bob + rise * 0.6, x + 2.2 + lunge * 0.5, y + bob + rise * 0.3 + 1);
  }
  p.poly(skin, -13, -11 + bob, -9 + lunge * 0.3, -18 + bob, -1 + lunge * 0.6, -21 + bob + rise * 0.6, 9 + lunge, -18 + bob + rise, 8 + lunge, -10 + bob + rise * 0.4, -3, -8 + bob);
  p.poly(dim, -13, -11 + bob, -3, -8 + bob, 8 + lunge, -10 + bob + rise * 0.4, 2, -13 + bob, -8, -13 + bob);
  p.bar(skin, -7, -10 + bob, -11 + gait, -5, 5.4, 3.8);
  p.bar(skin, -11 + gait, -5, -4 + gait, -1, 3.6, 3);
  p.poly(INK.bone, -5 + gait, -3, 1 + gait, 0, -5 + gait, 0);
  // Long head thrust low, jaw wide.
  const hx = 13 + lunge;
  const hy = -16 + bob + rise;
  const gape = o.act === 'strike' || o.act === 'windup' ? 3 : 1;
  p.poly(skin, hx - 6, hy - 4, hx - 1, hy - 7, hx + 5, hy - 4, hx + 8, hy, hx - 1, hy + 1, hx - 5, hy + 2);
  p.poly(dim, hx - 4, hy + 1, hx + 7, hy + 1.6 + gape, hx + 5, hy + 4 + gape, hx - 3, hy + 4);
  p.poly(INK.white, hx + 1, hy + 0.6, hx + 2.2, hy + 3, hx + 3.4, hy + 0.8);
  p.poly(INK.white, hx + 4.4, hy + 0.8, hx + 5.6, hy + 3, hx + 6.8, hy + 0.6);
  p.poly(dim, hx - 6, hy - 3, hx - 11, hy - 8, hx - 3, hy - 6);
  p.eye('#f4ffdc', hx + 2.6, hy - 2.8, 3, 2);
  // The front arm and its rakes.
  const fx = 14 + lunge + gait + (o.act === 'windup' ? -5 : 0) + (o.act === 'strike' ? 4 : 0);
  const fy = o.act === 'windup' ? -35 : o.act === 'strike' ? -9 : -2;
  p.bar(skin, 5 + lunge, -15 + bob + rise * 0.6, fx - 2, (fy - 15) / 2 + 3, 4.8, 3.4);
  p.bar(skin, fx - 2, (fy - 15) / 2 + 3, fx, fy, 3.4, 2.8);
  for (const [dx, dy] of [[6, -1], [6.4, 1.6], [4.6, 3.6]]) p.poly(INK.bone, fx, fy - 1.2, fx + dx, fy + dy, fx, fy + 1.4);
};

const drowned: Paint = (p, o) => {
  const skin = '#7fb39c';
  const dim = '#4a7566';
  const weed = '#2f6b3a';
  const bob = o.bob;
  const sway = wave(o.t) * 1.6;
  const tip = -3 * o.wind + 4 * o.hit - 3 * o.hurt;
  const lift = -20 * o.wind - 6 * o.hit - 10 * o.hurt;
  for (const [foot, c] of [[-6 - o.step * 3, dim], [6 + o.step * 3, skin]] as const) {
    p.bar(c, foot * 0.55, -10, foot, -2, 6, 5);
    p.gem(c, foot + 1, -2, 4.4, 2.4);
  }
  const high = o.act === 'windup';
  p.bar(dim, -7 + tip, -23 + bob, high ? -16 : -14 + tip + o.hit * 20, high ? -36 - o.wind * 8 : -3 + lift + sway, 5, 3.4);
  // A swollen belly and a drooping head.
  p.gem(skin, tip * 0.5, -16 + bob * 0.6, 11.5, 10.5);
  p.poly(dim, -11 + tip * 0.5, -18 + bob, -6, -26 + bob, -4, -8, -9, -10);
  p.poly(skin, -8 + tip, -24 + bob, -2 + tip, -28 + bob, 8 + tip, -25 + bob, 9, -20 + bob);
  const hx = 4 + tip * 1.4 + sway * 0.6;
  const hy = -29 + bob;
  p.gem(skin, hx, hy, 6.6, 6.4);
  p.poly(weed, hx - 7, hy - 1, hx - 4, hy - 8, hx + 3, hy - 8, hx + 7, hy - 3, hx + 1, hy - 4, hx - 3, hy - 2, hx - 5.5, hy + 12 + sway, hx - 9, hy + 20 + sway, hx - 8.6, hy + 9);
  p.poly(weed, hx + 3, hy - 6, hx + 7.4, hy - 2, hx + 7, hy + 7 - sway, hx + 5, hy + 1);
  p.poly(weed, -9 + tip, -23 + bob, -6 + tip, -22 + bob, -10 - sway, -6, -12 - sway, -12);
  p.eye('#eafff4', hx + 3.2, hy, 3, 2.2);
  p.gem('#10281f', hx + 3, hy + 3.8, 1.8, o.act === 'strike' || o.act === 'windup' ? 2.8 : 1.6, 6);
  const handX = high ? 17 : 13 + tip + o.hit * 8;
  const handY = high ? -38 - o.wind * 8 : -3 + lift - sway;
  p.bar(skin, 7 + tip, -22 + bob, handX, handY, 5.4, 3.8);
  p.gem(skin, handX + 0.4, handY, 3.4, 3.8, 6);
  const drip = (o.t + 0.3) % 1;
  p.poly('#c6f2e4', 15 + tip, -8 + lift + drip * 4, 16.4 + tip, -5 + lift + drip * 4, 15 + tip, -4 + lift + drip * 4, 13.6 + tip, -5 + lift + drip * 4);
};

const wight: Paint = (p, o) => {
  const husk = '#7a5242';
  const char = '#43291f';
  const bob = o.bob;
  const lean = -2 * o.wind + 3.6 * o.hit - 3 * o.hurt;
  const flare = 1 + o.wind * 0.45;
  p.bar(char, -4, -13, -6 - o.step * 3, -1, 6, 4.6);
  p.bar(husk, 4, -13, 6 + o.step * 3, -1, 6.4, 4.8);
  p.bar(char, -7 + lean, -25 + bob, -13 + lean, -13 + bob - o.wind * 12, 4.6, 3.4);
  // Crown of fire first, so the brow sits over its roots.
  const hx = lean * 1.2;
  const hy = -32 + bob;
  p.flame(hx - 5, hy - 2, 7, 12 * flare, -3 + wave(o.t) * 2);
  p.flame(hx + 5, hy - 2, 7, 11 * flare, 2 + wave(o.t, 0.4) * 2);
  p.flame(hx, hy - 3, 9, 17 * flare, wave(o.t, 0.7) * 3);
  p.poly(husk, -11 + lean, -28 + bob, -3 + lean, -31 + bob, 10 + lean, -28 + bob, 6, -12, -6, -12);
  p.poly(char, -11 + lean, -28 + bob, -3 + lean, -31 + bob, -2 + lean, -20, -3, -12, -6, -12);
  p.line(INK.ember, 1.8, -5 + lean, -27 + bob, -1 + lean, -23 + bob, -3 + lean * 0.5, -19, 1, -14);
  p.line(INK.flame, 1.4, 1 + lean, -24 + bob, 5 + lean * 0.6, -21, 3, -17);
  p.poly(husk, hx - 6, hy - 2, hx - 4, hy - 6, hx + 4, hy - 6, hx + 7, hy - 1, hx + 5, hy + 5, hx - 3, hy + 5);
  p.poly(INK.soot, hx - 1, hy - 3, hx + 6.6, hy - 2, hx + 5, hy + 2.4, hx, hy + 2);
  p.eye(INK.flame, hx + 1.8, hy - 0.4, 2.6, 1.8);
  p.eye(INK.flame, hx + 5.2, hy - 0.2, 2.2, 1.6);
  const ax = 14 + lean + o.hit * 6 + o.wind * 4;
  const ay = -15 + bob - o.wind * 29 + o.hit * 2;
  p.bar(husk, 8 + lean, -26 + bob, ax, ay, 5.4, 4);
  p.poly(char, ax - 3, ay - 2, ax + 4, ay - 3, ax + 2, ay, ax + 6, ay + 2, ax + 1, ay + 2, ax + 2, ay + 6, ax - 2, ay + 2);
  p.flame(ax + 1, ay - 2, 5, 7 * flare, 2);
};

const wraith: Paint = (p, o) => {
  const lit = '#c9d8f4';
  const dim = '#7c90bd';
  const bob = wave(o.t) * 2 - 1;
  const lean = -3 * o.wind + 6 * o.hit - 4 * o.hurt;
  const sway = wave(o.t, 0.25) * 2.4;
  const reach = o.act === 'windup' ? -13 * o.wind : o.act === 'strike' ? 4 * o.hit : 0;
  p.bar(dim, -4 + lean, -26 + bob, 10 + lean, -23 + bob + reach - 3, 3, 1.6);
  // No legs: the shroud runs out into a single curling tail.
  p.poly(lit, -3 + lean * 1.3, -44 + bob, 5 + lean, -39 + bob, 7 + lean, -31 + bob, 10 + lean, -24 + bob, 5 + lean * 0.5, -18 + bob, 6, -11 + bob, 1, -13 + bob, -2 - sway, -6 + bob, -9 - sway, -3, -16 - sway, -6, -11 - sway, -7, -8, -12 + bob, -9 + lean * 0.3, -21 + bob, -10 + lean, -30 + bob, -8 + lean, -38 + bob);
  p.poly(dim, -3 + lean * 1.3, -44 + bob, -8 + lean, -38 + bob, -10 + lean, -30 + bob, -9 + lean * 0.3, -21 + bob, -8, -12 + bob, -11 - sway, -7, -16 - sway, -6, -9 - sway, -3, -2 - sway, -6 + bob, -4, -18 + bob, -5 + lean, -31 + bob);
  const hx = 1 + lean * 1.1;
  const hy = -34 + bob;
  p.poly('#141a30', hx - 3, hy - 4, hx + 2, hy - 6, hx + 5, hy - 2, hx + 4.4, hy + 4, hx - 1, hy + 5.6, hx - 3.6, hy + 1);
  p.eye('#eaf6ff', hx - 0.4, hy - 0.6, 2.8, 2);
  p.eye('#eaf6ff', hx + 3.2, hy - 0.4, 2.4, 1.8);
  // Long arms and longer fingers.
  const ax = 15 + lean + o.hit * 4;
  const ay = -21 + bob + reach;
  p.bar(lit, 4 + lean, -28 + bob, 9 + lean, -22 + bob + reach * 0.5, 4.6, 3);
  p.bar(lit, 9 + lean, -22 + bob + reach * 0.5, ax, ay, 3, 1.8);
  for (const [dx, dy] of [[6, -2], [6.6, 1.4], [4.4, 4.4]]) p.bar(lit, ax, ay, ax + dx, ay + dy, 1.5, 0.6);
};

const shade: Paint = (p, o) => {
  const lit = '#7a62b4';
  const dim = '#3a2b62';
  const sway = wave(o.t) * 2.6;
  const rise = o.wind * 5 - o.hit * 3 - o.hurt * 5;
  const lean = -2 * o.wind + 7 * o.hit - 4 * o.hurt;
  // A spill of darkness it stands up out of.
  p.poly(dim, -18, -1, -10, -4, -3, -3, 5, -5, 14, -3, 18, 0, 9, 2.4, -4, 1.4, -12, 2.4);
  p.poly(dim, -10, -1, -7, -13, -11, -19 - rise, -15, -18 - rise, -10, -23 - rise, -5, -18, -5 + lean * 0.5, -24, -3, -3);
  p.poly(lit, -7, -1, -4, -14, -5 + lean * 0.6, -26 - rise * 0.6, sway * 0.4 + lean, -34 - rise, 7 + sway + lean, -41 - rise, 12 + sway + lean, -36 - rise, 8 + lean, -36 - rise, 5 + lean, -29 - rise * 0.5, 8 + lean * 0.6, -18, 6, -9, 9, -1);
  p.poly(dim, -7, -1, -4, -14, -5 + lean * 0.6, -26 - rise * 0.6, sway * 0.4 + lean, -34 - rise, lean, -22, -1, -10, 1, -1);
  const ex = 2 + lean;
  const ey = -27 - rise * 0.6;
  p.eye('#f0e4ff', ex - 1.4, ey, 3.6, 2.2);
  p.eye('#f0e4ff', ex + 3.6, ey + 0.4, 3, 2);
  // A hooked arm of shadow.
  const ax = 14 + lean + o.hit * 7;
  const ay = -21 + o.hit * 5 - o.wind * 16;
  p.poly(lit, 5 + lean * 0.6, -23, ax - 2, ay - 2, ax + 4, ay + 1, ax + 2, ay + 8, ax + 1, ay + 3, ax - 4, ay + 2, 6 + lean * 0.5, -18);
};

const mimic: Paint = (p, o) => {
  const wood = '#b4712f';
  const dark = '#774418';
  const hop = o.act === 'walk' ? [0, -6, -1, -5][o.f] : o.act === 'idle' ? o.bob * 1.6 : 0;
  const lunge = 6 * o.hit - 3 * o.hurt - 2 * o.wind;
  const gape = o.act === 'windup' ? 9 + o.wind * 5 : o.act === 'strike' ? (o.f === 0 ? 15 : 3) : 8 + wave(o.t) * 2;
  // Stubby claws under it.
  for (const x of [-10, 9]) {
    p.bar(INK.leatherShade, x, -7 + hop, x + 1 + o.step * 2, -1, 5, 3.6);
    p.poly(INK.bone, x - 2 + o.step * 2, -2, x + 6 + o.step * 2, 0, x - 2 + o.step * 2, 0);
  }
  const top = -18 + hop;
  p.poly('#2a0c08', -13 + lunge, top - gape + 3, 15 + lunge, top - gape + 1, 15 + lunge, top + 3, -13 + lunge, top + 3);
  // Lower jaw: the box.
  p.poly(wood, -14 + lunge, top, 16 + lunge, top, 14 + lunge, -5 + hop, -12 + lunge, -5 + hop);
  p.poly(dark, -14 + lunge, top, -7 + lunge, top, -6 + lunge, -5 + hop, -12 + lunge, -5 + hop);
  p.box(INK.ironShade, -13 + lunge, top + 6, 28, 2.6);
  for (let i = 0; i < 5; i++) p.poly(INK.white, -11 + i * 5.6 + lunge, top, -8.6 + i * 5.6 + lunge, top - 5, -6.4 + i * 5.6 + lunge, top);
  // Upper jaw: the lid, hinged open.
  const lid = top - gape;
  p.poly(wood, -15 + lunge, lid + 4, -12 + lunge, lid - 4, -4 + lunge, lid - 8, 10 + lunge, lid - 7, 17 + lunge, lid - 2, 17 + lunge, lid + 2, -13 + lunge, lid + 5);
  p.poly(dark, -15 + lunge, lid + 4, -12 + lunge, lid - 4, -4 + lunge, lid - 8, -5 + lunge, lid + 4);
  p.box(INK.brass, 4 + lunge, lid - 3, 6, 5.6);
  for (let i = 0; i < 5; i++) p.poly(INK.white, -10 + i * 5.6 + lunge, lid + 3.6, -7.8 + i * 5.6 + lunge, lid + 8.6, -5.4 + i * 5.6 + lunge, lid + 3.2);
  p.eye(INK.flame, -2 + lunge, top - gape * 0.45, 4.4, 2.6);
  p.eye(INK.flame, 7 + lunge, top - gape * 0.45, 4.4, 2.6);
  // The tongue, lolling out ahead.
  p.poly('#e0566a', 6 + lunge, top - 1, 17 + lunge, top - 2.6, 23 + lunge + o.hit * 5, top + 3 + wave(o.t), 20 + lunge, top + 9, 16 + lunge, top + 3, 8 + lunge, top + 2);
};

const barrowHound: Paint = (p, o) => {
  const lit = '#d8cfb4';
  const dim = '#948a70';
  const lunge = 5 * o.hit - 3 * o.hurt - 2 * o.wind;
  const low = 3 * o.wind;
  const g = o.step * 4;
  const y = -13 + o.bob * 0.6 + low;
  bony(p, -9, y, -12 - g, -1, -2.4, dim);
  bony(p, 7 + lunge, y, 8 + lunge + g, -1, 1.8, dim);
  // Tail of knuckles, held high in a hook.
  for (const [tx, ty, s] of [[-13, -3, 2.2], [-17, -7, 2], [-19, -12, 1.8], [-18, -17, 1.6], [-14, -19, 1.4]]) {
    p.gem(lit, tx, y + ty + wave(o.t) * (-ty / 14), s, s, 6);
  }
  p.bar(lit, -12, y - 2, 10 + lunge, y - 3, 3);
  for (let i = 0; i < 4; i++) {
    const x = -7 + i * 4.6 + lunge * (i / 4);
    p.line(i % 2 ? dim : lit, 2, x, y - 3, x - 1.6, y + 2, x + 1, y + 6);
  }
  p.poly(lit, -13, y - 4, -7, y - 3, -8, y + 1, -12, y + 2);
  bony(p, -10, y, -7 + g, -1, -2.6, lit);
  if (o.act === 'windup') bony(p, 9 + lunge, y, 19 + lunge, y - 1 - o.wind * 4, 2, lit);
  else bony(p, 9 + lunge, y, 12 + lunge - g, -1, 2, lit);
  // A long bare skull.
  const hx = 12 + lunge;
  const hy = y - 8 - o.wind * 10 + o.hurt * -3 + o.hit * 3;
  const gape = o.act === 'strike' ? 4 : o.act === 'windup' ? 6 : 0.8;
  p.bar(lit, 8 + lunge, y - 3, hx, hy + 2, 3.6);
  p.poly(lit, hx - 4, hy - 3, hx, hy - 6, hx + 4, hy - 4, hx + 12, hy - 0.4, hx + 11, hy + 1.6, hx + 2, hy + 1.6, hx - 3, hy + 3);
  p.poly(dim, hx - 1, hy + 3, hx + 10, hy + 2.6 + gape, hx + 9, hy + 4.4 + gape, hx, hy + 5);
  p.poly(dim, hx - 3, hy - 3, hx - 7, hy - 10, hx, hy - 5.6);
  p.gem(INK.soot, hx + 0.8, hy - 1.6, 2.4, 2.2, 6);
  p.dot('#9fe4ff', hx + 1.4, hy - 1.6, 1.2);
  for (const x of [4.4, 7.4]) p.poly(INK.white, hx + x, hy + 1.4, hx + x + 1, hy + 3.4, hx + x + 2, hy + 1.4);
};

const wretch: Paint = (p, o) => {
  const lit = '#b6a076';
  const dim = '#77653f';
  const haul = o.act === 'walk' ? o.step * 4 : wave(o.t) * 1.4;
  const rear = -8 * o.wind + 2 * o.hit;
  const lunge = 5 * o.hit - 3 * o.hurt;
  // The chain it drags.
  for (let i = 0; i < 4; i++) p.ring(INK.ironShade, -14 - i * 4.4, -2 - (i % 2) * 1.4, 2.2, 1.5);
  p.bar(dim, -3 + lunge, -9, 9 + haul * -1 + lunge, -1, 4, 2.6);
  p.poly(lit, -13, 0, -12, -7, -6, -12, 2 + lunge * 0.6, -11 + rear * 0.6, 8 + lunge, -8 + rear, 6, -2, -4, 0);
  p.poly(dim, -13, 0, -12, -7, -6, -12, -5, -5, -4, 0);
  p.box(INK.ironShade, -11, -9.4, 3, 9);
  const hx = 9 + lunge;
  const hy = -11 + rear + o.bob * 0.6;
  p.gem(lit, hx, hy, 6, 5.6);
  p.poly(dim, hx - 6, hy - 1, hx - 2, hy - 5.4, hx - 2.4, hy + 4.4);
  p.dot('#ffe9a0', hx + 2.6, hy - 1, 1.6);
  p.poly(INK.soot, hx + 0.6, hy + 2, hx + 5.6, hy + 1.6, hx + 4, hy + 4);
  const ax = 16 + haul + lunge + (o.act === 'windup' ? -4 : 0);
  const ay = o.act === 'windup' ? -20 : -1.6;
  p.bar(lit, 3 + lunge, -10 + rear * 0.6, mix(9, ax, 0.5) + 1, mix(-10, ay, 0.4) - 3, 4.6, 3.2);
  p.bar(lit, mix(9, ax, 0.5) + 1, mix(-10, ay, 0.4) - 3, ax, ay, 3.2, 2.6);
  p.poly(lit, ax - 1, ay - 2, ax + 5, ay + 0.4, ax - 1, ay + 1.8);
};

const figure = (id: string, w: number, h: number, death: Figure['death'], paint: Paint, extra: Partial<Figure> = {}): Figure => ({
  id: `mob:${id}`,
  w,
  h,
  death,
  paint,
  ...extra,
});

export const DEAD: Readonly<Record<string, Figure>> = {
  skeleton: figure('skeleton', 28, 48, 'topple', skeleton),
  'bone-archer': figure('bone-archer', 30, 48, 'topple', boneArcher),
  zombie: figure('zombie', 30, 44, 'topple', zombie),
  ghoul: figure('ghoul', 28, 34, 'melt', ghoul),
  'drowned-one': figure('drowned-one', 30, 48, 'melt', drowned, { d: 8 }),
  'ember-wight': figure('ember-wight', 28, 60, 'topple', wight),
  wraith: figure('wraith', 30, 52, 'melt', wraith, { hover: true }),
  shade: figure('shade', 30, 52, 'melt', shade),
  mimic: figure('mimic', 32, 48, 'melt', mimic),
  'barrow-hound': figure('barrow-hound', 30, 44, 'melt', barrowHound),
  'pit-wretch': figure('pit-wretch', 30, 30, 'melt', wretch),
};
