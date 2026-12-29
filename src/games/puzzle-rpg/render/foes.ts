// What the dark throws up: ink creatures with lamplit eyes. Each is painted
// once with its base at (0, 0) and about 100 units tall at size 1.

import type { EnemyLook } from '../content/enemies';
import { blot, brush, circle, grainInto, poly, sheet, type Ctx, type Point } from './paint';

const BODY = '#0c0a12';
const WASH = 'rgba(58,48,86,0.55)';
const RIM = '#6c5f94';

/** Eye positions per look, drawn live so creatures can blink and glare. */
export const EYES: Record<EnemyLook, Array<[number, number, number]>> = {
  blot: [[-10, -38, 5], [11, -40, 5]],
  reed: [[-6, -62, 3.6], [7, -63, 3.6]],
  toad: [[-23, -55, 6], [23, -55, 6]],
  heron: [[15, -108, 4]],
  ash: [[-9, -42, 4.5], [9, -44, 4.5]],
  imp: [[-8, -44, 5], [9, -44, 5]],
  root: [[-9, -58, 4], [10, -54, 4]],
  stag: [[-9, -66, 4.5], [10, -66, 4.5]],
  husk: [[-9, -68, 4], [10, -68, 4]],
  chime: [[-8, -55, 3.5], [8, -55, 3.5]],
  crab: [[-13, -52, 4.5], [13, -52, 4.5]],
  warden: [[-16, -74, 5], [16, -74, 5]],
  hawk: [[9, -68, 4]],
  sprite: [[-7, -52, 4], [9, -55, 4]],
  spider: [[-8, -42, 3.5], [8, -42, 3.5], [-17, -37, 2.2], [17, -37, 2.2]],
  moth: [[-5, -48, 3], [5, -48, 3]],
  mothmother: [[-9, -74, 5], [9, -74, 5]],
  echo: [[-7, -68, 3], [8, -68, 3]],
  wisp: [[-7, -52, 4], [8, -52, 4]],
  eater: [[-21, -66, 4], [21, -66, 4]],
  keeper: [],
};

export const EYE_COLOR: Partial<Record<EnemyLook, string>> = {
  ash: '#ffb259',
  stag: '#dff6ff',
  heron: '#ffd27a',
  echo: '#cbb8ff',
  wisp: '#bfe9ff',
  moth: '#ffe6b0',
};

const limb = (ctx: Ctx, pts: Point[], w: number, seed: number, color = BODY) =>
  brush(ctx, pts, w, color, seed, 1);

const drip = (ctx: Ctx, x: number, y: number, len: number, w: number) => {
  limb(ctx, [[x, y], [x + 1, y + len]], w, x + y);
  circle(ctx, x + 1, y + len, w * 0.34, BODY);
};

/** Body plus a pale rim, so ink reads against night. */
const mass = (ctx: Ctx, x: number, y: number, rx: number, ry: number, seed: number) => {
  blot(ctx, x, y - 1.5, rx + 2.4, ry + 2.4, RIM, seed, 0.1);
  blot(ctx, x, y, rx, ry, BODY, seed, 0.1);
  blot(ctx, x - rx * 0.2, y - ry * 0.25, rx * 0.6, ry * 0.5, WASH, seed + 3, 0.3);
};

