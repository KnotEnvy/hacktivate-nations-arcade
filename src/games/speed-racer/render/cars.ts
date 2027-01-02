// Every car seen from behind, painted once each. Coordinates are metres with the
// origin on the road under the middle of the car and y pointing up.

import type { RivalId } from '../content/stages';
import type { CarKind } from '../sim/types';
import { box, disc, makeLayer, mix, poly, stroke, type Ctx } from './canvas';

const PPM = 64;
export const SPRITE_W = 4;
export const SPRITE_H = 3.6;
/** How far below the road line the sprite canvas reaches, for shadows. */
export const FOOT = 0.25;

export type Model = 'player' | Exclude<CarKind, 'rival'> | RivalId;

const CIVIL_PAINT = ['#7fa8d8', '#d8c27f', '#9fd0b0', '#c49ad0', '#d8917c'];

function shadow(g: Ctx, half: number, boat: boolean): void {
  disc(g, 0, 0.04, half * 1.18, boat ? 'rgba(230,250,255,0.4)' : 'rgba(12,4,28,0.42)', 0.17);
}

function tyres(g: Ctx, half: number, size = 0.52, wide = 0.38): void {
  for (const side of [-1, 1]) {
    const x = side > 0 ? half - wide - 0.02 : -half + 0.02;
    box(g, x, 0, wide, size, 0.12, '#171022');
    for (let y = 0.09; y < size - 0.06; y += 0.11) box(g, x + 0.05, y, wide - 0.1, 0.035, 0.01, '#3b3150');
  }
}

function hull(g: Ctx, half: number, stripe: string): void {
  poly(g, [-half - 0.1, 0.5, half + 0.1, 0.5, half * 0.62, 0, -half * 0.62, 0], '#d9e4f4');
  poly(g, [-half - 0.1, 0.5, half + 0.1, 0.5, half - 0.02, 0.36, -half + 0.02, 0.36], stripe);
  poly(g, [-half * 0.62, 0, half * 0.62, 0, half * 0.56, 0.1, -half * 0.56, 0.1], '#7f95b8');
}

function lamps(g: Ctx, half: number, y: number, colour: string, width = 0.42): void {
  for (const side of [-1, 1]) {
    const x = side > 0 ? half - width - 0.1 : -half + 0.1;
    disc(g, x + width / 2, y + 0.07, width * 0.75, `${colour}44`, 0.2);
    box(g, x, y, width, 0.14, 0.06, colour);
    box(g, x + 0.04, y + 0.08, width - 0.08, 0.035, 0.01, '#ffffffaa');
  }
}

function glass(g: Ctx, bottom: number, top: number, low: number, high: number): void {
  poly(g, [-low, bottom, low, bottom, high, top, -high, top], '#241a4a');
  poly(g, [-low * 0.55, bottom, -low * 0.2, bottom, high * 0.25, top, -high * 0.12, top], 'rgba(255,170,190,0.4)');
  poly(g, [low * 0.05, bottom, low * 0.16, bottom, high * 0.62, top, high * 0.5, top], 'rgba(255,230,210,0.25)');
}

/** A coupe shell shared by the player and most drivers. */
function coupe(g: Ctx, half: number, paint: string, roof = 1.48): void {
  const low = mix(paint, '#1b0d3a', 0.42);
  const lit = mix(paint, '#ffffff', 0.35);
  poly(g, [-half + 0.12, 0.22, half - 0.12, 0.22, half - 0.16, 0.46, -half + 0.16, 0.46], '#1c1330');
  poly(g, [-half, 0.38, half, 0.38, half - 0.01, 0.86, half - 0.14, 1.01, -half + 0.14, 1.01, -half + 0.01, 0.86], paint);
  poly(g, [-half, 0.38, half, 0.38, half - 0.005, 0.56, -half + 0.005, 0.56], low);
  stroke(g, [-half + 0.14, 0.99, half - 0.14, 0.99], lit, 0.045);
  poly(g, [-half * 0.74, 1.0, half * 0.74, 1.0, half * 0.5, roof, -half * 0.5, roof], paint);
  glass(g, 1.07, roof - 0.07, half * 0.63, half * 0.45);
  stroke(g, [-half * 0.48, roof - 0.01, half * 0.48, roof - 0.01], lit, 0.05);
}

type Painter = (g: Ctx, paint: number, boat: boolean, lean: number) => number;

