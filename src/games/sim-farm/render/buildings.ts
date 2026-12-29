// The house, barn and workshops, each a little painted thing with a character.

import {
  brushLine,
  dab,
  paintBlob,
  paintPoly,
  rng,
  type Ctx,
} from './brush';
import { INK, type Palette } from './palette';

function shadow(ctx: Ctx, x: number, y: number, rx: number): void {
  ctx.fillStyle = 'rgba(50,40,40,0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 6, y, rx, rx * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
}

function window_(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  lit: boolean,
  seed: number
): void {
  paintPoly(
    ctx,
    [
      [x - 2, y - 2],
      [x + w + 2, y - 2],
      [x + w + 2, y + h + 2],
      [x - 2, y + h + 2],
    ],
    '#7a5238',
    seed,
    { jitter: 0.5, rim: null }
  );
  ctx.fillStyle = lit ? '#ffd77a' : '#9fc4d0';
  ctx.fillRect(x, y, w, h);
  dab(ctx, x + w * 0.3, y + h * 0.3, w * 0.7, 2.4, -0.7, '#fff6d8', 0.8);
  ctx.fillStyle = '#7a5238';
  ctx.fillRect(x + w / 2 - 0.8, y, 1.6, h);
  ctx.fillRect(x, y + h / 2 - 0.8, w, 1.6);
}

function door(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  seed: number
): void {
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + w / 2);
  ctx.quadraticCurveTo(x, y, x + w / 2, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + w / 2);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,35,25,0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  brushLine(ctx, x + w / 2, y + 3, x + w / 2, y + h - 1, 1, 'rgba(60,35,25,0.4)');
  dab(ctx, x + w * 0.76, y + h * 0.6, 3, 3, 0, '#f2c65a');
  void seed;
}

/** Walls with a pitched roof; the eaves at `eave`, ground at `base`. */
function cabin(
  ctx: Ctx,
  x: number,
  base: number,
  w: number,
  eave: number,
  peak: number,
  wall: string,
  roof: string,
  palette: Palette,
  seed: number
): void {
  paintPoly(
    ctx,
    [
      [x, eave],
      [x + w, eave],
      [x + w, base],
      [x, base],
    ],
    wall,
    seed,
    { jitter: 0.8, angle: 1.5 }
  );
  paintPoly(
    ctx,
    [
      [x - 7, eave + 4],
      [x + w / 2 - 4, peak],
      [x + w / 2 + 4, peak],
      [x + w + 7, eave + 4],
      [x + w, eave + 9],
      [x + w / 2, peak + 11],
      [x, eave + 9],
    ],
    roof,
    seed + 4,
    { jitter: 0.8 }
  );
  paintPoly(
    ctx,
    [
      [x + 1, eave + 6],
      [x + w / 2, peak + 10],
      [x + w - 1, eave + 6],
    ],
    wall,
    seed + 9,
    { jitter: 0.4, rim: null }
  );
  brushLine(ctx, x - 6, eave + 4, x + w / 2, peak, 3.5, roof);
  brushLine(ctx, x + w + 6, eave + 4, x + w / 2, peak, 3.5, roof);
  if (palette.snow) {
    brushLine(ctx, x - 7, eave + 2, x + w / 2, peak - 2, 5, '#f6f8fc');
    brushLine(ctx, x + w + 7, eave + 2, x + w / 2, peak - 2, 5, '#e6edf6');
  }
}

export function chimney(
  ctx: Ctx,
  x: number,
  y: number,
  palette: Palette,
  seed: number
): void {
  paintPoly(
    ctx,
    [
      [x - 6, y],
      [x + 6, y],
      [x + 6, y + 22],
      [x - 6, y + 22],
    ],
    '#b0664a',
    seed,
    { jitter: 0.6 }
  );
  ctx.fillStyle = palette.snow ? '#f6f8fc' : '#7b4634';
  ctx.fillRect(x - 8, y - 3, 16, 4);
}

