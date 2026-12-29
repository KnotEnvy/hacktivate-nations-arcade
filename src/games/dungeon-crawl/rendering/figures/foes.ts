// Foes that carry something, and the made or unmade things of the planes.

import { rig } from './heroes';
import { Figure, INK, mix, Pen, Pose, wave } from './pen';

type Paint = Figure['paint'];

const surge = (o: Pose, back: number, forward: number, recoil = forward * 0.6): number =>
  -back * o.wind + forward * o.hit - recoil * o.hurt;

/** A weapon's own axes, from the hand: along it, and across. */
const along = (x: number, y: number, a: number) => (d: number, off = 0): [number, number] => [
  x + Math.cos(a) * d - Math.sin(a) * off,
  y + Math.sin(a) * d + Math.cos(a) * off,
];

const boots = (p: Pen, g: ReturnType<typeof rig>, color: string, w: number): void => {
  for (const [hip, foot] of [[-w * 0.45, g.footB], [w * 0.45, g.footF]] as const) {
    p.bar(color, hip, g.hipY, foot[0], foot[1] - 1, w, w * 0.8);
    p.poly(color, foot[0] - w * 0.55, foot[1] - 3, foot[0] + w * 0.4, foot[1] - 3, foot[0] + w * 0.95, foot[1], foot[0] - w * 0.55, foot[1]);
  }
};

const sorcerer: Paint = (p, o) => {
  const robe = '#4173de';
  const dim = '#27418c';
  const g = rig(o, { H: 38, W: 8, head: 0.96 });
  const { lean, shY, hx, hy, r } = g;
  // A collar fanned higher than the head: five points.
  p.poly(dim, lean - 6, shY + 6, lean - 17, shY - 8, lean - 10, shY - 7, lean - 12, shY - 19, lean - 4, shY - 12, hx - 1, shY - 24, lean + 4, shY - 11, lean + 12, shY - 17, lean + 10, shY - 5, lean + 6, shY + 6);
  p.poly(robe, lean - 6, shY, lean + 6, shY, 8 + o.step, -10, 12 + o.step * 1.6, 0, 3, -3, -2, 1, -11 - o.step * 1.6, 0, -7 - o.step, -10);
  p.poly(dim, lean - 6, shY, lean - 1, shY + 3, -4, -2, -11 - o.step * 1.6, 0, -7 - o.step, -10);
  p.line(INK.brass, 2, lean + 1, shY + 3, 2, -12, 3, -3);
  p.gem(INK.skin, hx, hy, r);
  p.poly(INK.soot, hx - r * 0.2, hy + r * 0.5, hx + r, hy + r * 0.3, hx + r * 0.7, hy + r * 1.9, hx + r * 0.2, hy + r * 1.1);
  p.eye('#c9e2ff', hx + r * 0.45, hy - r * 0.1, 3.2, 2);
  // The orb rides free, and swells before it flies.
  const ox = 17 + lean + o.hit * 5 - o.wind * 8;
  const oy = shY + 4 - o.wind * 15 + o.hit * 4 + wave(o.t) * 2;
  p.bar(robe, lean + 4, shY + 3, ox - 5, oy + 5, 5.6, 3.6);
  p.gem(INK.skin, ox - 4, oy + 5, 2.6, 2.6, 6);
  const size = 4.2 + o.wind * 3 - o.hurt * 1.6;
  p.gem('#6fb6ff', ox, oy, size, size);
  p.gem('#eaf6ff', ox + 1, oy - 1, size * 0.45, size * 0.45, 6);
  if (o.wind > 0.9) for (const [dx, dy] of [[-9, -4], [2, -10], [9, 2]]) p.bar('#c9e2ff', ox + dx * 0.7, oy + dy * 0.7, ox + dx, oy + dy, 1.4);
};