/** Returns the half-width, for the shadow. */
function playerCar(g: Ctx, _paint: number, boat: boolean, lean: number): number {
  const half = 1.1;
  const teal = '#1fd6cc';
  if (lean) {
    const side = -Math.sign(lean);
    const reach = Math.abs(lean) * 0.17;
    poly(g, [side * half, 0.34, side * (half + reach), 0.52, side * (half + reach - 0.1), 0.98, side * (half - 0.1), 1.0], '#9a93c4');
    if (!boat) box(g, side > 0 ? half + reach - 0.3 : -half - reach + 0.02, 0.2, 0.28, 0.42, 0.12, '#171022');
  }
  if (boat) hull(g, half, teal);
  else tyres(g, half);
  g.save();
  g.translate(lean * 0.045, 0);
  coupe(g, half, '#f6f2ff');
  // Twin stripes over tail and roof.
  for (const x of [-0.24, 0.1]) {
    poly(g, [x, 0.84, x + 0.14, 0.84, x + 0.14, 1.01, x, 1.01], teal);
    poly(g, [x + lean * 0.02, 1.42, x + 0.14 + lean * 0.02, 1.42, x + 0.13 + lean * 0.03, 1.48, x + 0.01 + lean * 0.03, 1.48], teal);
  }
  box(g, -half + 0.08, 0.6, half * 2 - 0.16, 0.23, 0.08, '#2a1a48');
  lamps(g, half - 0.04, 0.645, '#ff3f6e', 0.56);
  box(g, -0.24, 0.63, 0.48, 0.16, 0.03, '#ffe9b0');
  for (const x of [-0.56, 0.56]) {
    disc(g, x, 0.33, 0.13, '#8d86a8');
    disc(g, x, 0.33, 0.085, '#1c1330');
  }
  // Rear wing.
  for (const x of [-0.72, 0.64]) box(g, x, 0.98, 0.08, 0.22, 0.02, '#1c1330');
  poly(g, [-1.09, 1.16, 1.09, 1.16, 1.05, 1.28, -1.05, 1.28], teal);
  stroke(g, [-1.04, 1.275, 1.04, 1.275], '#c9fffa', 0.035);
  for (const x of [-1.14, 1.06]) box(g, x, 1.08, 0.09, 0.3, 0.03, '#f6f2ff');
  g.restore();
  return half;
}

const civilian: Painter = (g, paint, boat) => {
  const half = 1.02;
  const colour = CIVIL_PAINT[paint % CIVIL_PAINT.length];
  if (boat) hull(g, half, colour);
  else tyres(g, half, 0.48, 0.3);
  if (paint % 5 === 1) {
    // Pickup: tailgate, then a small cab set back.
    poly(g, [-half * 0.82, 1.0, half * 0.82, 1.0, half * 0.66, 1.72, -half * 0.66, 1.72], colour);
    glass(g, 1.2, 1.62, half * 0.68, half * 0.6);
    box(g, -half, 0.36, half * 2, 0.8, 0.08, colour);
    box(g, -half + 0.16, 0.5, half * 2 - 0.32, 0.5, 0.05, mix(colour, '#1b0d3a', 0.2));
    box(g, -0.18, 0.86, 0.36, 0.07, 0.02, '#2a1a48');
  } else {
    coupe(g, half, colour, paint % 5 === 2 ? 1.75 : 1.56);
    if (paint % 5 === 3) {
      stroke(g, [-0.6, 1.62, 0.6, 1.62], '#2a1a48', 0.07);
      disc(g, 0, 1.76, 0.9, '#ff9a5a', 0.11);
      stroke(g, [-0.75, 1.76, 0.75, 1.76], '#fff1d8', 0.04);
    }
  }
  lamps(g, half, 0.66, '#ff6a5a', 0.3);
  box(g, -0.24, 0.6, 0.48, 0.16, 0.03, '#f4ecd8');
  box(g, -half + 0.05, 0.36, half * 2 - 0.1, 0.12, 0.05, '#cfc8e0');
  return half;
};

const ram: Painter = (g, _paint, boat) => {
  const half = 1.15;
  if (boat) hull(g, half, '#e0344f');
  else tyres(g, half, 0.6, 0.42);
  // Spiked side bars.
  for (const side of [-1, 1]) {
    box(g, side > 0 ? half - 0.04 : -half - 0.14, 0.46, 0.18, 0.46, 0.04, '#2a2338');
    for (const y of [0.52, 0.7, 0.86]) {
      poly(g, [side * (half + 0.12), y - 0.07, side * (half + 0.44), y, side * (half + 0.12), y + 0.07], '#e8e4f4');
    }
  }
  coupe(g, half, '#d92e4a', 1.4);
  poly(g, [-0.3, 1.0, 0.3, 1.0, 0.18, 1.14, -0.18, 1.14], '#1c1330');
  box(g, -half, 0.38, half * 2, 0.2, 0.04, '#ffb32e');
  for (let x = -half + 0.05; x < half - 0.2; x += 0.32) poly(g, [x, 0.38, x + 0.14, 0.38, x + 0.3, 0.58, x + 0.16, 0.58], '#1c1330');
  lamps(g, half, 0.68, '#ffd23f', 0.4);
  return half;
};

