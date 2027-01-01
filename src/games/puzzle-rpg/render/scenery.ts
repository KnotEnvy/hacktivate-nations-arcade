// Painted backdrops: the five regions, the town and the map scroll.

import { createRng } from '@/games/shared/fx/juice';
import {
  alpha,
  blot,
  brush,
  circle,
  grain,
  paper,
  poly,
  settle,
  sheet,
  type Ctx,
  type Job,
  type Point,
} from './paint';

export interface Scheme {
  sky: string;
  far: string;
  mid: string;
  near: string;
  mist: string;
  moon: string;
}

export const SCHEMES: Scheme[] = [
  { sky: '#10191f', far: '#3f626c', mid: '#1f363c', near: '#0a1416', mist: '#7fb0ae', moon: '#d8f0e8' },
  { sky: '#1b1116', far: '#74403c', mid: '#40221f', near: '#110809', mist: '#d08466', moon: '#ffd0a8' },
  { sky: '#14151f', far: '#575d78', mid: '#2e3244', near: '#0c0e16', mist: '#a0a6c4', moon: '#eceefa' },
  { sky: '#111829', far: '#465e90', mid: '#253459', near: '#090e1c', mist: '#9cbae8', moon: '#e4eeff' },
  { sky: '#110d1f', far: '#53407e', mid: '#2d224e', near: '#0b0714', mist: '#b098e0', moon: '#efe2ff' },
];

/** A ragged mountain ridge filled down to `floor`, with inked crest. */
function ridge(
  g: Ctx,
  seed: number,
  base: number,
  height: number,
  floor: number,
  color: string,
  peaks = 4,
  /** Dissolve into the paper at the foot instead of standing on ground. */
  fade = false
): void {
  const rand = createRng(seed);
  const pts: Point[] = [[-20, base]];
  const step = 840 / (peaks * 2);
  for (let i = 1; i <= peaks * 2; i++) {
    const x = -20 + i * step + (rand() - 0.5) * step * 0.6;
    const y =
      i % 2
        ? base - height * (0.45 + rand() * 0.55)
        : base - height * rand() * 0.25;
    const [px, py] = pts[pts.length - 1];
    for (let k = 1; k < 4; k++) {
      pts.push([
        px + ((x - px) * k) / 4,
        py + ((y - py) * k) / 4 + (rand() - 0.5) * 9,
      ]);
    }
    pts.push([x, y]);
  }
  // The wash: dense under the crest, thinning into fog toward the foot.
  const top = Math.min(...pts.map(p => p[1]));
  const wash = g.createLinearGradient(0, top, 0, fade ? floor : Math.min(floor, base + 60));
  wash.addColorStop(0, color);
  wash.addColorStop(0.55, fade ? alpha(color, 0.6) : color);
  wash.addColorStop(1, alpha(color, fade ? 0 : 0.35));
  g.save();
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts) g.lineTo(x, y);
  g.lineTo(830, floor);
  g.lineTo(-30, floor);
  g.closePath();
  g.fillStyle = wash;
  g.fill();
  g.clip();
  // Pigment pooled where the brush paused, and pale water where it ran thin.
  for (let i = 2; i < pts.length - 1; i += 2) {
    const [x, y] = pts[i];
    blot(g, x, y + 10 + rand() * 18, 18 + rand() * 30, 8 + rand() * 16, 'rgba(0,0,0,0.13)', seed + i, 0.4);
    blot(g, x + (rand() - 0.5) * 60, y + 34 + rand() * 40, 10 + rand() * 30, 16 + rand() * 30, 'rgba(230,236,240,0.04)', seed + i + 3, 0.45);
  }
  // Folds in the rock, dragged downhill with a dry brush.
  for (let i = 2; i < pts.length - 2; i += 2) {
    const [x, y] = pts[i];
    const run = (rand() - 0.5) * 44;
    brush(g, [[x, y + 2], [x + run * 0.4, y + 18], [x + run, y + 28 + rand() * 46]], 3 + rand() * 6, 'rgba(0,0,0,0.22)', seed + i, 1);
  }
  g.restore();
  brush(g, pts, 7, 'rgba(0,0,0,0.42)', seed + 1, 1);
  // Moonlight catching the crest.
  brush(g, pts.map(([x, y]) => [x, y - 2.5] as Point), 2, 'rgba(226,236,244,0.2)', seed + 2, 0.6);
}

function mist(g: Ctx, y: number, color: string, strength: number): void {
  const fade = g.createLinearGradient(0, y - 34, 0, y + 34);
  fade.addColorStop(0, alpha(color, 0));
  fade.addColorStop(0.5, alpha(color, strength));
  fade.addColorStop(1, alpha(color, 0));
  g.fillStyle = fade;
  g.fillRect(0, y - 34, 800, 68);
}

