// Vermin, beasts and oozes: low, winged, coiled or shapeless, so none of them
// can be taken for something that walks upright.

import { Figure, INK, Pen, Pose, wave } from './pen';

type Paint = Figure['paint'];

/** How far a body gathers (negative) or throws itself (positive). */
const surge = (o: Pose, back: number, forward: number, recoil = forward * 0.6): number =>
  -back * o.wind + forward * o.hit - recoil * o.hurt;

const slime: Paint = (p, o) => {
  const squash = o.act === 'walk' ? o.step * 0.14 : o.act === 'idle' ? wave(o.t) * 0.05 : 0;
  const tall = 1 - squash + o.wind * 0.45 - o.hit * 0.3 - o.hurt * 0.2;
  const wide = 1 + squash - o.wind * 0.22 + o.hit * 0.3 + o.hurt * 0.15;
  const x = o.hit * 7 - o.hurt * 3;
  const at = (...pts: number[]): number[] => pts.map((v, i) => (i % 2 ? v * tall : v * wide + x));
  p.poly('#62c24a', ...at(-18, -1, -16, -8, -12, -16, -5, -20, 1, -27, 4, -20, 11, -17, 16, -9, 19, -3, 14, 0, 7, -2, 1, 0, -8, -1, -13, 0));
  p.poly('#3c8a34', ...at(-18, -1, -16, -8, -12, -16, -5, -20, -9, -11, -9, -3, 7, -3, 19, -3, 14, 0, 7, -2, 1, 0, -8, -1, -13, 0));
  p.poly('#a6ec7c', ...at(-2, -18, 1, -23, 4, -17, 10, -14, 4, -15));
  // Its last meal, still being digested.
  p.gem('#d9e8b0', -5 * wide + x, -8 * tall, 4.4, 4);
  p.box('#d9e8b0', -6.4 * wide + x, -5 * tall, 4.6, 2.4);
  p.dot('#2c5a22', -6.4 * wide + x, -8.4 * tall, 1.3);
  p.dot('#2c5a22', -3 * wide + x, -8.2 * tall, 1.3);
  p.eye(INK.soot, 6 * wide + x, -10 * tall, 4, 4.4);
  p.eye(INK.soot, 12.6 * wide + x, -9 * tall, 3.2, 3.8);
  if (o.act === 'windup' || o.act === 'strike') p.poly(INK.soot, x + 4, -5 * tall, x + 15, -5 * tall, x + 10, Math.min(0, -5 * tall + 3 + o.hit * 4));
};

const slimeMini: Paint = (p, o) => {
  const hop = o.act === 'walk' ? [0, -5, -1, -3][o.f] : o.act === 'idle' ? o.bob : 0;
  const tall = 1 + o.wind * 0.4 - o.hit * 0.3;
  const x = surge(o, 3, 5);
  p.poly('#86dc68', x - 9, hop, x - 8, hop - 8 * tall, x - 3, hop - 12 * tall, x - 8, hop - 19 * tall, x + 2, hop - 15 * tall, x + 7, hop - 10 * tall, x + 10, hop - 2, x + 6, hop + 1, x - 5, hop + 1);
  p.poly('#4c9a3c', x - 9, hop, x - 8, hop - 8 * tall, x - 3, hop - 12 * tall, x - 4, hop - 4, x + 10, hop - 2, x + 6, hop + 1, x - 5, hop + 1);
  p.eye(INK.soot, x + 2.4, hop - 7 * tall, 3, 3.4);
  p.eye(INK.soot, x + 7, hop - 6.4 * tall, 2.4, 3);
};