function paintFoe(ctx: Ctx, look: EnemyLook): void {
  switch (look) {
    case 'blot':
      mass(ctx, 0, -30, 34, 29, 2);
      drip(ctx, -22, -14, 14, 11);
      drip(ctx, 18, -10, 10, 9);
      limb(ctx, [[-30, -34], [-46, -30], [-48, -18]], 10, 3);
      limb(ctx, [[30, -38], [44, -48], [50, -40]], 9, 4);
      limb(ctx, [[-4, -56], [2, -70], [12, -72]], 8, 5);
      brush(ctx, [[-8, -26], [0, -22], [10, -27]], 2.6, '#6a5a96', 6, 0);
      break;
    case 'reed':
      for (const [x, h, lean] of [[-30, 82, -10], [-18, 96, -4], [22, 90, 9], [33, 68, 14]]) {
        limb(ctx, [[x, 0], [x + lean * 0.3, -h * 0.5], [x + lean, -h]], 5, x, '#2c4438');
        blot(ctx, x + lean, -h, 3.6, 10, '#6b4a30', x, 0.1);
      }
      mass(ctx, 0, -38, 19, 36, 7);
      mass(ctx, 0, -62, 16, 15, 8);
      limb(ctx, [[-14, -40], [-32, -28], [-36, -10]], 8, 9);
      limb(ctx, [[14, -42], [31, -34], [38, -20]], 8, 10);
      break;
    case 'toad':
      mass(ctx, 0, -27, 50, 27, 11);
      mass(ctx, -23, -52, 13, 12, 12);
      mass(ctx, 23, -52, 13, 12, 13);
      limb(ctx, [[-40, -18], [-56, -8], [-42, 0]], 13, 14);
      limb(ctx, [[40, -18], [56, -8], [42, 0]], 13, 15);
      brush(ctx, [[-32, -28], [-10, -18], [12, -18], [33, -30]], 4, '#8a6aa8', 16);
      for (const [x, y] of [[-8, -40], [10, -37], [27, -20], [-29, -17]]) circle(ctx, x, y, 2.6, RIM);
      break;
    case 'heron': {
      limb(ctx, [[-10, -34], [-14, -16], [-8, 0]], 4, 17, '#7d7686');
      limb(ctx, [[8, -34], [14, -18], [10, 0]], 4, 18, '#7d7686');
      blot(ctx, -4, -48, 33, 20, '#d6d0dc', 19, 0.08);
      limb(ctx, [[-20, -52], [-48, -40], [-64, -22]], 18, 20, '#4d4866');
      limb(ctx, [[-14, -58], [-36, -60], [-56, -46]], 11, 21, '#8d86a0');
      limb(ctx, [[18, -52], [32, -70], [8, -84], [6, -100], [14, -108]], 12, 22, '#e4dfe8');
      blot(ctx, 13, -108, 10, 8, '#e4dfe8', 23, 0.05);
      poly(ctx, [[20, -111], [56, -100], [21, -104]], '#e0a85a');
      limb(ctx, [[18, -112], [2, -116], [-14, -108]], 5, 24, BODY);
      brush(ctx, [[-30, -44], [-6, -34], [20, -44]], 3, '#3a3450', 25);
      break;
    }
    case 'ash':
      mass(ctx, 0, -32, 28, 30, 26);
      for (const [x, y, x2, y2] of [[-14, -54, -24, -80], [2, -60, 6, -86], [18, -52, 30, -70]]) limb(ctx, [[x, y], [x2, y2]], 9, x);
      for (const pts of [[[-16, -22], [-6, -30], [-9, -18]], [[10, -14], [18, -28], [22, -22]], [[-2, -54], [5, -48], [1, -38]]] as Point[][]) {
        brush(ctx, pts, 2.8, '#ff8a3c', 27, 0);
      }
      limb(ctx, [[-24, -30], [-40, -18]], 8, 28);
      limb(ctx, [[24, -30], [40, -20]], 8, 29);
      break;
    case 'imp':
      mass(ctx, 0, -40, 22, 20, 30);
      limb(ctx, [[-13, -56], [-25, -74], [-14, -80]], 8, 31);
      limb(ctx, [[13, -56], [25, -74], [14, -80]], 8, 32);
      limb(ctx, [[-10, -24], [-18, -10], [-12, 0]], 7, 33);
      limb(ctx, [[10, -24], [20, -12], [15, 0]], 7, 34);
      limb(ctx, [[16, -28], [38, -22], [44, -40], [36, -46]], 6, 35);
      brush(ctx, [[-10, -34], [-4, -30], [0, -34], [5, -30], [11, -35]], 2, '#ff9a55', 36, 0);
      break;
    case 'root':
      for (const [x, x2] of [[-18, -44], [-6, -16], [8, 20], [18, 46]]) limb(ctx, [[x, -20], [x2 * 0.8, -6], [x2, 1]], 11, x + 40, '#1d1516');
      mass(ctx, 0, -44, 20, 34, 37);
      limb(ctx, [[-14, -62], [-40, -78], [-36, -98]], 10, 38, '#1d1516');
      limb(ctx, [[-32, -76], [-52, -74]], 6, 39, '#1d1516');
      limb(ctx, [[14, -64], [38, -74], [46, -96]], 10, 40, '#1d1516');
      limb(ctx, [[0, -74], [6, -92], [-6, -104]], 8, 41, '#1d1516');
      brush(ctx, [[-8, -40], [1, -44], [9, -36]], 3, '#9c6a5a', 42, 0);
      break;
    case 'stag':
      for (const x of [-28, -12, 14, 30]) limb(ctx, [[x * 0.7, -36], [x * 1.05, -17], [x, 0]], 8, x + 50);
      mass(ctx, 0, -40, 40, 23, 43);
      limb(ctx, [[-6, -46], [-2, -62], [0, -68]], 25, 44);
      mass(ctx, 0, -66, 18, 17, 45);
      for (const side of [-1, 1]) {
        limb(ctx, [[side * 10, -80], [side * 30, -100], [side * 34, -124]], 8, 46 + side);
        limb(ctx, [[side * 26, -96], [side * 52, -102], [side * 62, -118]], 6, 47 + side);
        limb(ctx, [[side * 32, -112], [side * 18, -126]], 5, 48 + side);
        circle(ctx, side * 34, -125, 2.4, '#ff9a48');
        circle(ctx, side * 62, -119, 2, '#ff9a48');
      }
      brush(ctx, [[-20, -34], [-2, -40], [18, -32]], 3, '#ff7a34', 49);
      break;
    case 'husk':
      mass(ctx, 0, -18, 36, 17, 51);
      mass(ctx, -2, -43, 27, 15, 52);
      mass(ctx, 1, -68, 21, 15, 53);
      limb(ctx, [[-28, -46], [-46, -34], [-44, -10]], 14, 54);
      limb(ctx, [[27, -48], [46, -36], [45, -12]], 14, 55);
      for (const pts of [[[-22, -18], [-10, -24], [-4, -12]], [[8, -46], [18, -38]], [[-12, -74], [-2, -80]]] as Point[][]) brush(ctx, pts, 2, '#b8ab90', 56, 0.4);
      break;
    case 'chime':
      limb(ctx, [[0, -34], [-10, -20], [4, -8], [-4, 2]], 9, 57, 'rgba(120,200,190,0.55)');
      blot(ctx, 0, -78, 6, 6, RIM, 58);
      poly(ctx, [[-13, -74], [13, -74], [24, -36], [-24, -36]], RIM);
      poly(ctx, [[-11, -72], [11, -72], [21, -38], [-21, -38]], BODY);
      brush(ctx, [[-26, -36], [0, -32], [26, -36]], 6, '#8b7a52', 59);
      brush(ctx, [[-14, -66], [14, -66]], 2, '#8b7a52', 60, 0);
      break;
    case 'crab':
      for (const side of [-1, 1]) {
        for (const k of [0, 1, 2]) limb(ctx, [[side * (20 + k * 5), -26], [side * (46 + k * 5), -30 + k * 8], [side * (48 + k * 7), 0]], 6, 61 + k + side);
        limb(ctx, [[side * 26, -40], [side * 46, -58]], 10, 65 + side);
        mass(ctx, side * 50, -64, 14, 13, 66 + side);
        poly(ctx, [[side * 50, -66], [side * 62, -82], [side * 46, -76]], '#0c0a12');
      }
      mass(ctx, 0, -32, 37, 22, 68);
      brush(ctx, [[-24, -34], [0, -26], [25, -35]], 3, '#a89a80', 69);
      break;
    case 'warden':
      limb(ctx, [[-40, -70], [-70, -50], [-64, -8]], 22, 70);
      limb(ctx, [[40, -70], [70, -50], [66, -10]], 22, 71);
      mass(ctx, -64, -9, 14, 12, 72);
      mass(ctx, 66, -10, 14, 12, 73);
      poly(ctx, [[-30, -110], [30, -110], [42, -60], [54, -2], [-54, -2], [-42, -60]], RIM);
      poly(ctx, [[-27, -106], [27, -106], [39, -60], [49, -6], [-49, -6], [-39, -60]], BODY);
      blot(ctx, -10, -60, 24, 38, WASH, 74, 0.2);
      blot(ctx, 0, -116, 11, 10, RIM, 75);
      brush(ctx, [[-58, -4], [0, 3], [58, -4]], 11, '#8b7a52', 76);
      brush(ctx, [[-36, -92], [0, -88], [36, -92]], 5, '#8b7a52', 77);
      brush(ctx, [[-22, -88], [0, -52], [22, -88]], 2.4, '#c8452f', 78, 0);
      poly(ctx, [[-6, -54], [6, -54], [10, -40], [-10, -40]], '#d8b866');
      brush(ctx, [[-10, -49], [10, -46]], 2, '#c8452f', 79, 0);
      brush(ctx, [[-10, -45], [10, -50]], 2, '#c8452f', 80, 0);
      break;
    case 'hawk':
      poly(ctx, [[-4, -54], [-62, -88], [-34, -50], [-56, -44], [-14, -40]], '#b9b2c4');
      poly(ctx, [[0, -54], [54, -96], [36, -54], [62, -52], [14, -40]], '#e4dfe8');
      poly(ctx, [[-20, -44], [8, -76], [22, -60], [6, -34], [-30, -22]], '#d8d2de');
      poly(ctx, [[18, -66], [36, -58], [17, -56]], '#e0a85a');
      brush(ctx, [[-62, -88], [-6, -52], [54, -96]], 2.6, BODY, 81);
      brush(ctx, [[-20, -44], [8, -76], [22, -60]], 2.6, BODY, 82);
      brush(ctx, [[-30, -22], [-44, -4], [-36, 4]], 2.4, '#c8452f', 83);
      break;
    case 'sprite':
      for (let k = 0; k < 4; k++) {
        const pts: Point[] = [];
        for (let i = 0; i <= 18; i++) {
          const a = k * 1.7 + (i / 18) * 4.2;
          const r = 14 + k * 7 + i * 0.5;
          pts.push([Math.cos(a) * r, -48 + Math.sin(a) * r * 0.55 + k * 5 - 8]);
        }
        brush(ctx, pts, 6 - k * 0.6, k % 2 ? '#8fe6d2' : '#d8fff2', 84 + k, 1);
      }
      mass(ctx, 1, -53, 17, 16, 88);
      break;
    case 'spider':
      brush(ctx, [[0, -130], [1, -54]], 1.4, '#d8d2de', 89, 0);
      for (const side of [-1, 1]) {
        for (const k of [0, 1, 2, 3]) limb(ctx, [[side * 14, -34], [side * (34 + k * 9), -62 + k * 13], [side * (40 + k * 11), -6 + k * 2]], 5, 90 + k + side);
      }
      mass(ctx, 0, -48, 20, 17, 94);
      mass(ctx, 0, -28, 25, 20, 95);
      brush(ctx, [[-12, -26], [0, -16], [12, -26]], 3, '#c8452f', 96);
      break;
    case 'moth':
      for (const side of [-1, 1]) {
        blot(ctx, side * 24, -58, 24, 17, 'rgba(216,204,232,0.85)', 97 + side, 0.18);
        blot(ctx, side * 18, -36, 15, 12, 'rgba(178,164,206,0.85)', 98 + side, 0.2);
        circle(ctx, side * 27, -60, 5, BODY);
        limb(ctx, [[side * 3, -54], [side * 14, -74]], 2.6, 99 + side);
      }
      mass(ctx, 0, -42, 8, 18, 101);
      break;
    case 'mothmother':
      for (const side of [-1, 1]) {
        poly(ctx, [[side * 8, -70], [side * 56, -124], [side * 88, -96], [side * 72, -54], [side * 14, -48]], '#8d80ab');
        poly(ctx, [[side * 10, -48], [side * 66, -46], [side * 70, -12], [side * 38, -4], [side * 8, -30]], '#6c6090');
        brush(ctx, [[side * 8, -70], [side * 56, -124], [side * 88, -96], [side * 72, -54]], 6, BODY, 102 + side);
        brush(ctx, [[side * 66, -46], [side * 70, -12], [side * 38, -4]], 5, BODY, 104 + side);
        circle(ctx, side * 56, -88, 14, BODY);
        circle(ctx, side * 56, -88, 8, '#ffd27a');
        circle(ctx, side * 56, -88, 4, BODY);
        circle(ctx, side * 44, -26, 8, BODY);
        circle(ctx, side * 44, -26, 3.6, '#e4dfe8');
        limb(ctx, [[side * 6, -84], [side * 22, -110], [side * 36, -112]], 4, 106 + side);
      }
      mass(ctx, 0, -40, 15, 34, 108);
      mass(ctx, 0, -74, 19, 17, 109);
      break;
    case 'echo':
      poly(ctx, [[0, -100], [24, -78], [30, -30], [42, -2], [18, -8], [6, 2], [-10, -8], [-38, 0], [-28, -34], [-22, -78]], RIM);
      poly(ctx, [[0, -96], [21, -76], [27, -30], [35, -7], [17, -11], [5, -3], [-10, -12], [-32, -5], [-25, -34], [-19, -76]], BODY);
      blot(ctx, 0, -68, 14, 17, '#1e1930', 110, 0.04);
      limb(ctx, [[-20, -48], [-40, -42], [-46, -26]], 7, 111);
      limb(ctx, [[20, -48], [40, -40], [44, -22]], 7, 112);
      break;
    case 'wisp':
      for (const [r, c] of [[30, 'rgba(120,150,220,0.35)'], [22, 'rgba(150,190,240,0.6)']] as const) blot(ctx, 0, -48, r, r, c, 113 + r, 0.14);
      limb(ctx, [[0, -66], [10, -86], [0, -100]], 14, 115, 'rgba(160,200,245,0.6)');
      limb(ctx, [[-8, -34], [-18, -14], [-4, 0]], 12, 116, 'rgba(120,150,220,0.5)');
      mass(ctx, 0, -50, 16, 17, 117);
      brush(ctx, [[-6, -41], [0, -44], [7, -40]], 2, '#8fc4ee', 118, 0);
      break;
    case 'eater':
      mass(ctx, 0, -42, 44, 40, 119);
      blot(ctx, 0, -30, 29, 21, '#3a1420', 120, 0.08);
      for (let k = -3; k <= 3; k++) {
        poly(ctx, [[k * 8 - 4, -48 + Math.abs(k)], [k * 8 + 4, -48 + Math.abs(k)], [k * 8, -36]], '#e8dcc4');
        poly(ctx, [[k * 8 - 4, -12 - Math.abs(k) * 2], [k * 8 + 4, -12 - Math.abs(k) * 2], [k * 8, -23]], '#e8dcc4');
      }
      brush(ctx, [[0, -34], [0, -22]], 6, '#e8dcc4', 121, 0);
      blot(ctx, 0, -38, 3, 5, '#ffd27a', 122);
      limb(ctx, [[-38, -26], [-54, -12], [-48, 0]], 11, 123);
      limb(ctx, [[38, -26], [54, -12], [48, 0]], 11, 124);
      break;
    case 'keeper':
      for (const [x, y, x2, y2] of [[-26, -40, -76, -60], [26, -44, 80, -74], [-18, -74, -54, -112], [18, -76, 58, -116], [-30, -14, -84, -6], [30, -16, 86, -12]]) {
        limb(ctx, [[x, y], [(x + x2) / 2, (y + y2) / 2 - 12], [x2, y2]], 17, x + y, 'rgba(14,10,24,0.92)');
      }
      blot(ctx, 0, -68, 46, 62, 'rgba(20,14,36,0.85)', 125, 0.16);
      blot(ctx, 0, -78, 33, 40, 'rgba(120,100,170,0.28)', 126, 0.2);
      break;
  }
}

export const FOE_WIDTH = 200;
export const FOE_HEIGHT = 160;

export function foeSheet(look: EnemyLook): HTMLCanvasElement {
  return sheet(`foe:${look}`, FOE_WIDTH, FOE_HEIGHT, g => {
    g.translate(FOE_WIDTH / 2, FOE_HEIGHT - 14);
    paintFoe(g, look);
    grainInto(g, FOE_WIDTH * 2, FOE_HEIGHT * 2, 61);
  });
}
