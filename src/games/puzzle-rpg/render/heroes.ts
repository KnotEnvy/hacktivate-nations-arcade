// The people of the road, painted with the feet at (0, 0) and facing right.
// Heights differ on purpose: a grown traveller stands about 130 units.

import type { Speaker } from '../content/story';
import { blot, brush, circle, settle, sheet, type Ctx, type Job, type Point, sheetDensity, trimmed } from './paint';
import {
  arm,
  ear,
  face,
  finish,
  hand,
  headShape,
  joint,
  lift,
  LINE,
  stroke,
  wash,
  type Mood,
} from './rig';

export type { Mood } from './rig';
export type Villager = 'porter' | 'child' | 'angler';
export type Figure = Exclude<Speaker, 'none'> | Villager;
export type Pose = 'idle' | 'attack' | 'hurt' | 'win' | 'down';

interface PoseDef {
  lean: number;
  drop: number;
  tilt: number;
  /** Front and back wrists, for a figure 130 tall. */
  f: Point;
  b: Point;
  footF: number;
  footB: number;
}

const POSES: Record<Pose, PoseDef> = {
  idle: { lean: 1, drop: 0, tilt: 0, f: [20, -64], b: [-15, -59], footF: 10, footB: -10 },
  attack: { lean: 13, drop: 8, tilt: 0.06, f: [46, -86], b: [-32, -74], footF: 28, footB: -24 },
  hurt: { lean: -13, drop: 5, tilt: -0.3, f: [18, -88], b: [-32, -76], footF: 4, footB: -20 },
  win: { lean: -3, drop: 0, tilt: -0.12, f: [24, -128], b: [-24, -66], footF: 12, footB: -13 },
  down: { lean: 10, drop: 33, tilt: 0.45, f: [24, -22], b: [-16, -26], footF: 22, footB: -20 },
};

interface Rig {
  head: Point;
  neck: number;
  shoulders: number;
  chest: number;
  waist: number;
  hip: number;
  handF: Point;
  handB: Point;
  /** Horizontal drift of the spine at height y. */
  x: (y: number) => number;
}

interface Paint {
  ctx: Ctx;
  c: Cast;
  rig: Rig;
  pose: Pose;
  mood: Mood;
  /** Close-up: finer features, nothing held across the face. */
  close: boolean;
}

type Layer = (p: Paint) => void;

interface Cast {
  height: number;
  head: number;
  shoulder: number;
  waist: number;
  hip: number;
  hem: number;
  /** How far the hem hangs above the ground. */
  hemY: number;
  hunch?: number;
  old?: boolean;
  jaw?: number;
  robe: string;
  trim: string;
  skin: string;
  hair: string;
  legs: string;
  boot: string;
  /** Sleeve width, cuff and how far the cuff hangs. */
  sleeve: [number, number, number];
  poses?: Partial<Record<Pose, Partial<PoseDef>>>;
  behind?: Layer;
  hairBack?: Layer;
  dress?: Layer;
  beard?: Layer;
  crown: Layer;
  heldFront?: Layer;
  heldBack?: Layer;
}

export function paperLantern(ctx: Ctx, x: number, y: number, r: number, lit = true): void {
  const size = Math.round(r * 2) / 2;
  const image = sheet(`lantern:${size}:${lit}`, size * 3, size * 4.4, g => paintLantern(g, size * 1.5, size * 1.8, size, lit));
  ctx.drawImage(image, x - size * 1.5, y - size * 1.8, size * 3, size * 4.4);
}

function paintLantern(ctx: Ctx, x: number, y: number, r: number, lit: boolean): void {
  blot(ctx, x, y, r, r * 1.18, lit ? '#ffb85f' : '#3b3646', 9, 0.03);
  blot(ctx, x, y, r * 0.62, r * 0.9, lit ? '#ffe2a8' : '#4a4456', 10, 0.04);
  if (lit) blot(ctx, x, y + r * 0.12, r * 0.28, r * 0.46, '#fff8e2', 11, 0.1);
  ctx.strokeStyle = lit ? 'rgba(122,52,20,0.6)' : 'rgba(150,138,160,0.35)';
  ctx.lineWidth = 0.9;
  for (const k of [-0.55, 0, 0.55]) {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.95, y + r * k);
    ctx.quadraticCurveTo(x, y + r * k + r * 0.22, x + r * 0.95, y + r * k);
    ctx.stroke();
  }
  brush(ctx, [[x - r * 0.6, y - r * 1.18], [x + r * 0.6, y - r * 1.18]], r * 0.34, LINE, 12, 0);
  brush(ctx, [[x - r * 0.55, y + r * 1.18], [x + r * 0.55, y + r * 1.18]], r * 0.34, LINE, 13, 0);
  brush(ctx, [[x, y + r * 1.25], [x + 1, y + r * 2]], 2.2, lit ? '#e0703f' : '#6a5560', 14, 0);
}

/** A lantern on a short cord, glowing onto whoever carries it. */
function hung(ctx: Ctx, x: number, y: number, r: number, lit = true): void {
  stroke(ctx, [[x, y - r * 2.1], [x + 0.5, y - r * 1.7], [x + 1, y - r * 1.2]], 1.4, LINE, 3);
  if (lit) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
    g.addColorStop(0, 'rgba(255,190,100,0.45)');
    g.addColorStop(1, 'rgba(255,190,100,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 3.4, y - r * 3.4, r * 6.8, r * 6.8);
  }
  paintLantern(ctx, x, y, r, lit);
}

/** A wooden shaft from butt to tip. */
function shaft(ctx: Ctx, from: Point, to: Point, width: number, color: string, seed: number): void {
  brush(ctx, [from, to], width + 2.4, LINE, seed, 0);
  brush(ctx, [from, to], width, color, seed, 0);
}

// --- the party ----------------------------------------------------------------