const knight: Paint = (p, o) => {
  const plate = '#98a2b8';
  const dim = '#5a6278';
  const plume = '#d23a30';
  const g = rig(o, { H: 39, W: 10.5, head: 1 });
  const { lean, shY, hipY, hx, hy, r } = g;
  boots(p, g, dim, 6.4);
  // A greatsword, shouldered at rest, lifted two-handed to strike.
  const a = o.act === 'windup' ? -2.2 : o.act === 'strike' ? 0.35 : o.act === 'hurt' ? -0.8 : -2.0;
  const rest = o.act === 'idle' || o.act === 'walk';
  const [x, y] = rest ? [lean - 13, hipY - 3 + o.bob] : g.handF;
  const at = along(x, y, rest ? -1.72 : a);
  p.bar(INK.leatherShade, ...at(-7), ...at(2), 3);
  p.bar(INK.brass, ...at(2, -5.6), ...at(2, 5.6), 2.6);
  p.poly(INK.iron, ...at(3, -2.8), ...at(21, -2.4), ...at(26, 0), ...at(21, 2.4), ...at(3, 2.8));
  p.poly(INK.ironShade, ...at(3, 0.2), ...at(25, 0), ...at(21, 2.4), ...at(3, 2.8));
  p.poly(plate, -12 + lean, shY - 1, lean, shY - 4, 12 + lean, shY - 1, 9 + lean * 0.4, hipY + 3, -9 + lean * 0.4, hipY + 3);
  p.poly(dim, -12 + lean, shY - 1, lean - 4, shY - 3, -3, hipY + 3, -9 + lean * 0.4, hipY + 3);
  p.poly(plume, -3 + lean, shY + 1, 4 + lean, shY + 1, 4, hipY + 8, 0, hipY + 4, -3, hipY + 8);
  // Flat-topped great helm, a slit, and the plume streaming back.
  p.poly(plume, hx - 2, hy - r - 1, hx - 7, hy - r - 9, hx - 15, hy - r - 6 + wave(o.t) * 1.6, hx - 20, hy - r + 2, hx - 12, hy - r - 2, hx - 7, hy - r);
  p.poly(plate, hx - r - 0.5, hy - r - 1.5, hx + r + 1, hy - r - 1.5, hx + r + 1.5, hy + r - 1, hx + r - 2, hy + r + 3, hx - r, hy + r + 1);
  p.poly(dim, hx - r - 0.5, hy - r - 1.5, hx - r * 0.25, hy - r - 1.5, hx - r * 0.25, hy + r + 2, hx - r, hy + r + 1);
  p.box(INK.soot, hx - 1, hy - 2.6, r + 2.4, 3);
  p.eye('#ff6a4a', hx + r * 0.55, hy - 1.1, 3.6, 2);
  p.box(INK.soot, hx + r * 0.45, hy + 0.6, 1.8, 5);
  // Pauldron and the sword arm.
  p.bar(dim, g.shF[0], g.shF[1], x, y, 6, 4.6);
  p.gem(INK.iron, x, y, 3.4, 3.2, 6);
  p.gem(plate, lean + 9, shY + 1.4, 6.4, 5.4);
  p.gem(plate, lean - 9, shY + 1.4, 5.4, 4.8);
};

const bomber: Paint = (p, o) => {
  const skin = '#8ab545';
  const dim = '#566f28';
  const g = rig(o, { H: 28, W: 7, head: 1.25 });
  const { lean, shY, hipY, hx, hy, r } = g;
  boots(p, g, dim, 4.4);
  p.poly(INK.leather, lean - 6, shY, lean + 6, shY, 7, hipY + 3, 3, hipY, 0, hipY + 5, -4, hipY, -8, hipY + 3);
  p.line(INK.leatherShade, 2.4, lean - 5, shY + 1, 4, hipY);
  // Ears wider than its shoulders.
  const flap = wave(o.t) * 1.6 + o.hurt * 4;
  p.poly(dim, hx - r * 0.6, hy - 2, hx - r * 2.7, hy - 7 + flap, hx - r * 1.5, hy + 1, hx - r * 0.6, hy + 3);
  p.gem(skin, hx, hy, r * 1.05, r * 0.95);
  p.poly(skin, hx + r * 0.5, hy - 3, hx + r * 2.5, hy - 8 + flap, hx + r * 1.4, hy + 0.6, hx + r * 0.7, hy + 2);
  p.poly(dim, hx + r * 0.9, hy - 1, hx + r * 1.75, hy + 2.6, hx + r * 0.8, hy + 2.8);
  p.eye(INK.flame, hx + 1, hy - 1.4, 3.4, 2.6);
  p.eye(INK.flame, hx + 6, hy - 1, 2.8, 2.2);
  p.poly(INK.soot, hx - 1, hy + 3, hx + 8, hy + 2.6, hx + 4.4, hy + 6.4);
  p.poly(INK.white, hx + 1, hy + 3, hx + 2.4, hy + 5, hx + 3.6, hy + 3);
  // The bomb: hugged, hoisted overhead, then gone.
  if (o.act !== 'strike') {
    const up = o.act === 'windup';
    const bx = up ? hx - 2 - o.wind * 2 : 11 + lean;
    const by = up ? hy - r - 9 - o.wind * 3 : shY + 6 + o.bob;
    p.bar(skin, g.shB[0], g.shB[1], bx - 5, by + 3, 4, 3);
    p.gem('#2e2f3c', bx, by, 7.4, 7.4);
    p.gem('#6b6f86', bx - 2.4, by - 2.4, 2.2, 2.2, 6);
    p.box(INK.brass, bx - 1.8, by - 9.6, 3.6, 3);
    const spark = 2.4 + o.wind * 2.6 + (o.f % 2) * 1.2;
    p.line(INK.boneShade, 1.4, bx, by - 9, bx + 3, by - 12);
    p.poly(INK.flame, bx + 3, by - 12 - spark, bx + 4.2, by - 13, bx + 3 + spark, by - 12, bx + 4.2, by - 11, bx + 3, by - 12 + spark, bx + 1.8, by - 11, bx + 3 - spark, by - 12, bx + 1.8, by - 13);
    p.bar(skin, g.shF[0], g.shF[1], bx + 2, by + 5, 4.4, 3.2);
  } else {
    p.bar(skin, g.shB[0], g.shB[1], -12, shY + 4, 4, 3);
    p.bar(skin, g.shF[0], g.shF[1], 16 + o.hit * 3, shY + 2, 4.4, 3.2);
  }
};

