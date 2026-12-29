// The thirteen lords. Each is twice a hero's height, wears its kit's colours,
// and owns a shape nothing else in the dungeon has.

import { BossKit, BossKitId } from '../../data/bosses';
import { Figure, INK, mix, Pen, Pose, wave } from './pen';

/** How a boss holds itself: shared by all thirteen so their tells agree. */
interface Stance {
  /** Forward throw of the body. */
  x: number;
  /** Extra height while gathering, sag after a blow. */
  up: number;
  /** Weapon-arm raise, -1 (thrown down and forward) .. 1 (high overhead). */
  arm: number;
  step: number;
  sway: number;
}

function stance(o: Pose): Stance {
  return {
    x: -5 * o.wind + 11 * o.hit - 6 * o.hurt,
    up: 6 * o.wind - 5 * o.hit - 4 * o.hurt + o.bob,
    arm: o.act === 'windup' ? o.wind : o.act === 'strike' ? -o.hit : o.act === 'hurt' ? -0.3 : 0,
    step: o.step * 5,
    sway: wave(o.t) * 2.4,
  };
}

/** Where a raised or thrown arm ends, from a shoulder. */
function hand(s: Stance, sx: number, sy: number, rest: [number, number]): [number, number] {
  if (s.arm > 0) return [mix(rest[0], sx - 2, s.arm), mix(rest[1], sy - 30, s.arm)];
  return [mix(rest[0], sx + 24, -s.arm), mix(rest[1], sy + 16, -s.arm)];
}

type Draw = (p: Pen, o: Pose, k: BossKit, body: string, s: Stance) => void;

const legs = (p: Pen, s: Stance, color: string, spread: number, hip: number, w: number): void => {
  for (const side of [-1, 1]) {
    const fx = side * spread + s.step * side;
    p.bar(color, side * spread * 0.55, hip, fx, -3, w, w * 0.8);
    p.poly(color, fx - w * 0.6, -6, fx + w * 0.4, -6, fx + w, 0, fx - w * 0.6, 0);
  }
};

/** Two burning slits, the size that says who is in charge. */
const stare = (p: Pen, color: string, x: number, y: number): void => {
  p.eye(color, x, y, 6, 3.4);
  p.eye(color, x + 8, y + 0.6, 4.6, 3);
};

const emberGuardian: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -64 - s.up;
  legs(p, s, k.helmColor, 14, -26, 13);
  const [bx, by] = hand(s, x - 18, top + 14, [x - 32, -22]);
  p.bar(k.helmColor, x - 18, top + 14, bx, by, 11, 9);
  p.gem(k.helmColor, bx, by, 8, 8);
  // A furnace of a chest.
  p.poly(body, x - 27, top + 6, x - 12, top - 4, x + 14, top - 3, x + 28, top + 8, x + 18, -24, x - 17, -24);
  p.poly(k.helmColor, x - 27, top + 6, x - 12, top - 4, x - 8, top + 20, x - 5, -24, x - 17, -24);
  p.gem(k.helmColor, x + 3, top + 23, 11, 12);
  p.flame(x + 3, top + 32, 15, 18 + o.wind * 9, s.sway);
  p.line(k.helmColor, 2.6, x - 7, top + 17, x + 13, top + 17);
  p.line(k.crackColor, 2.4, x - 20, top + 8, x - 13, top + 17, x - 17, top + 27);
  p.line(k.crackColor, 2.4, x + 22, top + 11, x + 15, top + 19, x + 18, top + 28);
  // Bull horns out and up.
  const hy = top - 6;
  p.poly(INK.bone, x - 6, hy - 2, x - 22, hy - 6, x - 27, hy - 22 - o.wind * 4, x - 20, hy - 12, x - 6, hy - 10);
  p.poly(INK.bone, x + 14, hy - 2, x + 28, hy - 8, x + 31, hy - 24 - o.wind * 4, x + 24, hy - 13, x + 13, hy - 11);
  p.poly(k.helmColor, x - 9, hy + 6, x - 8, hy - 8, x + 2, hy - 14, x + 16, hy - 8, x + 18, hy + 5, x + 5, hy + 10);
  stare(p, k.eyeColor, x + 3, hy - 1);
  const [fx, fy] = hand(s, x + 24, top + 10, [x + 36, -30]);
  p.bar(body, x + 22, top + 10, fx, fy, 12, 10);
  p.gem(k.helmColor, fx, fy, 10, 9);
  p.line(k.crackColor, 2.4, fx - 6, fy - 1, fx + 6, fy + 2);
};

