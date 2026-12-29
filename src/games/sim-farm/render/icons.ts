// Little painted pictures for goods, tools and weather. Drawn as paths; no
// glyphs, so nothing shows up as an empty box.

import { isCrop, type GoodId, type ProductId } from '../content/goods';
import type { AnimalId } from '../content/farm';
import type { Weather } from '../sim/types';
import {
  brushLine,
  dab,
  makeLayer,
  paintBlob,
  paintPoly,
  type Ctx,
  type Layer,
} from './brush';
import { cow, hen, hive, sheep } from './creatures';
import { AMBER, BLUE, INK, PAPER } from './palette';
import { paintPlant } from './plants';

const cache = new Map<string, Layer>();

/** All icons are painted in a 48x48 box. */
function icon(key: string, paint: (ctx: Ctx) => void): Layer {
  let layer = cache.get(key);
  if (!layer) {
    layer = makeLayer(48, 48, 4);
    paint(layer.ctx);
    cache.set(key, layer);
  }
  return layer;
}

function jar(ctx: Ctx, body: string, lid: string, seed: number): void {
  paintPoly(ctx, [[12, 14], [36, 14], [39, 22], [38, 44], [10, 44], [9, 22]], body, seed, { jitter: 0.6 });
  paintPoly(ctx, [[11, 7], [37, 7], [37, 15], [11, 15]], lid, seed + 1, { jitter: 0.5 });
  dab(ctx, 15, 30, 4, 20, 0.05, '#ffffff', 0.55);
  paintPoly(ctx, [[15, 24], [33, 24], [33, 35], [15, 35]], PAPER, seed + 2, { jitter: 0.6 });
  dab(ctx, 24, 29.5, 8, 7, 0, body);
}

