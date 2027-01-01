// Stage 1, Meadow Run: farm country under a snow range. Patchwork fields,
// windmills on the crests, a red barn, oaks and a hedge of wildflowers.

import type { ThemePalette } from '../EnvironmentSystem';
import {
  alpha,
  Ctx,
  disc,
  fillRidge,
  Harmonics,
  hash,
  mist,
  mix,
  oval,
  placed,
  poly,
  ridge,
  ridgePath,
  rounded,
  Scenery,
  shade,
} from './kit';
import { meadowAir } from './air';
import { soil, turf } from './ground';

const RANGE_FAR: Harmonics = [[2, 46, 0.4], [5, 22, 1.9], [9, 10, 3.1]];
const RANGE_NEAR: Harmonics = [[3, 38, 2.2], [7, 15, 0.6], [11, 7, 4.4]];
const FIELDS_FAR: Harmonics = [[2, 26, 4.1], [5, 10, 2.8]];
const FIELDS_NEAR: Harmonics = [[3, 20, 1.2], [4, 9, 3.3]];
const PASTURE: Harmonics = [[2, 16, 1.3], [5, 7, 3.8]];

const ROOF = '#B5523B';
const WALL = '#F3E9D6';
const CROPS = ['#8FBF5A', '#B9CF62', '#E3CF63', '#6FAE58', '#A4C45C'];

function snow(
  ctx: Ctx,
  w: number,
  h: number,
  base: number,
  harmonics: Harmonics,
  line: number
): void {
  // One cap per stretch above the snow line, with a ragged lower edge.
  let open = false;
  const foot: [number, number][] = [];
  const close = () => {
    for (const [fx, fy] of foot.reverse()) ctx.lineTo(fx, fy);
    ctx.closePath();
    ctx.fill();
    foot.length = 0;
    open = false;
  };
  for (let x = 0; x <= w; x += 4) {
    const peak = base + ridge(x / w, harmonics);
    if (peak <= line) {
      if (open) close();
      continue;
    }
    if (!open) {
      ctx.beginPath();
      ctx.moveTo(x, h - peak);
      open = true;
    }
    ctx.lineTo(x, h - peak);
    const depth = Math.min(peak - line, 30) * (0.55 + 0.45 * Math.sin(x * 0.19));
    foot.push([x, h - peak + Math.max(2, depth)]);
  }
  if (open) close();
}