const wren: Cast = {
  height: 128, head: 12.5, shoulder: 15, waist: 9, hip: 12, hem: 22, hemY: 33,
  robe: '#46569c', trim: '#ff8a55', skin: '#f0d0b0', hair: '#1d1622', legs: '#2c2b45', boot: '#1b1622',
  sleeve: [11, 15, 9],
  hairBack: ({ ctx, c, rig: { head: [x, y] } }) => {
    stroke(ctx, [[x - 6, y - 8], [x - 20, y - 8], [x - 34, y + 2], [x - 40, y - 4]], 5, c.trim, 31, 0.6);
    stroke(ctx, [[x - 8, y - 6], [x - 18, y + 4], [x - 30, y + 14]], 3.6, '#d8603a', 32, 0.6);
    wash(ctx, [[x - 4, y - 14], [x - 15, y - 6], [x - 17, y + 10], [x - 8, y + 15], [x + 2, y + 6]], c.hair, { seed: 33, line: 1.6 });
  },
  crown: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 12.5, y + 5], [x - 14, y - 7], [x - 6, y - 15], [x + 6, y - 15], [x + 13, y - 8], [x + 9, y - 6], [x + 4, y - 9], [x - 1, y - 5], [x - 7, y - 6], [x - 6, y + 9]], c.hair, { seed: 34, line: 1.6 });
    stroke(ctx, [[x - 13, y - 7], [x - 1, y - 12], [x + 12, y - 9]], 3.4, c.trim, 35);
    stroke(ctx, [[x - 2, y - 15], [x + 4, y - 21], [x + 11, y - 19]], 3, c.hair, 36, 0.8);
  },
  dress: ({ ctx, c, rig }) => {
    const w = rig.waist;
    stroke(ctx, [[rig.x(w) - 5, w + 2], [rig.x(w) - 16, w + 16], [rig.x(w) - 30, w + 14]], 4.5, c.trim, 41, 0.7);
  },
  heldFront: ({ ctx, c, rig: { handF: [x, y] }, pose }) => {
    const [from, to]: [Point, Point] =
      pose === 'attack' ? [[x - 40, y + 10], [x + 30, y - 9]]
      : pose === 'win' ? [[x - 8, y + 44], [x + 6, y - 38]]
      : pose === 'down' ? [[x - 36, y + 16], [x + 30, y + 18]]
      : [[x - 7, y + 46], [x + 11, y - 50]];
    shaft(ctx, from, to, 3.4, '#8a6440', 61);
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const ux = (to[0] - from[0]) / len;
    const uy = (to[1] - from[1]) / len;
    stroke(ctx, [[to[0], to[1]], [to[0] + ux * 4, to[1] + uy * 4], [to[0] + ux * 9, to[1] + uy * 9]], 8, c.trim, 62);
    stroke(ctx, [[to[0] + ux * 7, to[1] + uy * 7], [to[0] + ux * 17, to[1] + uy * 17], [to[0] + ux * 23 + 2, to[1] + uy * 23]], 9, '#15101c', 63, 1);
    hung(ctx, to[0] - ux * 7 + 9, to[1] - uy * 7 + 17, 7);
  },
};

const bao: Cast = {
  height: 148, head: 13.5, shoulder: 31, waist: 25, hip: 23, hem: 33, hemY: 30, jaw: 1.06,
  robe: '#7d7663', trim: '#e0d2b4', skin: '#cf9a74', hair: '#2a211d', legs: '#473d33', boot: '#1f1814',
  sleeve: [20, 21, 7],
  poses: {
    idle: { f: [25, -58], b: [-30, -56], footF: 15, footB: -16 },
    attack: { f: [42, -60], b: [-38, -80] },
    hurt: { f: [30, -84] },
    win: { f: [30, -120], b: [-34, -66] },
  },
  crown: ({ ctx, c, rig: { head: [x, y] } }) => {
    stroke(ctx, [[x - 12, y - 7], [x - 6, y - 13], [x + 4, y - 14], [x + 11, y - 9]], 3, c.hair, 36, 0.8);
    blot(ctx, x - 5, y - 17, 6, 5, c.hair, 37, 0.2);
    stroke(ctx, [[x - 10, y - 15], [x - 5, y - 16], [x, y - 16]], 2.4, '#c8452f', 38);
  },
  beard: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 10, y + 2], [x - 3, y + 8], [x + 6, y + 6], [x + 12, y + 4], [x + 15, y + 14], [x + 9, y + 24], [x + 3, y + 20], [x - 1, y + 27], [x - 7, y + 18], [x - 12, y + 12]], c.hair, { seed: 39, line: 1.6 });
    stroke(ctx, [[x, y + 8.5], [x + 6, y + 6.5], [x + 13, y + 9]], 3.6, c.hair, 40);
  },
  dress: ({ ctx, rig }) => {
    const w = rig.waist;
    stroke(ctx, [[rig.x(w) - 25, w - 3], [rig.x(w), w + 4], [rig.x(w) + 24, w - 4]], 9, '#c9a86a', 41, 0.3);
    stroke(ctx, [[rig.x(w) + 8, w + 2], [rig.x(w) + 13, w + 18], [rig.x(w) + 10, w + 26]], 4.5, '#c9a86a', 42, 0.6);
  },
  heldFront: ({ ctx, rig: { handF: [x, y] }, pose }) => {
    const tip = pose === 'attack' ? 0.5 : pose === 'down' ? 1.3 : pose === 'win' ? -0.3 : 0.08;
    ctx.save();
    ctx.translate(x + 8, y + 2);
    ctx.rotate(tip);
    wash(ctx, [[-11, -34], [3, -39], [15, -31], [17, 4], [13, 31], [-2, 35], [-13, 26], [-15, -6]], '#8f8a80', { seed: 28, line: 3, folds: [[[-9, -24], [-2, -16], [-6, -4]], [[10, 8], [4, 18], [7, 28]]] });
    stroke(ctx, [[0, -16], [8, -8], [6, 6], [-4, 8], [-7, -3], [0, -9], [3, -3]], 2.6, '#f0d9a0', 29);
    ctx.restore();
  },
  heldBack: ({ ctx, rig }) => hung(ctx, rig.x(rig.waist) - 24, rig.waist + 26, 7.5),
};