const PRODUCTS: Record<ProductId, (ctx: Ctx) => void> = {
  egg: ctx => {
    paintBlob(ctx, 17, 29, 10, 13, '#f6e6c8', 1, { wobble: 0.02 });
    paintBlob(ctx, 31, 31, 9.5, 12, '#e9c795', 2, { wobble: 0.02 });
    dab(ctx, 14, 23, 5, 7, 0.4, '#ffffff', 0.8);
  },
  milk: ctx => {
    paintPoly(ctx, [[18, 6], [30, 6], [30, 14], [36, 22], [36, 45], [12, 45], [12, 22], [18, 14]], '#f4f7f8', 3, { jitter: 0.4, shade: '#c3d2dc' });
    paintPoly(ctx, [[17, 4], [31, 4], [31, 10], [17, 10]], '#3f7ab0', 4, { jitter: 0.4 });
    paintPoly(ctx, [[12, 27], [36, 27], [36, 38], [12, 38]], '#7ab0d0', 5, { jitter: 0.4, rim: null });
  },
  wool: ctx => {
    paintBlob(ctx, 24, 27, 17, 15, '#f2eadc', 6, { wobble: 0.08 });
    for (const y of [20, 27, 34]) brushLine(ctx, 9, y + 4, 39, y - 4, 1.8, '#b9a890', 6);
    brushLine(ctx, 38, 34, 45, 43, 1.8, '#b9a890', -3);
  },
  honey: ctx => jar(ctx, '#e59a1c', '#8a5a3c', 7),
  flour: ctx => {
    paintPoly(ctx, [[13, 14], [35, 14], [41, 44], [7, 44]], '#e9dcc0', 10, { jitter: 1 });
    paintPoly(ctx, [[16, 6], [24, 11], [32, 6], [31, 15], [17, 15]], '#e9dcc0', 11, { jitter: 0.8 });
    brushLine(ctx, 15, 15, 33, 15, 2.6, '#8a5a3c');
    for (let i = 0; i < 3; i++) dab(ctx, 24, 26 + i * 5, 6, 3, -0.7, '#c99a3e');
    for (let i = 0; i < 3; i++) dab(ctx, 27, 26 + i * 5, 6, 3, -2.4, '#c99a3e');
    brushLine(ctx, 25.5, 24, 25.5, 41, 1.2, '#c99a3e');
  },
  bread: ctx => {
    paintBlob(ctx, 24, 30, 20, 13, '#d08a3c', 12, { wobble: 0.05 });
    for (const x of [15, 24, 33]) brushLine(ctx, x - 3, 21, x + 3, 30, 3, '#f4cf8a', 3);
  },
  jam: ctx => jar(ctx, '#c2334a', '#f2d9c0', 13),
  pickles: ctx => jar(ctx, '#7d9a3a', '#b9653c', 16),
  cake: ctx => {
    paintBlob(ctx, 24, 41, 21, 5, '#d9d0c0', 20);
    paintPoly(ctx, [[8, 24], [40, 24], [40, 40], [8, 40]], '#e8b96a', 21, { jitter: 0.4 });
    paintPoly(ctx, [[7, 20], [41, 20], [41, 27], [35, 31], [30, 26], [24, 32], [18, 26], [12, 30], [7, 27]], '#f7e3ea', 22, { jitter: 0.4 });
    brushLine(ctx, 8, 33, 40, 33, 3, '#c2334a');
    paintBlob(ctx, 24, 15, 6, 6, '#dd3b39', 23);
    dab(ctx, 24, 9, 7, 3, 0.3, '#3f7436');
  },
  cheese: ctx => {
    paintPoly(ctx, [[5, 30], [38, 14], [44, 24], [44, 40], [5, 40]], '#f2bb34', 24, { jitter: 0.6 });
    brushLine(ctx, 5, 30, 44, 24, 1.6, '#b9841c');
    for (const [x, y, r] of [[15, 35, 3.4], [29, 32, 2.6], [37, 36, 2.2]]) dab(ctx, x, y, r * 2, r * 1.7, 0, '#c98a14');
  },
  oil: ctx => {
    paintPoly(ctx, [[20, 5], [28, 5], [28, 15], [35, 22], [35, 45], [13, 45], [13, 22], [20, 15]], '#d9b21e', 26, { jitter: 0.4 });
    paintPoly(ctx, [[19, 3], [29, 3], [29, 8], [19, 8]], '#8a5a3c', 27, { jitter: 0.4 });
    dab(ctx, 18, 31, 4, 20, 0, '#fff2b0', 0.7);
    for (let i = 0; i < 6; i++) dab(ctx, 26 + Math.cos(i) * 5, 33 + Math.sin(i) * 5, 6, 3, i, '#ffe36a');
    dab(ctx, 26, 33, 5, 5, 0, '#7a4a26');
  },
  cloth: ctx => {
    paintPoly(ctx, [[7, 16], [36, 10], [42, 36], [13, 42]], '#b4485a', 28, { jitter: 0.6 });
    for (let i = 1; i < 4; i++) {
      brushLine(ctx, 7 + i * 7.4, 16 - i * 1.5, 13 + i * 7.4, 42 - i * 1.5, 2.6, '#f2d9a0');
    }
    brushLine(ctx, 10, 27, 39, 21, 3, '#4f6a94');
  },
};