const shooter: Painter = (g, _paint, boat) => {
  const half = 1.15;
  if (boat) hull(g, half, '#8a54e0');
  else tyres(g, half, 0.55, 0.4);
  coupe(g, half, '#6d42bd', 1.42);
  box(g, -half + 0.06, 0.6, half * 2 - 0.12, 0.2, 0.05, '#2a1a48');
  lamps(g, half, 0.63, '#ff4fa3', 0.5);
  // Rear-facing twin gun.
  box(g, -0.5, 1.42, 1, 0.5, 0.16, '#3a3450');
  box(g, -0.5, 1.78, 1, 0.14, 0.07, '#8d86a8');
  for (const x of [-0.26, 0.26]) {
    disc(g, x, 1.62, 0.17, '#c9c2e0');
    disc(g, x, 1.62, 0.1, '#120a20');
  }
  stroke(g, [0.62, 1.4, 0.74, 2.3], '#3a3450', 0.04);
  disc(g, 0.74, 2.34, 0.07, '#ff4fa3');
  return half;
};

const armored: Painter = (g, _paint, boat) => {
  const half = 1.5;
  if (boat) hull(g, half, '#8f9ab0');
  else tyres(g, half, 0.68, 0.56);
  poly(g, [-half, 0.46, half, 0.46, half, 1.66, half - 0.3, 2.24, -half + 0.3, 2.24, -half, 1.66], '#687389');
  poly(g, [-half + 0.3, 2.24, half - 0.3, 2.24, half, 1.66, -half, 1.66], '#8994ab');
  poly(g, [-half, 0.46, half, 0.46, half, 0.74, -half, 0.74], '#454e63');
  box(g, -half + 0.22, 0.84, half * 2 - 0.44, 0.72, 0.06, '#586277');
  stroke(g, [0, 0.86, 0, 1.54], '#333a4c', 0.05);
  box(g, -0.72, 1.78, 1.44, 0.18, 0.08, '#141022');
  box(g, -0.6, 1.83, 1.2, 0.07, 0.03, '#ffb45a');
  for (let x = -half + 0.14; x < half; x += 0.34) {
    disc(g, x, 0.6, 0.045, '#c4cbdc');
    disc(g, x, 1.62, 0.045, '#c4cbdc');
  }
  box(g, -half - 0.08, 0.3, half * 2 + 0.16, 0.18, 0.06, '#2a2f40');
  lamps(g, half, 0.9, '#ff5a46', 0.3);
  return half;
};

const van: Painter = (g, _paint, boat) => {
  const half = 1.55;
  if (boat) hull(g, half, '#2bd47a');
  else tyres(g, half, 0.66, 0.52);
  box(g, -half, 0.5, half * 2, 2.5, 0.16, '#f1e9d6');
  box(g, -half, 2.72, half * 2, 0.28, 0.12, '#2bbd74');
  box(g, -half + 0.2, 0.72, half * 2 - 0.4, 1.86, 0.08, '#171130');
  for (let y = 0.95; y < 2.5; y += 0.36) stroke(g, [-half + 0.36, y, -half + 0.66, y], '#4a3f78', 0.05);
  for (let y = 0.95; y < 2.5; y += 0.36) stroke(g, [half - 0.36, y, half - 0.66, y], '#4a3f78', 0.05);
  // The ramp down to the road, with arrows pointing in.
  poly(g, [-1.2, 0.02, 1.2, 0.02, 1.0, 0.74, -1.0, 0.74], '#3a3450');
  for (const y of [0.1, 0.32, 0.54]) stroke(g, [-0.46, y, 0, y + 0.15, 0.46, y], '#ffd23f', 0.09);
  stroke(g, [-1.2, 0.02, -1.0, 0.74], '#ffd23f', 0.07);
  stroke(g, [1.2, 0.02, 1.0, 0.74], '#ffd23f', 0.07);
  lamps(g, half - 0.02, 2.79, '#ffd23f', 0.34);
  return half;
};

const vesper: Painter = (g, _paint, boat) => {
  const half = 1.12;
  if (boat) hull(g, half, '#3fe0c8');
  else tyres(g, half, 0.48, 0.42);
  for (const side of [-1, 1]) poly(g, [side * 0.78, 0.9, side * 1.12, 0.9, side * 1.3, 1.78, side * 1.06, 1.66], '#12907f');
  coupe(g, half, '#2ed1bb', 1.3);
  disc(g, 0, 1.14, 0.2, '#10202c', 0.13);
  box(g, -0.1, 1.13, 0.2, 0.05, 0.02, '#8dfff0');
  box(g, -half + 0.08, 0.64, half * 2 - 0.16, 0.14, 0.06, '#2a1040');
  box(g, -half + 0.16, 0.68, half * 2 - 0.32, 0.055, 0.02, '#ff5fb0');
  return half;
};

