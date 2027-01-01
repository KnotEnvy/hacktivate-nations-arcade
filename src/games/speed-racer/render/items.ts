// Things on and above the road that are not cars: fire, hazards, the chopper,
// section gates and the bridge's ironwork.

import { blink, idleTime } from '@/games/shared/fx/comfort';
import { STAGES } from '../content/stages';
import { CHOPPER } from '../sim/tuning';
import type { Bomb, Chopper, Hazard, Shot } from '../sim/types';
import type { Camera, Point, Slice } from './camera';
import { box, disc, label, makeLayer, poly, quad, stroke, type Ctx } from './canvas';
import type { View } from './view';

const orbs = new Map<string, HTMLCanvasElement | null>();

export type Glow = 'fire' | 'blast' | 'puff';

function orb(name: Glow | 'mine'): HTMLCanvasElement | null {
  let image = orbs.get(name);
  if (image !== undefined) return image;
  image = makeLayer(64, 64, g => {
    if (name === 'mine') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        stroke(g, [32, 36, 32 + Math.cos(a) * 29, 36 + Math.sin(a) * 25], '#1a1426', 5);
        disc(g, 32 + Math.cos(a) * 28, 36 + Math.sin(a) * 24, 3.5, '#c9c2e0');
      }
      disc(g, 32, 36, 20, '#2a2140');
      disc(g, 25, 29, 7, '#6a5c96');
      disc(g, 32, 36, 7, '#ff4a5a');
      return;
    }
    const glow = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    const [core, mid, edge] =
      name === 'fire' ? ['#ffffff', '#ff4a6a', 'rgba(255,40,90,0)']
      : name === 'blast' ? ['#fffbe0', '#ffa02e', 'rgba(255,70,40,0)']
      : ['rgba(235,226,255,0.95)', 'rgba(180,168,214,0.6)', 'rgba(150,140,190,0)'];
    glow.addColorStop(0, core);
    glow.addColorStop(name === 'puff' ? 0.55 : 0.38, mid);
    glow.addColorStop(1, edge);
    disc(g, 32, 32, 32, glow);
  });
  orbs.set(name, image);
  return image;
}

export function puff(g: Ctx, name: Glow, x: number, y: number, r: number): void {
  const image = orb(name);
  if (image) g.drawImage(image, x - r, y - r, r * 2, r * 2);
}

const tail: Point = { x: 0, y: 0, scale: 0, z: 0, clip: 0 };

export function drawShot(g: Ctx, camera: Camera, shot: Shot, at: Point, time: number): void {
  if (shot.kind === 'enemy') {
    disc(g, at.x, at.y + 0.8 * at.scale, 0.5 * at.scale, 'rgba(255,60,90,0.35)', 0.14 * at.scale);
    const r = Math.max(3, at.scale * (0.55 + 0.06 * Math.sin(idleTime(time) * 24)));
    puff(g, 'fire', at.x, at.y, r * 1.7);
    stroke(g, [at.x - r, at.y, at.x + r, at.y], '#fff2f4', Math.max(1, r * 0.14));
    stroke(g, [at.x, at.y - r, at.x, at.y + r], '#fff2f4', Math.max(1, r * 0.14));
  } else if (shot.kind === 'bullet') {
    const back = camera.project(shot.z - 4.5, shot.x, 0.7, tail);
    if (!back) return;
    stroke(g, [back.x, back.y, at.x, at.y], 'rgba(255,190,80,0.55)', Math.max(2, at.scale * 0.2));
    stroke(g, [(back.x + at.x) / 2, (back.y + at.y) / 2, at.x, at.y], '#fff6c0', Math.max(1.5, at.scale * 0.09));
  } else {
    const r = Math.max(3, at.scale * 0.28);
    puff(g, 'fire', at.x, at.y + r, r * (2.2 + Math.sin(idleTime(time) * 40) * 0.5));
    disc(g, at.x, at.y, r, '#eef0ff');
    disc(g, at.x, at.y, r * 0.5, '#8d3fd0');
    for (const side of [-1, 1]) poly(g, [at.x + side * r * 0.8, at.y, at.x + side * r * 2, at.y + r, at.x + side * r * 0.6, at.y + r * 0.7], '#c9c2e0');
  }
}