const oozeBody = (p: Pen, lit: string, dim: string, pale: string, x: number, tall: number, lash: number): void => {
  // Three reaching columns out of one puddle.
  const col = (cx: number, h: number, lean: number, w: number): void => {
    p.poly(lit, cx - w, 0, cx - w * 0.6 + lean * 0.4, -h * tall * 0.55, cx + lean - w * 0.8, -h * tall, cx + lean, -h * tall - w * 0.7, cx + lean + w * 0.9, -h * tall + 1, cx + w * 0.6 + lean * 0.4, -h * tall * 0.55, cx + w, 0);
    p.gem(pale, cx + lean + 0.6, -h * tall + 0.6, w * 0.34, w * 0.34, 6);
  };
  col(x - 9, 24, -3, 4.4);
  col(x + 1, 30, 1, 5.4);
  col(x + 10, 17, 4 + lash, 4.2);
  p.poly(lit, x - 19, 1, x - 15, -6, x - 6, -9, x + 8, -8, x + 17, -5, x + 21, 1, x + 8, 2, x - 8, 1.4);
  p.poly(dim, x - 19, 1, x - 15, -6, x - 9, -4, x + 2, -3, x + 21, 1, x + 8, 2, x - 8, 1.4);
};

const deepOoze: Paint = (p, o) => {
  const x = surge(o, 2, 5);
  const tall = 1 + o.wind * 0.3 - o.hit * 0.22 - o.hurt * 0.25 + wave(o.t) * 0.05;
  oozeBody(p, '#42b596', '#226350', '#c4ffe8', x, tall, o.hit * 9 + (o.act === 'walk' ? o.step * 3 : 0));
  p.eye(INK.soot, x + 0.4, -20 * tall, 3.2, 3.8);
  p.eye(INK.soot, x + 5.4, -19.6 * tall, 2.6, 3.2);
};

const oozeMini: Paint = (p, o) => {
  const x = surge(o, 2, 5);
  const tall = 1 + o.wind * 0.35 - o.hit * 0.25 + wave(o.t) * 0.08;
  p.poly('#66d0b0', x - 11, 1, x - 8, -5, x - 6, -13 * tall, x - 3, -6, x + 1, -16 * tall, x + 4, -7, x + 8, -11 * tall, x + 8, -4, x + 12 + o.hit * 5, 1);
  p.poly('#347a66', x - 11, 1, x - 8, -5, x - 3, -3, x + 12 + o.hit * 5, 1);
  p.eye(INK.soot, x + 0.6, -6 * tall, 2.6, 3);
  p.eye(INK.soot, x + 4.8, -5.6 * tall, 2.2, 2.6);
};

const bat: Paint = (p, o) => {
  const beat = o.act === 'idle' || o.act === 'walk' ? [-1, 0, 1, 0][o.f] : o.act === 'windup' ? -1.5 : o.act === 'strike' ? 0.9 : 0.4;
  const x = surge(o, 4, 6);
  const y = -24 + wave(o.t) * 1.6 - o.wind * 4 + o.hit * 7;
  const wing = (side: 1 | -1, color: string): void => {
    const tipX = x + side * (19 - Math.abs(beat) * 2);
    const tipY = y - 3 + beat * 10;
    p.poly(
      color,
      x + side * 3, y - 3,
      x + side * 9, y - 8 + beat * 6,
      tipX, tipY,
      x + side * 15, y + 2 + beat * 6,
      x + side * 12, y - 1 + beat * 3,
      x + side * 9, y + 5 + beat * 3,
      x + side * 6.6, y + 1,
      x + side * 3, y + 5,
    );
  };
  wing(-1, '#6c4f98');
  wing(1, '#9674c8');
  p.gem('#8a6ab8', x, y, 5.6, 6.6);
  p.poly('#8a6ab8', x - 5, y - 4, x - 7.4, y - 13, x - 0.6, y - 6);
  p.poly('#8a6ab8', x + 1, y - 6, x + 8, y - 13, x + 5.4, y - 3);
  p.eye('#ffe25a', x + 0.4, y - 1.6, 3, 2);
  p.eye('#ffe25a', x + 4.6, y - 1.4, 2.6, 1.8);
  const gape = o.act === 'windup' || o.act === 'strike' ? 3.4 : 1.4;
  p.poly(INK.soot, x - 0.6, y + 2, x + 5.4, y + 1.8, x + 3, y + 2.4 + gape);
  p.poly(INK.white, x, y + 2, x + 1, y + 4.4, x + 2, y + 2);
  p.poly(INK.white, x + 3, y + 2, x + 4, y + 4.4, x + 5, y + 2);
};