/** Paint large, then fit what was actually painted into the icon box. */
function fitted(ctx: Ctx, paint: (ctx: Ctx) => void): void {
  const w = 96;
  const h = 110;
  const raw = makeLayer(w, h, 4);
  paint(raw.ctx);
  const cw = raw.canvas.width;
  const ch = raw.canvas.height;
  const data = raw.ctx.getImageData?.(0, 0, cw, ch)?.data;
  let left = cw;
  let right = 0;
  let top = ch;
  let bottom = 0;
  if (data) {
    for (let y = 0; y < ch; y += 2) {
      for (let x = 0; x < cw; x += 2) {
        if (data[(y * cw + x) * 4 + 3] < 40) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right <= left || bottom <= top) {
    ctx.drawImage(raw.canvas, 0, 0, 48, 48);
    return;
  }
  const bw = right - left + 2;
  const bh = bottom - top + 2;
  const k = 46 / Math.max(bw, bh);
  // Source coordinates are in the layer's own pixels.
  ctx.drawImage(
    raw.canvas,
    left,
    top,
    bw,
    bh,
    24 - (bw * k) / 2,
    24 - (bh * k) / 2,
    bw * k,
    bh * k
  );
}

export function goodIcon(good: GoodId): Layer {
  return icon(`good:${good}`, ctx => {
    if (!isCrop(good)) PRODUCTS[good](ctx);
    else if (good === 'wheat') {
      // One stalk is too thin to read; a sheaf is not.
      fitted(ctx, raw => {
        for (const dx of [-9, 9, 0]) paintPlant(raw, good, 48 + dx, 94 + Math.abs(dx) / 3);
      });
    } else fitted(ctx, raw => paintPlant(raw, good, 48, 94));
  });
}

export function animalIcon(id: AnimalId): Layer {
  return icon(`animal:${id}`, ctx => {
    if (id === 'chicken') ctx.drawImage(hen(0, false).canvas, 2, 5, 44, 40);
    else if (id === 'cow') ctx.drawImage(cow(0, false).canvas, 0, 7, 48, 36);
    else if (id === 'sheep') ctx.drawImage(sheep(false, false).canvas, 0, 5, 48, 38);
    else ctx.drawImage(hive().canvas, 8, 2, 31, 44);
  });
}

export function coinIcon(): Layer {
  return icon('coin', ctx => {
    paintBlob(ctx, 24, 24, 20, 20, AMBER, 40, { wobble: 0.02, light: '#ffdc6a' });
    ctx.strokeStyle = '#9a6a0c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(24, 24, 12.5, 0, Math.PI * 2);
    ctx.stroke();
    // Stamped with an ear of wheat.
    brushLine(ctx, 24, 18, 24, 34, 2.2, '#9a6a0c');
    for (const y of [18, 23, 28]) {
      dab(ctx, 20.5, y + 1, 8, 3.8, 0.8, '#9a6a0c');
      dab(ctx, 27.5, y + 1, 8, 3.8, -0.8, '#9a6a0c');
    }
    dab(ctx, 24, 14.5, 3.8, 8, 0, '#9a6a0c');
  });
}

export function dropIcon(): Layer {
  return icon('drop', ctx => {
    ctx.beginPath();
    ctx.moveTo(24, 4);
    ctx.bezierCurveTo(30, 16, 40, 24, 40, 31);
    ctx.bezierCurveTo(40, 40, 33, 45, 24, 45);
    ctx.bezierCurveTo(15, 45, 8, 40, 8, 31);
    ctx.bezierCurveTo(8, 24, 18, 16, 24, 4);
    ctx.fillStyle = '#4b9cc8';
    ctx.fill();
    ctx.strokeStyle = BLUE;
    ctx.lineWidth = 2;
    ctx.stroke();
    dab(ctx, 17, 30, 6, 12, 0.4, '#d8f0fa', 0.9);
  });
}

export function energyIcon(): Layer {
  // A sturdy boot: the farmer's legs for the day.
  return icon('energy', ctx => {
    paintPoly(ctx, [[15, 6], [30, 6], [29, 24], [42, 30], [44, 40], [13, 40], [13, 22]], '#a86a34', 41, { jitter: 0.6 });
    paintPoly(ctx, [[11, 39], [45, 39], [45, 45], [11, 45]], '#5b3a22', 42, { jitter: 0.5 });
    brushLine(ctx, 16, 12, 29, 12, 3, '#e8c06a');
    brushLine(ctx, 18, 19, 27, 21, 1.6, '#f4dfb0');
  });
}

function cloudShape(ctx: Ctx, y: number, color: string, seed: number): void {
  paintBlob(ctx, 15, y + 3, 10, 8, color, seed, { rim: null });
  paintBlob(ctx, 25, y - 3, 12, 11, color, seed + 1, { rim: null });
  paintBlob(ctx, 34, y + 3, 10, 8, color, seed + 2, { rim: null });
  paintPoly(ctx, [[9, y + 3], [40, y + 3], [40, y + 11], [9, y + 11]], color, seed + 3, { jitter: 1, rim: null });
}

function sunShape(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    brushLine(ctx, x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2), x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8), 3.4, color);
  }
  paintBlob(ctx, x, y, r, r, color, 50, { wobble: 0.04, light: '#ffef9a' });
}