function moon(g: Ctx, x: number, y: number, color: string): void {
  blot(g, x, y, 40, 40, alpha(color, 0.07), 3, 0.08);
  blot(g, x, y, 25, 25, alpha(color, 0.75), 4, 0.025);
  blot(g, x + 9, y - 6, 22, 22, alpha(color, 0.12), 5, 0.1);
}

function reeds(g: Ctx, seed: number, x: number, floor: number, color: string): void {
  const rand = createRng(seed);
  for (let i = 0; i < 16; i++) {
    const bx = x + (rand() - 0.5) * 90;
    const h = 26 + rand() * 70;
    const lean = (rand() - 0.5) * 30;
    brush(g, [[bx, floor], [bx + lean * 0.3, floor - h * 0.6], [bx + lean, floor - h]], 3.4, color, seed + i, 0.4);
    if (i % 3 === 0) blot(g, bx + lean, floor - h, 2.6, 8, color, i, 0.1);
  }
}

function deadTree(g: Ctx, seed: number, x: number, floor: number, h: number, color: string): void {
  const rand = createRng(seed);
  brush(g, [[x, floor], [x + 4, floor - h * 0.45], [x - 3, floor - h]], 16, color, seed, 1);
  for (let i = 0; i < 6; i++) {
    const y = floor - h * (0.35 + i * 0.11);
    const side = i % 2 ? 1 : -1;
    brush(g, [[x, y], [x + side * (20 + rand() * 24), y - 12 - rand() * 20], [x + side * (30 + rand() * 40), y - 24 - rand() * 24]], 6.5 - i * 0.6, color, seed + i + 1, 0.8);
  }
}

function hangingBell(g: Ctx, x: number, y: number, s: number, color: string): void {
  brush(g, [[x, 0], [x, y]], 1.6, color, x, 0);
  poly(g, [[x - 8 * s, y], [x + 8 * s, y], [x + 14 * s, y + 24 * s], [x - 14 * s, y + 24 * s]], color);
  blot(g, x, y, 7 * s, 6 * s, color, x + 1, 0.06);
  brush(g, [[x - 16 * s, y + 25 * s], [x, y + 28 * s], [x + 16 * s, y + 25 * s]], 4.5 * s, color, x + 2, 0.5);
}

function paperKite(g: Ctx, x: number, y: number, s: number, color: string): void {
  poly(g, [[x, y - 18 * s], [x + 13 * s, y], [x, y + 22 * s], [x - 13 * s, y]], color);
  brush(g, [[x, y - 18 * s], [x, y + 22 * s]], 1.6, 'rgba(0,0,0,0.4)', x, 0);
  brush(g, [[x - 13 * s, y], [x + 13 * s, y]], 1.6, 'rgba(0,0,0,0.4)', x, 0);
  brush(g, [[x, y + 22 * s], [x - 8 * s, y + 42 * s], [x + 3 * s, y + 58 * s], [x - 10 * s, y + 78 * s]], 1.4, color, x + 9, 0);
}

const battlePaper = (region: number) => paper(`battle${region}`, SCHEMES[region].sky, 7 + region);
const mapPaper = (region: number) => paper(`map${region}`, SCHEMES[region].sky, 29 + region);

// Each backdrop in two paintings, its paper first, so neither holds a frame long.
export const backdropJobs = (region: number): Job[] => [
  () => settle(battlePaper(region)),
  () => settle(battleBackdrop(region)),
];
export const mapSheetJobs = (region: number): Job[] => [
  () => settle(mapPaper(region)),
  () => settle(mapBackdrop(region)),
];