/** The farmhouse grows from cottage to a two-storey home. */
export function house(
  ctx: Ctx,
  level: number,
  palette: Palette,
  winter: boolean
): void {
  const base = 200;
  const lit = winter;
  shadow(ctx, 68, base, 62);
  const wall = '#f3e3bd';
  const roof = '#b4503c';
  if (level >= 2) {
    chimney(ctx, 100, 90, palette, 31);
    cabin(ctx, 34, base, 78, 134, 92, wall, roof, palette, 40);
    window_(ctx, 45, 142, 15, 14, lit, 41);
    window_(ctx, 84, 142, 15, 14, lit, 42);
    window_(ctx, 65, 116, 14, 12, true, 43);
    window_(ctx, 44, 169, 16, 15, lit, 44);
    door(ctx, 66, 164, 20, 36, '#4d7a6a', 45);
    // A porch along the front.
    cabin(ctx, 90, base, 34, 172, 154, '#e9cf9c', '#8a5a3c', palette, 46);
    window_(ctx, 99, 178, 15, 12, lit, 47);
    brushLine(ctx, 73, 92, 73, 80, 2, INK);
    brushLine(ctx, 65, 80, 82, 80, 2, INK);
    dab(ctx, 83, 80, 7, 5, 0, INK);
  } else if (level === 1) {
    chimney(ctx, 92, 112, palette, 31);
    cabin(ctx, 18, base, 68, 152, 108, wall, roof, palette, 40);
    cabin(ctx, 82, base, 42, 166, 140, '#e9cf9c', '#9a5a40', palette, 50);
    window_(ctx, 27, 163, 15, 15, lit, 41);
    door(ctx, 52, 164, 20, 36, '#4d7a6a', 45);
    window_(ctx, 95, 174, 16, 13, lit, 47);
    window_(ctx, 45, 132, 13, 11, true, 43);
  } else {
    chimney(ctx, 94, 120, palette, 31);
    cabin(ctx, 30, base, 76, 156, 112, wall, roof, palette, 40);
    window_(ctx, 40, 167, 17, 16, lit, 41);
    door(ctx, 72, 164, 21, 36, '#4d7a6a', 45);
    window_(ctx, 61, 138, 13, 11, true, 43);
  }
  if (!winter) {
    // A flower box under the first window.
    const x = level === 1 ? 27 : level >= 2 ? 44 : 40;
    const y = level >= 2 ? 187 : level === 1 ? 181 : 186;
    ctx.fillStyle = '#7a5238';
    ctx.fillRect(x - 2, y, 20, 5);
    for (let i = 0; i < 5; i++) {
      dab(ctx, x + i * 4, y - 1, 5, 4, 0, palette.speck[i % palette.speck.length]);
    }
  }
}

export function barn(
  ctx: Ctx,
  big: boolean,
  palette: Palette,
  winter: boolean
): void {
  const base = 202;
  const red = '#a83f33';
  shadow(ctx, 730, base, 62);
  if (big) {
    // A silo stands behind the enlarged barn.
    paintPoly(
      ctx,
      [
        [766, 110],
        [796, 110],
        [796, base],
        [766, base],
      ],
      '#c9c2b4',
      71,
      { angle: 1.57 }
    );
    paintBlob(ctx, 781, 110, 16, 12, palette.snow ? '#f4f7fb' : '#8d98a4', 72);
  }
  const x = big ? 676 : 684;
  const w = big ? 92 : 84;
  cabin(ctx, x, base, w, 142, 96, red, '#5d4a52', palette, 60);
  // Loft door and the big crossed doors.
  window_(ctx, x + w / 2 - 8, 120, 16, 14, winter, 61);
  const dw = 40;
  const dx = x + w / 2 - dw / 2;
  paintPoly(
    ctx,
    [
      [dx, 162],
      [dx + dw, 162],
      [dx + dw, base],
      [dx, base],
    ],
    '#7d2e29',
    63,
    { jitter: 0.5 }
  );
  const trim = '#f2e2c0';
  brushLine(ctx, dx, 162, dx + dw, 162, 2.6, trim);
  brushLine(ctx, dx, 162, dx, base, 2.6, trim);
  brushLine(ctx, dx + dw, 162, dx + dw, base, 2.6, trim);
  brushLine(ctx, dx + dw / 2, 162, dx + dw / 2, base, 2.6, trim);
  brushLine(ctx, dx, 162, dx + dw / 2, base, 1.8, trim);
  brushLine(ctx, dx + dw / 2, 162, dx, base, 1.8, trim);
  brushLine(ctx, dx + dw / 2, 162, dx + dw, base, 1.8, trim);
  brushLine(ctx, dx + dw, 162, dx + dw / 2, base, 1.8, trim);
}