export function weatherIcon(weather: Weather): Layer {
  return icon(`sky:${weather}`, ctx => {
    if (weather === 'sun') sunShape(ctx, 24, 24, 11, '#f2a91f');
    else if (weather === 'heat') {
      sunShape(ctx, 24, 19, 9, '#e2602a');
      for (const y of [37, 44]) {
        brushLine(ctx, 8, y, 24, y, 3, '#e2602a', 6);
        brushLine(ctx, 24, y, 40, y, 3, '#e2602a', -6);
      }
    } else if (weather === 'cloud') {
      sunShape(ctx, 33, 14, 7, '#f2a91f');
      cloudShape(ctx, 27, '#c9d3dc', 60);
    } else if (weather === 'rain') {
      cloudShape(ctx, 19, '#8fa4b8', 62);
      for (const x of [14, 24, 34]) brushLine(ctx, x + 2, 34, x - 2, 45, 3.4, '#2f7fb4');
    } else if (weather === 'storm') {
      cloudShape(ctx, 17, '#5d6a80', 64);
      paintPoly(ctx, [[25, 27], [17, 38], [23, 38], [19, 47], [32, 34], [25, 34], [30, 27]], '#ffd23a', 65, { jitter: 0.3 });
    } else if (weather === 'snow') {
      cloudShape(ctx, 17, '#a9b8ca', 66);
      for (const [x, y] of [[13, 37], [24, 43], [35, 37]]) {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI;
          brushLine(ctx, x - Math.cos(a) * 5, y - Math.sin(a) * 5, x + Math.cos(a) * 5, y + Math.sin(a) * 5, 1.8, '#4a7ca8');
        }
      }
    } else {
      // Frost: one big crystal.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const ex = 24 + Math.cos(a) * 19;
        const ey = 24 + Math.sin(a) * 19;
        brushLine(ctx, 24, 24, ex, ey, 3.4, '#3f86b8');
        const mx = 24 + Math.cos(a) * 11;
        const my = 24 + Math.sin(a) * 11;
        brushLine(ctx, mx, my, mx + Math.cos(a + 0.9) * 7, my + Math.sin(a + 0.9) * 7, 2.4, '#3f86b8');
        brushLine(ctx, mx, my, mx + Math.cos(a - 0.9) * 7, my + Math.sin(a - 0.9) * 7, 2.4, '#3f86b8');
      }
    }
  });
}

export type ToolIcon =
  | 'hand'
  | 'seed'
  | 'can'
  | 'sack'
  | 'market'
  | 'town'
  | 'farm'
  | 'moon'
  | 'fast'
  | 'pause'
  | 'lens'
  | 'book'
  | 'close'
  | 'check'
  | 'lock'
  | 'bug'
  | 'house';

