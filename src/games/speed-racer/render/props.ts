// Roadside life. Each kind is painted once, in metres, with its foot at the
// bottom centre of its own canvas, and then only scaled.

import { createRng } from '@/games/shared/fx/juice';
import type { PropKind } from '../content/stages';
import { box, disc, FONT, makeLayer, mix, poly, stroke, type Ctx } from './canvas';

/** Painting resolution, pixels per metre. */
const PPM = 26;

export interface Sprite {
  image: HTMLCanvasElement;
  /** Size in metres. */
  w: number;
  h: number;
}

const SIZE: Record<Exclude<PropKind, 'cable' | 'pylon' | 'tower'>, [number, number]> = {
  palm: [6, 9],
  bush: [2.6, 1.3],
  pine: [4.4, 9],
  snowPine: [4.4, 9],
  lamp: [3.6, 7.2],
  sign: [3.2, 3.6],
  billboard: [9, 7],
  block: [9, 17],
  hut: [7, 5],
  lighthouse: [6, 20],
  rock: [5, 3],
  snowRock: [5, 3],
  crane: [12, 18],
  boxes: [7, 4.6],
  buoy: [1.2, 2.2],
  sail: [5, 7],
};

const BOARDS = [
  ['VELA MOTORS', '#ff5f8f', '#ffe9b0'],
  ['PALMSIDE INN', '#2bd4c0', '#10203c'],
  ['TIDEWATER', '#ffb13c', '#3a1148'],
  ['NIGHT RADIO', '#8d6bff', '#f4ecff'],
] as const;

type Painter = (g: Ctx, w: number, h: number, variant: number, rng: () => number) => void;

const pine = (snow: boolean): Painter => (g, w, h, _v, rng) => {
  box(g, w / 2 - 0.22, h - 1.4, 0.44, 1.4, 0.1, '#2a1a20');
  const dark = snow ? '#244152' : '#12332f';
  const light = snow ? '#3d6076' : '#1f4d43';
  for (let i = 0; i < 5; i++) {
    const top = 0.1 + i * 1.35;
    const half = 0.7 + i * 0.36 + rng() * 0.2;
    poly(g, [w / 2, top, w / 2 + half, top + 2.5, w / 2 - half, top + 2.5], dark);
    poly(g, [w / 2, top, w / 2 - half, top + 2.5, w / 2 - half * 0.2, top + 2.2], light);
    if (snow) poly(g, [w / 2, top, w / 2 + half * 0.52, top + 1.3, w / 2 + half * 0.1, top + 1.05, w / 2 - half * 0.18, top + 1.4, w / 2 - half * 0.52, top + 1.3], '#eef6ff');
  }
};

const rock = (snow: boolean): Painter => (g, w, h, variant, rng) => {
  const peak = 0.3 + rng() * 0.8;
  const points = [0.1, h, 0.7, h - 1.4 - rng(), w * 0.36, peak, w * 0.55, peak + 0.6, w * 0.72, peak + 0.2 + (variant % 3) * 0.2, w - 0.5, h - 1.2, w - 0.1, h];
  poly(g, points, snow ? '#4f627e' : '#4a2c46');
  poly(g, [0.7, h - 1.4, w * 0.36, peak, w * 0.42, h - 0.4, 0.4, h], snow ? '#7d91ae' : '#8a4c5a');
  if (snow) poly(g, [w * 0.2, peak + 1, w * 0.36, peak, w * 0.55, peak + 0.6, w * 0.72, peak + 0.4, w * 0.8, peak + 1.1, w * 0.6, peak + 1, w * 0.45, peak + 1.4], '#f1f7ff');
  else stroke(g, [w * 0.36, peak, w * 0.55, peak + 0.6, w * 0.72, peak + 0.3], '#ffae78', 0.14);
};