const boneColossus: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -70 - s.up;
  legs(p, s, k.helmColor, 13, -28, 9);
  const [bx, by] = hand(s, x - 16, top + 14, [x - 36, -14]);
  p.bar(body, x - 16, top + 14, bx, by, 8, 11);
  p.gem(body, bx, by, 9, 9, 6);
  // A cage of ribs wide as a door, and daylight between them.
  p.bar(k.helmColor, x, top + 4, x, -28, 8);
  for (let i = 0; i < 4; i++) {
    const y = top + 8 + i * 9;
    const half = 25 - i * 3.4;
    p.poly(body, x - half, y + 8, x - half * 0.7, y, x, y - 1, x + half * 0.8, y, x + half, y + 8, x + half * 0.66, y + 4.6, x - half * 0.62, y + 4.6);
  }
  p.poly(body, x - 16, -32, x + 16, -32, x + 8, -22, x - 8, -22);
  p.line(k.crackColor, 1.8, x, top + 6, x + 1, top + 20, x - 2, top + 34);
  // Skulls on the shoulders, one great one sunk between.
  for (const side of [-1, 1]) {
    const sx = x + side * 24;
    p.gem(body, sx, top + 6, 9, 8);
    p.gem(INK.soot, sx + 3, top + 6, 2.4, 2.6, 6);
    p.gem(INK.soot, sx - 3, top + 6, 2.2, 2.4, 6);
  }
  const hx = x + 3;
  const hy = top - 8;
  p.gem(body, hx, hy, 13, 12);
  p.poly(k.helmColor, hx - 13, hy - 2, hx - 7, hy - 12, hx - 5, hy + 9, hx - 11, hy + 7);
  p.poly(body, hx - 4, hy + 10 + o.wind * 4, hx + 14, hy + 8 + o.wind * 4, hx + 11, hy + 17 + o.wind * 5, hx, hy + 16 + o.wind * 5);
  p.gem(INK.soot, hx + 1, hy, 4.4, 4.6, 6);
  p.gem(INK.soot, hx + 10, hy + 0.6, 3.4, 4, 6);
  p.dot(k.eyeColor, hx + 2, hy + 0.4, 2);
  p.dot(k.eyeColor, hx + 10.6, hy + 1, 1.6);
  const [fx, fy] = hand(s, x + 20, top + 14, [x + 38, -14]);
  p.bar(body, x + 20, top + 14, fx, fy, 9, 12);
  p.gem(body, fx, fy, 11, 11, 6);
  p.line(k.helmColor, 2, fx - 6, fy + 2, fx + 6, fy + 1);
};

const hollowKing: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const float = wave(o.t, 0.25) * 2.4;
  const top = -62 - s.up + float;
  // No feet: a mantle that ends in ribbons, well clear of the floor.
  p.poly(k.helmColor, x - 9, top, x - 30 - s.sway, -36, x - 34 - s.sway * 1.6, -8, x - 22, -18, x - 17, -4, x - 9, -20, x, -6, x + 8, -20, x + 17, -5, x + 22, -19, x + 33 + s.sway, -10, x + 28, -36, x + 11, top);
  p.poly(body, x - 9, top, x - 15, -34, x - 9, -20, x, -6, x + 8, -20, x + 15, -32, x + 11, top);
  p.line(k.crackColor, 2, x + 1, top + 12, x + 1, -16);
  const hy = top - 9;
  p.gem(body, x + 1, hy, 12, 13);
  p.gem(INK.soot, x + 4, hy + 2, 8.4, 9);
  stare(p, k.eyeColor, x + 1, hy);
  // A tall crown with nothing resting on it.
  const cy = hy - 17 - wave(o.t) * 1.6 - o.wind * 5;
  p.poly(k.crackColor, x - 14, cy + 6, x - 18, cy - 13, x - 8, cy - 3, x - 3, cy - 19, x + 4, cy - 4, x + 11, cy - 19, x + 14, cy - 3, x + 21, cy - 12, x + 17, cy + 6);
  p.dot(k.eyeColor, x + 2, cy + 1, 2.4);
  for (const side of [-1, 1]) {
    const [hx, hyy] = hand(s, x + side * 14, top + 14, [x + side * 30, -34 + float]);
    p.bar(k.helmColor, x + side * 8, top + 9, hx, hyy, 9, 4);
    for (const d of [-4, 0, 4]) p.bar(k.crackColor, hx, hyy, hx + side * 7, hyy + d + 5, 2, 0.8);
  }
};

