// The wind-up army. Bodies are painted once, facing right; keys, legs, rotors,
// drums and gears are drawn live so every toy visibly works.

import { ENEMIES } from '../content/enemies';
import type { Enemy, EnemyKind } from '../sim/types';
import { C, CELL, SpriteCache, box, cog, disc, ring, stamp } from './kit';

type Ctx = CanvasRenderingContext2D;

const OUTLINE = 'rgba(24,12,6,0.85)';

function blob(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  outline: string | null = OUTLINE,
  width = 1.6
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

const gloss = (ctx: Ctx, x: number, y: number, rx: number, ry: number) =>
  blob(ctx, x, y, rx, ry, 'rgba(255,255,255,0.42)', null);

function poly(
  ctx: Ctx,
  pts: number[],
  fill: string,
  outline: string | null = OUTLINE
): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

/** Bodies, drawn about (0, 0) with radius r, nose toward +x. */
const BODY: Record<EnemyKind, (ctx: Ctx, r: number) => void> = {
  mouse(ctx, r) {
    ctx.strokeStyle = '#e39a9a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, 0);
    ctx.quadraticCurveTo(-r * 1.5, -r * 0.6, -r * 1.75, r * 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 1.25, 0);
    ctx.quadraticCurveTo(r * 0.3, -r * 1.05, -r * 0.95, -r * 0.45);
    ctx.quadraticCurveTo(-r * 1.2, 0, -r * 0.95, r * 0.45);
    ctx.quadraticCurveTo(r * 0.3, r * 1.05, r * 1.25, 0);
    ctx.fillStyle = '#c8d2da';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    gloss(ctx, -r * 0.1, -r * 0.3, r * 0.55, r * 0.18);
    for (const s of [-1, 1]) {
      blob(ctx, r * 0.25, s * r * 0.68, r * 0.36, r * 0.36, '#c8d2da');
      blob(ctx, r * 0.25, s * r * 0.68, r * 0.19, r * 0.19, '#ee9ea0', null);
      disc(ctx, r * 0.78, s * r * 0.22, 1.5, '#1c1410');
    }
    disc(ctx, r * 1.22, 0, 2.2, '#d9606a');
  },
  beetle(ctx, r) {
    blob(ctx, r * 0.78, 0, r * 0.4, r * 0.5, '#2c2f36');
    ctx.strokeStyle = '#2c2f36';
    ctx.lineWidth = 1.5;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 1.05, s * r * 0.2);
      ctx.quadraticCurveTo(r * 1.45, s * r * 0.3, r * 1.45, s * r * 0.66);
      ctx.stroke();
    }
    blob(ctx, -r * 0.1, 0, r, r * 0.85, '#2f9d74');
    ctx.strokeStyle = '#14543c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 1.05, 0);
    ctx.lineTo(r * 0.7, 0);
    ctx.stroke();
    gloss(ctx, 0, -r * 0.42, r * 0.55, r * 0.17);
    for (const [x, y] of [
      [-0.5, -0.4],
      [-0.5, 0.4],
      [0.3, -0.45],
      [0.3, 0.45],
    ]) {
      disc(ctx, x * r, y * r, 1.7, C.brass);
    }
  },
  hare(ctx, r) {
    blob(ctx, -r * 0.15, 0, r * 0.85, r * 0.62, '#f2e8d8');
    blob(ctx, r * 0.6, 0, r * 0.5, r * 0.46, '#f2e8d8');
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(r * 0.4, s * r * 0.22);
      ctx.rotate(s * 0.42);
      blob(ctx, -r * 0.6, 0, r * 0.66, r * 0.19, '#f2e8d8');
      blob(ctx, -r * 0.62, 0, r * 0.45, r * 0.08, '#ee9ea0', null);
      ctx.restore();
      disc(ctx, r * 0.82, s * r * 0.2, 1.5, '#1c1410');
    }
    box(ctx, -r * 0.35, -r * 0.62, r * 0.3, r * 1.24, 2, '#d8503f');
    disc(ctx, r * 1.08, 0, 1.8, '#d9606a');
  },
  tortoise(ctx, r) {
    blob(ctx, r * 0.98, 0, r * 0.34, r * 0.32, '#8fae58');
    disc(ctx, r * 1.14, -r * 0.13, 1.3, '#1c1410');
    disc(ctx, r * 1.14, r * 0.13, 1.3, '#1c1410');
    blob(ctx, -r * 0.05, 0, r, r * 0.92, '#8c6a3a');
    blob(ctx, -r * 0.05, 0, r * 0.8, r * 0.73, '#b08a4a', null);
    const hex: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      hex.push(-r * 0.05 + Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.4);
    }
    poly(ctx, hex, '#caa25a', '#5a421f');
    ctx.strokeStyle = '#5a421f';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.05 + Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.4);
      ctx.lineTo(-r * 0.05 + Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.82);
      ctx.stroke();
      disc(
        ctx,
        -r * 0.05 + Math.cos(a + 0.52) * r * 0.66,
        Math.sin(a + 0.52) * r * 0.6,
        1.7,
        '#e9e2cf'
      );
    }
    gloss(ctx, -r * 0.3, -r * 0.45, r * 0.3, r * 0.13);
  },
  knight(ctx, r) {
    blob(ctx, -r * 0.1, 0, r * 0.8, r * 0.85, '#4668a8');
    blob(ctx, r * 0.05, 0, r * 0.46, r * 0.46, '#b9c4cc');
    ctx.fillStyle = '#1c2230';
    ctx.fillRect(r * 0.22, -r * 0.3, r * 0.12, r * 0.6);
    box(ctx, -r * 0.75, -r * 0.12, r * 0.55, r * 0.24, 2, '#d8503f');
  },
  marbles(ctx, r) {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 1, 0, 0, r);
    g.addColorStop(0, '#e9fbff');
    g.addColorStop(0.45, '#5fc0e0');
    g.addColorStop(1, '#20608f');
    blob(ctx, 0, 0, r, r, g as unknown as string);
  },
  mole(ctx, r) {
    blob(ctx, -r * 0.2, 0, r * 0.88, r * 0.78, '#8a5d48');
    blob(ctx, r * 0.35, 0, r * 0.42, r * 0.52, '#c89478');
    poly(ctx, [r * 0.55, -r * 0.44, r * 1.5, 0, r * 0.55, r * 0.44], '#c9d1d8');
    for (const s of [-1, 1]) {
      poly(
        ctx,
        [r * 0.1, s * r * 0.62, r * 0.75, s * r * 0.95, r * 0.55, s * r * 0.55],
        '#e8c9ac'
      );
      disc(ctx, r * 0.22, s * r * 0.3, 1.5, '#1c1410');
    }
    gloss(ctx, -r * 0.35, -r * 0.35, r * 0.35, r * 0.14);
  },
  jack(ctx, r) {
    box(ctx, -r * 0.9, -r * 0.9, r * 1.8, r * 1.8, 4, '#7b4fa0');
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
    box(ctx, -r * 0.7, -r * 0.7, r * 1.4, r * 1.4, 3, '#f0c14e');
    for (const [x, y] of [
      [-0.38, -0.38],
      [0.38, 0.38],
      [0.38, -0.38],
      [-0.38, 0.38],
    ]) {
      disc(ctx, x * r, y * r, r * 0.15, '#d8503f');
    }
    disc(ctx, 0, 0, r * 0.2, '#3a2a55');
  },
  jacklet(ctx, r) {
    for (const k of [1, 0.72, 0.44]) {
      ring(ctx, -r * 0.3 * (1 - k), 0, r * k, '#c9d1d8', 2);
    }
    blob(ctx, r * 0.45, 0, r * 0.55, r * 0.55, '#f0a040');
    disc(ctx, r * 0.66, -r * 0.18, 1.2, '#1c1410');
    disc(ctx, r * 0.66, r * 0.18, 1.2, '#1c1410');
  },
  oilcan(ctx, r) {
    poly(
      ctx,
      [
        r * 0.4,
        -r * 0.25,
        r * 1.55,
        -r * 0.06,
        r * 1.55,
        r * 0.06,
        r * 0.4,
        r * 0.25,
      ],
      '#b9c4cc'
    );
    ring(ctx, -r * 0.75, 0, r * 0.4, '#8c2e26', 3);
    blob(ctx, 0, 0, r * 0.85, r * 0.85, '#d8503f');
    blob(ctx, 0, 0, r * 0.55, r * 0.55, '#f2e8d8', null);
    // Drop emblem: this one mends.
    ctx.fillStyle = '#2f9d74';
    ctx.fillRect(-r * 0.09, -r * 0.34, r * 0.18, r * 0.68);
    ctx.fillRect(-r * 0.34, -r * 0.09, r * 0.68, r * 0.18);
    gloss(ctx, -r * 0.3, -r * 0.55, r * 0.28, r * 0.11);
  },
  spinner(ctx, r) {
    blob(ctx, 0, 0, r * 0.85, r * 0.85, '#f0b429');
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#d8503f' : '#f2e8d8';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 0.62, (i * Math.PI) / 3, ((i + 1) * Math.PI) / 3);
      ctx.fill();
    }
    ring(ctx, 0, 0, r * 0.62, OUTLINE, 1.2);
  },
  plane(ctx, r) {
    poly(
      ctx,
      [r * 1.4, 0, -r * 1.05, -r, -r * 0.55, 0, -r * 1.05, r],
      '#f6f4ea'
    );
    poly(ctx, [r * 1.4, 0, -r * 0.55, 0, -r * 1.05, r], '#d3d0c2');
    ctx.strokeStyle = '#7d93b5';
    ctx.lineWidth = 1;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, s * r * 0.55);
      ctx.lineTo(r * 0.4, s * r * 0.16);
      ctx.stroke();
    }
  },
  frog(ctx, r) {
    blob(ctx, 0, 0, r * 0.9, r * 0.74, '#6cbf3f');
    blob(ctx, -r * 0.15, 0, r * 0.5, r * 0.4, '#a8df68', null);
    for (const s of [-1, 1]) {
      blob(ctx, r * 0.55, s * r * 0.5, r * 0.32, r * 0.32, '#6cbf3f');
      disc(ctx, r * 0.6, s * r * 0.5, r * 0.19, '#f8f4e4');
      disc(ctx, r * 0.66, s * r * 0.5, r * 0.1, '#1c1410');
    }
    gloss(ctx, -r * 0.2, -r * 0.38, r * 0.34, r * 0.12);
  },
  bunny(ctx, r) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      blob(
        ctx,
        Math.cos(a) * r * 0.58,
        Math.sin(a) * r * 0.58,
        r * 0.42,
        r * 0.42,
        i % 2 ? '#a9a3b8' : '#918aa3',
        'rgba(30,22,40,0.6)',
        1
      );
    }
    blob(ctx, 0, 0, r * 0.62, r * 0.62, '#b5afc3', null);
    for (const s of [-1, 1]) {
      disc(ctx, r * 0.35, s * r * 0.27, r * 0.19, '#fff');
      disc(ctx, r * 0.4, s * r * 0.27, r * 0.09, '#2a1020');
    }
  },
  crab(ctx, r) {
    for (const s of [-1, 1]) {
      // Horseshoe magnet claws.
      ctx.save();
      ctx.translate(r * 0.62, s * r * 0.68);
      ctx.strokeStyle = '#d8443a';
      ctx.lineWidth = r * 0.3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
      ctx.fillStyle = '#e8edf2';
      ctx.fillRect(0, -r * 0.49, r * 0.3, r * 0.3);
      ctx.fillRect(0, r * 0.19, r * 0.3, r * 0.3);
      ctx.restore();
    }
    blob(ctx, -r * 0.1, 0, r * 0.72, r * 0.8, '#b4613a');
    blob(ctx, -r * 0.18, 0, r * 0.46, r * 0.52, '#d17f4c', null);
    disc(ctx, r * 0.48, -r * 0.2, 2.2, '#fff');
    disc(ctx, r * 0.48, r * 0.2, 2.2, '#fff');
    disc(ctx, r * 0.52, -r * 0.2, 1.1, '#111');
    disc(ctx, r * 0.52, r * 0.2, 1.1, '#111');
  },
  drummer(ctx, r) {
    blob(ctx, -r * 0.3, 0, r * 0.68, r * 0.74, '#d8503f');
    blob(ctx, -r * 0.35, 0, r * 0.36, r * 0.36, '#2c2f36');
    disc(ctx, -r * 0.35, 0, r * 0.14, C.brass);
    blob(ctx, r * 0.55, 0, r * 0.55, r * 0.55, '#f2e8d8');
    ring(ctx, r * 0.55, 0, r * 0.55, '#8c2e26', 2.5);
    ctx.strokeStyle = '#8c2e26';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r * 0.2, -r * 0.36);
    ctx.lineTo(r * 0.9, r * 0.36);
    ctx.moveTo(r * 0.9, -r * 0.36);
    ctx.lineTo(r * 0.2, r * 0.36);
    ctx.stroke();
  },
  dancer(ctx, r) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      blob(
        ctx,
        Math.cos(a) * r * 0.7,
        Math.sin(a) * r * 0.7,
        r * 0.33,
        r * 0.33,
        '#f29bc0',
        'rgba(90,20,50,0.6)',
        1
      );
    }
    blob(ctx, 0, 0, r * 0.62, r * 0.62, '#f7bcd6', null);
    blob(ctx, 0, 0, r * 0.34, r * 0.34, '#f0d0b0');
    disc(ctx, -r * 0.1, 0, r * 0.2, '#6a3a2a');
  },
  tick(ctx, r) {
    box(ctx, -r * 0.95, -r * 0.8, r * 1.9, r * 1.6, r * 0.45, '#8a5530');
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    blob(ctx, 0, 0, r * 0.68, r * 0.68, C.brass, OUTLINE, 2);
    blob(ctx, 0, 0, r * 0.56, r * 0.56, '#f8ecd2', null);
    ctx.fillStyle = OUTLINE;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      disc(
        ctx,
        Math.cos(a) * r * 0.46,
        Math.sin(a) * r * 0.46,
        i % 3 ? 1.4 : 2.6,
        OUTLINE
      );
    }
  },
  roller(ctx, r) {
    box(ctx, -r * 0.95, -r * 0.72, r * 1.25, r * 1.44, r * 0.2, '#3f7f6d');
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    box(ctx, -r * 0.8, -r * 0.45, r * 0.55, r * 0.9, 3, '#d8503f');
    blob(ctx, -r * 0.05, 0, r * 0.22, r * 0.22, '#2c2f36');
    box(ctx, r * 0.35, -r * 0.92, r * 0.75, r * 1.84, r * 0.22, '#8f9aa6');
    ctx.stroke();
    for (const [x, y] of [
      [-0.85, -0.82],
      [-0.85, 0.82],
      [-0.2, -0.82],
      [-0.2, 0.82],
    ]) {
      box(ctx, x * r - 6, y * r - 4, 12, 8, 2, '#22252b');
    }
  },
  musicbox(ctx, r) {
    box(ctx, -r * 0.92, -r * 0.82, r * 1.84, r * 1.64, 6, '#6a2f52');
    ctx.strokeStyle = C.brass;
    ctx.lineWidth = 3;
    ctx.stroke();
    box(ctx, -r * 0.68, -r * 0.6, r * 1.36, r * 1.2, 4, '#f0d9b0');
    ring(ctx, 0, 0, r * 0.45, '#c9975a', 2);
    for (const [x, y] of [
      [-0.78, -0.68],
      [0.78, -0.68],
      [-0.78, 0.68],
      [0.78, 0.68],
    ]) {
      disc(ctx, x * r, y * r, 3.4, C.brass);
    }
  },
  dragon(ctx, r) {
    // Head only; the folded body is strung out behind it live.
    poly(
      ctx,
      [
        r * 1.15,
        0,
        r * 0.35,
        -r * 0.55,
        -r * 0.2,
        -r * 0.35,
        -r * 0.2,
        r * 0.35,
        r * 0.35,
        r * 0.55,
      ],
      '#e3503f'
    );
    for (const s of [-1, 1]) {
      poly(
        ctx,
        [
          r * 0.3,
          s * r * 0.45,
          -r * 0.45,
          s * r * 0.9,
          -r * 0.05,
          s * r * 0.35,
        ],
        C.brass
      );
      disc(ctx, r * 0.45, s * r * 0.22, 3.2, '#fff6c8');
      disc(ctx, r * 0.5, s * r * 0.22, 1.6, '#111');
    }
  },
  clockmaker(ctx, r) {
    blob(ctx, 0, 0, r * 0.95, r * 0.95, '#2f3154', OUTLINE, 2);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      disc(ctx, Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74, 2.6, C.brass);
    }
    blob(ctx, -r * 0.05, 0, r * 0.6, r * 0.6, '#17182a', OUTLINE, 2);
    ring(ctx, -r * 0.05, 0, r * 0.45, '#c8463d', 4);
    blob(ctx, -r * 0.05, 0, r * 0.3, r * 0.3, '#23243c', null);
    ring(ctx, r * 0.72, r * 0.18, r * 0.17, C.brass, 3);
    disc(ctx, r * 0.72, -r * 0.2, 3, '#ffe9a8');
  },
};