const lizard: Paint = (p, o) => {
  const hide = '#56a064';
  const dim = '#2f643c';
  const g = rig(o, { H: 36, W: 8, head: 1 });
  const { lean, shY, hipY, hx, hy } = g;
  const sway = wave(o.t) * 2;
  // A heavy tail dragging behind.
  p.poly(dim, -4, hipY - 6, -13, hipY, -22, -3 + sway * 0.4, -30, -8 + sway, -23, 1, -12, hipY + 7, -3, hipY + 3);
  boots(p, g, dim, 5.4);
  p.poly(hide, lean - 7, shY, lean + 7, shY - 1, 6, hipY + 4, -6, hipY + 4);
  p.poly('#d7c98a', lean + 2, shY + 2, lean + 7, shY + 1, 6, hipY + 2, 1, hipY + 2);
  p.poly(INK.leather, -7, hipY, 7, hipY, 5, hipY + 7, 0, hipY + 4, -5, hipY + 7);
  // Crest of spines and a long snout.
  for (let i = 0; i < 3; i++) p.poly('#e0ab45', hx - 4 - i * 3.6, hy - 4 + i * 3.4, hx - 10 - i * 3.6, hy - 8 + i * 4.4, hx - 4 - i * 3.6, hy + 1 + i * 3.4);
  p.bar(hide, lean, shY + 2, hx, hy + 2, 8, 6);
  const gape = o.act === 'strike' ? 4 : o.act === 'windup' ? 2.6 : 0.6;
  p.poly(hide, hx - 5, hy - 3, hx, hy - 6, hx + 7, hy - 3, hx + 14, hy - 1.4, hx + 14, hy + 1.4, hx, hy + 2, hx - 5, hy + 4);
  p.poly(dim, hx - 1, hy + 2, hx + 13, hy + 2 + gape, hx + 10, hy + 4 + gape, hx - 2, hy + 5);
  p.eye(INK.flame, hx + 2, hy - 2.6, 3.4, 2.2);
  // A fire-hardened spear.
  const a = o.act === 'windup' ? -0.12 : o.act === 'strike' ? 0.08 : -1.28;
  const x = g.handF[0] + (o.act === 'windup' ? -6 : 0);
  const y = g.handF[1];
  const at = along(x, y, a);
  p.bar('#8a5a2a', ...at(-16), ...at(18), 2.4);
  p.poly(INK.iron, ...at(17, -3), ...at(27, 0), ...at(17, 3));
  p.poly('#d8463a', ...at(15, -1), ...at(11, -5.6), ...at(12.6, -1));
  p.bar(hide, g.shF[0], g.shF[1], x, y, 4.6, 3.4);
  p.gem(hide, x, y, 2.8, 2.8, 6);
};

const thrall: Paint = (p, o) => {
  const slag = '#6b5248';
  const dim = '#3d2d29';
  const seam = o.act === 'windup' ? INK.flame : INK.ember;
  const x = surge(o, 3, 6);
  const rise = o.wind * 7;
  const g = o.step * 3;
  p.bar(dim, x - 7, -12, x - 9 - g, -2, 8, 7);
  p.bar(dim, x + 6, -12, x + 8 + g, -2, 8, 7);
  const fist = (fx: number, fy: number, c: string): void => {
    p.poly(c, fx - 6, fy - 5, fx + 4, fy - 6, fx + 7, fy, fx + 4, fy + 5, fx - 5, fy + 4);
    p.line(seam, 1.6, fx - 2, fy - 4, fx, fy, fx - 1, fy + 3);
  };
  // All shoulder: knuckles to the floor, head sunk between.
  p.bar(dim, x - 9, -26 - rise * 0.5, x - 17, -13 - rise, 9, 7);
  fist(x - 18 - o.wind * 2, -6 - rise * 5.4 + o.hurt * -2, dim);
  p.poly(slag, x - 17, -26, x - 11, -34 - rise * 0.5, x, -36 - rise * 0.5, x + 12, -32 - rise * 0.5, x + 17, -23, x + 8, -10, x - 7, -10);
  p.poly(dim, x - 17, -26, x - 11, -34 - rise * 0.5, x - 6, -24, x - 3, -10, x - 7, -10);
  p.line(seam, 2, x - 4, -34 - rise * 0.5, x - 1, -27, x - 6, -21, x - 3, -13);
  p.line(seam, 1.6, x - 1, -27, x + 7, -24, x + 9, -18);
  p.poly(slag, x + 4, -33 - rise * 0.5, x + 12, -34 - rise * 0.5, x + 15, -27, x + 10, -23, x + 3, -26);
  p.box(INK.soot, x + 6, -30 - rise * 0.5, 9, 3.4);
  p.eye(INK.flame, x + 9, -28.4 - rise * 0.5, 3.4, 2.2);
  p.eye(INK.flame, x + 13.4, -28.2 - rise * 0.5, 2.6, 2);
  const fx = x + 18 + o.hit * 5 + o.wind * 2;
  const fy = -6 - rise * 5.8 + o.hit * 1;
  p.bar(slag, x + 11, -27 - rise * 0.5, (x + 11 + fx) / 2 + 4, (fy - 24) / 2, 10, 7.6);
  p.bar(slag, (x + 11 + fx) / 2 + 4, (fy - 24) / 2, fx, fy, 7.6, 8);
  fist(fx, fy, slag);
};