const beetle: Paint = (p, o) => {
  const shell = '#d45c2c';
  const dim = '#86301a';
  const x = surge(o, 4, 7);
  const rear = o.wind * 6;
  const gait = o.act === 'walk' ? o.step * 2.6 : 0;
  // Six legs, knees high.
  for (const [hip, knee, foot, k] of [[-9, -17, -19, 1], [-2, -9, -9, -1], [5, 10, 11, 1]]) {
    p.line('#4a1c10', 2.4, x + hip, -8, x + knee + gait * k, -13, x + foot + gait * k, 0);
    p.line('#7a3018', 2.4, x + hip + 4, -7, x + knee + 6 - gait * k, -10, x + foot + 6 - gait * k, 0);
  }
  p.poly(shell, x - 16, -7, x - 13, -15, x - 5, -19 - rear * 0.3, x + 5, -17 - rear * 0.7, x + 9, -10 - rear, x + 3, -5, x - 10, -4);
  p.line(dim, 1.6, x - 13, -15, x - 4, -10, x + 6, -8 - rear * 0.8);
  p.poly(dim, x - 16, -7, x - 10, -4, x + 3, -5, x - 6, -8);
  // Glands that light the floor.
  p.gem(INK.ember, x - 8, -13, 3.2, 3, 6);
  p.gem(INK.flame, x - 8, -13, 1.6, 1.6, 6);
  p.gem(INK.ember, x + 1, -15 - rear * 0.6, 2.6, 2.4, 6);
  const hx = x + 12;
  const hy = -10 - rear + o.hurt * 2;
  p.gem(dim, hx, hy, 5, 4.6);
  const open = o.act === 'windup' ? 5 : o.act === 'strike' ? 0.6 : 2.4;
  for (const s of [-1, 1]) p.poly('#f0c48a', hx + 2, hy + s * 2, hx + 9, hy + s * (3 + open), hx + 13, hy + s * open * 0.4, hx + 8, hy + s * (0.6 + open));
  p.line('#4a1c10', 1.4, hx, hy - 4, hx + 4, hy - 11 - o.wind * 2, hx + 9, hy - 11);
  p.eye(INK.flame, hx + 1.4, hy - 1, 2.6, 1.8);
};

const cinderHound: Paint = (p, o) => {
  const coat = '#a8432c';
  const dim = '#66241a';
  const x = surge(o, 4, 7);
  const g = o.step * 5;
  const low = o.wind * 4;
  const y = -12 + o.bob * 0.8 + low;
  const lick = wave(o.t) * 2;
  p.bar(dim, x - 7, y, x - 10 - g, -1, 4.6, 2.4);
  p.bar(dim, x + 6, y, x + 7 + g, -1, 4, 2.4);
  // Flame for a tail, held up and back.
  p.flame(x - 13, y - 1, 8, 15, -7 + lick);
  p.poly(coat, x - 13, y - 3, x - 8, y - 7, x + 2, y - 7, x + 10, y - 4, x + 9, y + 3, x + 2, y + 1, x - 5, y + 4, x - 12, y + 3);
  p.bar(coat, x - 9, y + 1, x - 6 + g, -1, 5, 2.6);
  p.bar(coat, x + 6, y, x + 10 - g, -1, 4.4, 2.6);
  // A mane of fire down the neck.
  p.flame(x - 2, y - 5, 7, 8 + lick + o.wind * 9, -5);
  p.flame(x + 4, y - 4, 7, 10 - lick + o.wind * 9, -5);
  const hx = x + 12;
  const hy = y - 5 - o.wind * 6 + o.hit * 3;
  const gape = o.act === 'strike' ? 4.4 : o.act === 'windup' ? 3 : 0.6;
  p.poly(coat, hx - 5, hy - 3, hx - 1, hy - 5, hx + 9, hy - 1, hx + 9, hy + 1.4, hx, hy + 2, hx - 4, hy + 3);
  p.poly(dim, hx - 1, hy + 2.4, hx + 8, hy + 2 + gape, hx + 6, hy + 4 + gape, hx - 2, hy + 4.6);
  p.poly(dim, hx - 4, hy - 3, hx - 7, hy - 11, hx - 0.6, hy - 4.6);
  p.eye(INK.flame, hx + 1.6, hy - 2, 3, 2);
  if (gape > 1) p.poly(INK.flame, hx + 2, hy + 2, hx + 8, hy + 1.8, hx + 5, hy + 1.8 + gape * 0.8);
};