const brutus: Painter = (g, _paint, boat) => {
  const half = 1.38;
  if (boat) hull(g, half, '#ff9a2e');
  else tyres(g, half, 0.76, 0.6);
  for (const x of [-0.98, 0.76]) {
    box(g, x, 0.9, 0.22, 1.16, 0.06, '#b9b2c8');
    box(g, x + 0.04, 0.9, 0.06, 1.12, 0.02, '#f4f0ff');
    disc(g, x + 0.11, 2.06, 0.11, '#2a2238', 0.05);
  }
  coupe(g, half, '#f0891f', 1.54);
  stroke(g, [-0.7, 1.02, -0.56, 1.66, 0.56, 1.66, 0.7, 1.02], '#2a2238', 0.1);
  disc(g, 0, 1.2, 0.27, '#3a2230', 0.19);
  box(g, -half - 0.06, 0.34, half * 2 + 0.12, 0.24, 0.08, '#2a2238');
  lamps(g, half, 0.68, '#ff4630', 0.46);
  return half;
};

const nox: Painter = (g, _paint, boat) => {
  const half = 1.25;
  disc(g, 0, 0.1, half * 1.4, 'rgba(176,110,255,0.4)', 0.28);
  if (boat) hull(g, half, '#8a54e0');
  else tyres(g, half, 0.58, 0.46);
  for (const x of [-0.5, 0, 0.5]) poly(g, [x - 0.17, 1.4, x, x ? 2.02 : 2.3, x + 0.17, 1.4], '#8a54e0');
  for (const side of [-1, 1]) poly(g, [side * 0.9, 0.9, side * 1.24, 0.9, side * 1.56, 1.6, side * 1.02, 1.28], '#1d1234');
  coupe(g, half, '#32204f', 1.44);
  stroke(g, [-half, 0.56, half, 0.56], '#b06eff', 0.05);
  for (const side of [-1, 1]) {
    disc(g, side * 0.66, 0.74, 0.36, 'rgba(190,120,255,0.35)', 0.18);
    poly(g, [side * 0.98, 0.82, side * 0.36, 0.68, side * 0.42, 0.79], '#e8d4ff');
  }
  return half;
};

const PAINTERS: Record<Model, Painter> = {
  player: playerCar, civilian, ram, shooter, armored, van, vesper, brutus, nox,
};

export interface CarSprite {
  image: HTMLCanvasElement;
  /** A white silhouette for the flash when hit. */
  white: HTMLCanvasElement;
  /** The player's own, in orange: drawn a little larger behind, as a rim. */
  warm: HTMLCanvasElement | null;
}

const cache = new Map<string, CarSprite | null>();

export function carSprite(model: Model, paint = 0, boat = false, lean = 0): CarSprite | null {
  const key = `${model}:${paint}:${boat ? 1 : 0}:${lean}`;
  let sprite = cache.get(key);
  if (sprite !== undefined) return sprite;
  const tall = SPRITE_H + FOOT;
  const image = makeLayer(SPRITE_W * PPM, tall * PPM, g => {
    g.translate((SPRITE_W / 2) * PPM, SPRITE_H * PPM);
    g.scale(PPM, -PPM);
    const half = model === 'armored' || model === 'van' ? 1.55 : model === 'brutus' ? 1.38 : 1.15;
    shadow(g, half, boat);
    PAINTERS[model](g, paint, boat, lean);
  });
  const silhouette = (colour: string) =>
    image
      ? makeLayer(SPRITE_W * PPM, tall * PPM, g => {
          g.drawImage(image, 0, 0, SPRITE_W * PPM, tall * PPM);
          g.globalCompositeOperation = 'source-in';
          g.fillStyle = colour;
          g.fillRect(0, 0, SPRITE_W * PPM, tall * PPM);
        })
      : null;
  const white = silhouette('#ffffff');
  const warm = model === 'player' ? silhouette('#ff8a2e') : null;
  sprite = image && white ? { image, white, warm } : null;
  cache.set(key, sprite);
  return sprite;
}

/** Draws a car sprite standing on (x, y) at `scale` pixels per metre. */
export function stamp(g: Ctx, image: HTMLCanvasElement, x: number, y: number, scale: number): void {
  g.drawImage(image, x - (SPRITE_W / 2) * scale, y - SPRITE_H * scale, SPRITE_W * scale, (SPRITE_H + FOOT) * scale);
}