const graveWarden: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -60 - s.up;
  legs(p, s, k.helmColor, 9, -24, 8);
  p.poly(body, x - 20, top + 6, x - 8, top - 2, x + 12, top, x + 20, top + 10, x + 16, -18, x + 6, -24, x - 2, -14, x - 10, -24, x - 18, -16);
  p.poly(k.helmColor, x - 20, top + 6, x - 8, top - 2, x - 6, top + 20, x - 10, -24, x - 18, -16);
  p.box(INK.leatherShade, x - 17, -34, 34, 5);
  p.ring(k.crackColor, x + 12, -25, 4, 1.8);
  // A broad hat and a lantern of grave light.
  const hy = top - 6;
  p.gem(body, x + 5, hy, 9, 9);
  p.poly(k.helmColor, x - 20, hy - 3, x - 7, hy - 9, x - 4, hy - 18, x + 13, hy - 18, x + 16, hy - 9, x + 30, hy - 3, x + 6, hy - 6);
  stare(p, k.eyeColor, x + 4, hy + 1);
  const [bx, by] = hand(s, x - 12, top + 10, [x - 30, -28]);
  p.bar(body, x - 12, top + 10, bx, by, 8, 6);
  p.line(k.helmColor, 2, bx, by, bx - 2, by + 8);
  p.box(k.helmColor, bx - 8, by + 8, 12, 14);
  p.box(k.crackColor, bx - 5.6, by + 10.6, 7.2, 8.8);
  // The spade: a long haft and a broad blade.
  const [fx, fy] = hand(s, x + 16, top + 10, [x + 27, -42]);
  p.bar(body, x + 14, top + 9, fx, fy, 9, 7);
  const a = s.arm > 0 ? mix(1.45, -1.9, s.arm) : mix(1.45, 0.45, -s.arm);
  const ex = fx + Math.cos(a) * 24;
  const ey = fy + Math.sin(a) * 24;
  p.bar(INK.leather, fx - Math.cos(a) * 26, fy - Math.sin(a) * 26, ex, ey, 4);
  const nx = -Math.sin(a) * 9;
  const ny = Math.cos(a) * 9;
  p.poly(INK.iron, ex + nx, ey + ny, ex - nx, ey - ny, ex - nx * 0.8 + Math.cos(a) * 13, ey - ny * 0.8 + Math.sin(a) * 13, ex + Math.cos(a) * 18, ey + Math.sin(a) * 18, ex + nx * 0.8 + Math.cos(a) * 13, ey + ny * 0.8 + Math.sin(a) * 13);
  p.gem(k.helmColor, fx, fy, 5.4, 5.4);
};

const cinderRegent: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -58 - s.up;
  // A court gown of embers, far wider at the hem than the throne it left.
  p.poly(k.helmColor, x - 10, top + 6, x - 24, -30, x - 38 - s.sway, 0, x - 16, -3, x, 1, x + 18, -3, x + 38 + s.sway, 0, x + 24, -30, x + 12, top + 6);
  p.poly(body, x - 10, top + 6, x - 14, -28, x - 16, -3, x, 1, x + 18, -3, x + 15, -28, x + 12, top + 6);
  for (const [fx, fh] of [[-24, 10], [-8, 15], [9, 13], [26, 10]]) p.flame(x + fx, -1, 9, fh + wave(o.t, fx / 30) * 3 + o.wind * 5, s.sway);
  p.line(k.crackColor, 2.2, x + 1, top + 12, x - 3, -28, x + 3, -16);
  // A standing collar of flame.
  p.flame(x - 13, top + 8, 13, 24 + o.wind * 7, -9);
  p.flame(x + 15, top + 8, 13, 22 + o.wind * 7, 9);
  const hy = top - 6;
  p.gem(body, x + 1, hy, 10, 11);
  p.poly(k.helmColor, x - 9, hy - 1, x - 7, hy - 10, x + 4, hy - 12, x + 11, hy - 5, x - 2, hy - 5);
  stare(p, k.eyeColor, x + 1, hy);
  p.poly(INK.brass, x - 9, hy - 10, x - 12, hy - 25, x - 4, hy - 17, x + 1, hy - 30 - o.wind * 3, x + 6, hy - 17, x + 14, hy - 25, x + 11, hy - 10);
  p.gem(k.crackColor, x + 1, hy - 15, 2.6, 3, 4, 0);
  const [bx, by] = hand(s, x - 11, top + 14, [x - 26, -34]);
  p.bar(body, x - 9, top + 12, bx, by, 8, 5);
  p.gem(INK.bone, bx, by, 3.4, 3.4);
  const [fx, fy] = hand(s, x + 13, top + 14, [x + 30, -34]);
  p.bar(body, x + 11, top + 12, fx, fy, 8, 5);
  p.bar(INK.brass, fx - 1, fy + 14, fx + 3, fy - 16, 3.4);
  p.gem(k.crackColor, fx + 3.6, fy - 20, 5.6 + o.wind * 3, 5.6 + o.wind * 3);
  p.gem(INK.white, fx + 3.6, fy - 20, 2.2, 2.2, 6);
};