const salamander: Paint = (p, o) => {
  const hide = '#e2551f';
  const dim = '#8e2a10';
  const x = surge(o, 3, 4);
  const g = o.act === 'walk' ? o.step * 3.4 : 0;
  const sway = wave(o.t) * 2;
  // A tail that curls up behind.
  p.poly(hide, x - 8, -9, x - 18, -5 + sway * 0.3, x - 24, -10 + sway, x - 22, -17 + sway, x - 19, -12 + sway * 0.6, x - 17, -10, x - 8, -3);
  for (const [lx, k, c] of [[-7, 1, dim], [7, -1, dim], [-9, -1, hide], [5, 1, hide]] as const) {
    p.bar(c, x + lx, -7, x + lx + 4 + g * k, -1, 4.2, 3);
    p.poly(c, x + lx + 2 + g * k, -2, x + lx + 9 + g * k, 0, x + lx + 2 + g * k, 1);
  }
  const rear = o.wind * 9;
  p.poly(hide, x - 11, -11, x, -13 - rear * 0.3, x + 8, -15 - rear, x + 12, -9 - rear, x + 6, -4, x - 10, -3);
  p.poly(dim, x - 10, -3, x + 6, -4, x + 12, -9 - rear, x + 4, -7);
  // The ridge burns.
  for (const [fx, fh] of [[-8, 6], [-3, 8], [2, 7]]) p.flame(x + fx, -11 - rear * 0.25, 5, fh + o.wind * 4 + wave(o.t, fx / 9) * 1.5, -3);
  const hx = x + 14;
  const hy = -12 - rear - o.hurt * 2 + o.hit * 2;
  const gape = o.act === 'strike' ? 5 : o.act === 'windup' ? 2 + o.wind * 2 : 0.4;
  p.poly(hide, hx - 6, hy - 3, hx, hy - 6, hx + 8, hy - 3, hx + 9, hy, hx - 2, hy + 1, hx - 5, hy + 3);
  p.poly(dim, hx - 2, hy + 1, hx + 8, hy + 1 + gape, hx + 5, hy + 3 + gape, hx - 4, hy + 4);
  p.eye(INK.flame, hx + 1, hy - 3, 3.4, 2.4);
  if (o.act === 'windup' || o.act === 'strike') {
    p.gem(INK.ember, hx + 9, hy + 1 + gape * 0.5, 2.4 + o.wind * 2, 2.4 + o.wind * 2);
    p.dot(INK.flame, hx + 9, hy + 1 + gape * 0.5, 1.2 + o.wind);
  }
};

const brine: Paint = (p, o) => {
  const lit = '#3f8fae';
  const dim = '#1f566e';
  const foam = '#d4f2fb';
  const sway = wave(o.t) * 2.4;
  const x = surge(o, 5, 8);
  // The pool it stands out of.
  p.poly(dim, -17, 0, -11, -4, -2, -3, 8, -5, 17, -1, 12, 2, -2, 1, -10, 2);
  for (const [sx, sy] of [[-15, -5], [14, -6], [-9, -8]]) p.poly(foam, sx, sy + wave(o.t, sx / 20) * 2, sx + 2, sy + 3, sx - 1, sy + 3.4);
  // One long coil of water rearing up in an S.
  const top = -37 - o.wind * 5 + o.hit * 9 + o.hurt * 5;
  p.poly(lit, -8, -2, -12 - sway, -13, -7, -22, 1 + x * 0.3, -25, 0 + x * 0.6, -30, -5 + x * 0.8, -33, 2 + x, top - 5, 10 + x, top - 2, 9 + x, top + 5, 5 + x * 0.8, top + 4, 8 + x * 0.6, -25, 6 + sway * 0.4, -18, -1, -14, 0, -9, 7, -2);
  p.poly(dim, -8, -2, -12 - sway, -13, -7, -22, 1 + x * 0.3, -25, -3, -18, -5, -11, -1, -2);
  // Head: a narrow jaw and a crest of spray.
  const hx = 7 + x;
  const hy = top;
  p.poly(lit, hx - 4, hy - 5, hx + 4, hy - 4, hx + 13, hy, hx + 3, hy + 1, hx - 2, hy + 3);
  const gape = o.act === 'windup' || o.act === 'strike' ? 5 : 2;
  p.poly(dim, hx + 1, hy + 1, hx + 11, hy + 1 + gape, hx + 1, hy + 4);
  p.poly(foam, hx - 4, hy - 4, hx - 12, hy - 9 + sway, hx - 6, hy, hx - 11, hy + 3, hx - 3, hy + 3);
  p.eye(foam, hx + 3, hy - 2, 3.6, 2.4);
  if (o.act === 'windup') p.gem(foam, hx + 14, hy + 1, 2 + o.wind * 2.4, 2 + o.wind * 2.4);
};