export class ToyArt {
  private readonly cache = new SpriteCache();

  reset(): void {
    this.cache.clear();
  }

  private body(kind: EnemyKind) {
    const r = ENEMIES[kind].size * CELL;
    return this.cache.get(kind, Math.ceil(r * 3.8), ctx => BODY[kind](ctx, r));
  }

  portrait(
    ctx: Ctx,
    kind: EnemyKind,
    x: number,
    y: number,
    radius: number,
    time = 0
  ): void {
    const r = ENEMIES[kind].size * CELL;
    ctx.save();
    ctx.translate(x, y);
    const k = radius / r;
    ctx.scale(k, k);
    ctx.rotate(-Math.PI / 2);
    this.under(ctx, kind, r, time, 0);
    stamp(ctx, this.body(kind), 0, 0);
    this.over(ctx, kind, r, time, 0, 0);
    ctx.restore();
  }

  /** Legs, tails and treads that sit beneath the body. */
  private under(
    ctx: Ctx,
    kind: EnemyKind,
    r: number,
    time: number,
    id: number
  ): void {
    const stride = Math.sin(time * 14 + id);
    switch (kind) {
      case 'beetle':
      case 'crab':
      case 'tortoise': {
        ctx.strokeStyle = kind === 'tortoise' ? '#8fae58' : '#2c2f36';
        ctx.lineWidth = kind === 'tortoise' ? r * 0.3 : 2.2;
        ctx.lineCap = 'round';
        const pairs = kind === 'tortoise' ? [-0.55, 0.45] : [-0.55, 0, 0.5];
        pairs.forEach((x, i) => {
          const swing = (i % 2 ? stride : -stride) * r * 0.2;
          for (const s of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(x * r, s * r * 0.55);
            ctx.lineTo(x * r + swing * s, s * r * 1.08);
            ctx.stroke();
          }
        });
        break;
      }
      case 'hare':
      case 'frog': {
        // Coil springs for hind legs.
        ctx.strokeStyle = '#9aa4ae';
        ctx.lineWidth = 1.8;
        const stretch = 1 + stride * 0.3;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          for (let i = 0; i <= 6; i++) {
            const x = -r * (0.35 + 0.17 * i * stretch);
            const y = s * r * (0.62 + (i % 2 ? 0.2 : -0.04));
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          ctx.stroke();
        }
        break;
      }
      case 'mouse':
      case 'mole':
      case 'oilcan':
      case 'drummer':
      case 'knight':
      case 'jack': {
        ctx.fillStyle = '#22252b';
        for (const s of [-1, 1]) {
          const y = s * r * 0.86;
          ctx.fillRect(-r * 0.6, y - 3, r * 0.9, 6);
          ctx.fillStyle = '#9aa4ae';
          const roll = ((time * 30 + id * 3) % 6) - 3;
          ctx.fillRect(-r * 0.2 + roll, y - 3, 1.5, 6);
          ctx.fillStyle = '#22252b';
        }
        break;
      }
      case 'dragon': {
        for (let i = 5; i >= 1; i--) {
          const x = -r * 0.38 * i;
          const y = Math.sin(time * 5 - i * 0.9) * r * 0.22;
          const s = r * (0.5 - i * 0.055);
          ctx.fillStyle = i % 2 ? '#e3503f' : C.brass;
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x + s, y);
          ctx.lineTo(x, y - s);
          ctx.lineTo(x - s, y);
          ctx.lineTo(x, y + s);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        const flap = Math.sin(time * 6) * r * 0.3;
        for (const s of [-1, 1]) {
          poly(
            ctx,
            [
              -r * 0.3,
              s * r * 0.2,
              -r * 0.9,
              s * (r * 1.35 + flap),
              -r * 1.35,
              s * r * 0.5,
            ],
            '#f2a03c'
          );
        }
        break;
      }
      default:
        break;
    }
  }

