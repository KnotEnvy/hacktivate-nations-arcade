// Every crop at every age, painted once per variant and stamped on the tiles.

import type { CropId } from '../content/crops';
import {
  brushLine,
  dab,
  makeLayer,
  paintBlob,
  rng,
  roughRectPath,
  wash,
  type Ctx,
  type Layer,
  type Rng,
} from './brush';
import { TILE_H, TILE_W } from './layout';

/** Sprites are taller than a tile so corn and sunflowers can stand up. */
export const SPRITE_W = TILE_W;
export const SPRITE_H = TILE_H + 26;
export const SPRITE_LIFT = 26;

const LEAF = '#5f9438';
const LEAF_PALE = '#9cc455';
const LEAF_DARK = '#3f7436';
const LEAF_BLUE = '#5d8f76';
const STRAW = '#e3b64c';

/** A leaf: a pointed almond from its stalk end toward `angle`. */
function leaf(
  ctx: Ctx,
  x: number,
  y: number,
  len: number,
  wid: number,
  angle: number,
  color: string,
  rib = true
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,55,20,0.45)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  if (rib && len > 7) {
    brushLine(ctx, 1, 0, len * 0.75, 0, 0.8, 'rgba(235,245,190,0.6)');
  }
  ctx.restore();
}

function fan(
  ctx: Ctx,
  x: number,
  y: number,
  count: number,
  len: number,
  wid: number,
  color: string,
  alt: string,
  r: Rng,
  spread = 2.4
): void {
  for (let i = 0; i < count; i++) {
    const a =
      -Math.PI / 2 +
      (count === 1 ? 0 : (i / (count - 1) - 0.5) * spread) +
      (r() - 0.5) * 0.25;
    leaf(ctx, x, y, len * (0.85 + r() * 0.3), wid, a, i % 2 ? alt : color);
  }
}

const flower = (ctx: Ctx, x: number, y: number, s: number, petal: string) => {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    dab(ctx, x + Math.cos(a) * s * 0.7, y + Math.sin(a) * s * 0.7, s, s * 0.8, a, petal);
  }
  dab(ctx, x, y, s * 0.8, s * 0.8, 0, '#f0b323');
};

function berry(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, seed: number) {
  paintBlob(ctx, x, y, rx, ry, color, seed, { wobble: 0.05 });
  dab(ctx, x - rx * 0.3, y - ry * 0.35, rx * 0.6, ry * 0.4, -0.5, '#fff0d0', 0.85);
}

function seedling(ctx: Ctx, x: number, y: number, r: Rng) {
  brushLine(ctx, x, y, x, y - 6, 1.6, LEAF_DARK);
  leaf(ctx, x, y - 6, 8, 3.4, -2.6 + r() * 0.3, LEAF_PALE, false);
  leaf(ctx, x, y - 6, 8, 3.4, -0.55 + r() * 0.3, LEAF_PALE, false);
}

type Painter = (
  ctx: Ctx,
  x: number,
  y: number,
  /** 2 young, 3 nearly, 4 ripe. */
  stage: number,
  r: Rng,
  seed: number
) => void;

const size = (stage: number) => [0, 0, 0.6, 0.83, 1][stage];

interface Recipe {
  /** Plant positions inside the sprite box, back row first. */
  spots: ReadonlyArray<readonly [number, number]>;
  paint: Painter;
}

const TRIO = [
  [21, 56],
  [46, 58],
  [33, 77],
] as const;
const QUAD = [
  [19, 55],
  [47, 55],
  [17, 77],
  [48, 77],
] as const;
const DUO = [
  [22, 63],
  [44, 75],
] as const;
const ONE = [[33, 72]] as const;
const ROWS = [
  [13, 52],
  [27, 54],
  [42, 52],
  [54, 55],
  [20, 67],
  [34, 70],
  [49, 68],
  [12, 79],
  [27, 80],
  [43, 80],
  [56, 79],
] as const;