/** `flat` is how far the road plane is stretched against what stands on it. */
export function drawHazard(g: Ctx, hazard: Hazard, at: Point, time: number, flat = 1): void {
  const s = at.scale;
  const { x, y } = at;
  switch (hazard.kind) {
    case 'mine': {
      const image = orb('mine');
      const size = 1.7 * s;
      const bob = Math.sin(idleTime(time) * 4 + hazard.z) * 0.08 * s;
      disc(g, x, y, 0.95 * s, 'rgba(230,250,255,0.3)', 0.22 * s * flat);
      if (image) g.drawImage(image, x - size / 2, y - size * 0.82 + bob, size, size);
      if (blink(Math.sin(time * 9) > 0 ? 1 : 0)) puff(g, 'fire', x, y - size * 0.26 + bob, size * 0.24);
      break;
    }
    case 'oil':
      disc(g, x, y, 1.9 * s, 'rgba(16,8,30,0.85)', 0.5 * s * flat);
      disc(g, x + 0.9 * s, y + 0.1 * s * flat, 0.7 * s, 'rgba(16,8,30,0.8)', 0.22 * s * flat);
      disc(g, x - 0.5 * s, y - 0.1 * s * flat, 0.7 * s, 'rgba(150,110,255,0.55)', 0.1 * s * flat);
      break;
    case 'ice':
      disc(g, x, y, 1.9 * s, 'rgba(208,240,255,0.72)', 0.5 * s * flat);
      stroke(g, [x - 1.1 * s, y + 0.1 * s, x - 0.2 * s, y - 0.16 * s], '#ffffff', Math.max(1, s * 0.06));
      stroke(g, [x + 0.1 * s, y + 0.18 * s, x + 0.9 * s, y - 0.06 * s], '#ffffff', Math.max(1, s * 0.05));
      break;
    case 'slick':
      disc(g, x, y, 1.7 * s, 'rgba(46,220,196,0.62)', 0.45 * s * flat);
      for (let i = 0; i < 2; i++) {
        g.strokeStyle = '#d8fff8';
        g.lineWidth = Math.max(1, s * 0.07);
        g.beginPath();
        g.ellipse(x, y, (0.6 + i * 0.6) * s, (0.14 + i * 0.16) * s * flat, 0, idleTime(time) * 3 + i * 2, idleTime(time) * 3 + i * 2 + 3.6);
        g.stroke();
      }
      break;
    case 'smoke': {
      const grow = 1 + (2.5 - hazard.life);
      g.save();
      g.globalAlpha = Math.min(1, hazard.life);
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + idleTime(time);
        puff(g, 'puff', x + Math.cos(a) * s * grow, y - s * (0.5 + 0.35 * (i % 3)) * grow * 0.6, s * (0.9 + (i % 3) * 0.2) * grow * 0.7);
      }
      g.restore();
      break;
    }
  }
}

/** The mark where a bomb will land, travelling with the player, and the bomb above it. */
export function drawBomb(g: Ctx, camera: Camera, z: number, bomb: Bomb): void {
  const at = camera.project(z + bomb.dz + 0.4, bomb.x);
  if (!at) return;
  const left = bomb.t / CHOPPER.fuse;
  const s = at.scale;
  const rx = 0.3 * 7 * s;
  const deep = (0.3 * camera.view.stretch) / camera.view.zoom;
  const ring = (k: number, colour: string, width: number) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(at.x, at.y, rx * k, rx * k * deep, 0, 0, Math.PI * 2);
    g.stroke();
  };
  disc(g, at.x, at.y, rx, `rgba(255,50,70,${0.16 + 0.3 * (1 - left)})`, rx * deep);
  ring(1, '#fff1c0', 3);
  ring(1 + left * 1.2, '#ff4a5a', 4);
  stroke(g, [at.x - rx * 1.15, at.y, at.x - rx * 0.55, at.y], '#fff1c0', 4);
  stroke(g, [at.x + rx * 0.55, at.y, at.x + rx * 1.15, at.y], '#fff1c0', 4);
  const bx = at.x;
  const by = at.y - (16 * left + 0.5) * s * 0.55 - 12;
  const r = 0.34 * s;
  disc(g, bx, by, r * 0.7, '#1c1430', r);
  disc(g, bx - r * 0.2, by - r * 0.3, r * 0.18, '#8d86a8');
  poly(g, [bx - r * 0.7, by - r * 1.5, bx + r * 0.7, by - r * 1.5, bx + r * 0.25, by - r * 0.8, bx - r * 0.25, by - r * 0.8], '#ffb32e');
}

/** How high the chopper hangs, and how large, on each shape. */
export const chopperHang = (view: View) =>
  view.tall ? { y: Math.max(285, view.horizon - 140), size: 1.25 } : { y: 138, size: 1 };

export function chopperPosition(chopper: Chopper, time: number, view: View): { x: number; y: number } {
  const hang = chopperHang(view);
  const rise = chopper.leaving > 0 ? chopper.leaving * 90 : 0;
  const entry = Math.max(0, 1 - chopper.t / 1.4);
  return { x: 400 + chopper.x * 230, y: hang.y + Math.sin(idleTime(time) * 2.3) * 6 - rise - entry * entry * (hang.y + 82) };
}