export function coop(ctx: Ctx, big: boolean, palette: Palette): void {
  const x = 690;
  shadow(ctx, 728, 286, 40);
  brushLine(ctx, x + 6, 272, x + 4, 288, 4, palette.trunk);
  brushLine(ctx, x + 56, 272, x + 58, 288, 4, palette.trunk);
  cabin(ctx, x, 276, big ? 80 : 62, 246, 222, '#d9a864', '#8a4a36', palette, 80);
  door(ctx, x + 10, 252, 16, 24, '#6e4a30', 81);
  if (big) window_(ctx, x + 50, 253, 14, 11, false, 82);
  else dab(ctx, x + 44, 258, 12, 10, 0, '#6e4a30');
  brushLine(ctx, x + 14, 276, x - 2, 292, 4, '#b98a52');
}

export function well(
  ctx: Ctx,
  level: number,
  palette: Palette
): void {
  const x = 56;
  const y = 262;
  shadow(ctx, x, y + 18, 34);
  paintBlob(ctx, x, y + 8, 28, 16, '#a9a196', 90, { wobble: 0.08 });
  paintPoly(
    ctx,
    [
      [x - 28, y - 4],
      [x + 28, y - 4],
      [x + 26, y + 12],
      [x - 26, y + 12],
    ],
    '#b8b0a2',
    91
  );
  for (let i = 0; i < 9; i++) {
    dab(ctx, x - 22 + i * 5.6, y + (i % 2 ? 8 : 1), 9, 5, 0.1, '#8f877c', 0.8);
  }
  paintBlob(ctx, x, y - 5, 28, 9, '#938a7f', 92, { wobble: 0.04 });
  paintBlob(ctx, x, y - 5, 21, 6, '#35566a', 93, { wobble: 0.03 });
  brushLine(ctx, x - 24, y - 4, x - 22, y - 38, 5, palette.trunk);
  brushLine(ctx, x + 24, y - 4, x + 22, y - 38, 5, palette.trunk);
  paintPoly(
    ctx,
    [
      [x - 34, y - 34],
      [x, y - 52],
      [x + 34, y - 34],
      [x + 30, y - 29],
      [x, y - 44],
      [x - 30, y - 29],
    ],
    level > 0 ? '#4f7a84' : '#8a5a3c',
    94
  );
  if (palette.snow) {
    brushLine(ctx, x - 33, y - 36, x, y - 54, 5, '#f4f7fb');
    brushLine(ctx, x + 33, y - 36, x, y - 54, 5, '#e6edf6');
  }
  brushLine(ctx, x, y - 42, x, y - 16, 1.4, INK);
  paintPoly(
    ctx,
    [
      [x - 6, y - 19],
      [x + 6, y - 19],
      [x + 4, y - 9],
      [x - 4, y - 9],
    ],
    '#9a6a43',
    95,
    { jitter: 0.3 }
  );
  if (level > 1) {
    brushLine(ctx, x + 36, y + 14, x + 36, y - 16, 5, '#4f7a84');
    brushLine(ctx, x + 36, y - 16, x + 50, y - 4, 4, '#4f7a84');
  }
}

export function barrels(ctx: Ctx, palette: Palette): void {
  for (const [x, y] of [
    [112, 228],
    [100, 244],
  ]) {
    paintBlob(ctx, x, y, 12, 17, '#9a6a43', 100 + x, { wobble: 0.04 });
    brushLine(ctx, x - 11, y - 7, x + 11, y - 7, 2.4, '#5b4a44');
    brushLine(ctx, x - 11, y + 8, x + 11, y + 8, 2.4, '#5b4a44');
    paintBlob(ctx, x, y - 15, 9, 3.5, palette.snow ? '#f4f7fb' : '#4c7d90', 101);
  }
}

