// Road traffic seen from above, painted once per kind and colour. Each faces
// right; leftward traffic is mirrored when drawn.

import type { ExpressKind, VehicleKind } from '../content/places';
import { box, ellipse, line, makeLayer, poly, type Ctx } from './draw';
import { blink } from '@/games/shared/fx/comfort';

const PAINTS = [
  ['#e0563f', '#a8321f'],
  ['#3d86d6', '#235a96'],
  ['#f2b632', '#b07c0e'],
  ['#8d62c4', '#5f3f8e'],
  ['#35b39a', '#1f7a69'],
] as const;

const GLASS = '#bfe6f5';
const GLASS_DARK = '#5d93ad';

function wheels(g: Ctx, xs: number[], h: number): void {
  for (const x of xs) {
    box(g, x - 7, 1, 14, 7, 3, '#17161b');
    box(g, x - 7, h - 8, 14, 7, 3, '#17161b');
  }
}

function lamps(g: Ctx, w: number, h: number): void {
  box(g, w - 5, 8, 4, 6, 2, '#fff6bd');
  box(g, w - 5, h - 14, 4, 6, 2, '#fff6bd');
  box(g, 1, 8, 3, 6, 1.5, '#ff5a4a');
  box(g, 1, h - 14, 3, 6, 1.5, '#ff5a4a');
}

function shell(g: Ctx, x: number, y: number, w: number, h: number, r: number, paint: readonly [string, string]): void {
  box(g, x, y, w, h, r, '#221a24');
  box(g, x + 1.5, y + 1.5, w - 3, h - 3, r - 1, paint[1]);
  box(g, x + 1.5, y + 1.5, w - 3, h - 8, r - 1, paint[0]);
  box(g, x + 6, y + 4, w - 12, 3, 1.5, 'rgba(255,255,255,0.38)');
}

function paintCar(g: Ctx, w: number, h: number, paint: readonly [string, string]): void {
  wheels(g, [16, w - 17], h);
  shell(g, 0, 4, w, h - 8, 12, paint);
  box(g, 17, 8, w - 33, h - 16, 6, GLASS_DARK);
  box(g, w - 26, 9, 9, h - 18, 4, GLASS);
  box(g, 22, 8.5, w - 52, h - 17, 4, paint[0]);
  box(g, 25, 11, w - 58, 3, 1.5, 'rgba(255,255,255,0.45)');
  lamps(g, w, h);
}

function paintTruck(g: Ctx, w: number, h: number, paint: readonly [string, string]): void {
  wheels(g, [16, 40, w - 18], h);
  // Crates on an open bed.
  box(g, 0, 4, w - 36, h - 8, 4, '#4b3522');
  box(g, 3, 7, w - 42, h - 14, 3, '#8a623c');
  for (let i = 0; i < 4; i++) {
    const x = 6 + i * ((w - 48) / 4);
    box(g, x, 9, (w - 48) / 4 - 3, h - 18, 3, i % 2 ? '#c99a58' : '#b5843f');
    line(g, x + 2, 11, x + (w - 48) / 4 - 5, h - 11, 'rgba(70,40,10,0.45)', 1.5);
  }
  shell(g, w - 34, 3, 34, h - 6, 9, paint);
  box(g, w - 17, 7, 9, h - 14, 4, GLASS);
  lamps(g, w, h);
}

function paintBus(g: Ctx, w: number, h: number, paint: readonly [string, string]): void {
  wheels(g, [22, w - 24], h);
  shell(g, 0, 3, w, h - 6, 11, paint);
  box(g, 10, 9, w - 34, h - 18, 7, '#fff3d6');
  for (let i = 0; i < 5; i++) {
    const x = 13 + i * ((w - 42) / 5);
    box(g, x, 6, (w - 42) / 5 - 4, 5, 2, GLASS);
    box(g, x, h - 11, (w - 42) / 5 - 4, 5, 2, GLASS);
    ellipse(g, x + 6, h / 2, 3.5, 3.5, i % 2 ? '#8a5a3c' : '#3a2c44');
  }
  box(g, w - 19, 7, 11, h - 14, 5, GLASS);
  lamps(g, w, h);
}

function paintBike(g: Ctx, w: number, h: number, paint: readonly [string, string]): void {
  box(g, 1, h / 2 - 4, 10, 8, 4, '#17161b');
  box(g, w - 11, h / 2 - 4, 10, 8, 4, '#17161b');
  box(g, 6, h / 2 - 6, w - 13, 12, 6, paint[1]);
  box(g, 9, h / 2 - 5, w - 20, 7, 3.5, paint[0]);
  line(g, w - 12, 7, w - 12, h - 7, '#2a2730', 3);
  ellipse(g, w / 2 - 2, h / 2, 8, 9, '#2f2a3a');
  ellipse(g, w / 2 + 2, h / 2, 6, 6, paint[0]);
  box(g, w / 2 + 4, h / 2 - 4, 3, 8, 1.5, GLASS);
}