const bloat: Paint = (p, o) => {
  const hide = '#8a5642';
  const dim = '#55302a';
  const swell = 1 + o.wind * 0.3 + o.hit * 0.45 + (o.act === 'idle' ? wave(o.t) * 0.05 : 0);
  const x = surge(o, 0, 3);
  const g = o.step * 2.6;
  p.bar(dim, x - 6, -6, x - 8 - g, -1, 5, 4);
  p.bar(dim, x + 6, -6, x + 8 + g, -1, 5, 4);
  const cy = -4 - 14 * swell;
  p.gem(hide, x, cy, 15.5 * swell, 14 * swell, 10, 0.3);
  p.poly(dim, x - 15 * swell, cy, x - 10 * swell, cy + 10 * swell, x + 2, cy + 14 * swell, x - 6 * swell, cy + 3);
  // The seams that are about to give.
  const glow = o.act === 'windup' || o.act === 'strike' ? INK.flame : INK.ember;
  const w = 1.6 + o.wind * 1.4;
  p.line(glow, w, x - 2, cy - 13 * swell, x + 1, cy - 6, x - 4, cy - 1, x - 1, cy + 8 * swell);
  p.line(glow, w, x + 1, cy - 6, x + 8 * swell, cy - 4);
  p.line(glow, w, x - 4, cy - 1, x - 11 * swell, cy - 3);
  // A small mean face high on the sack, and a fuse of smoke.
  p.eye(INK.flame, x + 5 * swell, cy - 8 * swell, 3.6, 2.4);
  p.eye(INK.flame, x + 11 * swell, cy - 6 * swell, 2.8, 2);
  p.poly(dim, x - 3, cy - 14 * swell, x + 1, cy - 20 * swell, x + 4, cy - 14 * swell);
  p.flame(x + 1, cy - 19 * swell, 5, 7 + o.wind * 5, wave(o.t) * 3);
};

const wisp: Paint = (p, o) => {
  const sway = wave(o.t) * 2.6;
  const x = surge(o, 4, 8);
  const y = -20 + wave(o.t, 0.25) * 2 - o.wind * 3;
  const s = 1 + o.wind * 0.35 - o.hurt * 0.3;
  p.poly('#e8ee86', x + sway * 1.6 - 2 - o.hit * 12, y - 22 * s, x - 2, y - 11 * s, x + 6 * s, y - 6, x + 9 * s, y + 1, x + 5 * s, y + 8, x - 3 * s, y + 9, x - 9 * s, y + 3, x - 7 * s, y - 5, x - 5 - o.hit * 6, y - 8);
  p.poly('#fffbe0', x + sway * 0.6 - 1 - o.hit * 4, y - 13 * s, x + 5 * s, y - 1, x + 2, y + 6, x - 5 * s, y + 3, x - 3, y - 4);
  p.eye(INK.soot, x - 1, y, 2.4, 3.6);
  p.eye(INK.soot, x + 3.6, y + 0.4, 2.2, 3.2);
  for (let i = 0; i < 3; i++) {
    const t = (o.t + i / 3) % 1;
    p.gem('#e8ee86', x - 8 + i * 6 + wave(t) * 3, y + 11 + t * 9, 2.2 - t * 1.4, 2.8 - t * 1.6, 4, 0);
  }
};