const underscribe: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -58 - s.up;
  // Loose pages wheeling about it.
  for (let i = 0; i < 4; i++) {
    const a = o.t * Math.PI * 0.5 + (i * Math.PI) / 2 + o.wind;
    const px = x + Math.cos(a) * 36;
    const py = -38 + Math.sin(a) * 22 - i * 4;
    p.poly(k.crackColor, px - 5, py - 6, px + 5, py - 4, px + 4, py + 7, px - 6, py + 5);
    p.line(k.helmColor, 1.2, px - 3, py - 1, px + 3, py);
    p.line(k.helmColor, 1.2, px - 3.4, py + 2.6, px + 2.6, py + 3.6);
  }
  // Ink that never stops running.
  p.poly(body, x - 12, top, x - 18, -22, x - 26, -2, x - 14, -5, x - 9, 0, x - 3, -6, x + 5, -1, x + 10, -5, x + 22, 0, x + 17, -24, x + 12, top);
  p.poly(k.helmColor, x - 12, top, x - 18, -22, x - 26, -2, x - 14, -5, x - 6, -28);
  p.line(k.crackColor, 1.8, x - 2, top + 14, x + 3, -32, x - 1, -20, x + 4, -10);
  // A tall hood and a face of blank page.
  const hy = top - 5;
  p.poly(body, x - 13, hy + 9, x - 13, hy - 8, x - 16, hy - 30, x - 2, hy - 20, x + 12, hy - 14, x + 16, hy + 8);
  p.poly(k.crackColor, x - 3, hy - 9, x + 11, hy - 8, x + 12, hy + 5, x + 4, hy + 11, x - 4, hy + 5);
  stare(p, INK.soot, x + 1, hy - 1);
  p.line(k.helmColor, 1.2, x - 1, hy + 4, x + 9, hy + 4.6);
  const [bx, by] = hand(s, x - 10, top + 14, [x - 24, -28]);
  p.bar(k.helmColor, x - 9, top + 12, bx, by, 8, 4);
  p.box(INK.leatherShade, bx - 9, by - 5, 14, 12);
  p.box(k.crackColor, bx - 7, by - 3, 10, 8);
  // A pen taller than a delver.
  const [fx, fy] = hand(s, x + 12, top + 14, [x + 27, -30]);
  p.bar(body, x + 10, top + 12, fx, fy, 8, 4.6);
  const a = s.arm > 0 ? mix(-1.3, -2.1, s.arm) : mix(-1.3, 0.2, -s.arm);
  const at = (d: number, off = 0): [number, number] => [fx + Math.cos(a) * d - Math.sin(a) * off, fy + Math.sin(a) * d + Math.cos(a) * off];
  p.bar(INK.boneShade, ...at(-14), ...at(26), 3);
  p.poly(k.crackColor, ...at(8, -2), ...at(22, -10), ...at(36, -4), ...at(30, 1));
  p.poly(INK.brass, ...at(-13, -3.4), ...at(-26, 0), ...at(-13, 3.4));
};