const ilse: Cast = {
  height: 120, head: 12, shoulder: 14, waist: 8.5, hip: 13, hem: 27, hemY: 5,
  robe: '#4f8552', trim: '#c8ea98', skin: '#eec9a4', hair: '#a4562e', legs: '#33432f', boot: '#2a2018',
  sleeve: [11, 20, 15],
  hairBack: ({ ctx, c, rig }) => {
    const [x, y] = rig.head;
    wash(ctx, [[x - 8, y + 4], [x - 20, y + 10], [x - 22, y + 24], [x - 12, y + 28], [x - 2, y + 16]], c.robe, { seed: 26, line: 2 });
    wash(ctx, [[x - 2, y - 13], [x - 16, y - 6], [x - 19, y + 12], [x - 24, y + 26], [x - 14, y + 20], [x - 8, y + 30], [x - 4, y + 12]], c.hair, { seed: 27, line: 1.6 });
  },
  crown: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 12, y + 4], [x - 13, y - 9], [x - 3, y - 15], [x + 9, y - 13], [x + 13, y - 4], [x + 8, y - 3], [x + 6, y - 8], [x - 2, y - 6], [x - 8, y - 1]], c.hair, { seed: 38, line: 1.6 });
    // A braid over the near shoulder.
    for (let k = 0; k < 6; k++) {
      const bx = x - 7 + Math.sin(k * 2.4) * 2 + k * 0.9;
      blot(ctx, bx, y + 8 + k * 7, 5 - k * 0.45, 5.4, c.hair, 50 + k, 0.1);
      stroke(ctx, [[bx - 4, y + 10 + k * 7], [bx, y + 13 + k * 7], [bx + 4, y + 12 + k * 7]], 1.2, LINE, 56 + k);
    }
    for (const [dx, dy] of [[-10, -12], [-13, -7], [-6, -15]] as Point[]) blot(ctx, x + dx, y + dy, 4.4, 2.6, c.trim, dx + 70, 0.2);
  },
  dress: ({ ctx, rig }) => {
    const s = rig.shoulders;
    stroke(ctx, [[rig.x(s) - 10, s + 3], [rig.x(rig.waist) + 4, rig.waist], [rig.x(rig.hip) + 13, rig.hip + 8]], 2.6, '#5a3f2a', 65);
    wash(ctx, [[rig.x(rig.hip) + 6, rig.hip + 4], [rig.x(rig.hip) + 20, rig.hip + 3], [rig.x(rig.hip) + 21, rig.hip + 17], [rig.x(rig.hip) + 8, rig.hip + 18]], '#8a6240', { seed: 66, line: 2 });
  },
  heldFront: ({ ctx, c, rig: { handF: [x, y] }, pose }) => {
    const a = pose === 'attack' ? 0.95 : pose === 'win' ? -0.1 : pose === 'down' ? 1.5 : 0.35;
    const ux = Math.sin(a);
    const uy = -Math.cos(a);
    const at = (d: number, side = 0): Point => [x + ux * d - uy * side, y + uy * d + ux * side];
    stroke(ctx, [at(-12), at(14, 2), at(34, -3), at(50, 6)], 3.2, '#5f7a3a', 69);
    for (let k = 0; k < 9; k++) {
      const d = 12 + k * 4.6;
      const side = (k % 2 ? 1 : -1) * 7;
      stroke(ctx, [at(d, 0), at(d + 5, side * 0.75), at(d + 11, side)], 4.6, k % 3 ? c.trim : '#8cc46a', 80 + k);
    }
    for (const [d, s] of [[50, 8], [44, -9], [31, 10]] as Point[]) circle(ctx, at(d, s)[0], at(d, s)[1], 2, '#fff2c8');
  },
  heldBack: ({ ctx, rig: { handB: [x, y] } }) => hung(ctx, x - 2, y + 17, 6.5),
};