const raker: Paint = (p, o) => {
  const hide = '#5a6cb8';
  const dim = '#343f74';
  const horn = '#dfe4ff';
  const x = surge(o, 3, 6);
  const g = o.step * 4;
  const rear = o.wind * 6;
  p.bar(dim, x - 4, -16, x - 10 - g, -9, 6.4, 4);
  p.bar(dim, x - 10 - g, -9, x - 6 - g, -1, 4, 3);
  const claws = (cx: number, cy: number, a: number): void => {
    for (const off of [-0.55, 0, 0.55]) p.poly(horn, cx - 1.4, cy - 1.2, cx + Math.cos(a + off) * 11, cy + Math.sin(a + off) * 11, cx + 1, cy + 1.6);
  };
  p.bar(dim, x - 4, -27, x - 14 + o.hit * 12, -16 - rear * 3.4, 5, 3.4);
  claws(x - 14 + o.hit * 12, -16 - rear * 3.4, o.act === 'windup' ? -1.9 : 1.5);
  p.poly(hide, x - 10, -18, x - 9, -28, x - 2, -33 - rear * 0.4, x + 9, -30 - rear * 0.4, x + 7, -20, x + 1, -13, x - 6, -13);
  p.poly(dim, x - 10, -18, x - 9, -28, x - 2, -33 - rear * 0.4, x - 3, -22, x - 6, -13);
  for (let i = 0; i < 3; i++) p.poly(horn, x - 9 - i * 0.4, -29 + i * 5, x - 16, -32 + i * 6, x - 9, -25 + i * 5);
  p.bar(hide, x + 2, -16, x + 9 + g, -10, 6.4, 4);
  p.bar(hide, x + 9 + g, -10, x + 5 + g, -1, 4, 3);
  p.poly(horn, x + 3 + g, -3, x + 12 + g, 0, x + 3 + g, 0);
  // Two long horns sweeping forward over a narrow face.
  const hx = x + 10;
  const hy = -30 - rear * 0.6 + o.hit * 4;
  p.poly(horn, hx - 2, hy - 3, hx + 1, hy - 14, hx + 13, hy - 16, hx + 5, hy - 11, hx + 4, hy - 4);
  p.poly(hide, hx - 5, hy - 2, hx, hy - 6, hx + 6, hy - 2, hx + 8, hy + 4, hx + 1, hy + 6, hx - 4, hy + 4);
  p.poly(horn, hx - 4, hy - 3, hx - 9, hy - 13, hx + 1, hy - 18, hx - 3.6, hy - 11, hx - 0.6, hy - 5);
  p.eye('#c8f0ff', hx + 2.6, hy - 0.6, 4, 2.4);
  const fx = x + 16 + o.hit * 8 - o.wind * 1;
  const fy = -18 - rear * 4.2 + o.hit * 6;
  p.bar(hide, x + 6, -27, fx, fy, 5.6, 3.6);
  claws(fx, fy, o.act === 'windup' ? -1.3 : o.act === 'strike' ? 0.7 : 1.1);
};