  private key(ctx: Ctx, r: number, at: number, turn: number): void {
    const w = Math.abs(Math.cos(turn)) * 0.8 + 0.2;
    ctx.save();
    ctx.translate(at, 0);
    ctx.fillStyle = C.brassDark;
    ctx.fillRect(-r * 0.25, -1.4, r * 0.3, 2.8);
    ctx.strokeStyle = C.brass;
    ctx.lineWidth = 2.4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        -r * 0.34,
        s * r * 0.24 * w,
        r * 0.17,
        r * 0.22 * w,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Keys, lids, rotors and gears riding on top. */
  private over(
    ctx: Ctx,
    kind: EnemyKind,
    r: number,
    time: number,
    id: number,
    shield: number
  ): void {
    const turn = time * 6 + id;
    switch (kind) {
      case 'mouse':
        this.key(ctx, r, -r * 0.55, turn);
        break;
      case 'beetle':
      case 'hare':
        this.key(ctx, r, -r * 0.8, turn);
        break;
      case 'tortoise':
      case 'oilcan':
        this.key(ctx, r, -r * 1.05, turn * 0.6);
        break;
      case 'knight':
      case 'dancer':
        if (kind === 'dancer') this.key(ctx, r, -r * 0.8, turn);
        if (shield > 0) {
          // The pot lid, held out in front; one rivet for each hit left.
          const x = r * 0.72;
          blob(ctx, x, 0, r * 0.36, r * 0.88, '#d5dde4', OUTLINE, 1.6);
          blob(ctx, x, 0, r * 0.19, r * 0.56, '#aab6c1', null);
          disc(ctx, x + r * 0.08, 0, r * 0.14, '#2c2f36');
          const n = Math.min(8, shield);
          for (let i = 0; i < n; i++) {
            const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI;
            disc(
              ctx,
              x + Math.cos(a) * r * 0.27,
              Math.sin(a) * r * 0.72,
              1.5,
              '#2c2f36'
            );
          }
        }
        break;
      case 'marbles': {
        ctx.strokeStyle = id % 2 ? '#f0b429' : '#e5625a';
        ctx.lineWidth = 2;
        const a = time * 9 + id;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, a, a + 2);
        ctx.stroke();
        disc(ctx, -r * 0.35, -r * 0.35, r * 0.2, '#ffffff');
        break;
      }
      case 'mole': {
        ctx.strokeStyle = '#56616c';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 3; i++) {
          const k = (time * 3 + i / 3 + id) % 1;
          const x = r * (0.6 + k * 0.82);
          const h = r * 0.42 * (1 - k);
          ctx.beginPath();
          ctx.moveTo(x - 2, -h);
          ctx.lineTo(x + 2, h);
          ctx.stroke();
        }
        break;
      }
      case 'jack': {
        // Crank on the side.
        ctx.save();
        ctx.translate(0, r * 1.05);
        ctx.strokeStyle = '#c9d1d8';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(turn) * r * 0.35, Math.sin(turn) * r * 0.35);
        ctx.stroke();
        disc(
          ctx,
          Math.cos(turn) * r * 0.35,
          Math.sin(turn) * r * 0.35,
          2.8,
          '#d8503f'
        );
        ctx.restore();
        break;
      }
      case 'drummer': {
        ctx.strokeStyle = '#f8ecd2';
        ctx.lineWidth = 2.2;
        for (const s of [-1, 1]) {
          const hit = Math.max(0, Math.sin(time * 16 + (s > 0 ? Math.PI : 0)));
          ctx.beginPath();
          ctx.moveTo(-r * 0.1, s * r * 0.7);
          ctx.lineTo(r * (0.35 + hit * 0.25), s * r * (0.45 - hit * 0.3));
          ctx.stroke();
          disc(
            ctx,
            r * (0.35 + hit * 0.25),
            s * r * (0.45 - hit * 0.3),
            2.4,
            '#f8ecd2'
          );
        }
        break;
      }
      case 'spinner': {
        ctx.save();
        ctx.rotate(time * 18);
        ctx.fillStyle = 'rgba(232,240,255,0.55)';
        for (const s of [0, Math.PI]) {
          ctx.beginPath();
          ctx.ellipse(
            Math.cos(s) * r * 0.8,
            Math.sin(s) * r * 0.8,
            r * 0.62,
            r * 0.17,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        ctx.restore();
        disc(ctx, 0, 0, r * 0.2, C.iron);
        break;
      }
      case 'tick': {
        cog(ctx, -r * 0.55, -r * 0.92, r * 0.34, time * 2);
        cog(ctx, -r * 0.55, r * 0.92, r * 0.34, -time * 2);
        ctx.strokeStyle = OUTLINE;
        for (const [len, speed, width] of [
          [0.42, 4, 2],
          [0.28, 0.5, 3.4],
        ]) {
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(
            Math.cos(time * speed) * r * len,
            Math.sin(time * speed) * r * len
          );
          ctx.stroke();
        }
        this.key(ctx, r * 1.2, -r * 1.05, time * 3);
        break;
      }
      case 'roller': {
        ctx.fillStyle = '#5d6671';
        for (let i = 0; i < 4; i++) {
          const y = (((time * 26 + i * r * 0.46) % (r * 1.7)) - r * 0.85) | 0;
          ctx.fillRect(r * 0.4, y, r * 0.66, 3);
        }
        for (let i = 0; i < 3; i++) {
          const k = (time * 0.9 + i / 3) % 1;
          disc(
            ctx,
            -r * 0.05 - k * r * 1.1,
            Math.sin(i * 2.2) * r * 0.2,
            3 + k * 9,
            `rgba(230,236,250,${0.6 * (1 - k)})`
          );
        }
        break;
      }
      case 'musicbox': {
        ctx.save();
        ctx.rotate(time * 2.4);
        blob(ctx, 0, 0, r * 0.2, r * 0.36, '#f29bc0');
        disc(ctx, 0, 0, r * 0.13, '#f0d0b0');
        ctx.restore();
        for (let i = 0; i < 3; i++) {
          const k = (time * 0.7 + i / 3) % 1;
          const x = Math.sin(i * 2.4 + time) * r * 0.7;
          const y = -r * (0.6 + k * 0.9);
          disc(ctx, x, y, 3, `rgba(255,233,168,${1 - k})`);
          ctx.fillStyle = `rgba(255,233,168,${1 - k})`;
          ctx.fillRect(x + 2, y - 11, 1.6, 11);
        }
        break;
      }
      case 'clockmaker': {
        for (let i = 0; i < 3; i++) {
          const a = time * 1.6 + (i * Math.PI * 2) / 3;
          cog(
            ctx,
            Math.cos(a) * r * 1.25,
            Math.sin(a) * r * 1.25,
            r * 0.24,
            -time * 4
          );
        }
        break;
      }
      default:
        break;
    }
  }