const tamsin: Cast = {
  height: 136, head: 12.5, shoulder: 20, waist: 13, hip: 15, hem: 23, hemY: 37,
  robe: '#327298', trim: '#9ad8f2', skin: '#b97f5a', hair: '#1f171d', legs: '#3a4854', boot: '#1c1a20',
  sleeve: [14, 15, 5],
  hairBack: ({ ctx, c, rig: { head: [x, y] } }) => {
    stroke(ctx, [[x - 7, y - 2], [x - 17, y + 8], [x - 18, y + 22], [x - 24, y + 34]], 9, c.hair, 42, 0.8);
    stroke(ctx, [[x - 13, y + 8], [x - 16, y + 9], [x - 20, y + 8]], 3, c.trim, 43);
  },
  crown: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 11, y - 4], [x - 6, y - 12], [x + 7, y - 11], [x + 12, y - 5], [x + 2, y - 7], [x - 8, y + 4]], c.hair, { seed: 44, line: 1.2 });
    // A wide straw hat, tipped to the weather.
    wash(ctx, [[x - 30, y - 4], [x - 30, y - 4], [x - 12, y - 14], [x + 1, y - 27], [x + 5, y - 26], [x + 16, y - 15], [x + 31, y - 11], [x + 31, y - 11], [x + 12, y - 9], [x - 10, y - 7]], '#cfae6a', { seed: 45, line: 2.4, folds: [[[x + 2, y - 25], [x - 8, y - 14], [x - 18, y - 8]], [[x + 3, y - 25], [x, y - 17], [x - 2, y - 9]], [[x + 4, y - 25], [x + 11, y - 17], [x + 18, y - 11]]] });
  },
  dress: ({ ctx, c, rig }) => {
    const s = rig.shoulders;
    for (const k of [0, 4, 8]) stroke(ctx, [[rig.x(s) - 16 + k, s + 2], [rig.x(rig.waist) + 2 + k, rig.waist - 2], [rig.x(rig.hip) + 14 + k * 0.4, rig.hip + 2]], 2.4, '#c9a86a', 46 + k);
    const hem = -c.hemY - 4;
    for (let k = -2; k <= 2; k++) stroke(ctx, [[k * 8 - 4, hem + 1], [k * 8, hem - 4], [k * 8 + 4, hem + 1]], 1.8, c.trim, 90 + k);
  },
  heldFront: ({ ctx, rig: { handF: [x, y] }, pose }) => {
    const [from, to]: [Point, Point] =
      pose === 'attack' ? [[x - 36, y - 6], [x + 30, y - 30]]
      : pose === 'down' ? [[x - 40, y + 14], [x + 34, y + 12]]
      : [[x - 14, y + 54], [x + 9, y - 60]];
    shaft(ctx, from, to, 3, '#8a6440', 23);
    const end: Point = pose === 'attack' ? [to[0] + 24, to[1] + 44] : [to[0] + 14, to[1] + 30];
    stroke(ctx, [to, [to[0] + 17, to[1] + (pose === 'attack' ? 6 : 2)], end], 1.3, '#d8d2c4', 24);
    hung(ctx, end[0], end[1] + 12, 6.5);
  },
  heldBack: ({ ctx, rig: { handB: [x, y] } }) => {
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2.4;
    for (const k of [0, 3]) {
      ctx.beginPath();
      ctx.ellipse(x - 1, y + 10 + k, 7, 10, 0.2, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
};

const kite: Cast = {
  height: 100, head: 13, shoulder: 11.5, waist: 8, hip: 9, hem: 17, hemY: 29,
  robe: '#2f9180', trim: '#ff9a5c', skin: '#e8b991', hair: '#5a3418', legs: '#3f3730', boot: '#221a16',
  sleeve: [9, 11, 4],
  poses: {
    idle: { footF: 13, footB: -14, f: [30, -68], b: [-24, -70] },
    win: { f: [30, -134], b: [-34, -126] },
  },
  behind: ({ ctx, c, rig }) => {
    const x = rig.x(rig.shoulders) - 9;
    const y = rig.shoulders;
    wash(ctx, [[x - 4, y - 40], [x - 4, y - 40], [x + 16, y - 12], [x + 16, y - 12], [x - 6, y + 30], [x - 6, y + 30], [x - 28, y - 10], [x - 28, y - 10]], '#dcefe2', { seed: 20, line: 2.6 });
    stroke(ctx, [[x - 4, y - 39], [x - 5, y - 5], [x - 6, y + 29]], 1.8, '#7a5a3a', 21);
    stroke(ctx, [[x - 28, y - 10], [x - 6, y - 11], [x + 15, y - 12]], 1.8, '#7a5a3a', 22);
    blot(ctx, x - 7, y - 12, 7, 8, '#e0603f', 23, 0.15);
    stroke(ctx, [[x - 6, y + 30], [x - 20, y + 42], [x - 14, y + 52], [x - 28, y + 60]], 1.6, c.trim, 24);
    for (const [dx, dy] of [[-17, 40], [-15, 52], [-27, 60]] as Point[]) blot(ctx, x + dx, y + dy, 4, 2.4, c.trim, dx + 60, 0.4);
  },
  hairBack: ({ ctx, c, rig: { head: [x, y] } }) => {
    stroke(ctx, [[x - 4, y + 13], [x - 18, y + 15], [x - 32, y + 6], [x - 46, y + 11]], 8, c.trim, 49, 0.9);
  },
  crown: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 13, y + 5], [x - 20, y - 4], [x - 13, y - 7], [x - 18, y - 17], [x - 7, y - 13], [x - 6, y - 24], [x + 1, y - 15], [x + 9, y - 22], [x + 9, y - 13], [x + 19, y - 13], [x + 12, y - 6], [x + 5, y - 8], [x - 4, y - 5], [x - 7, y + 3]], c.hair, { seed: 47, line: 1.8 });
    stroke(ctx, [[x - 14, y - 7], [x, y - 10], [x + 13, y - 8]], 3, '#2b2420', 48);
    for (const dx of [-1, 7.5]) {
      circle(ctx, x + dx, y - 11, 3.4, '#2b2420');
      circle(ctx, x + dx, y - 11, 1.8, '#8fd8e8');
    }
  },
  beard: ({ ctx, c, rig: { head: [x, y] } }) => {
    stroke(ctx, [[x - 9, y + 9], [x + 1, y + 16], [x + 10, y + 12]], 7, c.trim, 51);
  },
  heldFront: ({ ctx, rig: { handF: [x, y] }, pose }) => {
    const a = pose === 'attack' ? 0.3 : pose === 'win' ? -0.9 : -0.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    // An open paper fan.
    wash(ctx, [[0, 0], [0, 0], [8, -20], [20, -17], [26, -6], [25, 7], [3, 3]], '#e9dfc4', { seed: 73, line: 1.8 });
    for (const [px, py] of [[8, -18], [18, -15], [23, -5], [22, 5]] as Point[]) stroke(ctx, [[1, 0], [px / 2, py / 2], [px, py]], 1.1, '#8a5a3a', 74);
    stroke(ctx, [[14, -11], [19, -4], [17, 2]], 3, '#e0603f', 75);
    ctx.restore();
    if (pose === 'attack') {
      for (const k of [-12, 0, 13]) stroke(ctx, [[x + 30, y + k], [x + 52, y + k - 5], [x + 66, y + k + 2]], 3.4, '#c8fff0', 76 + k, 1);
    }
  },
  heldBack: ({ ctx, rig: { handB: [x, y] } }) => hung(ctx, x - 3, y + 14, 5.5),
};