const PAINTERS: Record<keyof typeof SIZE, Painter> = {
  palm(g, w, h, variant, rng) {
    const lean = (variant % 3) - 1;
    const tx = w / 2 + lean * 0.9;
    const ty = 2.2;
    g.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const a = i / 16;
      const b = (i + 1) / 16;
      const at = (t: number) => [w / 2 + lean * 0.9 * t * t, h - (h - ty) * t];
      stroke(g, [...at(a), ...at(b)], i % 2 ? '#5b2e3c' : '#74404a', 0.5 - a * 0.2);
    }
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 1.15 + (i / 8) * Math.PI * 1.3 + (rng() - 0.5) * 0.2;
      const reach = 2.2 + rng() * 0.7;
      const ex = tx + Math.cos(a) * reach;
      const ey = ty + Math.sin(a) * reach * 0.7 + 1.1;
      g.fillStyle = i % 2 ? '#1d5b4c' : '#2a7a58';
      g.beginPath();
      g.moveTo(tx, ty);
      g.quadraticCurveTo(tx + Math.cos(a) * reach * 0.6, ty + Math.sin(a) * reach * 0.8 - 0.7, ex, ey);
      g.quadraticCurveTo(tx + Math.cos(a) * reach * 0.5, ty + Math.sin(a) * reach * 0.4 + 0.25, tx, ty);
      g.fill();
    }
    for (let i = 0; i < 3; i++) disc(g, tx - 0.35 + i * 0.35, ty + 0.3, 0.22, '#7a4a2c');
    stroke(g, [w / 2 + 0.16, h - 0.2, w / 2 + 0.16 + lean * 0.22, h - 3.4], 'rgba(255,170,110,0.55)', 0.08);
  },
  bush(g, w, h, variant, rng) {
    const [dark, light] = [['#5a3048', '#8d4f5a'], ['#2f4a46', '#4f7a5c'], ['#6a3a3a', '#a86a4a']][variant % 3];
    disc(g, w / 2 + 0.2, h - 0.12, w * 0.48, 'rgba(20,6,30,0.28)', 0.14);
    for (let i = 0; i < 6; i++) disc(g, 0.5 + rng() * (w - 1), h - 0.3 - rng() * 0.45, 0.3 + rng() * 0.24, dark);
    for (let i = 0; i < 4; i++) disc(g, 0.6 + rng() * (w - 1.4), h - 0.55 - rng() * 0.4, 0.14 + rng() * 0.14, light);
    for (let i = 0; i < 7; i++) {
      const x = 0.2 + rng() * (w - 0.4);
      stroke(g, [x, h - 0.1, x + (rng() - 0.5) * 0.5, h - 0.7 - rng() * 0.5], '#e8a45a', 0.07);
    }
    if (variant % 3 === 2) for (let i = 0; i < 4; i++) disc(g, 0.6 + rng() * (w - 1.2), h - 0.5 - rng() * 0.5, 0.11, '#ffd0e0');
  },
  pine: pine(false),
  snowPine: pine(true),
  lamp(g, w, h) {
    // Variants are mirrored when drawn, so the arm always reaches over the road.
    const tip = w - 1.3;
    stroke(g, [0.4, h, 0.4, 1, 0.8, 0.45, tip, 0.45], '#2a2440', 0.22);
    const glow = g.createRadialGradient(tip, 0.75, 0.05, tip, 0.75, 1.2);
    glow.addColorStop(0, 'rgba(255,236,170,0.9)');
    glow.addColorStop(1, 'rgba(255,210,120,0)');
    g.save();
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    disc(g, tip, 0.75, 1.2, glow);
    g.restore();
    box(g, tip - 0.4, 0.42, 0.8, 0.28, 0.12, '#fff3c4');
  },
  sign(g, w, h, variant) {
    box(g, w / 2 - 0.1, h - 1.8, 0.2, 1.8, 0.05, '#3a3450');
    box(g, 0.1, 0.1, w - 0.2, h - 1.7, 0.25, '#f2b23c');
    box(g, 0.28, 0.28, w - 0.56, h - 2.06, 0.15, '#2a1c3c');
    const flip = variant % 2 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const x = w / 2 + (i - 1) * 0.72;
      stroke(g, [x - 0.2 * flip, 0.55, x + 0.2 * flip, 1.05, x - 0.2 * flip, 1.55], '#ffd35c', 0.22);
    }
  },
  billboard(g, w, h, variant) {
    const [name, ground, ink] = BOARDS[variant % BOARDS.length];
    for (const x of [1.4, w - 1.8]) box(g, x, 3.4, 0.4, h - 3.4, 0.05, '#2a2238');
    box(g, 0, 0, w, 4.2, 0.3, '#2a2238');
    box(g, 0.2, 0.2, w - 0.4, 3.8, 0.2, ground);
    disc(g, 1.7, 2.1, 1.05, ink);
    for (let i = 0; i < 3; i++) box(g, 0.65, 2.2 + i * 0.34, 2.1, 0.1 + i * 0.04, 0.02, ground);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const [first, second] = name.split(' ');
    // Text is set at a large size and scaled down: tiny font sizes render badly.
    g.save();
    g.translate((w + 2.8) / 2, second ? 1.45 : 2.1);
    g.scale(0.02, 0.02);
    g.font = `italic 900 62px ${FONT}`;
    g.fillText(first, 0, 0, 270);
    if (second) g.fillText(second, 0, 70, 270);
    g.restore();
  },
  block(g, w, h, variant, rng) {
    const top = (variant % 3) * 2.4;
    const body = ['#2a2154', '#341f5c', '#1f2752'][variant % 3];
    box(g, 0.2, top, w - 0.4, h - top, 0.2, body);
    box(g, w - 1.4, top, 1.2, h - top, 0.1, mix(body, '#000000', 0.3));
    box(g, 0.2, top, w - 0.4, 0.25, 0.05, variant % 2 ? '#ff5fb0' : '#5ff0ff');
    for (let y = top + 0.9; y < h - 3; y += 1.25) {
      for (let x = 0.8; x < w - 1.9; x += 1.15) {
        const lit = rng() < 0.42;
        g.fillStyle = lit ? (rng() < 0.75 ? '#ffd58a' : '#8fe8ff') : 'rgba(150,140,220,0.16)';
        g.fillRect(x, y, 0.62, 0.72);
      }
    }
    // Lit shopfront with an awning.
    box(g, 0.8, h - 2.3, w - 2.6, 2.1, 0.1, '#ffcf8a');
    for (let x = 0.6; x < w - 2.2; x += 0.9) box(g, x, h - 2.7, 0.46, 0.55, 0.15, variant % 2 ? '#ff6f9c' : '#3fd8c8');
    box(g, w / 2 - 0.9, h - 1.8, 1.1, 1.6, 0.1, '#6b3a52');
  },
  hut(g, w, h, variant) {
    const wall = ['#f3d9b8', '#e9b7a4', '#bfe0d6'][variant % 3];
    box(g, 0.8, 2, w - 1.6, h - 2, 0.15, wall);
    poly(g, [0.2, 2.2, w / 2, 0.3, w - 0.2, 2.2], '#8c3f52');
    poly(g, [0.2, 2.2, w / 2, 0.3, w / 2, 0.75, 0.9, 2.2], '#b4546a');
    for (const x of [1.5, w - 2.6]) {
      box(g, x, 2.8, 1.1, 1, 0.1, '#ffdf8f');
      stroke(g, [x + 0.55, 2.8, x + 0.55, 3.8], '#8c3f52', 0.1);
    }
    box(g, w / 2 - 0.6, 3, 1.2, 2, 0.15, '#5b2e3c');
    for (let x = 1; x < w - 1; x += 0.55) disc(g, x, 2.35 + Math.sin(x * 3) * 0.08, 0.09, '#fff2a8');
  },
  lighthouse(g, w, h) {
    poly(g, [0.2, h, 1.4, h - 3, w - 1.6, h - 3.4, w - 0.2, h], '#4a2c46');
    poly(g, [w / 2 - 1.3, h - 3, w / 2 - 0.8, 4, w / 2 + 0.8, 4, w / 2 + 1.3, h - 3], '#f6e6da');
    for (const y of [6, 10.5]) box(g, w / 2 - 1.05, y, 2.1, 2, 0.05, '#d8466a');
    box(g, w / 2 - 1.15, 3.6, 2.3, 0.5, 0.1, '#3a2a44');
    const glow = g.createRadialGradient(w / 2, 2.7, 0.1, w / 2, 2.7, 3);
    glow.addColorStop(0, 'rgba(255,240,180,0.9)');
    glow.addColorStop(1, 'rgba(255,220,140,0)');
    disc(g, w / 2, 2.7, 3, glow);
    box(g, w / 2 - 0.6, 2, 1.2, 1.6, 0.1, '#fff4c0');
    poly(g, [w / 2 - 1, 2.1, w / 2, 0.8, w / 2 + 1, 2.1], '#8c3f52');
  },
  rock: rock(false),
  snowRock: rock(true),
  crane(g, w, h, variant) {
    const steel = variant % 2 ? '#e2733c' : '#d8a13c';
    for (const x of [3, 6]) stroke(g, [x, h, x + 0.5, 3.4], steel, 0.34);
    for (let y = 5; y < h - 1; y += 2.2) stroke(g, [3.1, y + 1.8, 6.4, y], steel, 0.16);
    stroke(g, [0.4, 3.4, w - 0.3, 3.4], steel, 0.5);
    stroke(g, [0.4, 3.2, 4.8, 0.5, w - 0.3, 3.2], '#4a2c46', 0.14);
    stroke(g, [w - 2, 3.6, w - 2, 8.4], '#2a2238', 0.09);
    box(g, w - 3.2, 8.4, 2.4, 1.3, 0.1, '#3fa8a0');
    box(g, 3.6, 3.6, 2.2, 1.6, 0.2, '#2a2238');
    disc(g, 4.8, 0.5, 0.3, '#ff6a6a');
  },
  boxes(g, w, h, variant) {
    const paints = ['#c9524f', '#2f8fa0', '#d8953c', '#6a55a8'];
    const stack = (x: number, y: number, i: number) => {
      const paint = paints[(variant + i) % paints.length];
      box(g, x, y, 3.3, 1.5, 0.08, paint);
      for (let r = x + 0.25; r < x + 3.1; r += 0.34) box(g, r, y + 0.12, 0.1, 1.26, 0.02, mix(paint, '#000000', 0.25));
      box(g, x, y, 3.3, 0.14, 0.02, mix(paint, '#ffd9b0', 0.45));
    };
    stack(0.1, h - 1.5, 0);
    stack(3.55, h - 1.5, 1);
    stack(1.6, h - 3.05, 2);
    if (variant % 2) stack(1.2, h - 4.55, 3);
  },
  buoy(g, w, h, variant) {
    const red = variant % 2 === 0;
    disc(g, w / 2, h - 0.12, 0.6, 'rgba(220,245,255,0.55)', 0.13);
    poly(g, [w / 2 - 0.45, h - 0.2, w / 2 - 0.22, 0.6, w / 2 + 0.22, 0.6, w / 2 + 0.45, h - 0.2], red ? '#ff5a6e' : '#3fe0a8');
    box(g, w / 2 - 0.34, 1.1, 0.68, 0.34, 0.05, '#f6f1e4');
    disc(g, w / 2, 0.42, 0.42, red ? 'rgba(255,120,130,0.4)' : 'rgba(110,255,200,0.4)');
    disc(g, w / 2, 0.42, 0.18, '#fff6e0');
  },
  sail(g, w, h, variant) {
    const cloth = ['#ffe9d0', '#ffb3a0', '#d8f0ff'][variant % 3];
    stroke(g, [w / 2, h - 0.8, w / 2, 0.3], '#4a3040', 0.14);
    poly(g, [w / 2 + 0.15, 0.4, w - 0.3, h - 1.4, w / 2 + 0.15, h - 1.4], cloth);
    poly(g, [w / 2 - 0.15, 1.4, 0.7, h - 1.4, w / 2 - 0.15, h - 1.4], mix(cloth, '#7a3b73', 0.3));
    poly(g, [0.3, h - 1.1, w - 0.2, h - 1.1, w - 1.1, h - 0.2, 1.2, h - 0.2], '#8c3f52');
    disc(g, w / 2, h - 0.12, w * 0.48, 'rgba(255,220,200,0.28)', 0.14);
  },
};