const floodCantor: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -64 - s.up * 1.4;
  const roll = s.sway;
  // A standing column of black water on its own wave.
  p.poly(k.helmColor, x - 38, -3, x - 30, -11, x - 20, -7, x - 12, -15, x + 12, -13, x + 22, -8, x + 31, -13, x + 38, -3, x + 16, 0, x - 16, 0);
  p.poly(body, x - 20, -2, x - 14 - roll, -22, x - 19, -38, x - 10 + roll, top, x + 12 + roll, top, x + 19, -38, x + 13 - roll, -22, x + 20, -2);
  p.poly(k.helmColor, x - 20, -2, x - 14 - roll, -22, x - 19, -38, x - 10 + roll, top, x - 5, -34, x - 7, -2);
  for (const [fx, fy] of [[-24, -8], [-4, -14], [24, -9], [8, -28]]) {
    p.line(k.crackColor, 2, x + fx - 6, fy + wave(o.t, fx / 40) * 3, x + fx, fy - 4 + wave(o.t, fx / 40) * 3, x + fx + 6, fy + wave(o.t, fx / 40) * 3);
  }
  // A mouth open on a long note.
  const hx = x + 2 + roll;
  const hy = top - 4;
  p.gem(body, hx, hy, 13, 13);
  stare(p, k.eyeColor, hx + 1, hy - 4);
  p.gem(INK.soot, hx + 6, hy + 6, 4.6, 4 + o.wind * 5 + o.hit * 3, 8);
  // A crown of spray and two arms conducting.
  for (const [dx, h] of [[-12, 12], [-4, 19], [5, 16], [12, 10]]) p.poly(k.crackColor, hx + dx - 3, hy - 10, hx + dx + dx * 0.3, hy - 10 - h - o.wind * 5, hx + dx + 3, hy - 10);
  for (const side of [-1, 1]) {
    const [ax, ay] = hand(s, x + side * 17, top + 18, [x + side * 34, -38 + side * roll * 2]);
    p.bar(body, x + side * 12, top + 16, ax, ay, 9, 3.6);
    p.gem(k.crackColor, ax, ay, 3.4, 3.4, 6);
  }
  if (o.act !== 'hurt') for (let i = 0; i < 2; i++) {
    const t = (o.t + i / 2) % 1;
    p.ring(k.crackColor, hx + 8, hy + 6, 10 + t * 16, 1.8, -0.6, 0.6);
  }
};

const greyEffigy: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -66 - s.up;
  const drift = (i: number): number => wave(o.t, i / 5) * 2 + o.hurt * (i % 2 ? 5 : -5);
  const shard = (color: string, i: number, ...pts: number[]): void => {
    p.poly(color, ...pts.map((v, j) => (j % 2 ? v + drift(i) : v + x)));
  };
  // Pieces that only nearly fit together.
  for (const side of [-1, 1]) {
    const fx = side * 11 + s.step * side;
    p.bar(k.helmColor, x + side * 7, -24, x + fx, -3, 10, 12);
    p.box(k.helmColor, x + fx - 7, -5, 14, 5);
  }
  shard(body, 0, -16, -30, 15, -31, 10, -22, -10, -21);
  shard(body, 1, -22, top + 12, -3, top + 8, -5, -36, -14, -34);
  shard(k.helmColor, 2, 1, top + 8, 22, top + 14, 13, -35, 0, -37);
  shard(k.crackColor, 0, -3, top + 14, 3, top + 22, -2, top + 30, -5, top + 22);
  shard(body, 3, -13, top - 14, 3, top - 20, 13, top - 10, 9, top + 3, -8, top + 2);
  shard(k.helmColor, 3, -13, top - 14, 3, top - 20, -3, top - 8, -8, top + 2);
  stare(p, k.eyeColor, x + 2, top - 7 + drift(3));
  shard(body, 4, -34, top + 8, -22, top + 2, -18, top + 14, -29, top + 18);
  shard(body, 2, 20, top + 3, 33, top + 10, 27, top + 20, 18, top + 13);
  for (const [dx, dy, r] of [[-26, -40, 3], [28, -28, 2.4], [-6, top - 30, 3.4], [16, top - 24, 2]]) p.gem(k.crackColor, x + dx, dy + wave(o.t, dx / 20) * 4, r, r * 1.3, 4, 0);
  const [bx, by] = hand(s, x - 24, top + 16, [x - 34, -30]);
  p.bar(k.helmColor, x - 25, top + 14, bx, by, 7, 9);
  p.gem(body, bx, by, 8, 9, 5);
  const [fx, fy] = hand(s, x + 24, top + 16, [x + 37, -30]);
  p.bar(k.helmColor, x + 25, top + 15, fx, fy, 7, 10);
  p.gem(body, fx, fy, 10, 11, 5);
  p.line(k.crackColor, 2.2, fx - 5, fy - 3, fx + 1, fy + 1, fx + 5, fy - 2);
};