export function toolIcon(id: ToolIcon): Layer {
  return icon(`tool:${id}`, ctx => {
    switch (id) {
      case 'hand':
        // A trowel and a fork crossed: the all-purpose hand tool.
        brushLine(ctx, 10, 40, 30, 20, 6, '#a86a34');
        paintPoly(ctx, [[27, 15], [40, 4], [44, 8], [34, 23]], '#aab7c0', 70, { jitter: 0.5 });
        brushLine(ctx, 38, 40, 18, 20, 6, '#a86a34');
        for (const [x, y] of [[5, 13], [10, 8], [15, 4]]) {
          brushLine(ctx, 19, 21, x + 2, y + 2, 3.2, '#8a98a4');
        }
        break;
      case 'seed':
        paintPoly(ctx, [[10, 8], [38, 8], [40, 44], [8, 44]], '#f2deac', 71, { jitter: 0.6 });
        brushLine(ctx, 10, 14, 38, 14, 2, '#b98a4a');
        brushLine(ctx, 24, 36, 24, 25, 2.6, '#3f7436');
        dab(ctx, 18, 24, 12, 7, 0.5, '#6dac4c');
        dab(ctx, 30, 23, 12, 7, -0.5, '#6dac4c');
        for (const x of [17, 24, 31]) dab(ctx, x, 40, 4, 3, 0, '#8a5a3c');
        break;
      case 'can':
        paintPoly(ctx, [[14, 20], [34, 20], [36, 42], [12, 42]], '#6f9ab0', 72, { jitter: 0.5 });
        brushLine(ctx, 17, 20, 31, 20, 4, '#48728a');
        ctx.strokeStyle = '#48728a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(24, 20, 10, Math.PI, 0);
        ctx.stroke();
        brushLine(ctx, 34, 32, 45, 18, 4.4, '#6f9ab0');
        dab(ctx, 45, 17, 6, 10, 0.7, '#48728a');
        brushLine(ctx, 13, 26, 5, 34, 4, '#48728a', -6);
        for (const [x, y] of [[44, 27], [40, 33], [46, 36]]) dab(ctx, x, y, 3, 5, 0.4, '#2f7fb4');
        break;
      case 'sack':
        paintPoly(ctx, [[14, 16], [34, 16], [41, 30], [39, 44], [9, 44], [7, 30]], '#b98a52', 73, { jitter: 1 });
        paintPoly(ctx, [[14, 7], [24, 11], [34, 6], [31, 17], [17, 17]], '#b98a52', 74, { jitter: 0.8 });
        brushLine(ctx, 16, 17, 32, 17, 3, '#5b3a22');
        dab(ctx, 19, 30, 11, 7, 0.6, '#3f7436');
        dab(ctx, 29, 29, 11, 7, -0.6, '#6dac4c');
        brushLine(ctx, 24, 39, 24, 28, 2, '#3f7436');
        break;
      case 'market':
        paintPoly(ctx, [[7, 22], [41, 22], [37, 43], [11, 43]], '#b9874a', 75, { jitter: 0.6 });
        for (const y of [29, 36]) brushLine(ctx, 10, y, 38, y, 1.8, '#7a5230');
        ctx.strokeStyle = '#7a5230';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(24, 22, 14, Math.PI, 0);
        ctx.stroke();
        paintBlob(ctx, 16, 19, 6, 6, '#e2452f', 76);
        paintBlob(ctx, 27, 17, 7, 7, '#ef8a2c', 77);
        paintBlob(ctx, 35, 20, 5, 5, '#8fc454', 78);
        break;
      case 'town':
        paintPoly(ctx, [[6, 24], [20, 24], [20, 43], [6, 43]], '#f1e1bd', 79, { jitter: 0.5 });
        paintPoly(ctx, [[3, 25], [13, 13], [23, 25]], '#b4503c', 80, { jitter: 0.5 });
        paintPoly(ctx, [[25, 18], [41, 18], [41, 43], [25, 43]], '#e9d9b8', 81, { jitter: 0.5 });
        paintPoly(ctx, [[23, 19], [33, 4], [43, 19]], '#5d6a8a', 82, { jitter: 0.5 });
        dab(ctx, 33, 27, 6, 7, 0, '#8a6a52');
        dab(ctx, 13, 34, 5, 8, 0, '#8a6a52');
        break;
      case 'farm':
        paintPoly(ctx, [[9, 22], [39, 22], [39, 44], [9, 44]], '#a83f33', 83, { jitter: 0.5 });
        paintPoly(ctx, [[5, 23], [14, 10], [24, 5], [34, 10], [43, 23]], '#5d4a52', 84, { jitter: 0.5 });
        paintPoly(ctx, [[17, 29], [31, 29], [31, 44], [17, 44]], '#7d2e29', 85, { jitter: 0.4 });
        brushLine(ctx, 17, 29, 31, 44, 2, '#f2e2c0');
        brushLine(ctx, 31, 29, 17, 44, 2, '#f2e2c0');
        break;
      case 'moon':
        ctx.fillStyle = '#ffe9a0';
        ctx.beginPath();
        ctx.arc(22, 24, 17, 0.5, Math.PI * 2 - 1.2);
        ctx.bezierCurveTo(14, 8, 12, 36, 37, 32);
        ctx.closePath();
        ctx.fill();
        for (const [x, y, r] of [[38, 10, 5], [42, 22, 3]]) {
          brushLine(ctx, x - r, y, x + r, y, 2, '#ffe9a0');
          brushLine(ctx, x, y - r, x, y + r, 2, '#ffe9a0');
        }
        break;
      case 'fast':
        for (const x of [8, 25]) {
          paintPoly(ctx, [[x, 11], [x + 17, 24], [x, 37]], INK, 86, { jitter: 0.4, rim: null, alpha: 0.12 });
        }
        break;
      case 'pause':
        for (const x of [13, 28]) {
          paintPoly(ctx, [[x, 11], [x + 8, 11], [x + 8, 37], [x, 37]], INK, 87, { jitter: 0.4, rim: null, alpha: 0.12 });
        }
        break;
      case 'lens':
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(20, 20, 13, 0, Math.PI * 2);
        ctx.stroke();
        brushLine(ctx, 30, 30, 42, 42, 6.5, INK);
        dab(ctx, 16, 15, 9, 4, -0.7, '#8fc4e0', 0.9);
        break;
      case 'book':
        paintPoly(ctx, [[6, 11], [23, 15], [23, 41], [6, 37]], PAPER, 88, { jitter: 0.5 });
        paintPoly(ctx, [[25, 15], [42, 11], [42, 37], [25, 41]], PAPER, 89, { jitter: 0.5 });
        brushLine(ctx, 24, 14, 24, 42, 3, '#7a4a2a');
        for (const y of [20, 26, 32]) {
          brushLine(ctx, 10, y, 20, y + 2, 1.6, '#8a6a52');
          brushLine(ctx, 28, y + 2, 38, y, 1.6, '#8a6a52');
        }
        break;
      case 'close':
        brushLine(ctx, 13, 13, 35, 35, 6, INK);
        brushLine(ctx, 35, 13, 13, 35, 6, INK);
        break;
      case 'check':
        brushLine(ctx, 9, 25, 20, 36, 7, '#2f7d46');
        brushLine(ctx, 20, 36, 40, 12, 7, '#2f7d46');
        break;
      case 'lock':
        ctx.strokeStyle = '#6b5a4a';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(24, 20, 9, Math.PI, 0);
        ctx.stroke();
        paintPoly(ctx, [[11, 21], [37, 21], [37, 43], [11, 43]], '#a89880', 90, { jitter: 0.5 });
        dab(ctx, 24, 31, 6, 8, 0, INK);
        break;
      case 'bug':
        for (const [dx, dy] of [[-15, -8], [15, -8], [-17, 3], [17, 3], [-13, 13], [13, 13]]) {
          brushLine(ctx, 24, 27, 24 + dx, 27 + dy, 2.4, INK);
        }
        paintBlob(ctx, 24, 29, 11, 13, '#c2334a', 91, { wobble: 0.03 });
        paintBlob(ctx, 24, 14, 7, 6, '#3a2a28', 92);
        brushLine(ctx, 24, 17, 24, 41, 2, INK);
        for (const [x, y] of [[19, 26], [29, 26], [20, 35], [28, 35]]) dab(ctx, x, y, 4, 4, 0, INK);
        break;
      case 'house':
        paintPoly(ctx, [[10, 22], [38, 22], [38, 43], [10, 43]], '#f3e3bd', 93, { jitter: 0.5 });
        paintPoly(ctx, [[5, 24], [24, 6], [43, 24]], '#b4503c', 94, { jitter: 0.5 });
        dab(ctx, 24, 35, 9, 15, 0, '#4d7a6a');
        break;
    }
  });
}

export function clearIconCache(): void {
  cache.clear();
}