/** Small workshops; each has one thing that says what it is. */
export function workshop(
  ctx: Ctx,
  kind: 'mill' | 'kitchen' | 'dairy' | 'press' | 'loom',
  x: number,
  base: number,
  palette: Palette
): void {
  const walls = {
    mill: ['#e8d7b0', '#7a5238'],
    kitchen: ['#f0c9a0', '#9c3f36'],
    dairy: ['#e9eef0', '#4f7a94'],
    press: ['#d9bf7a', '#6d7a3a'],
    loom: ['#e3c4cf', '#6e4a72'],
  }[kind];
  shadow(ctx, x, base, 34);
  const seed = 110 + x;
  cabin(ctx, x - 28, base, 56, base - 30, base - 58, walls[0], walls[1], palette, seed);
  if (kind === 'mill') {
    const cx = x + 30;
    const cy = base - 18;
    paintBlob(ctx, cx, cy, 17, 17, '#8a5a3c', seed + 2, { wobble: 0.03 });
    paintBlob(ctx, cx, cy, 11, 11, '#d9b98a', seed + 3, { wobble: 0.02 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      brushLine(ctx, cx, cy, cx + Math.cos(a) * 16, cy + Math.sin(a) * 16, 2, '#6e4a30');
    }
    door(ctx, x - 16, base - 24, 14, 24, '#6e4a30', seed);
  } else if (kind === 'kitchen') {
    chimney(ctx, x + 18, base - 62, palette, seed + 5);
    door(ctx, x - 20, base - 24, 14, 24, '#6e4a30', seed);
    window_(ctx, x + 3, base - 22, 18, 13, true, seed + 6);
    paintBlob(ctx, x + 12, base - 6, 9, 5, '#d0913f', seed + 7);
  } else if (kind === 'dairy') {
    door(ctx, x - 20, base - 24, 14, 24, '#4f7a94', seed);
    for (const dx of [6, 21]) {
      paintPoly(
        ctx,
        [
          [x + dx - 6, base - 15],
          [x + dx - 3, base - 20],
          [x + dx + 3, base - 20],
          [x + dx + 6, base - 15],
          [x + dx + 6, base],
          [x + dx - 6, base],
        ],
        '#c4ccd2',
        seed + dx,
        { jitter: 0.3 }
      );
      brushLine(ctx, x + dx - 6, base - 9, x + dx + 6, base - 9, 1.6, '#7d8890');
    }
  } else if (kind === 'press') {
    door(ctx, x - 20, base - 24, 14, 24, '#6d7a3a', seed);
    brushLine(ctx, x + 4, base, x + 4, base - 26, 4, '#7a5238');
    brushLine(ctx, x + 22, base, x + 22, base - 26, 4, '#7a5238');
    brushLine(ctx, x + 1, base - 24, x + 25, base - 24, 4, '#7a5238');
    brushLine(ctx, x + 13, base - 34, x + 13, base - 14, 3, '#5b4a44');
    paintBlob(ctx, x + 13, base - 8, 11, 7, '#e0b64a', seed + 2);
  } else {
    door(ctx, x - 20, base - 24, 14, 24, '#6e4a72', seed);
    const r = rng(seed);
    const stripes = ['#c8463c', '#f2b23c', '#4f7a94', '#6d8a3a'];
    brushLine(ctx, x + 2, base - 26, x + 28, base - 26, 2, '#7a5238');
    for (let i = 0; i < 4; i++) {
      brushLine(
        ctx,
        x + 5 + i * 6,
        base - 25,
        x + 5 + i * 6 + (r() - 0.5) * 2,
        base - 4,
        5,
        stripes[i]
      );
    }
  }
}

/** A fence with posts and two wavering rails. */
export function fence(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  palette: Palette,
  seed: number
): void {
  const r = rng(seed);
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.round(len / 26));
  const wood = '#a77c50';
  for (const lift of [7, 15]) {
    brushLine(ctx, x0, y0 - lift, x1, y1 - lift, 2.6, wood, (r() - 0.5) * 3);
  }
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = y0 + ((y1 - y0) * i) / n;
    brushLine(ctx, x, y + 1, x + (r() - 0.5) * 1.5, y - 20, 4.5, '#8a6240');
    dab(ctx, x - 1, y - 19, 4, 3, 0, palette.snow ? '#f4f7fb' : '#c29a6a');
  }
}