/** The fighting stage above and the unrolled paper the runes rest on. */
export function battleBackdrop(region: number): HTMLCanvasElement {
  return sheet(`battle:${region}`, 800, 600, g => {
    const s = SCHEMES[region];
    g.drawImage(battlePaper(region), 0, 0, 800, 600);
    // A sweep of dilute wash across the sky before anything solid.
    brush(g, [[-30, 70], [170, 40], [390, 96], [620, 56], [830, 92]], 66, alpha(s.mist, 0.1), 5 + region, 1);
    moon(g, 402, 52, s.moon);
    ridge(g, 11 + region, 190, 130, 262, s.far, 3);
    mist(g, 180, s.mist, 0.3);
    ridge(g, 23 + region, 226, 84, 262, s.mid, 5);
    mist(g, 228, s.mist, 0.14);
    if (region === 0) {
      reeds(g, 5, 14, 244, s.near);
      reeds(g, 9, 786, 244, s.near);
      reeds(g, 13, 420, 232, s.mid);
      for (let i = 0; i < 9; i++) brush(g, [[100 + i * 72, 250 + (i % 3) * 3], [150 + i * 72, 250 + (i % 3) * 3]], 2, alpha(s.moon, 0.14), i, 1);
    } else if (region === 1) {
      deadTree(g, 31, 26, 248, 180, s.near);
      deadTree(g, 37, 772, 248, 210, s.near);
      deadTree(g, 41, 438, 232, 110, s.mid);
      const rand = createRng(77);
      for (let i = 0; i < 60; i++) circle(g, rand() * 800, 60 + rand() * 180, rand() * 1.6, alpha('#ff9a55', 0.2 + rand() * 0.5));
    } else if (region === 2) {
      poly(g, [[-10, 250], [-10, 40], [34, 62], [52, 120], [88, 150], [96, 250]], s.near);
      poly(g, [[810, 250], [810, 30], [770, 58], [746, 130], [708, 160], [700, 250]], s.near);
      hangingBell(g, 118, 34, 1, s.near);
      hangingBell(g, 172, 18, 0.7, s.mid);
      hangingBell(g, 668, 40, 1.15, s.near);
      hangingBell(g, 438, 22, 0.55, s.mid);
    } else if (region === 3) {
      paperKite(g, 150, 58, 1.1, alpha('#e8dcc4', 0.5));
      paperKite(g, 640, 40, 0.8, alpha('#ff9a7a', 0.42));
      paperKite(g, 470, 88, 0.55, alpha('#9fe0d0', 0.45));
      poly(g, [[-10, 250], [-10, 120], [46, 132], [60, 200], [110, 250]], s.near);
      poly(g, [[810, 250], [810, 108], [752, 128], [736, 206], [690, 250]], s.near);
      for (let i = 0; i < 6; i++) brush(g, [[60 + i * 130, 90 + (i % 3) * 30], [130 + i * 130, 84 + (i % 3) * 30], [160 + i * 130, 94 + (i % 3) * 30]], 2.4, alpha(s.moon, 0.16), i + 3, 1);
    } else {
      const rand = createRng(99);
      for (let i = 0; i < 80; i++) circle(g, rand() * 800, rand() * 150, rand() * 1.3, alpha(s.moon, 0.2 + rand() * 0.6));
      for (let i = 0; i < 9; i++) brush(g, [[330 + i * 9, 236 - i * 13], [470 - i * 9, 236 - i * 13]], 4, alpha(s.mist, 0.28), i, 0.6);
      for (const x of [40, 760]) {
        brush(g, [[x, 250], [x, 110]], 7, s.near, x, 0.4);
        blot(g, x, 104, 18, 22, '#241d33', x, 0.05);
      }
    }
    // Ground, one heavy wet stroke.
    poly(g, [[0, 236], [800, 236], [800, 268], [0, 268]], alpha(s.near, 0.9));
    brush(g, [[-20, 242], [180, 234], [420, 240], [640, 233], [830, 242]], 17, s.near, 51 + region, 1);
    brush(g, [[-10, 262], [300, 266], [560, 259], [810, 265]], 10, '#08070c', 61, 1);
    g.fillStyle = 'rgba(6,5,10,0.58)';
    g.fillRect(0, 268, 800, 332);
    grain(g, 800, 600, 5, 0.4);
  });
}

export const BEACON_SPOTS: Point[] = [
  [96, 262],
  [236, 208],
  [610, 196],
  [706, 128],
  [444, 74],
];

/** The village of Paperbridge below the mountain road. */
export function townBackdrop(): HTMLCanvasElement {
  return sheet('town', 800, 600, g => {
    g.drawImage(paper('town', '#141422', 19), 0, 0, 800, 600);
    brush(g, [[-30, 90], [220, 50], [470, 120], [830, 60]], 90, 'rgba(138,146,192,0.1)', 3, 1);
    moon(g, 160, 62, '#e8e2ff');
    ridge(g, 71, 310, 280, 600, '#3b3f68', 2);
    mist(g, 252, '#8a92c0', 0.3);
    ridge(g, 73, 362, 150, 600, '#23254a', 4);
    mist(g, 336, '#8a92c0', 0.22);
    // The road up, stone by stone.
    brush(g, [[400, 420], [250, 380], [96, 278], [160, 242], [236, 224], [380, 250], [520, 232], [610, 212], [662, 176], [706, 144], [620, 116], [520, 112], [444, 92]], 7, 'rgba(226,212,180,0.20)', 75, 1);
    for (const [x, y] of BEACON_SPOTS) {
      brush(g, [[x, y + 16], [x, y - 4]], 5, '#0c0b14', x, 0.2);
      brush(g, [[x - 9, y + 17], [x + 9, y + 17]], 5, '#0c0b14', x + 1, 0);
    }
    ridge(g, 79, 440, 60, 600, '#121222', 6);
    // River.
    brush(g, [[-20, 568], [220, 540], [420, 566], [640, 548], [830, 570]], 34, '#1d2a48', 81, 1);
    for (let i = 0; i < 14; i++) brush(g, [[30 + i * 58, 548 + (i % 4) * 9], [66 + i * 58, 548 + (i % 4) * 9]], 2, 'rgba(255,196,120,0.22)', i, 1);
  });
}