const sentinel: Paint = (p, o) => {
  const iron = '#8a3a30';
  const dim = '#4e1f1c';
  const barb = '#e8c8a0';
  const x = surge(o, 3, 5);
  const g = o.step * 2.4;
  p.bar(dim, x - 4, -14, x - 6 - g, -1, 6, 5);
  p.bar(iron, x + 4, -14, x + 6 + g, -1, 6, 5);
  // A tall column ringed with thorns that bristle before it moves.
  p.poly(iron, x - 8, -14, x - 7, -36, x, -40, x + 8, -36, x + 9, -14, x + 1, -10);
  p.poly(dim, x - 8, -14, x - 7, -36, x - 2, -37, x - 1, -11);
  const long = 9 + o.wind * 6 + o.hit * 3 - o.hurt * 3;
  const thorn = (ty: number, side: 1 | -1, tilt: number): void => {
    const bx = x + side * 7.4;
    p.poly(barb, bx, ty - 2.6, bx + side * long, ty - tilt, bx, ty + 2.6);
  };
  thorn(-33, -1, 7);
  thorn(-33, 1, 7);
  thorn(-25, -1, 0);
  thorn(-25, 1, 0);
  thorn(-18, -1, -5);
  thorn(-18, 1, -5);
  for (const [dx, h] of [[-5, long], [0, long + 3], [5, long]]) p.poly(barb, x + dx - 2.6, -36, x + dx * 1.5, -37 - h, x + dx + 2.6, -36);
  p.box(INK.soot, x - 1, -32, 10, 4);
  p.eye('#ff9a6a', x + 2.6, -30, 3.6, 2.4);
  p.eye('#ff9a6a', x + 7, -30, 2.8, 2);
  p.line(INK.ironShade, 2.4, x - 7, -22, x + 9, -19);
  // A hooked arm.
  const fx = x + 16 + o.hit * 9 + o.wind * 2;
  const fy = -16 - o.wind * 35 + o.hit * 2;
  p.bar(dim, x + 5, -25, fx, fy, 4.6, 3.4);
  p.poly(barb, fx - 2, fy - 2, fx + 7, fy - 4, fx + 9, fy + 3, fx + 5, fy + 8, fx + 5.6, fy + 2, fx + 1, fy + 2);
};

const lancer: Paint = (p, o) => {
  const armor = '#93abd2';
  const dim = '#546794';
  const g = rig(o, { H: 36, W: 7, head: 0.92 });
  const { lean, shY, hipY, hx, hy, r } = g;
  const gust = wave(o.t) * 2.4;
  p.poly('#3a4272', lean - 4, shY, lean - 15, shY + 5 + gust, -24, hipY + 2 - gust, -16, hipY + 4, -18, hipY + 12, -5, hipY + 1);
  boots(p, g, dim, 4.4);
  p.poly(armor, lean - 6, shY, lean + 7, shY - 1, 4, hipY + 4, -4, hipY + 4);
  p.poly(dim, lean - 6, shY, lean - 1, shY + 1, -1, hipY + 4, -4, hipY + 4);
  // A winged helm.
  p.poly('#e8f2ff', hx - 3, hy - 2, hx - 15, hy - 12, hx - 8, hy - 10, hx - 10, hy - 17, hx - 2, hy - 7);
  p.gem(armor, hx, hy, r, r * 1.05);
  p.poly(armor, hx - 2, hy - r + 1, hx + r * 0.4, hy - r - 6, hx + r * 0.8, hy - r * 0.6);
  p.box(INK.soot, hx - 0.6, hy - 2, r + 1.4, 3.2);
  p.eye('#bfe0ff', hx + r * 0.55, hy - 0.4, 3.8, 2.2);
  // A lance longer than it is tall, couched level.
  const a = o.act === 'windup' ? -0.05 : o.act === 'strike' ? 0.06 : o.act === 'hurt' ? -0.9 : -0.3;
  const x = o.act === 'windup' ? -4 - o.wind * 5 : o.act === 'strike' ? 10 + o.hit * 6 : 6 + lean;
  const y = hipY - 4 + o.bob;
  const at = along(x, y, a);
  p.bar('#cdd9f0', ...at(-14), ...at(28), 3.4, 2);
  p.poly('#e8f2ff', ...at(26, -3.4), ...at(38, 0), ...at(26, 3.4), ...at(29, 0));
  p.poly('#8fb8ff', ...at(2, -5.4), ...at(8, 0), ...at(2, 5.4));
  p.bar(armor, g.shF[0], g.shF[1], x, y, 4.4, 3.4);
  p.gem('#e8f2ff', lean + 6, shY + 1.6, 4.4, 4);
};