const CROP_ART: Record<CropId, Recipe> = {
  radish: {
    spots: QUAD,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      if (stage === 4) berry(ctx, x, y - 3, 8, 7, '#d8405a', seed);
      fan(ctx, x, y - 6 * s, 5, 17 * s, 6 * s, LEAF, LEAF_PALE, r, 2.6);
      if (stage === 4) dab(ctx, x, y + 3, 2, 6, 0, '#f4e3d8');
    },
  },
  lettuce: {
    spots: TRIO,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        paintBlob(
          ctx,
          x + Math.cos(a) * 8 * s,
          y - 6 * s + Math.sin(a) * 5 * s,
          8 * s,
          7 * s,
          i % 2 ? '#8fc454' : '#a9d463',
          seed + i,
          { wobble: 0.3 }
        );
      }
      paintBlob(ctx, x, y - 9 * s, 7 * s, 6 * s, '#cfe88a', seed + 9, { wobble: 0.25 });
      void r;
    },
  },
  peas: {
    spots: TRIO,
    paint: (ctx, x, y, stage, r) => {
      const s = size(stage);
      brushLine(ctx, x - 6, y, x, y - 34 * s, 2, '#a5774c');
      brushLine(ctx, x + 6, y, x, y - 34 * s, 2, '#a5774c');
      for (let i = 0; i < 7; i++) {
        const t = i / 7;
        leaf(ctx, x + (r() - 0.5) * 6, y - 4 - t * 28 * s, 9 * s, 4 * s, i % 2 ? -0.3 : -2.8, i % 2 ? LEAF_PALE : '#76a845', false);
      }
      if (stage === 4) {
        for (const [dx, dy, a] of [
          [-6, -14, 1.9],
          [6, -21, 1.1],
          [-3, -28, 2.1],
          [5, -9, 1.3],
        ]) {
          leaf(ctx, x + dx, y + dy, 11, 3.6, a, '#c5e05e', true);
        }
      } else if (stage === 3) {
        flower(ctx, x + 4, y - 22, 3.4, '#ffffff');
        flower(ctx, x - 5, y - 12, 3.4, '#ffffff');
      }
    },
  },
  potato: {
    spots: TRIO,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      fan(ctx, x, y - 3, 7, 18 * s, 7 * s, LEAF_DARK, LEAF, r, 3);
      fan(ctx, x, y - 8 * s, 3, 13 * s, 6 * s, LEAF, '#6da043', r, 1.8);
      if (stage >= 3) {
        flower(ctx, x - 4, y - 19 * s, 3, '#f1e6ff');
        flower(ctx, x + 6, y - 15 * s, 3, '#f1e6ff');
      }
      if (stage === 4) {
        berry(ctx, x - 7, y + 1, 6, 4.5, '#d9a860', seed);
        berry(ctx, x + 7, y + 2, 5, 4, '#cf9a52', seed + 2);
      }
    },
  },
  strawberry: {
    spots: TRIO,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      fan(ctx, x, y - 4, 7, 14 * s, 7.5 * s, '#4f8a3a', '#66a246', r, 3.4);
      if (stage === 3) {
        flower(ctx, x - 7, y - 10, 3.6, '#ffffff');
        flower(ctx, x + 7, y - 13, 3.6, '#ffffff');
      }
      if (stage === 4) {
        for (const [dx, dy] of [
          [-10, -3],
          [9, -5],
          [0, 1],
          [3, -13],
        ]) {
          berry(ctx, x + dx, y + dy, 4.2, 5, '#dd3b39', seed + dx);
          dab(ctx, x + dx, y + dy - 4.6, 6, 2.4, 0, LEAF_DARK);
          dab(ctx, x + dx + 1, y + dy + 1, 1, 1, 0, '#ffd766');
        }
      }
    },
  },
  wheat: {
    spots: ROWS,
    paint: (ctx, x, y, stage, r) => {
      const h = [0, 0, 16, 24, 30][stage];
      const stem = stage === 4 ? STRAW : stage === 3 ? '#b7c257' : '#7fac45';
      const lean = (r() - 0.5) * 6;
      brushLine(ctx, x, y, x + lean, y - h, 1.8, stem, lean * 0.5);
      leaf(ctx, x, y - h * 0.3, 9, 1.8, -2.4 + r() * 0.3, stem, false);
      if (stage >= 3) {
        const head = stage === 4 ? '#f0c558' : '#c3cd60';
        for (let i = 0; i < 4; i++) {
          dab(ctx, x + lean - 1.8, y - h - i * 3.2, 5, 2.6, -0.9, head);
          dab(ctx, x + lean + 1.8, y - h - i * 3.2, 5, 2.6, 0.9 - Math.PI, head);
        }
        brushLine(ctx, x + lean, y - h - 12, x + lean + 1, y - h - 18, 0.7, head);
      }
    },
  },
  carrot: {
    spots: QUAD,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      if (stage === 4) {
        paintBlob(ctx, x, y - 1, 6.5, 8, '#ef8a2c', seed, { wobble: 0.04 });
        brushLine(ctx, x - 4, y - 1, x + 2, y - 1, 0.8, '#b9601c');
      }
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.38 + (r() - 0.5) * 0.2;
        const len = 19 * s;
        const ex = x + Math.cos(a) * len;
        const ey = y - 7 * s + Math.sin(a) * len;
        brushLine(ctx, x, y - 6 * s, ex, ey, 1.2, LEAF);
        for (let k = 1; k <= 3; k++) {
          const t = k / 3.2;
          const px = x + (ex - x) * t;
          const py = y - 6 * s + (ey - y + 6 * s) * t;
          dab(ctx, px - 2, py - 1, 5 * s, 2.4 * s, a - 0.9, k % 2 ? LEAF_PALE : LEAF);
          dab(ctx, px + 2, py, 5 * s, 2.4 * s, a + 0.9, LEAF);
        }
      }
    },
  },
  clover: {
    spots: ROWS,
    paint: (ctx, x, y, stage, r) => {
      const s = size(stage);
      for (let i = 0; i < 3; i++) {
        const px = x + (r() - 0.5) * 7;
        const py = y - 3 - r() * 7 * s;
        brushLine(ctx, px, y, px, py, 1, LEAF_DARK);
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 - Math.PI / 2;
          dab(ctx, px + Math.cos(a) * 3 * s, py + Math.sin(a) * 2.4 * s, 5.6 * s, 4.4 * s, a, i % 2 ? '#62a04a' : '#7ab455');
        }
      }
      if (stage === 4 && r() < 0.6) {
        const top = y - 14 - r() * 4;
        brushLine(ctx, x, y - 4, x, top, 1, LEAF_DARK);
        paintBlob(ctx, x, top, 4, 4.4, r() < 0.5 ? '#e9a0c0' : '#f7e6ee', Math.round(x * 7), { wobble: 0.3 });
      }
    },
  },
  tomato: {
    spots: DUO,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      brushLine(ctx, x + 2, y, x + 2, y - 46 * s, 2.6, '#a5774c');
      brushLine(ctx, x, y, x - 1, y - 36 * s, 2, LEAF_DARK, 3);
      for (let i = 0; i < 9; i++) {
        const t = i / 9;
        leaf(ctx, x, y - 6 - t * 32 * s, 15 * s, 5.5 * s, (i % 2 ? -0.25 : -2.9) + (r() - 0.5) * 0.4, i % 3 ? LEAF : LEAF_DARK);
      }
      if (stage === 3) {
        berry(ctx, x + 8, y - 16, 4, 4, '#9fc24a', seed);
        flower(ctx, x - 9, y - 28, 3.2, '#ffe05c');
      }
      if (stage === 4) {
        for (const [dx, dy, rr] of [
          [-9, -12, 6],
          [9, -20, 5.6],
          [-6, -28, 5],
          [6, -6, 5.4],
        ]) {
          berry(ctx, x + dx, y + dy, rr, rr, '#e2452f', seed + dx);
          dab(ctx, x + dx, y + dy - rr, 6, 2.4, 0.2, LEAF_DARK);
        }
      }
    },
  },
  corn: {
    spots: TRIO,
    paint: (ctx, x, y, stage, r, seed) => {
      const h = [0, 0, 22, 38, 48][stage];
      brushLine(ctx, x, y, x, y - h, 3.4, '#86a93e', 1);
      for (let i = 0; i < 4; i++) {
        const py = y - 6 - (i * h) / 5;
        const side = i % 2 ? 1 : -1;
        ctx.save();
        ctx.strokeStyle = i % 2 ? LEAF : LEAF_PALE;
        ctx.lineWidth = 3.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, py);
        ctx.quadraticCurveTo(x + side * 11, py - 12, x + side * (16 + r() * 4), py + 2);
        ctx.stroke();
        ctx.restore();
      }
      if (stage === 4) {
        berry(ctx, x + 5, y - h * 0.52, 4.6, 10, '#f4c93a', seed);
        for (let i = 0; i < 4; i++) dab(ctx, x + 5, y - h * 0.52 - 6 + i * 4, 6, 1, 0, '#c99a1e');
        leaf(ctx, x + 2, y - h * 0.34, 17, 4, -1.35, '#b9c566', false);
      }
      if (stage >= 3) {
        for (let i = 0; i < 4; i++) {
          brushLine(ctx, x, y - h, x + (i - 1.5) * 4, y - h - 9 - r() * 3, 1.3, stage === 4 ? '#e8c06a' : '#c9d37a');
        }
      }
    },
  },
  beans: {
    spots: TRIO,
    paint: (ctx, x, y, stage, r) => {
      const s = size(stage);
      fan(ctx, x, y - 2, 6, 15 * s, 8 * s, '#4f8f3f', '#6dac4c', r, 3);
      fan(ctx, x, y - 11 * s, 4, 12 * s, 7 * s, '#6dac4c', '#88bf55', r, 2.2);
      if (stage === 3) flower(ctx, x + 2, y - 17, 3, '#f7d2e2');
      if (stage === 4) {
        for (const dx of [-9, -3, 4, 10]) {
          brushLine(ctx, x + dx, y - 14, x + dx + 2, y + 1, 2.8, '#d8c94a', 4);
        }
      }
    },
  },
  melon: {
    spots: ONE,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      brushLine(ctx, x - 24 * s, y - 2, x + 24 * s, y - 10, 1.6, LEAF_DARK, 8);
      for (let i = 0; i < 7; i++) {
        paintBlob(ctx, x - 22 * s + i * 7.4 * s, y - 16 * s - (i % 2) * 7, 7.5 * s, 6 * s, i % 2 ? '#5c9440' : '#6ea848', seed + i, { wobble: 0.22 });
      }
      if (stage === 3) paintBlob(ctx, x + 4, y - 4, 8, 7, '#8cb84e', seed + 9, { wobble: 0.04 });
      if (stage === 4) {
        for (const [dx, dy, k] of [
          [-12, -2, 1],
          [13, 1, 0.85],
        ]) {
          const rx = 14 * k;
          const ry = 11.5 * k;
          berry(ctx, x + dx, y + dy, rx, ry, '#9cc765', seed + dx);
          for (let i = -2; i <= 2; i++) {
            brushLine(ctx, x + dx + i * rx * 0.2, y + dy - ry + 1, x + dx + i * rx * 0.2, y + dy + ry - 1, 2, '#3f7a3c', i * 5);
          }
        }
      }
      void r;
    },
  },
  sunflower: {
    spots: DUO,
    paint: (ctx, x, y, stage, r, seed) => {
      const h = [0, 0, 20, 36, 46][stage];
      brushLine(ctx, x, y, x, y - h, 3, '#6f9a3c', 2);
      leaf(ctx, x, y - h * 0.3, 15, 6, -2.6, LEAF);
      leaf(ctx, x, y - h * 0.5, 15, 6, -0.5, LEAF_PALE);
      leaf(ctx, x, y - h * 0.7, 11, 4.5, -2.7, LEAF);
      if (stage === 3) {
        paintBlob(ctx, x, y - h, 7, 7, '#8fae44', seed);
        for (let i = 0; i < 6; i++) dab(ctx, x + Math.cos(i) * 7, y - h + Math.sin(i) * 7, 5, 2.4, i, '#f2c230');
      }
      if (stage === 4) {
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + r() * 0.15;
          leaf(ctx, x + Math.cos(a) * 6, y - h + Math.sin(a) * 6, 9, 3.6, a, i % 2 ? '#ffcf33' : '#f2a91f', false);
        }
        paintBlob(ctx, x, y - h, 7.5, 7.5, '#7a4a26', seed, { wobble: 0.05 });
        for (let i = 0; i < 8; i++) dab(ctx, x + (r() - 0.5) * 9, y - h + (r() - 0.5) * 9, 1.6, 1.6, 0, '#3f2414');
      }
    },
  },
  pumpkin: {
    spots: ONE,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      for (let i = 0; i < 6; i++) {
        leaf(ctx, x - 22 * s + i * 8.6 * s, y - 10 * s - (i % 2) * 6, 17 * s, 9 * s, -2.4 + i * 0.35 + r() * 0.3, i % 2 ? LEAF : LEAF_DARK);
      }
      if (stage === 3) paintBlob(ctx, x + 2, y - 2, 9, 8, '#b9b03e', seed, { wobble: 0.04 });
      if (stage === 4) {
        const cy = y - 4;
        for (const [dx, rx] of [
          [-11, 10],
          [11, 10],
          [-5, 11],
          [5, 11],
          [0, 9],
        ]) {
          paintBlob(ctx, x + dx, cy, rx, 14, dx === 0 ? '#f08a24' : '#e0741c', seed + dx + 20, { wobble: 0.04 });
        }
        dab(ctx, x - 8, cy - 8, 8, 4, -0.6, '#ffd39a', 0.8);
        brushLine(ctx, x, cy - 13, x + 4, cy - 21, 4, '#6b7a30', -2);
      }
    },
  },
  cabbage: {
    spots: TRIO,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      fan(ctx, x, y - 3, 6, 18 * s, 10 * s, LEAF_BLUE, '#75a58a', r, 4);
      if (stage >= 3) {
        const k = stage === 4 ? 1 : 0.7;
        paintBlob(ctx, x, y - 9 * k, 11 * k, 10 * k, '#a9cf8c', seed, { wobble: 0.08 });
        brushLine(ctx, x - 8 * k, y - 8 * k, x + 2, y - 17 * k, 1, '#e4f2c8', -5);
        brushLine(ctx, x + 8 * k, y - 6 * k, x - 1, y - 16 * k, 1, '#e4f2c8', 5);
      }
    },
  },
  kale: {
    spots: TRIO,
    paint: (ctx, x, y, stage, r, seed) => {
      const s = size(stage);
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.36;
        const len = (17 + r() * 8) * s;
        const ex = x + Math.cos(a) * len;
        const ey = y + Math.sin(a) * len;
        brushLine(ctx, x, y, ex, ey, 1.6, '#cfe0b0');
        paintBlob(ctx, ex, ey, 6 * s, 7.5 * s, i % 2 ? '#3f6e4e' : '#54855c', seed + i, { wobble: 0.34 });
      }
    },
  },
};