  draw(
    ctx: Ctx,
    e: Enemy,
    x: number,
    y: number,
    time: number,
    hidden: boolean
  ): void {
    const def = ENEMIES[e.kind];
    const r = def.size * CELL;
    const moving = e.freezeT <= 0 && e.stunT <= 0 ? time : e.id;
    ctx.save();
    if (hidden) ctx.globalAlpha = 0.34;
    if (e.under > 0) {
      // Only a mound of shavings shows where it is digging.
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + time * 7;
        disc(
          ctx,
          x + Math.cos(a) * r * 0.6,
          y + Math.sin(a) * r * 0.4,
          3.5 + (i % 3),
          i % 2 ? '#c99a62' : '#8a5f37'
        );
      }
      ctx.restore();
      return;
    }
    const air = def.flying ? 13 : e.leap > 0 ? 8 + e.leap * 26 : 0;
    ctx.fillStyle = 'rgba(4,10,28,0.34)';
    ctx.beginPath();
    ctx.ellipse(
      x + 3,
      y + 5 + air * 0.5,
      r * 1.02,
      r * 0.78,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.translate(x, y - air);
    const angle = Math.atan2(e.dy, e.dx);
    // A clockwork waddle.
    ctx.rotate(angle + Math.sin(moving * 12 + e.id) * 0.06);
    if (def.flying) {
      const bob = 1 + Math.sin(time * 5 + e.id) * 0.04;
      ctx.scale(bob, bob);
    }
    this.under(ctx, e.kind, r, moving, e.id);
    stamp(ctx, this.body(e.kind), 0, 0);
    this.over(ctx, e.kind, r, moving, e.id, e.shield);
    ctx.restore();
  }
}