const orrin: Cast = {
  height: 150, head: 11.5, shoulder: 14, waist: 9.5, hip: 12, hem: 24, hemY: 3, hunch: 7, old: true,
  robe: '#54428e', trim: '#e0ceff', skin: '#e4c4a8', hair: '#ece9f2', legs: '#2a2150', boot: '#1b1530',
  sleeve: [13, 24, 19],
  poses: { idle: { f: [28, -80], b: [-10, -66] }, attack: { f: [44, -100] }, win: { f: [28, -130] } },
  hairBack: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 6, y - 8], [x - 16, y + 2], [x - 20, y + 26], [x - 28, y + 46], [x - 14, y + 38], [x - 6, y + 14]], c.hair, { seed: 50, line: 1.4 });
  },
  beard: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 6, y + 4], [x + 3, y + 7], [x + 12, y + 5], [x + 16, y + 18], [x + 12, y + 34], [x + 15, y + 52], [x + 7, y + 44], [x + 4, y + 56], [x + 1, y + 34], [x - 4, y + 18]], c.hair, { seed: 52, line: 1.4, folds: [[[x + 4, y + 12], [x + 8, y + 30], [x + 6, y + 46]]] });
    stroke(ctx, [[x - 1, y + 9], [x + 6, y + 6.5], [x + 15, y + 12]], 3, c.hair, 53);
  },
  crown: ({ ctx, c, rig: { head: [x, y] } }) => {
    stroke(ctx, [[x - 10, y - 5], [x - 13, y + 2], [x - 13, y + 8]], 6, c.hair, 54);
    wash(ctx, [[x - 13, y - 8], [x - 5, y - 26], [x - 8, y - 38], [x - 22, y - 40], [x - 3, y - 45], [x + 6, y - 30], [x + 12, y - 11]], '#2f2560', { seed: 55, line: 2.4 });
    wash(ctx, [[x - 21, y - 6], [x - 2, y - 12], [x + 21, y - 10], [x + 18, y - 6], [x - 2, y - 7], [x - 18, y - 3]], '#3b2f74', { seed: 56, line: 2 });
    circle(ctx, x + 1, y - 20, 4, '#f6e9a8');
    circle(ctx, x + 3, y - 21.4, 3.3, '#2f2560');
    circle(ctx, x - 22, y - 38, 2.6, '#f6e9a8');
  },
  heldFront: ({ ctx, rig: { handF: [x, y] }, pose }) => {
    const [from, to]: [Point, Point] =
      pose === 'attack' ? [[x - 36, y + 26], [x + 24, y - 30]]
      : pose === 'down' ? [[x - 40, y + 16], [x + 30, y + 10]]
      : [[x + 3, y + 80], [x - 1, y - 54]];
    shaft(ctx, from, to, 3.6, '#6a5240', 25);
    ctx.fillStyle = '#efe4ff';
    ctx.beginPath();
    ctx.arc(to[0] + 1, to[1] - 9, 11, Math.PI * 0.35, Math.PI * 1.75);
    ctx.quadraticCurveTo(to[0] - 7, to[1] - 9, to[0] + 5, to[1] + 1);
    ctx.fill();
    stroke(ctx, [[to[0] - 9, to[1] - 14], [to[0] - 8, to[1] - 2], [to[0] + 2, to[1] + 2]], 2.4, LINE, 26);
  },
  heldBack: ({ ctx, rig: { handB: [x, y] } }) => hung(ctx, x - 4, y + 18, 6),
};

const mei: Cast = {
  height: 106, head: 12.5, shoulder: 17, waist: 16, hip: 17, hem: 28, hemY: 3, hunch: 9, old: true,
  robe: '#9c5c50', trim: '#f2cca2', skin: '#e0b592', hair: '#c4bdb6', legs: '#4a2c28', boot: '#2a1a16',
  sleeve: [13, 19, 11],
  poses: { idle: { f: [28, -62], b: [6, -60] }, win: { f: [28, -100], b: [-20, -100] } },
  crown: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 12, y + 6], [x - 14, y - 7], [x - 4, y - 15], [x + 9, y - 12], [x + 13, y - 4], [x + 5, y - 9], [x - 4, y - 7], [x - 8, y + 2]], c.hair, { seed: 54, line: 1.4 });
    blot(ctx, x - 8, y - 16, 8, 7, c.hair, 55, 0.08);
    stroke(ctx, [[x - 18, y - 22], [x - 9, y - 17], [x, y - 12]], 2, '#c8743f', 56);
    for (let k = 0; k < 5; k++) circle(ctx, x - 17 + Math.cos(k * 1.26) * 3.4, y - 21 + Math.sin(k * 1.26) * 3.4, 2.2, '#f2b0a0');
  },
  dress: ({ ctx, rig }) => {
    const x = rig.x(rig.waist);
    wash(ctx, [[x - 8, rig.waist], [x + 17, rig.waist - 1], [x + 22, -18], [x - 3, -16]], '#d8c9a8', { seed: 57, line: 1.8 });
    stroke(ctx, [[x - 14, rig.waist + 1], [x + 3, rig.waist + 2], [x + 19, rig.waist - 2]], 3.6, '#7a5a3a', 58);
  },
  heldFront: ({ ctx, rig: { handF: [x, y] } }) => {
    wash(ctx, [[x - 14, y - 6], [x - 4, y - 12], [x + 7, y - 6], [x + 6, y + 6], [x - 4, y + 10], [x - 13, y + 5]], '#5f7f86', { seed: 79, line: 2 });
    stroke(ctx, [[x + 6, y - 1], [x + 15, y - 5], [x + 17, y - 11]], 3.4, '#5f7f86', 80);
    stroke(ctx, [[x - 10, y - 10], [x - 4, y - 14], [x + 3, y - 10]], 2.4, LINE, 81);
    for (const k of [0, 7]) stroke(ctx, [[x + 17, y - 14 - k], [x + 13 + k, y - 22 - k], [x + 19, y - 30 - k]], 2.2, 'rgba(239,230,210,0.55)', 82 + k, 0.6);
  },
};

const ysolde: Cast = {
  height: 152, head: 11.5, shoulder: 14, waist: 8, hip: 11, hem: 36, hemY: 0,
  robe: '#4e4c66', trim: '#cfc8de', skin: '#ded0c8', hair: '#e2deea', legs: '#24222f', boot: '#1c1a26',
  sleeve: [12, 28, 27],
  poses: { idle: { f: [18, -70], b: [-4, -68] }, attack: { f: [46, -104], b: [-40, -104] } },
  hairBack: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x, y - 14], [x - 15, y - 6], [x - 18, y + 22], [x - 34, y + 52], [x - 52, y + 66], [x - 30, y + 62], [x - 24, y + 82], [x - 14, y + 46], [x - 6, y + 18]], c.hair, { seed: 29, line: 1.4, folds: [[[x - 9, y], [x - 16, y + 30], [x - 30, y + 58]]] });
  },
  crown: ({ ctx, c, rig: { head: [x, y] } }) => {
    stroke(ctx, [[x - 1, y - 13], [x - 11, y - 6], [x - 12, y + 14], [x - 16, y + 34]], 6, c.hair, 56, 0.8);
    stroke(ctx, [[x + 1, y - 13], [x + 10, y - 7], [x + 12, y + 8], [x + 9, y + 24]], 4, c.hair, 57, 0.8);
    stroke(ctx, [[x - 10, y - 10], [x, y - 14], [x + 10, y - 9]], 2, '#8d8794', 58);
  },
  dress: ({ ctx, c, rig }) => {
    for (const [x, dx] of [[-26, -14], [-4, -4], [22, 8]] as Point[]) {
      stroke(ctx, [[x, -22], [x + dx * 0.6, -8], [x + dx * 1.6, 2]], 8, '#17141f', x + 70, 1);
    }
    stroke(ctx, [[rig.x(rig.waist) + 2, rig.waist], [rig.x(rig.hip) + 8, -40], [6, -16]], 3, c.trim, 59, 0.8);
  },
  heldFront: ({ ctx, rig: { handF: [x, y] }, pose }) => hung(ctx, x + 3, y + (pose === 'idle' ? 6 : 16), 9, false),
};