const motes: Paint = (p, o) => {
  const gather = 1 - o.wind * 0.45 + o.hit * 0.35 + o.hurt * 0.5;
  const x = surge(o, 3, 9);
  const y = -22 - o.wind * 2;
  // Splinters of light wheeling round a centre that is not there.
  const bits = [[0, -12, 4.6], [11, -5, 3.4], [9, 8, 4], [-4, 11, 3], [-12, 3, 4.2], [-8, -8, 3], [2, -1, 5], [15, 3, 2.4], [-15, -6, 2.2]];
  bits.forEach(([bx, by, r], i) => {
    const a = o.t * Math.PI * 2 * (i % 2 ? 1 : -1) * 0.25;
    const cx = x + (bx * Math.cos(a) - by * Math.sin(a)) * gather;
    const cy = y + (bx * Math.sin(a) + by * Math.cos(a)) * gather;
    p.poly(i === 6 ? INK.white : '#cfdcff', cx, cy - r, cx + r * 0.34, cy - r * 0.34, cx + r, cy, cx + r * 0.34, cy + r * 0.34, cx, cy + r, cx - r * 0.34, cy + r * 0.34, cx - r, cy, cx - r * 0.34, cy - r * 0.34);
  });
  p.eye('#3a4a8a', x + 0.6, y - 1.4, 2.6, 2);
  p.eye('#3a4a8a', x + 5, y - 1, 2.2, 1.8);
};

const croaker: Paint = (p, o) => {
  const hide = '#bc5670';
  const dim = '#76304a';
  const belly = '#f0b0c0';
  const hop = o.act === 'walk' ? [0, -7, -2, -5][o.f] : 0;
  const x = surge(o, 3, 7);
  const puff = o.wind * 4 + (o.act === 'idle' ? wave(o.t) * 0.8 : 0);
  // Great folded back legs.
  p.bar(dim, x - 6, -9 + hop, x - 19, -13 + hop * 0.4, 8, 4.6);
  p.bar(dim, x - 19, -13 + hop * 0.4, x - 13, -2, 4.6, 3);
  p.poly(dim, x - 17, -2, x - 6, 0, x - 17, 1);
  p.poly(hide, x - 13, -6 + hop, x - 8, -18 + hop, x + 3, -22 + hop, x + 13, -17 + hop, x + 17, -10 + hop, x + 9, -3 + hop, x - 6, -2 + hop);
  p.gem(belly, x + 8, -8 + hop, 7 + puff, 5 + puff);
  for (const [fx, fy] of [[-7, -16], [-2, -12], [-9, -9]]) p.gem(dim, x + fx, fy + hop, 1.8, 1.8, 6);
  // Eye stalks: one high, one crooked.
  p.bar(hide, x + 1, -20 + hop, x - 2, -28 + hop - o.wind * 3, 4, 2.4);
  p.gem(INK.white, x - 2, -29 + hop - o.wind * 3, 4, 4);
  p.eye(INK.soot, x - 0.6, -29 + hop - o.wind * 3, 2, 4);
  p.bar(hide, x + 9, -18 + hop, x + 14, -25 + hop, 4, 2.4);
  p.gem(INK.white, x + 14, -26 + hop, 3.4, 3.4);
  p.eye(INK.soot, x + 15.2, -26 + hop, 1.8, 3.4);
  const gape = o.act === 'strike' ? 6 : o.act === 'windup' ? 3 : 1;
  p.poly(INK.soot, x + 3, -13 + hop, x + 17, -11 + hop, x + 9, -11 + hop + gape);
  if (o.act === 'strike') p.line('#ff8aa8', 3, x + 10, -10 + hop, x + 24 + o.hit * 6, -13 + hop);
  p.bar(hide, x + 8, -6 + hop, x + 13, -1, 4.4, 3);
  p.poly(hide, x + 10, -2, x + 19, 0, x + 10, 1);
};