const cache = new Map<string, Layer>();

export function cropSprite(
  crop: CropId,
  stage: number,
  variant: number
): Layer {
  const key = `${crop}:${stage}:${variant}`;
  let layer = cache.get(key);
  if (layer) return layer;
  layer = makeLayer(SPRITE_W, SPRITE_H, 2);
  const { ctx } = layer;
  const art = CROP_ART[crop];
  const seed = 1000 + variant * 97 + crop.length * 13 + crop.charCodeAt(1);
  const r = rng(seed);
  art.spots.forEach(([x, y], i) => {
    const px = x + (r() - 0.5) * 4;
    const py = y + (r() - 0.5) * 3;
    // A soft contact shadow sits each plant in the soil.
    dab(ctx, px + 2, py + 1, stage >= 2 ? 20 : 9, stage >= 2 ? 6 : 3, 0, '#3a2414', 0.28);
    if (stage === 0) {
      paintBlob(ctx, px, py - 1, 6, 3.4, '#8d5c3c', seed + i);
      dab(ctx, px - 1.6, py - 2.6, 2.6, 2, 0, '#f0dcae');
      dab(ctx, px + 2, py - 1.6, 2.4, 1.8, 0.5, '#f0dcae');
    } else if (stage === 1) {
      seedling(ctx, px, py, r);
    } else {
      art.paint(ctx, px, py, stage, r, seed + i * 11);
    }
  });
  cache.set(key, layer);
  return layer;
}