function paintTractor(g: Ctx, w: number, h: number, paint: readonly [string, string]): void {
  box(g, 2, 0, 28, 10, 4, '#17161b');
  box(g, 2, h - 10, 28, 10, 4, '#17161b');
  for (let x = 6; x < 30; x += 6) {
    line(g, x, 1, x + 3, 9, '#4a4852', 2);
    line(g, x, h - 9, x + 3, h - 1, '#4a4852', 2);
  }
  wheels(g, [w - 14], h);
  shell(g, 18, 10, w - 18, h - 20, 7, paint);
  box(g, 10, 7, 26, h - 14, 6, '#3b2d25');
  box(g, 13, 10, 20, h - 20, 4, GLASS_DARK);
  ellipse(g, 23, h / 2, 6.5, 6.5, '#e8c26a');
  ellipse(g, 23, h / 2, 3.6, 3.6, '#c99a3d');
  ellipse(g, w - 16, h / 2, 3, 3, '#2a2730');
}

const PAINTERS: Record<VehicleKind, (g: Ctx, w: number, h: number, paint: readonly [string, string]) => void> = {
  car: paintCar,
  truck: paintTruck,
  bus: paintBus,
  bike: paintBike,
  tractor: paintTractor,
};

export const VEHICLE_H = 36;
const cache = new Map<string, HTMLCanvasElement | null>();

function cached(key: string, w: number, h: number, paint: (g: Ctx) => void): HTMLCanvasElement | null {
  let sprite = cache.get(key);
  if (sprite === undefined) {
    sprite = makeLayer(w, h, paint);
    cache.set(key, sprite);
  }
  return sprite;
}

function place(g: Ctx, sprite: HTMLCanvasElement | null, x: number, y: number, w: number, h: number, leftward: boolean): void {
  ellipse(g, x + w / 2 + 3, y + 9, w / 2, h / 2 - 7, 'rgba(10,8,20,0.28)');
  if (!sprite) return;
  g.save();
  g.translate(x + w / 2, y);
  if (leftward) g.scale(-1, 1);
  g.drawImage(sprite, -w / 2, -h / 2, w, h);
  g.restore();
}

export function drawVehicle(g: Ctx, kind: VehicleKind, paint: number, x: number, y: number, w: number, leftward: boolean): void {
  const sprite = cached(`${kind}:${paint}:${w}`, w, VEHICLE_H, c => PAINTERS[kind](c, w, VEHICLE_H, PAINTS[paint % PAINTS.length]));
  place(g, sprite, x, y, w, VEHICLE_H, leftward);
}

export function drawExpress(g: Ctx, kind: ExpressKind, x: number, y: number, w: number, leftward: boolean, time: number): void {
  const h = VEHICLE_H + 4;
  const sprite = cached(`express:${kind}`, w, h, c => {
    wheels(c, [22, 50, w - 24], h);
    if (kind === 'fire') {
      shell(c, 0, 3, w, h - 6, 9, ['#e2342c', '#9c1a17']);
      box(c, 10, 11, w - 52, h - 22, 3, '#c9ced8');
      for (let lx = 16; lx < w - 46; lx += 11) line(c, lx, 12, lx, h - 12, '#6d7484', 2);
      line(c, 10, 13, w - 42, 13, '#6d7484', 2.5);
      line(c, 10, h - 13, w - 42, h - 13, '#6d7484', 2.5);
      box(c, w - 24, 8, 12, h - 16, 4, GLASS);
    } else {
      shell(c, 0, 5, w - 18, h - 10, 8, ['#f0a020', '#a86608']);
      box(c, 8, 11, w - 78, h - 22, 4, '#5b4632');
      box(c, w - 58, 8, 30, h - 16, 6, GLASS_DARK);
      box(c, w - 40, 10, 9, h - 20, 3, GLASS);
      poly(c, [[w - 18, 2], [w, 0], [w - 6, h], [w - 18, h - 2]], '#c9ced8');
      line(c, w - 3, 3, w - 8, h - 3, '#8b93a5', 2);
    }
  });
  place(g, sprite, x, y, w, h, leftward);
  const lit = blink(Math.floor(time * 9) % 2, 0) === 0;
  const cab = leftward ? x + 34 : x + w - 40;
  ellipse(g, cab, y - 8, 5, 5, kind === 'fire' ? (lit ? '#7fd0ff' : '#ff4a3a') : lit ? '#ffe37a' : '#c98a10');
  ellipse(g, cab, y + 8, 5, 5, kind === 'fire' ? (lit ? '#ff4a3a' : '#7fd0ff') : lit ? '#c98a10' : '#ffe37a');
}