export function drawChopper(g: Ctx, chopper: Chopper, time: number, flash: boolean, view: View): void {
  const { x, y } = chopperPosition(chopper, time, view);
  const tilt = Math.sin(idleTime(time) * 1.1) * 0.06;
  g.save();
  g.translate(x, y);
  g.scale(chopperHang(view).size, chopperHang(view).size);
  g.rotate(tilt);
  const body = flash ? '#ffffff' : '#3b3566';
  stroke(g, [-52, 34, 52, 34], '#171130', 5);
  stroke(g, [-34, 20, -40, 34], '#171130', 4);
  stroke(g, [34, 20, 40, 34], '#171130', 4);
  // Stub wings with pods, seen head on.
  box(g, -70, 2, 140, 8, 4, '#241e48');
  for (const side of [-1, 1]) {
    box(g, side * 62 - 9, 6, 18, 16, 6, '#171130');
    disc(g, side * 62, 14, 4, '#ff6a7a');
  }
  disc(g, 0, 0, 38, body, 27);
  disc(g, 0, -4, 25, flash ? '#ffffff' : '#ff9a6a', 15);
  disc(g, -9, -8, 8, 'rgba(255,240,220,0.8)', 5);
  box(g, -12, 16, 24, 14, 5, '#171130');
  disc(g, 0, 23, 4, blink(Math.sin(time * 14) > 0 ? 1 : 0) ? '#ffd23f' : '#ff4a5a');
  box(g, -4, -36, 8, 12, 2, '#171130');
  const spin = Math.cos(idleTime(time) * 42);
  stroke(g, [-112 * spin, -36 - 6 * spin, 112 * spin, -36 + 6 * spin], 'rgba(235,230,255,0.85)', 4);
  disc(g, 0, -36, 110, 'rgba(235,230,255,0.13)', 9);
  g.restore();
}

/** The arch over the first stretch of a section, with its name on it. */
export function drawGate(g: Ctx, slice: Slice): void {
  const s = slice.scale;
  if (s < 2.2 || s > 130) return;
  const half = slice.w * 1.32;
  const top = slice.y - 8.2 * s;
  for (const side of [-1, 1]) {
    const x = slice.x + side * half;
    box(g, x - 0.35 * s, top, 0.7 * s, slice.y - top, 0.15 * s, '#2a1c48');
    box(g, x - 0.08 * s, top, 0.16 * s, slice.y - top, 0.05 * s, '#5ff0ff');
  }
  box(g, slice.x - half - 0.35 * s, top, half * 2 + 0.7 * s, 2.3 * s, 0.4 * s, '#2a1c48');
  box(g, slice.x - half, top + 2.0 * s, half * 2, 0.14 * s, 0.05 * s, '#ff5fb0');
  box(g, slice.x - half, top + 0.16 * s, half * 2, 0.14 * s, 0.05 * s, '#ffd35c');
  if (s > 5) label(g, STAGES[slice.segment.stage].name, slice.x, top + 1.18 * s, 1.35 * s, '#fff6dc', 'center');
}

/** Guard rails and suspension cables for one bridge segment. */
export function drawBridge(g: Ctx, near: Slice, far: Slice, world: number): void {
  if (near.y > near.clip + 40) return;
  const PYLON = 320 / 4;
  const sag = (i: number) => {
    const t = (((i % PYLON) + PYLON) % PYLON) / PYLON;
    return 2.6 + 17 * Math.pow(t * 2 - 1, 2);
  };
  for (const side of [-1, 1]) {
    const nx = near.x + side * near.w * 1.1;
    const fx = far.x + side * far.w * 1.1;
    quad(g, nx, near.y - 1.05 * near.scale, fx, far.y - 1.05 * far.scale, fx, far.y - 0.72 * far.scale, nx, near.y - 0.72 * near.scale, '#e8566a');
    if (world % 2 === 0) stroke(g, [nx, near.y, nx, near.y - 1 * near.scale], '#7a2f48', Math.max(1, near.scale * 0.12));
    const wx = near.x + side * near.w * 1.22;
    const wf = far.x + side * far.w * 1.22;
    const high = near.y - sag(world) * near.scale;
    stroke(g, [wx, high, wf, far.y - sag(world + 1) * far.scale], '#ff7a5c', Math.max(1, near.scale * 0.2));
    if (world % 4 === 0) stroke(g, [wx, near.y, wx, high], 'rgba(255,150,120,0.75)', Math.max(0.8, near.scale * 0.06));
    if (world % PYLON === 0) {
      const top = near.y - 22 * near.scale;
      box(g, wx - 0.7 * near.scale, top, 1.4 * near.scale, near.y - top, 0.2 * near.scale, '#c23a54');
      box(g, wx - 0.7 * near.scale, top, 0.45 * near.scale, near.y - top, 0.1 * near.scale, '#ff7a5c');
      puff(g, 'fire', wx, top, Math.max(2, near.scale));
    }
  }
  if (world % PYLON === 0) {
    const half = near.w * 1.22;
    for (const h of [21, 14]) box(g, near.x - half, near.y - h * near.scale, half * 2, 1.3 * near.scale, 0.3 * near.scale, '#c23a54');
  }
}