const husk: Paint = (p, o) => {
  const shell = '#525c72';
  const dim = '#2b3244';
  const star = '#cfe3ff';
  const x = surge(o, 3, 6);
  const g = o.step * 2.6;
  const rise = o.wind * 5;
  p.bar(dim, x - 6, -15, x - 9 - g, -1, 8, 7);
  p.bar(shell, x + 6, -15, x + 9 + g, -1, 8, 7);
  p.bar(dim, x - 11, -38, x - 17, -18 - rise * 2, 6.4, 4.4);
  // A great empty shell: the floor shows through its middle.
  const cy = -30;
  p.ring(shell, x, cy, 11.5, 8);
  p.ring(dim, x, cy, 11.5, 8, Math.PI * 0.55, Math.PI * 1.45);
  p.ring(star, x, cy, 7.4, 1.4);
  for (const [dx, dy, s, ph] of [[-2, -2, 2.2, 0], [3.4, 2, 1.6, 0.35], [-0.6, 4.2, 1.1, 0.7]]) {
    const k = s * (0.7 + 0.5 * wave(o.t, ph) + o.wind);
    p.poly(star, x + dx, cy + dy - k * 1.8, x + dx + k * 0.5, cy + dy, x + dx, cy + dy + k * 1.8, x + dx - k * 0.5, cy + dy);
  }
  p.poly(shell, x - 6, -42, x - 2, -49 - rise * 0.6, x + 7, -48 - rise * 0.6, x + 10, -41, x + 5, -39, x - 2, -40);
  p.poly(dim, x - 6, -42, x - 2, -49 - rise * 0.6, x, -44, x - 2, -40);
  p.eye(star, x + 3.4, -44 - rise * 0.6, 3.8, 2.4);
  p.eye(star, x + 8, -43.6 - rise * 0.6, 2.8, 2);
  p.line(star, 1.2, x + 8, -36, x + 12, -32, x + 10, -28);
  const fx = x + 19 + o.hit * 6 + o.wind * 1;
  const fy = -18 - rise * 7.4 + o.hit * 6;
  p.bar(shell, x + 10, -37, fx, fy, 7, 5);
  p.gem(shell, fx, fy + 2, 5, 5);
};

const warden: Paint = (p, o) => {
  const brass = '#c8982e';
  const dim = '#7c5a16';
  const x = surge(o, 3, 5);
  const g = o.step * 3;
  const turn = o.t * Math.PI * 0.5 + o.wind * 0.6;
  const cog = (cx: number, cy: number, r: number, c: string): void => {
    for (let i = 0; i < 8; i++) {
      const a = turn + (i * Math.PI) / 4;
      p.bar(c, cx, cy, cx + Math.cos(a) * r * 1.42, cy + Math.sin(a) * r * 1.42, 3.2);
    }
    p.gem(c, cx, cy, r, r);
    p.gem(INK.soot, cx, cy, r * 0.34, r * 0.34, 6);
  };
  p.box(dim, x - 9 - g, -12, 8, 12);
  p.box(brass, x + 2 + g, -12, 8, 12);
  p.box(INK.brass, x - 10 - g, -3, 10, 3);
  p.box(INK.brass, x + 1 + g, -3, 11, 3);
  p.poly(brass, x - 11, -33, x + 11, -33, x + 9, -11, x - 9, -11);
  p.poly(dim, x - 11, -33, x - 4, -33, x - 3, -11, x - 9, -11);
  p.gem(INK.soot, x + 2, -22, 5, 5);
  p.gem('#ffd98a', x + 2, -22, 2.4 + o.wind * 1.6, 2.4 + o.wind * 1.6, 6);
  cog(x - 14, -33 - o.wind * 4, 6.4, dim);
  // A square head with a single lens.
  p.box(brass, x - 6, -47, 13, 12);
  p.box(dim, x - 6, -47, 4, 12);
  p.box(INK.brass, x - 7.4, -49, 15.6, 3);
  p.gem(INK.soot, x + 3.4, -41, 4.2, 4.2);
  p.gem('#fff0b8', x + 4, -41, 2.2, 2.2, 6);
  cog(x + 14, -33 - o.wind * 4, 6.8, INK.brass);
  const fx = x + 20 + o.hit * 7 + o.wind * 4;
  const fy = -16 - o.wind * 42 + o.hit * 4;
  p.bar(dim, x + 11, -31, fx, fy, 5.4, 5.4);
  p.box(brass, fx - 6, fy - 5, 13, 13);
  p.box(INK.brass, fx - 6, fy + 1, 13, 2.6);
};