// --- villagers ----------------------------------------------------------------

const porter: Cast = {
  height: 122, head: 12, shoulder: 19, waist: 12, hip: 13, hem: 20, hemY: 36, hunch: 12, old: true,
  robe: '#56607a', trim: '#c9b490', skin: '#c99672', hair: '#6a605c', legs: '#383244', boot: '#201a1c',
  sleeve: [12, 13, 4],
  poses: { idle: { f: [34, -84], b: [-14, -80], footF: 16, footB: -18 } },
  behind: ({ ctx, rig }) => {
    const y = rig.shoulders + 2;
    shaft(ctx, [-52, y + 6], [54, y - 4], 3.6, '#8a6440', 91);
    for (const [x, dy] of [[-48, 6], [50, -4]] as Point[]) {
      stroke(ctx, [[x, y + dy], [x - 5, y + dy + 15], [x - 10, y + dy + 30]], 1.3, '#c9b490', 92);
      stroke(ctx, [[x, y + dy], [x + 5, y + dy + 15], [x + 10, y + dy + 30]], 1.3, '#c9b490', 93);
      wash(ctx, [[x - 14, y + dy + 29], [x + 14, y + dy + 29], [x + 10, y + dy + 48], [x - 10, y + dy + 48]], '#8a6a42', { seed: 94 + x, line: 2.2, folds: [[[x - 8, y + dy + 36], [x, y + dy + 38], [x + 9, y + dy + 36]]] });
    }
  },
  crown: ({ ctx, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 24, y - 3], [x - 2, y - 19], [x + 2, y - 19], [x + 25, y - 6], [x + 4, y - 7]], '#bd9c5e', { seed: 95, line: 2 });
  },
};

const child: Cast = {
  height: 72, head: 11, shoulder: 8, waist: 7, hip: 8, hem: 13, hemY: 18,
  robe: '#b4604a', trim: '#f2d49a', skin: '#efc6a0', hair: '#1f1820', legs: '#3a3048', boot: '#201a1c',
  sleeve: [7, 9, 4],
  poses: { idle: { f: [40, -92], b: [-22, -62] }, win: { f: [34, -130], b: [-30, -120] } },
  crown: ({ ctx, c, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 10, y + 3], [x - 12, y - 6], [x - 3, y - 12], [x + 8, y - 10], [x + 11, y - 3], [x + 3, y - 6], [x - 6, y - 4]], c.hair, { seed: 96, line: 1.4 });
    for (const [dx, dy] of [[-10, -11], [6, -13]] as Point[]) blot(ctx, x + dx, y + dy, 4.4, 4.4, c.hair, dx + 97, 0.1);
  },
  heldFront: ({ ctx, rig: { handF: [x, y] } }) => {
    shaft(ctx, [x - 3, y + 6], [x + 14, y - 14], 2, '#8a6440', 98);
    hung(ctx, x + 17, y + 2, 7);
  },
};

const angler: Cast = {
  height: 118, head: 12, shoulder: 17, waist: 12, hip: 13, hem: 24, hemY: 18, old: true,
  robe: '#5c6a54', trim: '#d8caa0', skin: '#c48f6a', hair: '#8a8078', legs: '#3c3830', boot: '#211c18',
  sleeve: [12, 13, 5],
  poses: { idle: { drop: 30, lean: 8, f: [30, -48], b: [14, -44], footF: 30, footB: -2 } },
  crown: ({ ctx, rig: { head: [x, y] } }) => {
    wash(ctx, [[x - 26, y - 2], [x - 4, y - 19], [x + 1, y - 19], [x + 26, y - 3], [x + 3, y - 6]], '#a88a52', { seed: 99, line: 2 });
  },
  beard: ({ ctx, c, rig: { head: [x, y] } }) => {
    stroke(ctx, [[x + 2, y + 9], [x + 9, y + 15], [x + 8, y + 24]], 5, c.hair, 100, 0.9);
  },
  heldFront: ({ ctx, rig: { handF: [x, y] } }) => {
    shaft(ctx, [x - 14, y + 8], [x + 52, y - 30], 2.4, '#8a6440', 101);
    stroke(ctx, [[x + 52, y - 30], [x + 60, y + 8], [x + 62, y + 46]], 1, '#d8d2c4', 102);
  },
};

const CASTS: Record<Figure, Cast> = { wren, bao, ilse, tamsin, kite, orrin, mei, ysolde, porter, child, angler };

// --- the body everyone shares ---------------------------------------------------

const poseOf = (c: Cast, pose: Pose): PoseDef => ({ ...POSES[pose], ...c.poses?.[pose] });

function rigFor(c: Cast, pose: Pose): Rig {
  const def = poseOf(c, pose);
  const k = c.height / 130;
  const drop = def.drop * k;
  const hipUp = c.height * 0.45;
  const hunch = c.hunch ?? 0;
  const x = (y: number) => {
    const t = Math.max(0, (-y - hipUp + drop) / (c.height - hipUp));
    return (def.lean * k + hunch * t) * t;
  };
  const neck = -c.height + c.head * 2 + drop;
  const headY = -c.height + c.head * 1.02 + drop + hunch * 0.35;
  return {
    head: [x(headY) + 1.5, headY],
    neck,
    shoulders: neck + 3,
    chest: -c.height * 0.66 + drop,
    waist: -c.height * 0.53 + drop,
    hip: -hipUp + drop,
    handF: [def.f[0] * k, def.f[1] * k],
    handB: [def.b[0] * k, def.b[1] * k],
    x,
  };
}