const silverLance: Draw = (p, o, k, body, s) => {
  const x = s.x * 1.4;
  const top = -58 - s.up;
  legs(p, s, k.helmColor, 11, -26, 8);
  p.poly('#2f3566', x - 8, top + 4, x - 34 - s.sway * 2, top + 16, x - 44, -26 + s.sway, x - 28, -24, x - 34, -8, x - 10, -28);
  p.poly(body, x - 14, top + 4, x + 14, top + 2, x + 8, -26, x - 8, -26);
  p.poly(k.helmColor, x - 14, top + 4, x - 3, top + 6, x - 2, -26, x - 8, -26);
  p.poly(k.crackColor, x + 2, top + 10, x + 8, top + 18, x + 2, -30, x - 4, top + 18);
  // Wings of metal off the helm, high and swept.
  const hy = top - 8;
  p.poly(k.crackColor, x - 4, hy - 2, x - 26, hy - 20, x - 15, hy - 18, x - 20, hy - 32, x - 9, hy - 22, x - 8, hy - 34, x + 1, hy - 9);
  p.poly(body, x - 9, hy + 8, x - 9, hy - 7, x + 2, hy - 13, x + 13, hy - 6, x + 15, hy + 6, x + 4, hy + 10);
  p.box(INK.soot, x + 1, hy - 3, 15, 5);
  stare(p, k.eyeColor, x + 5, hy - 0.6);
  p.gem(k.crackColor, x - 13, top + 6, 9, 8);
  p.gem(k.crackColor, x + 14, top + 5, 10, 9);
  // The lance: levelled to charge, raised to gather.
  const a = o.act === 'windup' ? -0.06 : o.act === 'strike' ? 0.08 : o.act === 'hurt' ? -1.2 : -0.62;
  const hx = x + (o.act === 'windup' ? -10 : o.act === 'strike' ? 14 : 12);
  const hyy = -34 - s.up * 0.5;
  const at = (d: number, off = 0): [number, number] => [hx + Math.cos(a) * d - Math.sin(a) * off, hyy + Math.sin(a) * d + Math.cos(a) * off];
  p.bar(body, x + 10, top + 8, hx, hyy, 9, 6);
  p.bar(k.helmColor, ...at(-24), ...at(44), 6, 3.4);
  p.poly(k.crackColor, ...at(40, -6), ...at(62, 0), ...at(40, 6), ...at(45, 0));
  p.poly(k.crackColor, ...at(4, -10), ...at(13, 0), ...at(4, 10), ...at(1, 0));
  p.gem(body, hx, hyy, 5, 5);
};

const brassArbiter: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -64 - s.up;
  // It stands on a plinth of its own and does not step.
  p.poly(k.helmColor, x - 24, 0, x - 18, -16, x + 18, -16, x + 24, 0);
  p.box(body, x - 20, -19, 40, 6);
  p.poly(body, x - 18, top + 6, x + 18, top + 6, x + 12, -19, x - 12, -19);
  p.poly(k.helmColor, x - 18, top + 6, x - 7, top + 6, x - 6, -19, x - 12, -19);
  for (let i = 0; i < 8; i++) {
    const a = o.t * Math.PI * 0.25 + (i * Math.PI) / 4 + o.wind * 0.5;
    p.bar(k.crackColor, x + 3, top + 24, x + 3 + Math.cos(a) * 11, top + 24 + Math.sin(a) * 11, 3.4);
  }
  p.gem(k.crackColor, x + 3, top + 24, 7.4, 7.4);
  p.gem(k.helmColor, x + 3, top + 24, 3, 3, 6);
  // A judge's square head under a flat crown.
  const hy = top - 6;
  p.box(body, x - 10, hy - 11, 22, 22);
  p.box(k.helmColor, x - 10, hy - 11, 6, 22);
  p.box(k.crackColor, x - 15, hy - 17, 32, 6);
  p.box(k.crackColor, x - 6, hy - 22, 14, 5);
  p.box(INK.soot, x, hy - 3, 13, 6);
  stare(p, k.eyeColor, x + 3, hy);
  // The scales: a beam overhead-wide, two pans that swing.
  const tilt = o.act === 'windup' ? -10 * o.wind : o.act === 'strike' ? 12 * o.hit : s.sway;
  const beam = top + 6 - (o.act === 'windup' ? 9 : 0);
  p.bar(k.crackColor, x - 40, beam + tilt, x + 40, beam - tilt, 4);
  p.gem(body, x, beam, 5, 5);
  for (const side of [-1, 1]) {
    const bx = x + side * 39;
    const by = beam - side * tilt;
    p.line(k.crackColor, 1.4, bx - 9, by + 22, bx, by, bx + 9, by + 22);
    p.poly(body, bx - 12, by + 22, bx + 12, by + 22, bx + 7, by + 29, bx - 7, by + 29);
  }
};