const gargoyle: Paint = (p, o) => {
  const stone = '#a3a6b4';
  const dim = '#62657a';
  const beat = o.act === 'idle' || o.act === 'walk' ? [-1, 0, 1, 0][o.f] : o.act === 'windup' ? -1.3 : o.act === 'strike' ? 1 : 0.3;
  const x = surge(o, 4, 8);
  const y = -24 + wave(o.t) * 1.2 - o.wind * 4 + o.hit * 6;
  // Angular stone wings, hard-cornered, held higher than the head.
  const wing = (side: 1 | -1, color: string): void => {
    p.poly(
      color,
      x + side * 4, y - 4,
      x + side * 11, y - 19 + beat * 5,
      x + side * 22, y - 12 + beat * 9,
      x + side * 17, y - 9 + beat * 8,
      x + side * 21, y - 2 + beat * 8,
      x + side * 14, y - 3 + beat * 5,
      x + side * 13, y + 4 + beat * 3,
      x + side * 5, y + 3,
    );
  };
  wing(-1, dim);
  wing(1, stone);
  p.poly(stone, x - 7, y - 5, x + 4, y - 7, x + 8, y - 1, x + 4, y + 8, x - 4, y + 8);
  p.poly(dim, x - 7, y - 5, x - 1, y, x - 4, y + 8);
  p.line(dim, 3, x - 3, y + 7, x - 9, y + 12, x - 8, y + 17);
  p.line(stone, 3.4, x + 3, y + 7, x + 8, y + 11, x + 6, y + 17);
  p.poly(INK.bone, x + 6, y + 15, x + 11, y + 19, x + 5, y + 18);
  p.bar(stone, x - 4, y + 5, x - 15, y + 12 + wave(o.t) * 2, 3.4, 1.2);
  const hx = x + 5;
  const hy = y - 9 + o.hurt * -2;
  p.poly(stone, hx - 5, hy - 3, hx, hy - 6, hx + 6, hy - 3, hx + 8, hy + 2, hx + 2, hy + 5, hx - 4, hy + 3);
  p.poly(dim, hx - 4, hy - 3, hx - 8, hy - 12, hx - 0.6, hy - 5);
  p.poly(stone, hx + 1.6, hy - 5.4, hx + 5.6, hy - 13, hx + 5.4, hy - 3);
  p.eye(INK.ember, hx + 0.6, hy - 1.4, 3, 2);
  p.eye(INK.ember, hx + 4.8, hy - 1, 2.6, 1.8);
  p.poly(INK.soot, hx, hy + 2, hx + 7, hy + 1.6, hx + 3.6, hy + 3 + o.wind * 2 + o.hit * 2);
  p.bar(stone, x + 3, y - 3, x + 13 + o.hit * 3 - o.wind * 6, y + 2 - o.wind * 12, 4, 2.6);
};

const figure = (id: string, w: number, h: number, death: Figure['death'], paint: Paint, extra: Partial<Figure> = {}): Figure => ({
  id: `mob:${id}`,
  w,
  h,
  death,
  paint,
  ...extra,
});

export const BEASTS: Readonly<Record<string, Figure>> = {
  slime: figure('slime', 30, 42, 'melt', slime),
  'slime-mini': figure('slime-mini', 18, 32, 'melt', slimeMini),
  'deep-ooze': figure('deep-ooze', 34, 48, 'melt', deepOoze),
  'ooze-mini': figure('ooze-mini', 22, 26, 'melt', oozeMini),
  bat: figure('bat', 30, 52, 'fall', bat, { hover: true }),
  'fire-beetle': figure('fire-beetle', 34, 30, 'melt', beetle),
  'cinder-hound': figure('cinder-hound', 34, 46, 'melt', cinderHound),
  salamander: figure('salamander', 36, 40, 'melt', salamander),
  'brine-weird': figure('brine-weird', 32, 56, 'melt', brine),
  'cinder-bloat': figure('cinder-bloat', 30, 60, 'scatter', bloat),
  'lantern-wisp': figure('lantern-wisp', 26, 48, 'scatter', wisp, { hover: true }),
  'mote-swarm': figure('mote-swarm', 30, 44, 'scatter', motes, { hover: true }),
  'chaos-croaker': figure('chaos-croaker', 34, 42, 'melt', croaker),
  gargoyle: figure('gargoyle', 34, 56, 'fall', gargoyle, { hover: true }),
};