function sleeveOf(p: Paint, side: 'front' | 'back'): void {
  const { ctx, c, rig } = p;
  const front = side === 'front';
  const shoulder: Point = [rig.x(rig.shoulders) + (front ? c.shoulder * 0.34 : -c.shoulder * 0.74), rig.shoulders + 5];
  const bone = c.height * 0.165;
  arm(ctx, {
    shoulder,
    wrist: front ? rig.handF : rig.handB,
    bones: [bone, bone],
    elbow: 1,
    width: c.sleeve[0],
    cuff: c.sleeve[1],
    droop: c.sleeve[2],
    color: front ? lift(c.robe, 0.13) : c.robe,
    skin: c.skin,
    grip: 4.6 + c.shoulder * 0.08,
    seed: front ? 301 : 331,
  });
}

function leg(p: Paint, side: 1 | -1, footX: number): void {
  const { ctx, c, rig } = p;
  const hip: Point = [rig.x(rig.hip) + side * c.hip * 0.4, rig.hip + 2];
  const foot: Point = [footX * (c.height / 130), -5];
  const bone = c.height * 0.218;
  const knee = joint(hip, foot, bone, bone, -1);
  const w = c.hip * 0.5;
  wash(
    ctx,
    [[hip[0] - w, hip[1]], [knee[0] - w * 0.8, knee[1]], [foot[0] - w * 0.52, foot[1]], [foot[0] + w * 0.5, foot[1]], [knee[0] + w * 0.72, knee[1]], [hip[0] + w, hip[1]]],
    c.legs,
    { seed: 200 + side, line: 2 }
  );
  wash(
    ctx,
    [[foot[0] - w * 0.6, -9], [foot[0] + w * 0.5, -9], [foot[0] + w * 1.5, -2], [foot[0] + w * 1.4, 1], [foot[0] - w * 0.7, 1]],
    c.boot,
    { seed: 204 + side, line: 2 }
  );
}

function skirt(p: Paint): void {
  const { ctx, c, rig, pose } = p;
  const hy = -c.hemY * (pose === 'down' ? 0.3 : 1);
  const flare = pose === 'attack' ? 1.18 : 1;
  const trail = pose === 'attack' ? 8 : 0;
  const wx = rig.x(rig.waist);
  const hx = rig.x(rig.hip);
  wash(
    ctx,
    [
      [wx - c.waist, rig.waist - 2],
      [wx - c.waist, rig.waist - 2],
      [hx - c.hip * 1.14, rig.hip + 4],
      [-c.hem * flare - trail, hy],
      [-c.hem * flare - trail, hy],
      [-c.hem * 0.5, hy + 4],
      [-c.hem * 0.1, hy - 2],
      [c.hem * 0.45, hy + 3],
      [c.hem * 0.92 * flare, hy - 1],
      [c.hem * 0.92 * flare, hy - 1],
      [hx + c.hip * 1.06, rig.hip + 4],
      [wx + c.waist * 0.95, rig.waist - 2],
      [wx + c.waist * 0.95, rig.waist - 2],
    ],
    c.robe,
    {
      seed: 211,
      folds: [
        [[wx - c.waist * 0.4, rig.waist + 3], [-c.hem * 0.45, (rig.hip + hy) / 2], [-c.hem * 0.52, hy + 3]],
        [[wx + c.waist * 0.2, rig.waist + 4], [hx + c.hip * 0.1, (rig.hip + hy) / 2], [c.hem * 0.14, hy]],
        [[wx + c.waist * 0.7, rig.waist + 8], [c.hem * 0.58, (rig.hip + hy) / 2 + 6], [c.hem * 0.6, hy + 2]],
      ],
    }
  );
}

function torso(p: Paint): void {
  const { ctx, c, rig } = p;
  const at = (y: number, dx: number): Point => [rig.x(y) + dx, y];
  wash(
    ctx,
    [
      at(rig.neck - 1, -c.head * 0.42),
      at(rig.shoulders + 3, -c.shoulder * 0.98),
      at(rig.chest, -c.shoulder * 0.84),
      at(rig.waist, -c.waist),
      at(rig.waist + 6, -c.waist * 0.98),
      at(rig.waist + 6, -c.waist * 0.98),
      at(rig.waist + 6, c.waist * 0.95),
      at(rig.waist + 6, c.waist * 0.95),
      at(rig.waist, c.waist * 0.92),
      at(rig.chest, c.shoulder * 0.92),
      at(rig.shoulders + 2, c.shoulder * 0.74),
      at(rig.neck - 1, c.head * 0.55),
    ],
    c.robe,
    { seed: 221, folds: [[at(rig.shoulders + 6, -c.shoulder * 0.3), at(rig.chest + 6, -c.waist * 0.2), at(rig.waist, c.waist * 0.2)]] }
  );
  // Crossed collar and sash.
  stroke(ctx, [at(rig.neck - 1, -c.head * 0.36), at(rig.chest, c.head * 0.12), at(rig.waist - 3, c.waist * 0.62)], 4.2, c.trim, 222);
  stroke(ctx, [at(rig.neck - 1, c.head * 0.52), at(rig.chest - 9, c.head * 0.42), at(rig.chest - 5, c.head * 0.2)], 3.6, c.trim, 223);
  stroke(ctx, [at(rig.waist - 1, -c.waist - 1), at(rig.waist + 4, 0), at(rig.waist - 2, c.waist + 1)], 6.5, LINE, 224);
  stroke(ctx, [at(rig.waist - 1, -c.waist), at(rig.waist + 4, 0), at(rig.waist - 2, c.waist)], 4.2, c.trim, 225);
}

function headOf(p: Paint): void {
  const { ctx, c, rig, mood, pose } = p;
  const [x, y] = rig.head;
  const r = c.head;
  const tilt = POSES[pose].tilt + (p.close ? (mood === 'fierce' ? 0.08 : mood === 'hurt' ? -0.16 : mood === 'glad' ? -0.08 : 0) : 0);
  ctx.save();
  ctx.translate(x, y + r);
  ctx.rotate(tilt);
  ctx.translate(-x, -y - r);
  wash(ctx, [[x - r * 0.36, y + r * 0.4], [x + r * 0.3, y + r * 0.6], [x + r * 0.4, y + r * 1.35], [x - r * 0.4, y + r * 1.3]], c.skin, { seed: 231, line: 1.4, pool: 0.2 });
  wash(ctx, headShape(x, y, r, c.jaw), c.skin, { seed: 232, line: 1.9, pool: 0.25, shade: 0.55 });
  ear(ctx, x, y, r, c.skin, 233);
  face(ctx, x, y, r, mood, { brow: c.old ? '#8d8794' : c.hair, detail: p.close, old: c.old, seed: 240 });
  c.beard?.(p);
  c.crown(p);
  ctx.restore();
}