export type VergeKind = 'post' | 'dune' | 'grass' | 'snow';

const VERGE_SIZE: Record<VergeKind, [number, number]> = {
  post: [0.5, 1.25],
  dune: [2.8, 1.35],
  grass: [2.8, 1.35],
  snow: [2.8, 1.1],
};

function paintVerge(g: Ctx, kind: VergeKind, w: number, h: number, variant: number, rng: () => number): void {
  if (kind === 'post') {
    box(g, 0.1, 0.18, w - 0.2, h - 0.18, 0.06, '#f6ead6');
    box(g, 0.1, 0.5, w - 0.2, 0.26, 0.02, '#e2486e');
    disc(g, w / 2, 0.24, 0.24, 'rgba(255,214,110,0.55)');
    disc(g, w / 2, 0.24, 0.12, '#fff3c0');
    return;
  }
  if (kind === 'snow') {
    disc(g, w / 2, h - 0.12, w * 0.46, 'rgba(40,60,100,0.25)', 0.12);
    for (let i = 0; i < 4; i++) disc(g, 0.4 + rng() * (w - 0.8), h - 0.24 - rng() * 0.16, 0.26 + rng() * 0.24, '#e8f1fc');
    disc(g, w * 0.4, h - 0.46, 0.2, '#ffffff');
    return;
  }
  const blades = kind === 'dune' ? ['#f0b266', '#8a4a44'] : ['#6f9c62', '#2c5446'];
  disc(g, w / 2, h - 0.08, w * 0.4, 'rgba(20,6,30,0.22)', 0.1);
  g.lineCap = 'round';
  for (let i = 0; i < 24; i++) {
    const x = w / 2 + (rng() - 0.5) * w * 0.6;
    stroke(g, [x, h - 0.08, x + (x - w / 2) * 0.5 + (rng() - 0.5) * 0.3, h - 0.4 - rng() * 0.85], blades[i % 2], 0.09);
  }
  // Every other clump is in flower.
  if (variant % 2) for (let i = 0; i < 5; i++) disc(g, w * 0.22 + rng() * w * 0.56, h - 0.5 - rng() * 0.55, 0.14, i % 2 ? '#ffd0e0' : '#ffe27a');
}

