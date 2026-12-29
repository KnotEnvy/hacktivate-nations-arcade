// The five who hold the road. Each stands twice a traveller's height, feet at
// (0, 0), facing left toward the lanterns.

import type { EnemyLook } from '../content/enemies';
import { drawFigure, paperLantern } from './heroes';
import { blot, brush, circle, type Ctx, type Point } from './paint';
import { LINE, stroke, wash } from './rig';

export type BossLook = Extract<EnemyLook, 'heron' | 'stag' | 'warden' | 'mothmother' | 'keeper'>;

export const isBossLook = (look: EnemyLook): look is BossLook => look in BOSS_EYES;

/** Where each pair of eyes burns, from the feet. */
export const BOSS_EYES: Record<BossLook, Array<[number, number, number]>> = {
  heron: [[-47, -216, 3.6]],
  stag: [[-78, -172, 4]],
  warden: [[-11, -192, 4.4], [11, -192, 4.4]],
  mothmother: [[-10, -168, 5.5], [10, -168, 5.5]],
  keeper: [],
};

/** A limb that narrows along its joints, edged like a single loaded stroke. */
function taper(ctx: Ctx, joints: readonly Point[], widths: readonly number[], color: string, seed: number): void {
  const left: Point[] = [];
  const right: Point[] = [];
  joints.forEach((p, i) => {
    const a = joints[Math.max(0, i - 1)];
    const b = joints[Math.min(joints.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n: Point = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    const w = widths[i] / 2;
    left.push([p[0] + n[0] * w, p[1] + n[1] * w]);
    right.push([p[0] - n[0] * w, p[1] - n[1] * w]);
  });
  const ring = [left[0], ...left, left[left.length - 1], right[right.length - 1], ...right.reverse(), right[right.length - 1]];
  wash(ctx, ring, color, { seed, line: 2.6, lamp: -1, pool: 0.5 });
}

function heron(ctx: Ctx): void {
  for (const [rx, a] of [[46, 0.5], [74, 0.3], [104, 0.18]] as const) {
    ctx.strokeStyle = `rgba(196,214,236,${a})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(4, -2, rx, rx * 0.11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // One leg folded, one standing: it has been still a very long time.
  taper(ctx, [[30, -94], [52, -66], [30, -54]], [10, 6, 4], '#8a7f8c', 1);
  stroke(ctx, [[30, -54], [20, -46], [12, -46]], 3, LINE, 2);
  taper(ctx, [[6, -92], [18, -50], [4, -5]], [12, 6, 5], '#a99ca6', 3);
  for (const [x, y] of [[-20, -1], [-10, 3], [20, -1]] as Point[]) stroke(ctx, [[4, -6], [(4 + x) / 2, -5], [x, y]], 3.4, '#8a7f8c', 4 + x);

  wash(ctx, [[-36, -112], [-30, -134], [-6, -144], [30, -138], [66, -116], [112, -72], [112, -72], [62, -82], [26, -80], [-12, -86], [-32, -96]], '#dcd7e6', { seed: 11, line: 3, lamp: -1, pool: 0.6 });
  for (let k = 0; k < 6; k++) {
    stroke(ctx, [[18 + k * 9, -116 + k * 6], [62 + k * 11, -92 + k * 8], [112 + k * 7, -70 + k * 9]], 12 - k, k % 2 ? '#4a4668' : '#2b2846', 20 + k, 0.8);
  }
  wash(ctx, [[-20, -132], [12, -142], [52, -124], [96, -86], [68, -92], [76, -72], [46, -90], [46, -70], [18, -94], [-14, -108]], '#8d87aa', { seed: 12, line: 2.6, lamp: -1, folds: [[[-4, -126], [28, -112], [64, -92]], [[-8, -116], [18, -100], [46, -82]], [[10, -134], [44, -116], [82, -92]]] });

  const neck: Point[] = [[-22, -116], [-52, -132], [-58, -152], [-40, -172], [-22, -190], [-24, -208], [-36, -215]];
  taper(ctx, neck, [34, 24, 18, 15, 13, 13, 16], '#e8e4ee', 13);
  wash(ctx, [[-52, -224], [-36, -228], [-24, -220], [-26, -208], [-40, -204], [-54, -210]], '#efecf4', { seed: 14, line: 2.6, lamp: -1, pool: 0.3 });
  wash(ctx, [[-52, -220], [-52, -220], [-128, -194], [-128, -194], [-52, -208], [-52, -208]], '#e6a854', { seed: 15, line: 2.4, lamp: -1 });
  stroke(ctx, [[-54, -215], [-84, -206], [-114, -198]], 1.6, LINE, 16);
  stroke(ctx, [[-52, -220], [-36, -222], [-18, -226], [10, -226], [34, -212]], 7, '#14111f', 17, 0.9);
  stroke(ctx, [[-34, -225], [-6, -240], [26, -234]], 3.6, '#14111f', 18, 0.9);
  stroke(ctx, [[-52, -168], [-44, -150], [-48, -134]], 2.4, '#5a5478', 19, 1);
}

function stag(ctx: Ctx): void {
  const hide = '#3d3140';
  const farHide = '#261e2a';
  const hoof = (x: number) => wash(ctx, [[x - 7, -10], [x + 4, -10], [x + 7, 0], [x - 11, 0]], '#0f0b10', { seed: 40 + x, line: 2, lamp: -1 });
  // Far legs, then the body, then the near legs: the classic deer stance.
  taper(ctx, [[-16, -100], [-10, -56], [-18, -30], [-16, -6]], [20, 9, 7, 6], farHide, 31);
  hoof(-16);
  taper(ctx, [[58, -102], [50, -70], [76, -46], [68, -6]], [26, 12, 8, 6], farHide, 32);
  hoof(68);
  stroke(ctx, [[82, -118], [98, -122], [102, -108]], 9, '#d8cfc0', 33, 0.8);

  wash(ctx, [[-52, -122], [-30, -140], [4, -132], [40, -132], [74, -134], [90, -116], [86, -94], [66, -82], [34, -88], [4, -74], [-28, -68], [-52, -86]], hide, { seed: 34, line: 3.4, lamp: -1, folds: [[[-38, -124], [-30, -100], [-36, -80]], [[58, -128], [70, -108], [58, -86]]] });

  // Hollow: the flank is open, ribs standing over a banked ember.
  wash(ctx, [[-22, -106], [-4, -122], [30, -118], [46, -104], [32, -90], [4, -84], [-16, -90]], '#12080c', { seed: 35, line: 2.4, lamp: -1, pool: 0 });
  const fire = ctx.createRadialGradient(8, -98, 2, 8, -98, 34);
  fire.addColorStop(0, 'rgba(255,214,140,0.95)');
  fire.addColorStop(0.35, 'rgba(255,120,40,0.75)');
  fire.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.fillStyle = fire;
  ctx.beginPath();
  ctx.ellipse(10, -102, 33, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const x of [-12, 1, 14, 27, 38]) {
    stroke(ctx, [[x + 2, -122 + Math.abs(x - 12) * 0.12], [x - 6, -104], [x + 1, -86 - Math.abs(x - 12) * 0.14]], 4.6, '#2a2028', 36 + x, 0.4);
  }

  taper(ctx, [[-38, -96], [-44, -56], [-48, -30], [-44, -7]], [26, 11, 8, 7], hide, 41);
  hoof(-44);
  taper(ctx, [[62, -100], [38, -66], [66, -40], [52, -7]], [34, 14, 9, 7], hide, 42);
  hoof(52);

  wash(ctx, [[-52, -112], [-62, -140], [-70, -166], [-78, -180], [-58, -190], [-40, -168], [-24, -140], [-8, -126], [-32, -108]], hide, { seed: 43, line: 3, lamp: -1, folds: [[[-58, -168], [-46, -148], [-36, -122]]] });
  // Breast ruff.
  for (let k = 0; k < 5; k++) stroke(ctx, [[-54 + k * 3, -132 + k * 9], [-60 + k * 5, -116 + k * 10], [-48 + k * 4, -104 + k * 9]], 4, '#8d7f8c', 44 + k, 1);

  // Antlers: two heavy beams with tines, the far one a shade darker.
  const antler = (beam: Point[], tines: Point[][], color: string, seed: number) => {
    taper(ctx, beam, beam.map((_, i) => 10 - i * (7 / (beam.length - 1))), color, seed);
    tines.forEach((t, i) => taper(ctx, t, [6.5, 4, 1.4], color, seed + 2 + i));
  };
  antler(
    [[-60, -184], [-42, -206], [-16, -214], [4, -228], [22, -252]],
    [[[-46, -202], [-44, -220], [-52, -236]], [[-18, -214], [-14, -232], [-22, -250]], [[2, -226], [22, -228], [44, -222]]],
    '#a8987e',
    50
  );
  antler(
    [[-72, -186], [-88, -204], [-90, -226], [-78, -240], [-70, -256]],
    [[[-82, -200], [-102, -204], [-118, -220]], [[-90, -222], [-110, -234], [-116, -252]], [[-82, -236], [-62, -234], [-48, -246]]],
    '#ddd0b4',
    60
  );
  for (const [x, y] of [[-118, -222], [-116, -254], [-48, -248], [22, -254], [44, -224], [-52, -238]] as Point[]) {
    blot(ctx, x, y, 5, 7, 'rgba(255,128,44,0.55)', x, 0.3);
    circle(ctx, x, y, 2.4, '#ffd08a');
  }

  // A long, fine head, lowered to look down the road.
  wash(ctx, [[-64, -190], [-82, -188], [-104, -172], [-122, -160], [-122, -148], [-110, -146], [-90, -154], [-74, -156], [-60, -170]], '#4a3a49', { seed: 70, line: 3, lamp: -1, pool: 0.4 });
  blot(ctx, -118, -153, 6, 5, '#0f0b10', 71, 0.1);
  stroke(ctx, [[-116, -147], [-106, -148], [-94, -154]], 2, LINE, 72);
  stroke(ctx, [[-98, -172], [-84, -168], [-70, -176]], 2.4, '#b9a890', 73);
  wash(ctx, [[-64, -186], [-50, -198], [-28, -200], [-28, -200], [-44, -184], [-58, -176]], '#4a3a49', { seed: 74, line: 2.4, lamp: -1 });
  stroke(ctx, [[-56, -185], [-44, -192], [-34, -196]], 3.4, '#a0706a', 75);

  for (const [x, y, r] of [[2, -134, 2.6], [30, -146, 1.8], [-18, -150, 1.6], [52, -122, 2.2], [20, -168, 1.4], [70, -158, 1.8], [-6, -66, 1.6], [34, -60, 2]] as const) {
    blot(ctx, x, y, r * 2.4, r * 2.4, 'rgba(255,120,40,0.3)', x + 80, 0.3);
    circle(ctx, x, y, r, '#ffbe6e');
  }
}

function warden(ctx: Ctx): void {
  const stone = '#5d5a62';
  for (const side of [-1, 1]) {
    wash(ctx, [[side * 26, -30], [side * 66, -30], [side * 72, -4], [side * 78, 0], [side * 20, 0], [side * 24, -6]], '#4a4750', { seed: 80 + side, line: 3, lamp: -1 });
  }
  // The bell is the body.
  wash(ctx, [[-36, -178], [36, -178], [56, -150], [62, -100], [68, -62], [90, -30], [92, -18], [92, -18], [30, -12], [-30, -12], [-92, -18], [-92, -18], [-90, -30], [-68, -62], [-62, -100], [-56, -150]], '#7d6434', { seed: 82, line: 4, lamp: -1, folds: [[[-34, -160], [-44, -100], [-52, -34]], [[36, -158], [46, -96], [58, -38]]] });
  for (const [y, w] of [[-148, 58], [-58, 70], [-30, 90]] as const) {
    brush(ctx, [[-w, y], [0, y + 8], [w, y]], 9, LINE, 83 + y, 0);
    brush(ctx, [[-w + 2, y - 1], [0, y + 7], [w - 2, y - 1]], 5, '#c9a35a', 84 + y, 0.5);
  }
  for (let k = -3; k <= 3; k++) circle(ctx, k * 17, -135 + Math.abs(k) * -0.6, 5, '#b8954e');
  // A crack that glows: where the lines go in.
  const crack: Point[] = [[6, -140], [-6, -118], [10, -100], [-4, -82], [8, -66], [2, -48]];
  brush(ctx, crack, 9, '#1c1008', 90, 0);
  brush(ctx, crack, 3.6, '#ffb25a', 91, 0.4);
  // Red cord and seal.
  brush(ctx, [[-48, -112], [-16, -96], [-26, -76]], 5, '#c8452f', 92, 0.7);
  wash(ctx, [[-44, -76], [-12, -76], [-14, -42], [-46, -44]], '#dcc99a', { seed: 93, line: 2.4, lamp: -1 });
  for (const y of [-68, -60, -52]) brush(ctx, [[-38, y], [-28, y + 2], [-20, y - 1]], 3, '#a8321f', 94 + y, 0);

  // Arms like quarried pillars.
  for (const side of [-1, 1]) {
    blot(ctx, side * 66, -158, 30, 26, LINE, 95 + side, 0.1);
    wash(ctx, [[side * 44, -176], [side * 80, -180], [side * 96, -156], [side * 82, -134], [side * 52, -136]], stone, { seed: 96 + side, line: 3.4, lamp: -1 });
  }
  taper(ctx, [[-78, -152], [-112, -118], [-112, -72]], [34, 28, 32], stone, 100);
  wash(ctx, [[-136, -76], [-104, -86], [-90, -64], [-94, -38], [-120, -32], [-140, -48]], '#6b6872', { seed: 101, line: 3.6, lamp: -1 });
  for (const y of [-66, -55, -44]) stroke(ctx, [[-138, y], [-124, y + 2], [-112, y]], 2.4, LINE, 102 + y);
  taper(ctx, [[78, -152], [112, -124], [88, -96]], [34, 26, 28], stone, 103);
  // The striker: a slung timber.
  taper(ctx, [[30, -92], [86, -96], [140, -100]], [26, 28, 26], '#6b4a30', 104);
  for (const x of [46, 124]) brush(ctx, [[x, -108], [x + 3, -96], [x, -82]], 6, '#c8452f', 105 + x, 0);
  wash(ctx, [[76, -112], [102, -112], [108, -90], [92, -78], [74, -86]], '#6b6872', { seed: 106, line: 3, lamp: -1 });

  wash(ctx, [[-30, -176], [-28, -206], [-12, -222], [12, -222], [28, -206], [30, -176], [0, -168]], '#3d3a46', { seed: 107, line: 3.6, lamp: -1 });
  wash(ctx, [[-20, -200], [20, -200], [18, -184], [0, -180], [-18, -184]], '#0d0a12', { seed: 108, line: 1.6, pool: 0 });
  brush(ctx, [[-34, -212], [0, -232], [34, -212]], 9, '#4a3a22', 109, 0.6);
  circle(ctx, 0, -232, 7, '#c9a35a');
}

function mothmother(ctx: Ctx): void {
  for (const side of [-1, 1]) {
    const m = (pts: Point[]): Point[] => pts.map(([x, y]) => [x * side, y]);
    wash(ctx, m([[10, -144], [50, -212], [104, -236], [162, -226], [172, -190], [150, -168], [154, -146], [112, -134], [66, -120], [16, -118]]), '#8f80ae', { seed: 110 + side, line: 3, lamp: -1, folds: [m([[14, -136], [70, -186], [150, -214]]), m([[16, -130], [80, -160], [156, -178]]), m([[16, -124], [70, -132], [130, -142]])] });
    wash(ctx, m([[12, -116], [70, -112], [124, -84], [136, -54], [112, -34], [96, -48], [80, -26], [52, -46], [24, -84]]), '#65588c', { seed: 112 + side, line: 3, lamp: -1, folds: [m([[16, -108], [70, -82], [116, -52]]), m([[20, -100], [50, -74], [76, -36]])] });
    // Eyespots that watch from the wings.
    const [ex, ey] = [side * 108, -184];
    for (const [r, c] of [[27, LINE], [21, '#e8b15a'], [13, '#7a2f3a'], [8, LINE]] as const) blot(ctx, ex, ey, r, r * 1.06, c, 114 + r + side, 0.07);
    circle(ctx, ex - 3, ey - 3, 2.6, '#fff2d0');
    blot(ctx, side * 92, -64, 11, 11, LINE, 115 + side, 0.1);
    blot(ctx, side * 92, -64, 6, 6, '#e8dcf4', 116 + side, 0.1);
    for (let k = 0; k < 7; k++) circle(ctx, side * (62 + k * 16), -222 + Math.abs(k - 4) * 3 + k * 2, 3, 'rgba(255,226,170,0.75)');
    for (const k of [0, 1, 2]) stroke(ctx, [[side * 14, -112 + k * 16], [side * (38 + k * 6), -100 + k * 20], [side * (34 + k * 10), -70 + k * 24]], 4.4, LINE, 118 + k + side);
    // Feathered antennae.
    const spine: Point[] = [[side * 9, -182], [side * 24, -224], [side * 56, -248], [side * 90, -248]];
    stroke(ctx, spine, 4, '#d8cce8', 130 + side);
    for (let k = 0; k < 9; k++) {
      const x = side * (16 + k * 8.4);
      const y = -206 - Math.sin((k / 8) * 1.9) * 42;
      stroke(ctx, [[x, y], [x + side * 2, y + 8], [x + side * 8, y + 13]], 2.2, '#c6b8dc', 132 + k);
    }
  }
  // Abdomen lit from inside, like a lantern of its own.
  wash(ctx, [[-20, -106], [20, -106], [30, -76], [20, -40], [0, -20], [-20, -40], [-30, -76]], '#4a3050', { seed: 140, line: 3, lamp: -1 });
  for (const [y, w] of [[-86, 27], [-66, 27], [-47, 19]] as const) {
    brush(ctx, [[-w, y], [0, y + 7], [w, y]], 8, '#ffb45f', 141 + y, 0.6);
    brush(ctx, [[-w, y + 6], [0, y + 13], [w, y + 6]], 3, LINE, 142 + y, 0);
  }
  blot(ctx, 0, -130, 30, 34, '#c9bcd8', 143, 0.22);
  blot(ctx, 4, -124, 24, 26, 'rgba(70,52,92,0.4)', 144, 0.3);
  for (let k = 0; k < 44; k++) {
    const a = (k / 44) * Math.PI * 2;
    const x = Math.cos(a) * 26;
    const y = -130 + Math.sin(a) * 31;
    stroke(ctx, [[x * 0.8, -130 + (y + 130) * 0.8], [x, y], [x * 1.24, -126 + (y + 130) * 1.2]], 3.4, k % 3 ? '#e4dcee' : '#8d7fae', 145 + k, 0.5);
  }
  wash(ctx, [[-22, -174], [-10, -186], [10, -186], [22, -174], [20, -156], [0, -148], [-20, -156]], '#b8aacc', { seed: 190, line: 3, lamp: -1 });
  blot(ctx, -10, -168, 9, 10, LINE, 191, 0.08);
  blot(ctx, 10, -168, 9, 10, LINE, 192, 0.08);
}

function keeper(ctx: Ctx): void {
  // An unclosed circle of ink behind her: grief that goes round.
  const ring: Point[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = -1.2 + (i / 40) * Math.PI * 1.86;
    ring.push([Math.cos(a) * 118, -138 + Math.sin(a) * 112]);
  }
  brush(ctx, ring, 26, 'rgba(128,100,196,0.55)', 200, 1);
  brush(ctx, ring, 8, 'rgba(206,188,255,0.4)', 201, 1);
  blot(ctx, 0, -100, 74, 104, 'rgba(16,10,30,0.8)', 202, 0.16);
  for (const [x, y, x2, y2] of [[-40, -110, -156, -128], [42, -116, 158, -150], [-44, -60, -150, -36], [48, -66, 160, -48], [-30, -30, -96, 4], [34, -34, 110, 6], [-26, -150, -112, -214], [30, -154, 104, -224]]) {
    stroke(ctx, [[x, y], [(x + x2) / 2, (y + y2) / 2 - 24], [x2, y2]], 24, 'rgba(14,9,28,0.92)', 203 + x, 1);
  }
  wash(ctx, [[-22, -170], [22, -170], [64, -118], [96, -30], [118, 2], [70, -16], [44, 8], [12, -18], [-18, 8], [-52, -14], [-116, 4], [-90, -34], [-62, -116]], '#1f1836', { seed: 210, line: 3, lamp: -1, folds: [[[-20, -150], [-44, -80], [-70, -10]], [[18, -148], [40, -82], [72, -12]], [[0, -120], [-6, -60], [-2, -10]]] });

  ctx.save();
  ctx.scale(-1, 1);
  drawFigure(ctx, 'ysolde', 0, -6, 1.42, 'fierce', { pose: 'attack' });
  ctx.restore();

  for (const [x, y, r] of [[-132, -168, 12], [128, -196, 10], [140, -86, 13], [-140, -72, 9], [-70, -236, 8]] as const) {
    blot(ctx, x, y, r * 2.2, r * 2.4, 'rgba(120,96,190,0.28)', x, 0.3);
    paperLantern(ctx, x, y, r, false);
  }
}

export function paintBoss(ctx: Ctx, look: BossLook): void {
  switch (look) {
    case 'heron':
      return heron(ctx);
    case 'stag':
      return stag(ctx);
    case 'warden':
      return warden(ctx);
    case 'mothmother':
      return mothmother(ctx);
    case 'keeper':
      return keeper(ctx);
  }
}
