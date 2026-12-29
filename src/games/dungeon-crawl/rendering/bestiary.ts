// Outlines for the monsters that would otherwise borrow another's. Each family
// keeps its original in TileRenderer; everything here is told apart by shape
// first and colour second. Drawing only.

import type { Enemy } from '../entities/Enemy';

export interface Sprite {
  ctx: CanvasRenderingContext2D;
  enemy: Enemy;
  px: number;
  py: number;
  half: number;
  body: string;
  accent: string;
  time: number;
}

function rect(s: Sprite, color: string, x: number, y: number, w: number, h: number): void {
  s.ctx.fillStyle = color;
  s.ctx.fillRect(s.px + x, s.py + y, w, h);
}

function poly(s: Sprite, color: string, points: number[]): void {
  const { ctx, px, py } = s;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(px + points[0], py + points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(px + points[i], py + points[i + 1]);
  ctx.closePath();
  ctx.fill();
}

function dot(s: Sprite, color: string, x: number, y: number, r: number): void {
  s.ctx.fillStyle = color;
  s.ctx.beginPath();
  s.ctx.arc(s.px + x, s.py + y, r, 0, Math.PI * 2);
  s.ctx.fill();
}

/** Where a frontal blocker's guard sits: the side it faces. */
function guard(s: Sprite): [number, number] {
  return [
    Math.round(s.enemy.facingX * (s.half - 1)),
    Math.round(s.enemy.facingY * (s.half - 1)),
  ];
}

const wave = (s: Sprite, speed: number): number => Math.sin(s.time * speed + s.enemy.id);

export const SILHOUETTES: Readonly<Record<string, (s: Sprite) => void>> = {
  // ---------------------------------------------------------------- armoured
  'ember-wight': s => {
    const flick = Math.round(wave(s, 9) * 2);
    // A burnt husk crowned in its own fire.
    poly(s, s.accent, [-7, -5, -5, -15 - flick, -2, -8, 0, -16 + flick, 3, -8, 6, -14 - flick, 7, -5]);
    poly(s, s.body, [-8, -6, 8, -6, 6, 10, -6, 10]);
    rect(s, s.accent, -1, -3, 3, 11);
    rect(s, '#1a0c06', -5, -4, 3, 3);
    rect(s, '#1a0c06', 3, -4, 3, 3);
    const [gx, gy] = guard(s);
    dot(s, '#2b1a12', gx, gy + 1, 6);
    dot(s, s.accent, gx, gy + 1, 2);
  },
  'slag-thrall': s => {
    // All shoulder and fist; the head is sunk between them.
    poly(s, s.body, [-s.half - 2, -6, s.half + 2, -6, 6, 11, -6, 11]);
    rect(s, s.body, -4, -10, 8, 5);
    rect(s, s.body, -s.half - 3, -1, 6, 10);
    rect(s, s.body, s.half - 3, -1, 6, 10);
    rect(s, s.accent, -7, -2, 5, 2);
    rect(s, s.accent, -3, 0, 2, 7);
    rect(s, s.accent, 3, -4, 6, 2);
    rect(s, s.accent, -2, -8, 5, 2);
    const [gx, gy] = guard(s);
    poly(s, '#6a5248', [gx - 5, gy - 7, gx + 5, gy - 5, gx + 4, gy + 7, gx - 4, gy + 6]);
  },
  'brass-warden': s => {
    // A machine: square head, one lens, a cog on either shoulder.
    rect(s, s.body, -6, -14, 12, 9);
    dot(s, s.accent, 0, -10, 2.5);
    rect(s, s.body, -8, -4, 16, 14);
    rect(s, '#4a3812', -8, 3, 16, 2);
    for (const side of [-11, 11]) {
      dot(s, s.accent, side, -3, 4);
      for (let i = 0; i < 4; i++) {
        const a = s.time * 1.5 + (i * Math.PI) / 2;
        rect(s, s.accent, side + Math.round(Math.cos(a) * 5) - 1, -3 + Math.round(Math.sin(a) * 5) - 1, 3, 3);
      }
      dot(s, '#4a3812', side, -3, 1.5);
    }
    rect(s, s.body, -6, 10, 4, 4);
    rect(s, s.body, 2, 10, 4, 4);
    const [gx, gy] = guard(s);
    rect(s, '#e8c46a', gx - 4, gy - 8, 8, 17);
    rect(s, '#4a3812', gx - 1, gy - 8, 2, 17);
  },
  'bone-raker': s => {
    // Horned, lean, dragging long rakes.
    poly(s, s.accent, [-5, -9, -11, -15, -3, -12]);
    poly(s, s.accent, [5, -9, 11, -15, 3, -12]);
    rect(s, s.accent, -4, -12, 8, 7);
    rect(s, '#141a34', -3, -10, 2, 3);
    rect(s, '#141a34', 1, -10, 2, 3);
    rect(s, s.body, -2, -5, 4, 14);
    for (let i = 0; i < 3; i++) rect(s, s.body, -7, -4 + i * 4, 14, 2);
    const swing = Math.round(wave(s, 5) * 2);
    for (const side of [-1, 1]) {
      rect(s, s.body, side * 9 - 1, -2, 3, 9 + side * swing);
      for (let t = -1; t <= 1; t++) rect(s, s.accent, side * 9 + t * 3 - 1, 7 + side * swing, 2, 5);
    }
    const [gx, gy] = guard(s);
    rect(s, s.accent, gx - 2, gy - 6, 4, 11);
  },
  'barbed-sentinel': s => {
    // A ring of thorns with a hooked pike.
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const c = Math.cos(a);
      const n = Math.sin(a);
      poly(s, s.accent, [c * 15, n * 15, c * 7 - n * 3, n * 7 + c * 3, c * 7 + n * 3, n * 7 - c * 3]);
    }
    dot(s, s.body, 0, 0, 9);
    rect(s, '#1a0604', -5, -3, 10, 3);
    rect(s, s.accent, -2, -3, 4, 3);
    const [gx, gy] = guard(s);
    rect(s, '#c9a48a', gx - 1, gy - 13, 3, 24);
    poly(s, '#e8d0c0', [gx, gy - 17, gx + 5, gy - 9, gx + 1, gy - 11, gx - 3, gy - 9]);
  },

  // ---------------------------------------------------------------- ranged
  salamander: s => {
    // Low on four legs, tail curled, a ridge of flame down its back.
    const side = s.enemy.facingX < 0 ? -1 : 1;
    const step = Math.round(wave(s, 11) * 2);
    rect(s, s.body, -8, -1, 15, 7);
    rect(s, s.body, side * 6 - 4, -4, 9, 7);
    rect(s, s.body, -side * 12 - 2, 0, 6, 4);
    rect(s, s.body, -side * 13 - 2, -5, 4, 6);
    for (const [x, lift] of [[-7, step], [-2, -step], [3, step]]) rect(s, s.body, x, 6, 3, 3 + lift / 2);
    for (let i = 0; i < 3; i++) {
      poly(s, s.accent, [-7 + i * 5, -1, -5 + i * 5, -8 - (i === 1 ? step : -step), -3 + i * 5, -1]);
    }
    rect(s, '#1a0a02', side * 8 - 1, -2, 2, 2);
    if (s.enemy.windup > 0) dot(s, '#ffe27a', side * 12, 0, 4 + wave(s, 30));
  },
  'bone-archer': s => {
    // A thin frame behind a bow that bends before it looses.
    rect(s, s.body, -5, -12, 9, 8);
    rect(s, s.accent, -3, -9, 2, 3);
    rect(s, s.accent, 1, -9, 2, 3);
    rect(s, s.body, -1, -4, 2, 10);
    for (let i = 0; i < 3; i++) rect(s, s.body, -5, -3 + i * 3, 9, 1);
    rect(s, s.body, -4, 6, 2, 6);
    rect(s, s.body, 2, 6, 2, 6);
    const side = s.enemy.facingX < 0 ? -1 : 1;
    const { ctx, px, py } = s;
    ctx.strokeStyle = '#a8763a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px + side * 3, py, 11, side > 0 ? -1.2 : Math.PI - 1.2, side > 0 ? 1.2 : Math.PI + 1.2);
    ctx.stroke();
    ctx.lineWidth = 1;
    const pull = s.enemy.windup > 0 ? -5 : 4;
    rect(s, '#e8e2d0', side > 0 ? pull : -pull - 14, -1, 14, 2);
    rect(s, s.accent, side > 0 ? pull + 13 : -pull - 16, -2, 3, 4);
  },
  'ash-harrier': s => {
    // A beaked bird on stilts; the wings lift as it draws breath.
    const lift = s.enemy.windup > 0 ? -9 : Math.round(wave(s, 4) * 2);
    const side = s.enemy.facingX < 0 ? -1 : 1;
    dot(s, s.body, 0, 0, 6);
    poly(s, s.body, [-4, -2, -14, -4 + lift, -8, 5]);
    poly(s, s.body, [4, -2, 14, -4 + lift, 8, 5]);
    dot(s, s.body, side * 3, -8, 4.5);
    poly(s, s.accent, [side * 6, -11, side * 14, -6, side * 6, -6]);
    rect(s, '#140806', side * 3 - 1, -10, 2, 2);
    rect(s, s.accent, -4, 6, 2, 7);
    rect(s, s.accent, 2, 6, 2, 7);
    if (s.enemy.windup > 0) dot(s, '#ffd0a0', side * 15, -6, 3 + wave(s, 30));
  },

  // ---------------------------------------------------------------- flyers
  gargoyle: s => {
    // Stone wings in hard angles, and horns.
    const flap = Math.round(wave(s, 10) * 3);
    poly(s, s.body, [-4, -3, -15, -11 + flap, -12, -1 + flap, -9, -3 + flap, -7, 4]);
    poly(s, s.body, [4, -3, 15, -11 + flap, 12, -1 + flap, 9, -3 + flap, 7, 4]);
    rect(s, s.body, -5, -5, 10, 13);
    poly(s, s.accent, [-5, -5, -6, -12, -1, -5]);
    poly(s, s.accent, [5, -5, 6, -12, 1, -5]);
    rect(s, '#2a1008', -3, -2, 2, 2);
    rect(s, '#2a1008', 1, -2, 2, 2);
    rect(s, s.accent, -4, 8, 3, 3);
    rect(s, s.accent, 1, 8, 3, 3);
  },
  'mote-swarm': s => {
    // Not one thing but many.
    for (let i = 0; i < 9; i++) {
      const a = s.time * (i % 2 ? 2.6 : -1.9) + i * 0.7 + s.enemy.id;
      const r = 3 + (i % 3) * 3.5;
      const size = i % 3 === 0 ? 4 : 3;
      rect(s, i % 2 ? s.body : s.accent, Math.round(Math.cos(a) * r) - 2, Math.round(Math.sin(a * 1.3) * r) - 2, size, size);
    }
  },

  // ---------------------------------------------------------------- spirits
  shade: s => {
    // A shadow that stood up: broad pool below, one sharp peak.
    const sway = Math.round(wave(s, 2.5) * 3);
    s.ctx.globalAlpha = 0.85;
    poly(s, '#14101e', [-14, 10, -7, 6, -5, -4, sway, -15, 5, -4, 7, 6, 14, 10, 0, 13]);
    s.ctx.globalAlpha = 1;
    poly(s, s.body, [-6, 8, -3, -2, sway, -10, 3, -2, 6, 8]);
    rect(s, s.accent, -4 + Math.round(sway / 3), -3, 3, 2);
    rect(s, s.accent, 2 + Math.round(sway / 3), -3, 3, 2);
  },
  'shape-eater': s => {
    // Never the same outline twice, and too many eyes.
    const points: number[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      const r = 9 + Math.sin(s.time * 3 + i * 2.4 + s.enemy.id) * 4;
      points.push(Math.cos(a) * r, Math.sin(a) * r);
    }
    poly(s, s.body, points);
    for (const [x, y] of [[-4, -4], [3, -2], [-1, 4]]) {
      dot(s, s.accent, x, y, 2.5);
      dot(s, '#12061e', x, y, 1);
    }
  },

  // ---------------------------------------------------------------- hounds
  'barrow-hound': s => {
    // A hound of bare bone: you can see between its ribs.
    const gait = wave(s, 16) > 0 ? 1 : -1;
    const side = s.enemy.facingX < 0 ? -1 : 1;
    rect(s, s.body, -9, -4, 18, 2);
    for (let i = 0; i < 4; i++) rect(s, s.body, -7 + i * 4, -3, 2, 7);
    rect(s, s.body, side * 9 - 5, -9, 10, 6);
    rect(s, s.body, side * 13 - 2, -5, 5, 3);
    rect(s, '#141008', side * 9 - 1, -8, 3, 3);
    rect(s, s.accent, side * 9, -7, 1, 1);
    rect(s, s.body, -8, 3, 2, 6 + gait);
    rect(s, s.body, 6, 3, 2, 6 - gait);
    rect(s, s.body, -side * 11 - 1, -10, 2, 8);
  },
  'gear-hound': s => {
    // Riveted boxes on a wound spring, a cog for a heart.
    const gait = wave(s, 16) > 0 ? 2 : -2;
    const side = s.enemy.facingX < 0 ? -1 : 1;
    rect(s, s.body, -9, -5, 17, 11);
    rect(s, s.body, side * 9 - 5, -11, 10, 9);
    rect(s, s.accent, side * 9 - 2, -8, 5, 2);
    dot(s, s.accent, -1, 0, 3.5);
    for (let i = 0; i < 6; i++) {
      const a = s.time * 4 + (i * Math.PI) / 3;
      rect(s, s.accent, -2 + Math.round(Math.cos(a) * 5), -1 + Math.round(Math.sin(a) * 5), 2, 2);
    }
    rect(s, '#4a3a14', -1, -1, 2, 2);
    rect(s, '#4a3a14', -8 + gait, 6, 4, 5);
    rect(s, '#4a3a14', 4 - gait, 6, 4, 5);
    rect(s, s.accent, -side * 11, -12, 2, 8);
    dot(s, s.accent, -side * 10, -13, 2);
  },

  // ---------------------------------------------------------------- walkers
  'drowned-one': s => {
    // Swollen, weed-hung and still dripping.
    const sway = Math.round(wave(s, 2) * 2);
    dot(s, s.body, 0, 2, 9);
    dot(s, s.body, sway, -8, 5.5);
    for (const [x, len] of [[-8, 12], [-4, 7], [5, 14], [8, 8]]) {
      rect(s, '#2f5a3a', x + sway / 2, -6, 2, len);
    }
    rect(s, s.accent, sway - 3, -9, 2, 2);
    rect(s, s.accent, sway + 2, -9, 2, 2);
    rect(s, '#0e2420', sway - 2, -5, 5, 2);
    const drip = (s.time * 1.4 + s.enemy.id * 0.3) % 1;
    rect(s, s.accent, -10, -2 + Math.round(drip * 14), 2, 3);
    rect(s, s.accent, 9, -4 + Math.round(((drip + 0.5) % 1) * 16), 2, 3);
  },
  'chaos-croaker': s => {
    // Squat and wide, eyes on top, a mouth from edge to edge.
    const puff = Math.max(0, wave(s, 3)) * 3;
    rect(s, s.body, -13, 2, 6, 9);
    rect(s, s.body, 7, 2, 6, 9);
    poly(s, s.body, [-11, 6, -10, -3, -5, -7, 5, -7, 10, -3, 11, 6, 0, 10]);
    for (const x of [-6, 6]) {
      dot(s, s.body, x, -8, 4.5);
      dot(s, s.accent, x, -8, 2.8);
      rect(s, '#1a060c', x - 1, -10, 2, 4);
    }
    rect(s, '#2a0a12', -9, 0, 18, 2);
    dot(s, s.accent, 0, 5, 2 + puff);
  },
};

/** A wound-up shot or throw: shape and motion say it, not colour alone. */
export function drawWindup(s: Sprite): void {
  const bob = Math.round(Math.abs(Math.sin(s.time * 14)) * 3);
  const top = -s.half - 16 - bob;
  poly(s, '#120a04', [-7, top - 2, 7, top - 2, 0, top + 13]);
  poly(s, '#ffd24a', [-5, top, 5, top, 0, top + 10]);
  rect(s, '#120a04', -1, top + 1, 2, 4);
  rect(s, '#120a04', -1, top + 6, 2, 2);
}