const sentry: Paint = (p, o) => {
  const brass = '#c99a34';
  const x = surge(o, 4, 6);
  const y = -29 + wave(o.t) * 1.4 - o.wind * 3;
  const g = o.step * 3;
  // A globe of light on three thin legs.
  p.line(INK.brassShade, 2.6, x - 2, y + 9, x - 9 - g, -10, x - 12 - g, -1);
  p.line(INK.brassShade, 2.6, x + 1, y + 9, x + 1 + g * 0.5, -9, x + g, -1);
  p.line(brass, 2.8, x + 3, y + 9, x + 10 + g, -10, x + 13 + g, -1);
  const r = 7.4 + o.wind * 2.4 - o.hurt * 1.6 + o.hit;
  p.gem('#ffd98a', x, y, r, r, 12, 0.26);
  p.gem('#fff6d8', x + 1.6, y - 1.2, r * 0.55, r * 0.55, 8);
  p.ring(brass, x, y, 11.6, 2.6);
  p.gem(brass, x, y - 13.6, 3.4, 3, 4, 0);
  p.gem(brass, x - 11.6, y, 2.6, 2.6, 4, 0);
  p.gem(brass, x + 11.6, y, 2.6, 2.6, 4, 0);
  p.eye(INK.soot, x + 3, y, 2.6, 6);
  if (o.act === 'windup') for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + o.f * 0.4;
    p.bar(INK.flame, x + Math.cos(a) * 14, y + Math.sin(a) * 14, x + Math.cos(a) * (16 + o.wind * 4), y + Math.sin(a) * (16 + o.wind * 4), 2);
  }
  if (o.act === 'strike') p.poly('#fff6d8', x + 8, y - 3, x + 22 + o.hit * 4, y, x + 8, y + 3);
};

const gearHound: Paint = (p, o) => {
  const brass = '#c59c48';
  const dim = '#7a5c20';
  const x = surge(o, 4, 7);
  const g = o.step * 5;
  const y = -13 + o.bob * 0.5 + o.wind * 3;
  const leg = (hx: number, fx: number, c: string): void => {
    p.line(c, 3, x + hx, y, x + (hx + fx) / 2 - 3, y / 2, x + fx, -1);
    p.gem(c, x + (hx + fx) / 2 - 3, y / 2, 2.2, 2.2, 6);
    p.box(c, x + fx - 2, -2, 5, 2);
  };
  leg(-7, -9 - g, dim);
  leg(6, 9 + g, dim);
  p.poly(brass, x - 12, y - 6, x + 8, y - 7, x + 11, y + 1, x + 4, y + 4, x - 10, y + 3);
  p.line(dim, 1.4, x - 3, y - 6, x - 3, y + 3.6);
  p.gem(dim, x + 4, y - 1.4, 3, 3, 6);
  leg(-9, -6 + g, brass);
  if (o.act === 'windup') {
    p.line(brass, 3, x + 7, y, x + 15, y + 2, x + 20, y - 3 - o.wind * 4);
    p.box(brass, x + 18, y - 5 - o.wind * 4, 5, 3);
  } else leg(7, 11 - g, brass);
  // The winding key.
  const a = o.t * Math.PI;
  const k = Math.abs(Math.cos(a)) * 5 + 2;
  p.bar(INK.iron, x - 6, y - 6, x - 6, y - 14, 2.4);
  p.ring(INK.iron, x - 6 - k * 0.7, y - 15, k * 0.55 + 0.8, 2);
  p.ring(INK.iron, x - 6 + k * 0.7, y - 15, k * 0.55 + 0.8, 2);
  // A square-jawed head on a jointed neck.
  const hx = x + 14;
  const hy = y - 8 - o.wind * 10 + o.hit * 4;
  const gape = o.act === 'strike' ? 5 : o.act === 'windup' ? 4 : 1;
  p.bar(dim, x + 8, y - 3, hx - 2, hy + 1, 4);
  p.poly(brass, hx - 5, hy - 4, hx + 4, hy - 5, hx + 10, hy - 2, hx + 10, hy + 1, hx - 4, hy + 2);
  p.poly(dim, hx - 3, hy + 2.4, hx + 9, hy + 1.4 + gape, hx + 8, hy + 4 + gape, hx - 3, hy + 5);
  p.poly(brass, hx - 4, hy - 4, hx - 6, hy - 10, hx - 0.6, hy - 4.6);
  p.gem('#fff0b8', hx + 2, hy - 1.6, 2, 2, 6);
  for (const tx of [2, 5, 8]) p.poly(INK.iron, hx + tx - 1, hy + 1.4, hx + tx, hy + 3.4, hx + tx + 1, hy + 1.2);
};