const shapelessCrown: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -52 - s.up * 1.6;
  const morph = (i: number): number => wave(o.t, i / 9) * 5;
  // Whatever is under the crown will not hold a shape.
  p.poly(body, x - 30 + morph(0), 0, x - 36 - morph(1), -20, x - 20 + morph(2), -30, x - 28 + morph(3), top - 2, x - 12, top + 8, x + 12 + morph(4), top + 6, x + 26, top - 6 + morph(5), x + 22 - morph(6), -28, x + 38 + morph(7) + o.hit * 8, -18, x + 30 - morph(8), 0, x + 10, -6, x - 4, 2, x - 16, -5);
  p.poly(k.helmColor, x - 30 + morph(0), 0, x - 36 - morph(1), -20, x - 20 + morph(2), -30, x - 28 + morph(3), top - 2, x - 12, top + 8, x - 8, -18, x - 4, 2, x - 16, -5);
  for (const [dx, dy, r, i] of [[6, -34, 8, 0], [-13, -18, 4.6, 3], [20, -12, 3.6, 5]]) {
    p.gem(k.eyeColor, x + dx + morph(i) * 0.4, dy, r, r);
    p.eye(INK.soot, x + dx + 2 + morph(i) * 0.4, dy, r * 0.56, r * 1.6);
  }
  const gape = 2 + o.wind * 8 + o.hit * 5;
  p.poly(INK.soot, x - 4, -20, x + 20, -23, x + 9, -20 + gape);
  for (const dx of [0, 6, 12]) p.poly(k.crackColor, x + dx - 2, -21, x + dx, -16.6, x + dx + 2, -21.4);
  // The crown itself hangs in the air, huge and exact.
  const cy = top - 10 - wave(o.t) * 2 - o.wind * 6 + o.hurt * 5;
  p.poly(INK.brass, x - 26, cy + 9, x - 30, cy - 14, x - 16, cy - 2, x - 9, cy - 22, x + 1, cy - 4, x + 11, cy - 22, x + 18, cy - 2, x + 32, cy - 14, x + 28, cy + 9);
  p.box(INK.brassShade, x - 26, cy + 3, 54, 6);
  for (const dx of [-16, 1, 18]) p.gem(k.crackColor, x + dx, cy + 3, 3, 3.6, 4, 0);
};

const pitMarshal: Draw = (p, o, k, body, s) => {
  const x = s.x;
  const top = -62 - s.up;
  legs(p, s, k.helmColor, 13, -26, 11);
  // A war banner on its back, higher than everything.
  p.bar(INK.leatherShade, x - 18, -22, x - 24, top - 44, 4);
  p.poly(k.enragedColor, x - 23, top - 42, x - 52 - s.sway * 2, top - 38 + s.sway, x - 43, top - 28, x - 52 - s.sway * 2, top - 18, x - 22, top - 20);
  p.gem(k.crackColor, x - 34, top - 30, 4, 5, 4, 0);
  const [bx, by] = hand(s, x - 16, top + 12, [x - 28, -26]);
  p.bar(k.helmColor, x - 14, top + 10, bx, by, 10, 8);
  p.gem(k.helmColor, bx, by, 6, 6);
  p.poly(body, x - 22, top + 4, x + 22, top + 4, x + 13, -24, x - 13, -24);
  p.poly(k.helmColor, x - 22, top + 4, x - 9, top + 4, x - 7, -24, x - 13, -24);
  p.line(k.crackColor, 3, x - 16, top + 7, x + 11, -28);
  p.poly(k.helmColor, x - 16, -28, x + 16, -28, x + 20, -10, x + 4, -18, x - 6, -10, x - 19, -14);
  // Officer's epaulettes and a horned peaked helm.
  p.gem(k.crackColor, x - 24, top + 6, 10, 6);
  p.gem(k.crackColor, x + 24, top + 6, 10, 6);
  const hy = top - 7;
  p.poly(body, x - 8, hy + 8, x - 9, hy - 5, x + 2, hy - 10, x + 14, hy - 5, x + 15, hy + 6, x + 4, hy + 12);
  p.poly(k.helmColor, x - 14, hy - 4, x - 6, hy - 16, x + 10, hy - 16, x + 22, hy - 4);
  p.poly(INK.bone, x - 7, hy - 14, x - 15, hy - 28, x - 2, hy - 18);
  p.poly(INK.bone, x + 8, hy - 16, x + 19, hy - 28, x + 14, hy - 13);
  stare(p, k.eyeColor, x + 2, hy);
  p.poly(INK.bone, x + 1, hy + 6, x + 3, hy + 1.6, x + 5, hy + 6);
  // A cleaver-headed glaive.
  const [fx, fy] = hand(s, x + 20, top + 12, [x + 31, -30]);
  p.bar(body, x + 18, top + 10, fx, fy, 11, 8);
  const a = s.arm > 0 ? mix(-1.45, -2.2, s.arm) : mix(-1.45, 0.3, -s.arm);
  const at = (d: number, off = 0): [number, number] => [fx + Math.cos(a) * d - Math.sin(a) * off, fy + Math.sin(a) * d + Math.cos(a) * off];
  p.bar(INK.leather, ...at(-20), ...at(32), 4.4);
  p.poly(INK.iron, ...at(24, -1), ...at(26, -14), ...at(42, -12), ...at(52, 0), ...at(36, 4), ...at(30, 1));
  p.poly(INK.ironShade, ...at(30, 1), ...at(52, 0), ...at(36, 4));
  p.gem(k.helmColor, fx, fy, 6.4, 6.4);
};