function under(p: Paint): void {
  const { c } = p;
  c.behind?.(p);
  if (!p.close) {
    sleeveOf(p, 'back');
    c.heldBack?.(p);
  }
  const def = poseOf(c, p.pose);
  leg(p, -1, def.footB);
  leg(p, 1, def.footF);
  skirt(p);
}

function over(p: Paint): void {
  const { c } = p;
  c.hairBack?.(p);
  torso(p);
  c.dress?.(p);
  headOf(p);
  // A portrait is the face and collar; an arm would only crowd it.
  if (p.close) return;
  sleeveOf(p, 'front');
  if (c.heldFront) {
    c.heldFront(p);
    // Fingers close over whatever is held.
    const [x, y] = p.rig.handF;
    hand(p.ctx, [x - 3, y + 1], -0.2, 4 + c.shoulder * 0.07, c.skin, 340);
  }
}

// --- drawing ---------------------------------------------------------------------

const BOX = { w: 200, h: 214, x: 96, y: 200 };

function layer(who: Figure, mood: Mood, pose: Pose, which: 'under' | 'over', res: number): HTMLCanvasElement {
  return sheet(
    `figure:${who}:${mood}:${pose}:${which}:${res}`,
    BOX.w,
    BOX.h,
    g => {
      g.translate(BOX.x, BOX.y);
      const c = CASTS[who];
      (which === 'under' ? under : over)({ ctx: g, c, rig: rigFor(c, pose), pose, mood, close: false });
      finish(g, 1, { seed: 67, px: res });
    },
    res
  );
}

export interface Stance {
  pose?: Pose;
  /** Rise of the chest, in units; drive with a slow sine. */
  breath?: number;
}

// Painted at the size they will be shown, so each copy is pixel for pixel. The
// cap keeps a close-up on a dense screen from stalling while it is painted.
const figureRes = (scale: number): number =>
  Math.min(3, Math.round(sheetDensity() * scale * 20) / 20);

/** The sheets a figure will need to take these looks, one painting to a job. */
export function figureJobs(who: Figure, scale: number, looks: ReadonlyArray<readonly [Mood, Pose]>): Job[] {
  return looks.flatMap(([mood, pose]) =>
    (['under', 'over'] as const).map(which => () => {
      trimmed(layer(who, mood, pose, which, figureRes(scale)));
    })
  );
}

/** Stand a figure with its feet at (x, y). At scale 1 an adult is about 130 tall. */
export function drawFigure(
  ctx: Ctx,
  who: Figure,
  x: number,
  y: number,
  scale: number,
  mood: Mood = 'calm',
  stance: Stance = {}
): void {
  const { pose = 'idle', breath = 0 } = stance;
  const res = figureRes(scale);
  const left = x - BOX.x * scale;
  const top = y - BOX.y * scale;
  const unit = scale / res;
  const put = (which: 'under' | 'over', lift: number) => {
    const image = layer(who, mood, pose, which, res);
    const t = trimmed(image);
    ctx.drawImage(image, t.x, t.y, t.w, t.h, left + t.x * unit, top + t.y * unit - lift, t.w * unit, t.h * unit);
  };
  put('under', 0);
  put('over', breath * scale);
}

function portraitSheet(who: Figure, r: number, mood: Mood, down: boolean): HTMLCanvasElement {
  const res = (sheetDensity() * r * 160) / 73 / 160;
  return sheet(
    `portrait:${who}:${mood}:${down}:${res.toFixed(2)}`,
    160,
    160,
    g => {
      blot(g, 80, 80, 72, 72, '#2b2438', 91, 0.025);
      blot(g, 104, 92, 46, 50, 'rgba(255,184,104,0.22)', 92, 0.16);
      blot(g, 52, 56, 34, 38, 'rgba(8,5,18,0.45)', 93, 0.2);
      const c = CASTS[who];
      // Painted larger than shown for clean edges, and no larger than that:
      // a fixed 480 was most of the wait before a first fight.
      const size = Math.min(480, Math.ceil(160 * res * 3));
      const person = document.createElement('canvas');
      person.width = person.height = size;
      const t = person.getContext('2d');
      if (t) {
        const rig = rigFor(c, 'idle');
        const zoom = 34 / c.head;
        t.scale(size / 160, size / 160);
        t.translate(77 - rig.head[0] * zoom, 82 - rig.head[1] * zoom);
        t.scale(zoom, zoom);
        const paint: Paint = { ctx: t, c, rig, pose: 'idle', mood, close: true };
        under(paint);
        over(paint);
        finish(t, 1, { seed: 68, px: size / 160, bleed: false });
      }
      g.save();
      g.beginPath();
      g.arc(80, 80, 72, 0, Math.PI * 2);
      g.clip();
      g.drawImage(person, 0, 0, 160, 160);
      g.restore();
      const ring: Point[] = [];
      for (let i = 0; i <= 40; i++) {
        const a = -1.9 + (i / 40) * Math.PI * 2.05;
        ring.push([80 + Math.cos(a) * 73, 80 + Math.sin(a) * 73]);
      }
      brush(g, ring, 8, '#e9dfc8', 93, 1);
    },
    res
  );
}

export const portraitJob = (who: Figure, r: number, mood: Mood, down = false): Job => () =>
  settle(portraitSheet(who, r, mood, down));

/** Head and shoulders inside an ink ring of radius r. */
export function drawPortrait(
  ctx: Ctx,
  who: Figure,
  x: number,
  y: number,
  r: number,
  mood: Mood = 'calm',
  down = false
): void {
  const size = (r * 160) / 73;
  const image = portraitSheet(who, r, mood, down);
  ctx.save();
  if (down) ctx.globalAlpha *= 0.55;
  ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
  ctx.restore();
}