const shaper: Paint = (p, o) => {
  const hide = '#8a62b0';
  const dim = '#523a70';
  const pale = '#e4c4ff';
  const x = surge(o, 3, 6);
  const morph = (i: number): number => wave(o.t, i / 7) * 3;
  const reach = o.wind * 9;
  // Never the same outline twice: seven corners that will not settle.
  p.poly(hide, x - 15 + morph(0), 0, x - 19 - morph(1), -13, x - 10 + morph(2), -20 - reach * 0.5, x - 12 + morph(3), -33 - reach, x - 3, -27, x + 6 + morph(4), -37 - reach * 0.6, x + 9, -25, x + 18 + morph(5) + o.hit * 10, -19 + o.hit * 4, x + 12, -13, x + 17 - morph(6), 0, x + 6, -3, x - 1, 1, x - 8, -3);
  p.poly(dim, x - 15 + morph(0), 0, x - 19 - morph(1), -13, x - 10 + morph(2), -20 - reach * 0.5, x - 12 + morph(3), -33 - reach, x - 3, -27, x - 6, -13, x - 1, 1, x - 8, -3);
  const eye = (ex: number, ey: number, r: number): void => {
    p.gem(pale, ex, ey, r, r);
    p.eye(INK.soot, ex + 0.8, ey, r * 0.6, r * 1.6);
  };
  eye(x + 2, -18 + morph(2) * 0.4, 4.6);
  eye(x + 6 + morph(4) * 0.6, -29 - reach * 0.6, 2.8);
  eye(x - 9 - morph(1) * 0.4, -14, 2.4);
  const gape = o.act === 'strike' ? 6 : o.act === 'windup' ? 4 : 1.6;
  p.poly(INK.soot, x - 3, -8, x + 11, -9, x + 4, -8 + gape);
  p.poly(pale, x - 1, -8, x + 0.6, -5.6, x + 2, -8.4);
  p.poly(pale, x + 6, -8.6, x + 7.4, -6, x + 9, -8.8);
};

const harrier: Paint = (p, o) => {
  const feather = '#b4482e';
  const dim = '#6e2618';
  const ash = '#d8c8b0';
  const x = surge(o, 4, 8);
  const g = o.step * 5;
  const y = -24 + o.bob + o.wind * 3;
  // Stilts for legs.
  const leg = (from: number, to: number, c: string): void => {
    p.line(c, 2.4, x + from, y + 5, x + from - 5 + (to - from) * 0.5, -9, x + to, -1);
    p.poly(c, x + to - 2, -2, x + to + 6, 0, x + to - 2, 0);
  };
  leg(-2, -5 - g, INK.brassShade);
  leg(3, 6 + g, INK.brass);
  // Smoking tail, and a wing that opens before the dive.
  p.poly(dim, x - 8, y - 2, x - 24, y - 6 + wave(o.t) * 2, x - 18, y, x - 26, y + 5, x - 8, y + 5);
  p.poly(feather, x - 11, y - 2, x - 3, y - 8, x + 9, y - 5, x + 8, y + 3, x + 1, y + 7, x - 9, y + 5);
  const lift = o.wind * 16 - o.hit * 4 + (o.act === 'walk' ? (o.f % 2) * 4 : 0);
  p.poly(dim, x + 2, y - 3, x - 9, y - 9 - lift, x - 20, y - 10 - lift * 1.3, x - 13, y - 5 - lift * 0.7, x - 17, y - 2 - lift * 0.5, x - 7, y + 3);
  // A long neck and a hooked beak.
  const hx = x + 12 + o.hit * 5;
  const hy = y - 14 - o.wind * 4 + o.hit * 14;
  p.line(feather, 4.4, x + 6, y - 3, x + 12, y - 7, hx - 2, hy + 3);
  p.gem(ash, hx, hy, 5, 4.6);
  p.poly(INK.brass, hx + 3, hy - 2.6, hx + 12, hy, hx + 11, hy + 4.6, hx + 8.6, hy + 1.6, hx + 3, hy + 2.6);
  p.eye(INK.soot, hx + 1.4, hy - 0.8, 2.8, 2.4);
  p.poly(feather, hx - 3, hy - 3, hx - 10, hy - 10, hx - 5, hy - 6, hx - 6, hy - 13, hx + 1, hy - 4.6);
};

const figure = (id: string, w: number, h: number, death: Figure['death'], paint: Paint, extra: Partial<Figure> = {}): Figure => ({
  id: `mob:${id}`,
  w,
  h,
  death,
  paint,
  ...extra,
});

export const FOES: Readonly<Record<string, Figure>> = {
  sorcerer: figure('sorcerer', 32, 68, 'topple', sorcerer),
  knight: figure('knight', 36, 60, 'topple', knight),
  bomber: figure('bomber', 28, 56, 'topple', bomber),
  lizardman: figure('lizardman', 40, 52, 'topple', lizard),
  'slag-thrall': figure('slag-thrall', 36, 60, 'melt', thrall),
  'bone-raker': figure('bone-raker', 38, 64, 'topple', raker),
  'barbed-sentinel': figure('barbed-sentinel', 36, 60, 'melt', sentinel),
  'void-lancer': figure('void-lancer', 46, 56, 'topple', lancer),
  'star-husk': figure('star-husk', 36, 66, 'topple', husk),
  'brass-warden': figure('brass-warden', 40, 74, 'topple', warden),
  'lantern-sentry': figure('lantern-sentry', 30, 50, 'topple', sentry),
  'gear-hound': figure('gear-hound', 34, 44, 'melt', gearHound),
  'shape-eater': figure('shape-eater', 34, 48, 'melt', shaper),
  'ash-harrier': figure('ash-harrier', 34, 52, 'topple', harrier),
};