/** One ripe plant on its own, standing on (x, y). */
export function paintPlant(ctx: Ctx, crop: CropId, x: number, y: number): void {
  CROP_ART[crop].paint(ctx, x, y, 4, rng(12 + crop.length), 40 + crop.length);
}

export function deadSprite(variant: number): Layer {
  const key = `dead:${variant}`;
  let layer = cache.get(key);
  if (layer) return layer;
  layer = makeLayer(SPRITE_W, SPRITE_H, 2);
  const { ctx } = layer;
  const r = rng(77 + variant);
  for (const [x, y] of QUAD) {
    for (let i = 0; i < 4; i++) {
      const dx = (i - 1.5) * 7 + (r() - 0.5) * 5;
      brushLine(ctx, x, y, x + dx, y - 6 - r() * 12, 1.8, '#8a6a3a', dx);
    }
    dab(ctx, x + 6, y - 2, 11, 4, 0.5, '#a5844a');
    dab(ctx, x - 6, y - 1, 10, 3.6, -0.4, '#77542c');
  }
  cache.set(key, layer);
  return layer;
}

/** A dug bed: rounded, furrowed, darker when it has drunk. */
export function soilSprite(
  season: number,
  wet: boolean,
  variant: number,
  soil: string,
  soilWet: string
): Layer {
  const key = `soil:${season}:${wet}:${variant}`;
  let layer = cache.get(key);
  if (layer) return layer;
  layer = makeLayer(TILE_W, TILE_H, 2);
  const { ctx } = layer;
  const seed = 500 + variant * 31 + (wet ? 7 : 0);
  const r = rng(seed);
  const color = wet ? soilWet : soil;
  roughRectPath(ctx, 3, 3, TILE_W - 6, TILE_H - 6, r, 1.6, 12);
  wash(ctx, color, {
    box: [3, 3, TILE_W - 6, TILE_H - 6],
    seed,
    size: 7,
    dabs: 80,
    angle: 0,
    rim: 'rgba(60,32,16,0.55)',
  });
  for (let row = 0; row < 3; row++) {
    const y = 15 + row * 17 + (r() - 0.5) * 2;
    brushLine(ctx, 8, y, TILE_W - 8, y + (r() - 0.5) * 3, 4.6, 'rgba(48,24,10,0.3)', (r() - 0.5) * 6);
    brushLine(ctx, 9, y - 4, TILE_W - 9, y - 4 + (r() - 0.5) * 2, 2.4, 'rgba(255,224,180,0.24)', (r() - 0.5) * 6);
  }
  for (let i = 0; i < 9; i++) {
    dab(ctx, 7 + r() * (TILE_W - 14), 7 + r() * (TILE_H - 14), 3 + r() * 3, 2.4, r(), wet ? '#c9d8dc' : '#dcae7c', wet ? 0.5 : 0.8);
  }
  if (season === 3) {
    for (let i = 0; i < 6; i++) {
      dab(ctx, 6 + r() * (TILE_W - 12), 6 + r() * (TILE_H - 12), 9 + r() * 10, 4, -0.1, '#f2f6fb', 0.85);
    }
  }
  cache.set(key, layer);
  return layer;
}

export function clearPlantCache(): void {
  cache.clear();
}