const quietBeyond: Draw = (p, o, k, body, s) => {
  const x = s.x * 0.6;
  const float = wave(o.t, 0.3) * 2;
  const cy = -48 - s.up * 1.3 + float;
  // A tear in the world with a shape standing in it, and rings that turn.
  for (let i = 0; i < 8; i++) {
    const a = o.t * Math.PI * 0.25 + (i * Math.PI) / 4;
    const far = 40 + o.wind * 8 - o.hit * 6;
    p.gem(k.crackColor, x + Math.cos(a) * far, cy + Math.sin(a) * far, 2.6, 4, 4, 0);
  }
  p.ring(k.crackColor, x, cy, 30 + o.wind * 4, 2.6, -1.1 + o.t, 1.6 + o.t);
  p.ring(k.crackColor, x, cy, 30 + o.wind * 4, 2.6, 2.2 + o.t, 4.6 + o.t);
  p.poly(body, x, cy - 30 - o.wind * 6, x + 14, cy - 10, x + 25 + o.hit * 16, cy + 6, x + 12, cy + 8, x + 8, cy + 30, x, -2 + float, x - 8, cy + 30, x - 12, cy + 8, x - 25, cy + 6, x - 14, cy - 10);
  p.poly(k.helmColor, x, cy - 30 - o.wind * 6, x - 14, cy - 10, x - 25, cy + 6, x - 12, cy + 8, x - 8, cy + 30, x, -2 + float);
  p.line(k.crackColor, 1.8, x - 2, cy - 2, x + 3, cy + 10, x - 1, cy + 20, x + 1, cy + 32);
  // One eye, wide open only when it means it.
  const open = 5 + o.wind * 5 + o.hit * 3 - o.hurt * 3;
  p.poly(k.eyeColor, x - 11, cy - 9, x + 1, cy - 9 - open, x + 13, cy - 9, x + 1, cy - 9 + open);
  p.gem(INK.soot, x + 2, cy - 9, open * 0.42, open * 0.62, 8);
  for (const side of [-1, 1]) {
    const [ax, ay] = hand(s, x + side * 26, cy + 2, [x + side * 36, cy + 20 - side * s.sway * 2]);
    p.gem(body, ax, ay, 5, 9, 4, 0);
    p.gem(k.crackColor, ax, ay, 1.8, 3.4, 4, 0);
  }
};

const DRAW: Readonly<Record<BossKitId, Draw>> = {
  'ember-guardian': emberGuardian,
  'bone-colossus': boneColossus,
  'hollow-king': hollowKing,
  'grave-warden': graveWarden,
  'cinder-regent': cinderRegent,
  underscribe,
  'flood-cantor': floodCantor,
  'grey-effigy': greyEffigy,
  'silver-lance': silverLance,
  'brass-arbiter': brassArbiter,
  'shapeless-crown': shapelessCrown,
  'pit-marshal': pitMarshal,
  'the-quiet-beyond': quietBeyond,
};

/** Half widths: the long weapons need more room than the bodies do. */
const REACH: Partial<Record<BossKitId, number>> = {
  'silver-lance': 100,
  'pit-marshal': 112,
  underscribe: 92,
  'grave-warden': 98,
};

const made = new Map<string, Figure>();

export function bossFigure(kit: BossKit, enraged: boolean): Figure {
  const id = `boss:${kit.id}:${enraged ? 'rage' : 'calm'}`;
  let figure = made.get(id);
  if (!figure) {
    const body = enraged ? kit.enragedColor : kit.bodyColor;
    figure = {
      id,
      w: REACH[kit.id] ?? 76,
      h: 130,
      d: 14,
      death: 'melt',
      // The two lords with no feet to stand on.
      hover: kit.id === 'hollow-king' || kit.id === 'the-quiet-beyond',
      paint: (p, o) => DRAW[kit.id](p, o, kit, body, stance(o)),
    };
    made.set(id, figure);
  }
  return figure;
}