/** A hill cut into strips of crop, with hedges along the contours. */
function farmland(
  ctx: Ctx,
  w: number,
  h: number,
  base: number,
  harmonics: Harmonics,
  seed: number,
  fade: string,
  fadeBy: number
): void {
  ctx.save();
  ridgePath(ctx, w, h, base, harmonics);
  ctx.clip();
  const count = Math.round(w / 84);
  const lean = 46;
  for (let i = -1; i < count; i++) {
    const pick = hash(((i + count) % count) + seed);
    const x0 = (i / count) * w;
    const x1 = ((i + 1) / count) * w + 1;
    ctx.fillStyle = mix(CROPS[Math.floor(pick * CROPS.length)], fade, fadeBy);
    poly(ctx, [x0, h - base - 70, x1, h - base - 70, x1 + lean, h, x0 + lean, h]);
  }
  // Hedges follow the lie of the land.
  ctx.strokeStyle = mix('#3F7A45', fade, fadeBy);
  ctx.lineWidth = 2.5;
  for (const drop of [30, 68]) {
    ctx.beginPath();
    for (let x = 0; x <= w + 6; x += 6) {
      const y = h - base - ridge(x / w, harmonics) * 0.7 + drop;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function windmill(ctx: Ctx, x: number, y: number, s: number, turn: number, fade: number): void {
  const lit = mix(WALL, '#9FC3DA', fade);
  const dark = mix('#C9B99A', '#9FC3DA', fade);
  ctx.fillStyle = lit;
  poly(ctx, [x - 9 * s, y, x + 9 * s, y, x + 5 * s, y - 46 * s, x - 5 * s, y - 46 * s]);
  ctx.fillStyle = dark;
  poly(ctx, [x + 1 * s, y, x + 9 * s, y, x + 5 * s, y - 46 * s, x + 1 * s, y - 46 * s]);
  ctx.fillStyle = mix(ROOF, '#9FC3DA', fade);
  poly(ctx, [x - 7 * s, y - 45 * s, x + 7 * s, y - 45 * s, x + 4 * s, y - 55 * s, x - 4 * s, y - 55 * s]);
  ctx.fillStyle = mix('#5B4A43', '#9FC3DA', fade);
  ctx.fillRect(x - 2.5 * s, y - 12 * s, 5 * s, 12 * s);

  ctx.save();
  ctx.translate(x, y - 49 * s);
  ctx.rotate(turn);
  for (let blade = 0; blade < 4; blade++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = mix('#6B5A4E', '#9FC3DA', fade);
    ctx.fillRect(-1 * s, 0, 2 * s, 36 * s);
    ctx.fillStyle = alpha('#FFFFFF', 0.82 - fade * 0.3);
    ctx.fillRect(1 * s, 9 * s, 8 * s, 27 * s);
  }
  ctx.restore();
  ctx.fillStyle = mix('#5B4A43', '#9FC3DA', fade);
  disc(ctx, x, y - 49 * s, 2.5 * s);
}

function cottage(ctx: Ctx, x: number, y: number, s: number, seed: number, fade: number): void {
  const wide = (14 + hash(seed) * 10) * s;
  const tall = (9 + hash(seed + 5) * 5) * s;
  ctx.fillStyle = mix(WALL, '#9FC3DA', fade);
  ctx.fillRect(x, y - tall, wide, tall);
  ctx.fillStyle = mix(hash(seed + 9) > 0.5 ? ROOF : '#7A6A5C', '#9FC3DA', fade);
  poly(ctx, [x - 2 * s, y - tall, x + wide + 2 * s, y - tall, x + wide / 2, y - tall - 8 * s]);
}

function poplar(ctx: Ctx, x: number, y: number, s: number, color: string): void {
  ctx.fillStyle = color;
  oval(ctx, x, y - 18 * s, 4.5 * s, 18 * s);
}

/** A broad oak: a shadowed mass, lit from the upper left. */
function oak(ctx: Ctx, x: number, y: number, s: number, p: ThemePalette, seed: number): void {
  const lean = (hash(seed) - 0.5) * 6 * s;
  ctx.fillStyle = p.trunk;
  poly(ctx, [x - 5 * s, y, x + 6 * s, y, x + lean + 3 * s, y - 40 * s, x + lean - 3 * s, y - 40 * s]);
  ctx.fillStyle = shade(p.trunk, -0.25);
  poly(ctx, [x + 1 * s, y, x + 6 * s, y, x + lean + 3 * s, y - 40 * s, x + lean, y - 40 * s]);
  ctx.strokeStyle = p.trunk;
  ctx.lineWidth = 2.6 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + lean, y - 30 * s);
  ctx.lineTo(x + lean - 15 * s, y - 50 * s);
  ctx.moveTo(x + lean, y - 34 * s);
  ctx.lineTo(x + lean + 14 * s, y - 52 * s);
  ctx.stroke();

  const cx = x + lean;
  const cy = y - 64 * s;
  const blobs: [number, number, number][] = [
    [-23, 8, 19],
    [0, 12, 21],
    [23, 7, 18],
    [-13, -9, 21],
    [13, -11, 20],
    [0, -25, 17],
  ];
  ctx.fillStyle = p.foliageDark;
  for (const [dx, dy, r] of blobs) disc(ctx, cx + dx * s, cy + dy * s, r * s);
  ctx.fillStyle = p.foliageMid;
  for (const [dx, dy, r] of blobs) disc(ctx, cx + (dx - 3) * s, cy + (dy - 4) * s, r * 0.8 * s);
  ctx.fillStyle = p.foliageLight;
  for (const [dx, dy, r] of blobs.slice(3)) {
    disc(ctx, cx + (dx - 7) * s, cy + (dy - 8) * s, r * 0.46 * s);
  }
  disc(ctx, cx - 26 * s, cy + 1 * s, 7 * s);
}

function barn(ctx: Ctx, x: number, y: number, s: number): void {
  // Silo.
  ctx.fillStyle = '#DAD5C8';
  ctx.fillRect(x + 54 * s, y - 64 * s, 18 * s, 64 * s);
  ctx.fillStyle = '#AAA495';
  ctx.fillRect(x + 64 * s, y - 64 * s, 8 * s, 64 * s);
  ctx.fillStyle = '#8795A3';
  ctx.beginPath();
  ctx.arc(x + 63 * s, y - 64 * s, 9 * s, Math.PI, Math.PI * 2);
  ctx.fill();
  // Body, with its shadowed end.
  ctx.fillStyle = '#C14A33';
  ctx.fillRect(x, y - 36 * s, 52 * s, 36 * s);
  ctx.fillStyle = '#933424';
  ctx.fillRect(x + 36 * s, y - 36 * s, 16 * s, 36 * s);
  ctx.fillStyle = '#54453F';
  poly(ctx, [
    x - 4 * s, y - 36 * s,
    x + 6 * s, y - 52 * s,
    x + 18 * s, y - 62 * s,
    x + 34 * s, y - 62 * s,
    x + 46 * s, y - 52 * s,
    x + 56 * s, y - 36 * s,
  ]);
  ctx.fillStyle = WALL;
  ctx.fillRect(x + 12 * s, y - 22 * s, 18 * s, 22 * s);
  ctx.fillRect(x + 22 * s, y - 50 * s, 8 * s, 8 * s);
  ctx.strokeStyle = '#C14A33';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(x + 12 * s, y - 22 * s);
  ctx.lineTo(x + 30 * s, y);
  ctx.moveTo(x + 30 * s, y - 22 * s);
  ctx.lineTo(x + 12 * s, y);
  ctx.stroke();
}

function bale(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.fillStyle = '#D9B452';
  rounded(ctx, x, y - 13 * s, 20 * s, 13 * s, 5 * s);
  ctx.fillStyle = '#F0D078';
  oval(ctx, x + 4 * s, y - 6.5 * s, 4 * s, 6.5 * s);
  ctx.strokeStyle = '#B08A34';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x + 4 * s, y - 6.5 * s, 2.2 * s, 0, Math.PI * 2);
  ctx.stroke();
}

export const meadow: Scenery = {
  air: meadowAir,

  far(ctx, p, w, h) {
    fillRidge(ctx, w, h, 300, RANGE_FAR, p.ridgeFar, 6);
    ctx.fillStyle = alpha('#FFFFFF', 0.85);
    snow(ctx, w, h, 300, RANGE_FAR, 318);
    fillRidge(ctx, w, h, 238, RANGE_NEAR, p.ridgeMid, 6);
    ctx.fillStyle = alpha('#FFFFFF', 0.5);
    snow(ctx, w, h, 238, RANGE_NEAR, 262);

    // The far farms, bleached by distance, with a village in the fold.
    fillRidge(ctx, w, h, 168, FIELDS_FAR, mix('#7FB069', p.ridgeMid, 0.45), 6);
    farmland(ctx, w, h, 168, FIELDS_FAR, 40, '#9FC3DA', 0.45);
    const crest = (x: number, base: number, harmonics: Harmonics) =>
      h - base - ridge(x / w, harmonics);
    for (let i = 0; i < 9; i++) {
      const x = w * 0.18 + i * 17 + hash(i + 3) * 6;
      cottage(ctx, x, crest(x, 168, FIELDS_FAR) + 18, 1, i + 60, 0.35);
    }
    for (let i = 0; i < 7; i++) {
      const x = w * 0.16 + i * 30 + hash(i + 31) * 10;
      poplar(ctx, x, crest(x, 168, FIELDS_FAR) + 14, 0.9, mix('#3F7A45', '#9FC3DA', 0.4));
    }
    for (const [at, size, turn] of [
      [0.5, 1.15, 0.35],
      [0.58, 0.8, 1.0],
      [0.93, 1.0, 0.6],
    ] as const) {
      const x = w * at;
      placed(ctx, w, x, 60, px =>
        windmill(ctx, px, crest(x, 168, FIELDS_FAR) + 6, size, turn, 0.3)
      );
    }

    // The nearer fields, in full colour.
    fillRidge(ctx, w, h, 96, FIELDS_NEAR, '#7DB85C', 6);
    farmland(ctx, w, h, 96, FIELDS_NEAR, 90, '#9FC3DA', 0.18);
    for (let i = 0; i < 12; i++) {
      const x = ((i + hash(i + 77) * 0.6) / 12) * w;
      const y = crest(x, 96, FIELDS_NEAR) + 8;
      poplar(ctx, x, y, 1.2 + hash(i + 12) * 0.5, '#3F8A4B');
    }
    placed(ctx, w, w * 0.32, 70, px =>
      windmill(ctx, px, crest(w * 0.32, 96, FIELDS_NEAR) + 6, 1.55, 0.85, 0)
    );
    mist(ctx, w, h, 170, p.haze, 0.5);
  },

  mid(ctx, p, w, h) {
    const grass = ctx.createLinearGradient(0, h - 80, 0, h);
    grass.addColorStop(0, '#6FB857');
    grass.addColorStop(1, '#4F9A48');
    fillRidge(ctx, w, h, 50, PASTURE, grass, 6);
    const crest = (x: number) => h - 46 - ridge(x / w, PASTURE);

    // A rail fence along the brow.
    ctx.fillStyle = '#C9B088';
    const posts = Math.round(w / 34);
    for (let i = 0; i < posts; i++) {
      const x = (i / posts) * w;
      ctx.fillRect(x, crest(x) - 13, 3, 15);
    }
    ctx.strokeStyle = '#C9B088';
    ctx.lineWidth = 2;
    for (const rail of [10, 5]) {
      ctx.beginPath();
      for (let x = 0; x <= w + 6; x += 6) {
        const y = crest(x) - rail;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    const slot = 118;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.2 + hash(i + 41) * 0.5) / count) * w;
      const kind = hash(i + 13);
      const y = crest(x) + 4;
      if (i === 2) {
        placed(ctx, w, x, 110, px => barn(ctx, px - 30, y, 1.45));
      } else if (kind < 0.24) {
        placed(ctx, w, x, 60, px => {
          bale(ctx, px, y + 6, 1.5);
          bale(ctx, px + 38, y + 9, 1.25);
        });
      } else {
        const s = 1.25 + hash(i + 301) * 0.75;
        placed(ctx, w, x, 90, px => oak(ctx, px, y, s, p, i));
      }
    }
    mist(ctx, w, h, 120, p.haze, 0.26);
  },

  near(ctx, p, w, h) {
    const hedge = '#2F7D43';
    const hedgeLit = '#4FA055';
    const slot = 58;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      const x = ((i + hash(i + 7) * 0.5) / count) * w;
      const kind = hash(i + 211);
      if (kind < 0.5) {
        const size = 15 + hash(i + 331) * 13;
        placed(ctx, w, x, 60, px => {
          ctx.fillStyle = hedge;
          for (let b = 0; b < 4; b++) {
            disc(ctx, px + b * size * 0.6, h - size * 0.2, size * (0.7 + hash(i * 5 + b) * 0.35));
          }
          ctx.fillStyle = hedgeLit;
          for (let b = 0; b < 3; b++) {
            disc(ctx, px + b * size * 0.62 - 3, h - size * 0.55, size * 0.42);
          }
          // Wildflowers in the hedge.
          for (let f = 0; f < 6; f++) {
            ctx.fillStyle = ['#FFFFFF', '#C9BDF0', '#FF9FB0'][f % 3];
            disc(
              ctx,
              px + hash(i * 17 + f) * size * 2.2 - 4,
              h - 6 - hash(i * 19 + f) * size * 0.9,
              1.8
            );
          }
        });
      } else if (kind < 0.72) {
        const tall = 26 + hash(i + 401) * 12;
        ctx.fillStyle = '#9A7B52';
        ctx.fillRect(x, h - tall, 6, tall);
        ctx.fillStyle = '#B9986A';
        ctx.fillRect(x, h - tall, 2.5, tall);
        ctx.fillStyle = '#9A7B52';
        ctx.fillRect(x - 1, h - tall - 3, 8, 3);
        if (hash(i + 421) > 0.4) {
          ctx.fillRect(x + 6, h - tall * 0.72, slot, 4);
          ctx.fillRect(x + 6, h - tall * 0.36, slot, 4);
        }
      } else if (kind < 0.9) {
        // Lupins: spires, and violet. Nothing tall at the roadside is round
        // and gold, because that is what a coin is.
        placed(ctx, w, x, 40, px => {
          for (let f = 0; f < 3; f++) {
            const fx = px + f * 13;
            const tall = 30 + hash(i * 3 + f) * 22;
            ctx.strokeStyle = '#3F8A3A';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(fx, h);
            ctx.lineTo(fx + 2, h - tall);
            ctx.stroke();
            ctx.fillStyle = '#3F8A3A';
            oval(ctx, fx + 6, h - tall * 0.5, 6, 2.6, -0.5);
            for (let b = 0; b < 5; b++) {
              ctx.fillStyle = b % 2 ? '#8F7CC4' : '#A796D6';
              oval(ctx, fx + 2 + (b % 2 ? 1.4 : -1.4), h - tall + 12 - b * 4.2, 4.4 - b * 0.55, 3.2 - b * 0.3, 0);
            }
          }
        });
      }
    }
    void p;
  },

  front(ctx, p, w, h) {
    // Grass at the very foot of the picture: low, so it never hides a boot.
    const ink = mix('#2C6B38', '#10301C', 0.45);
    const slot = 150;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      if (hash(i + 601) > 0.62) continue;
      const x = ((i + hash(i + 17) * 0.6) / count) * w;
      placed(ctx, w, x, 70, px => {
        ctx.strokeStyle = ink;
        ctx.lineCap = 'round';
        const blades = 5 + Math.floor(hash(i + 71) * 4);
        for (let b = 0; b < blades; b++) {
          const bx = px + b * 8;
          const tall = 14 + hash(i * 13 + b) * 24;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(bx, h + 2);
          ctx.quadraticCurveTo(bx + 5, h - tall * 0.6, bx + (b - blades / 2) * 5, h - tall);
          ctx.stroke();
        }
      });
    }
    void p;
  },

  bedrock: p => shade(p.groundDeep, -0.35),

  earth(ctx, p, w, h) {
    soil(ctx, w, h, p.groundBody, p.groundDeep);
    // Stones, roots and the odd buried bone.
    const count = Math.round(w / 40);
    for (let i = 0; i < count; i++) {
      const x = ((i + hash(i + 5) * 0.8) / count) * w;
      const y = 36 + hash(i + 9) * (h - 60);
      const kind = hash(i + 23);
      if (kind < 0.5) {
        const r = 4 + hash(i + 31) * 9;
        ctx.fillStyle = mix(p.groundDeep, '#B9A28A', 0.35 + hash(i + 37) * 0.3);
        oval(ctx, x, y, r, r * 0.68, hash(i) - 0.5);
        ctx.fillStyle = alpha('#FFFFFF', 0.16);
        oval(ctx, x - r * 0.25, y - r * 0.22, r * 0.5, r * 0.26, hash(i) - 0.5);
      } else if (kind < 0.78) {
        ctx.strokeStyle = alpha('#3B2A1A', 0.7);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 26);
        ctx.bezierCurveTo(x + 8, 50, x - 10, y * 0.6 + 20, x + 6, y);
        ctx.stroke();
      }
    }
    turf(ctx, w, p.groundTop, p.grass, p.grassDry, p.groundLine, ['#FFFFFF', '#C9BDF0', '#FF9FB0']);
  },
};