const cache = new Map<string, Sprite | null>();

export function vergeSprite(kind: VergeKind, variant: number): Sprite | null {
  const key = `verge:${kind}:${variant}`;
  let sprite = cache.get(key);
  if (sprite === undefined) {
    const [w, h] = VERGE_SIZE[kind];
    const rng = createRng(variant * 131 + kind.length * 17 + kind.charCodeAt(0));
    const image = makeLayer(w * PPM * 2, h * PPM * 2, g => {
      g.scale(PPM * 2, PPM * 2);
      paintVerge(g, kind, w, h, variant, rng);
    }, 1);
    sprite = image ? { image, w, h } : null;
    cache.set(key, sprite);
  }
  return sprite;
}

export function propSprite(kind: PropKind, variant: number): Sprite | null {
  if (kind === 'cable' || kind === 'pylon' || kind === 'tower') return null;
  const key = `${kind}:${variant}`;
  let sprite = cache.get(key);
  if (sprite === undefined) {
    const [w, h] = SIZE[kind];
    const rng = createRng(variant * 97 + kind.length * 13 + kind.charCodeAt(0));
    const image = makeLayer(w * PPM, h * PPM, g => {
      g.scale(PPM, PPM);
      PAINTERS[kind](g, w, h, variant, rng);
    }, 1.5);
    sprite = image ? { image, w, h } : null;
    cache.set(key, sprite);
  }
  return sprite;
}