/** One village roof-and-wall, its window warm. Feet at (x, y). */
export function house(g: Ctx, x: number, y: number, w: number, h: number, seed: number): void {
  const half = w / 2;
  // Plaster walls, warmed from inside.
  poly(g, [[x - half + 8, y], [x - half + 6, y - h * 0.56], [x + half - 6, y - h * 0.56], [x + half - 8, y]], '#4a3b46');
  blot(g, x, y - h * 0.27, w * 0.32, h * 0.26, 'rgba(255,170,90,0.2)', seed + 9, 0.14);
  brush(g, [[x - half + 8, y], [x - half + 6, y - h * 0.56]], 5, '#140d14', seed, 0.3);
  brush(g, [[x + half - 8, y], [x + half - 6, y - h * 0.56]], 5, '#140d14', seed + 1, 0.3);
  brush(g, [[x - half + 2, y], [x + half - 2, y]], 5, '#140d14', seed + 7, 0.6);
  poly(g, [[x - half - 12, y - h * 0.5], [x - w * 0.28, y - h * 0.9], [x + w * 0.28, y - h * 0.9], [x + half + 12, y - h * 0.5]], '#171221');
  brush(g, [[x - half - 16, y - h * 0.52], [x - w / 4, y - h * 0.6], [x + w / 4, y - h * 0.6], [x + half + 16, y - h * 0.54]], 7, '#08060c', seed + 2, 0.8);
  for (let k = -2; k <= 2; k++) brush(g, [[x + k * w * 0.11, y - h * 0.87], [x + k * w * 0.19, y - h * 0.6]], 2.2, 'rgba(170,150,200,0.28)', seed + k + 20, 0.6);
  // Moonlight along the ridge tile.
  brush(g, [[x - w * 0.35, y - h * 0.9], [x, y - h * 0.95], [x + w * 0.35, y - h * 0.9]], 5, '#6a5c8c', seed + 3, 1);
  blot(g, x, y - h * 0.27, w * 0.17, h * 0.18, '#ffb866', seed + 4, 0.05);
  blot(g, x, y - h * 0.27, w * 0.09, h * 0.1, '#ffe0a8', seed + 8, 0.08);
  brush(g, [[x, y - h * 0.45], [x, y - h * 0.09]], 2.4, '#3a2014', seed + 5, 0);
  brush(g, [[x - w * 0.16, y - h * 0.27], [x + w * 0.16, y - h * 0.27]], 2.4, '#3a2014', seed + 6, 0);
}

/** A hand-drawn scroll for a region map. */
export function mapBackdrop(region: number, height = 600): HTMLCanvasElement {
  // An upright phone's scroll is longer: the same hills, set further apart.
  const k = height / 600;
  return sheet(height === 600 ? `map:${region}` : `map:${region}:${height}`, 800, height, g => {
    const s = SCHEMES[region];
    g.drawImage(height === 600 ? mapPaper(region) : paper(`map${region}`, s.sky, 29 + region, height), 0, 0, 800, height);
    const rand = createRng(300 + region);
    brush(g, [[-30, 130 * k], [220, 80 * k], [460, 170 * k], [830, 100 * k]], 110, alpha(s.mist, 0.1), 7 + region, 1);
    ridge(g, 101 + region, 200 * k, 130, 340 * k, s.far, 3, true);
    mist(g, 232 * k, s.mist, 0.18);
    ridge(g, 117 + region, 392 * k, 96, 540 * k, s.mid, 4, true);
    mist(g, 420 * k, s.mist, 0.14);
    ridge(g, 131 + region, height - 10, 100, height, s.near, 5);
    for (let i = 0; i < 22; i++) {
      const x = 40 + rand() * 720;
      const y = (200 + rand() * 360) * k;
      const c = i % 3 ? alpha(s.mist, 0.3) : alpha(s.near, 0.9);
      if (region === 0) {
        reeds(g, i + 7, x, y, c);
        brush(g, [[x - 40, y + 4], [x, y + 1], [x + 46, y + 5]], 2.4, alpha(s.moon, 0.16), i, 1);
      } else if (region === 1) deadTree(g, i + 9, x, y, 36 + rand() * 50, c);
      else if (region === 2) hangingBell(g, x, y - 90, 0.45 + rand() * 0.5, c);
      else if (region === 3) paperKite(g, x, y - 80, 0.35 + rand() * 0.45, c);
      else brush(g, [[x - 34, y], [x, y - 22 - rand() * 30], [x + 36, y]], 9, c, i, 1);
    }
    grain(g, 800, height, 9, 0.7);
  });
}
