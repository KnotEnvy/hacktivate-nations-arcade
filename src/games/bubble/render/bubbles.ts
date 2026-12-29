// Soap-film bubbles. Each colour carries its own inner mark so they can be
// told apart without colour; specials are pearls with a gold rim.

import { createRng } from '@/games/shared/fx/juice';
import type { Kind, Shot, Special } from '../core/board';
import { R } from '../core/geometry';
import { blit, disc, makeLayer, type Ctx, type Layer } from './kit';

export const TINTS: Record<Kind, { body: string; rim: string; deep: string }> =
  {
    red: { body: '#ff4d73', rim: '#ffb3c1', deep: '#b3174a' },
    orange: { body: '#ff8f2b', rim: '#ffd0a0', deep: '#b35300' },
    yellow: { body: '#f5cf17', rim: '#fff3a6', deep: '#9a7d00' },
    green: { body: '#27c872', rim: '#b6ffd2', deep: '#0c7a45' },
    blue: { body: '#2f9bff', rim: '#bfe4ff', deep: '#1557b8' },
    purple: { body: '#a764ff', rim: '#e2c9ff', deep: '#5d22b0' },
    stone: { body: '#8c90a6', rim: '#c9ccd9', deep: '#4b4e63' },
  };

const PAD = 4;
const SIZE = (R + PAD) * 2;

function markPath(ctx: Ctx, kind: Kind, s: number): void {
  ctx.beginPath();
  if (kind === 'red') {
    // Triangle
    ctx.moveTo(0, -s * 1.05);
    ctx.lineTo(s, s * 0.72);
    ctx.lineTo(-s, s * 0.72);
    ctx.closePath();
  } else if (kind === 'orange') {
    // Ring
    ctx.arc(0, 0, s * 0.95, 0, Math.PI * 2);
    ctx.moveTo(s * 0.45, 0);
    ctx.arc(0, 0, s * 0.45, 0, Math.PI * 2, true);
  } else if (kind === 'yellow') {
    // Star
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const d = i % 2 ? s * 0.48 : s * 1.12;
      if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      else ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    ctx.closePath();
  } else if (kind === 'green') {
    // Square
    ctx.rect(-s * 0.78, -s * 0.78, s * 1.56, s * 1.56);
  } else if (kind === 'blue') {
    // Drop
    ctx.moveTo(0, -s * 1.15);
    ctx.bezierCurveTo(s * 0.45, -s * 0.45, s * 0.85, 0, s * 0.85, s * 0.3);
    ctx.arc(0, s * 0.3, s * 0.85, 0, Math.PI);
    ctx.bezierCurveTo(-s * 0.85, 0, -s * 0.45, -s * 0.45, 0, -s * 1.15);
    ctx.closePath();
  } else {
    // Diamond
    ctx.moveTo(0, -s * 1.15);
    ctx.lineTo(s * 0.8, 0);
    ctx.lineTo(0, s * 1.15);
    ctx.lineTo(-s * 0.8, 0);
    ctx.closePath();
  }
}

/** The white crescent and glint that make it wet. */
function gloss(ctx: Ctx, r: number): void {
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, -r * 0.5, r * 0.3, r * 0.15, -0.65, 0, Math.PI * 2);
  ctx.fill();
  disc(ctx, -r * 0.66, -r * 0.14, r * 0.07, 'rgba(255,255,255,0.75)');
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.74, 0.35, 1.25);
  ctx.stroke();
}

function colorSprite(kind: Kind, strong: boolean): Layer {
  const tint = TINTS[kind];
  return makeLayer(SIZE, SIZE, ctx => {
    ctx.translate(SIZE / 2, SIZE / 2);
    const r = R - 0.6;
    const g = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r);
    g.addColorStop(0, tint.rim);
    g.addColorStop(0.45, tint.body);
    g.addColorStop(1, tint.deep);
    disc(ctx, 0, 0, r, tint.body);
    ctx.fillStyle = g;
    ctx.fill();
    // Thin-film bands just inside the skin.
    const film = ['#7ff6ff', '#ff9ff3', '#fff59a', '#9dffb0'];
    film.forEach((color, i) => {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r - 2.2 - (i % 2) * 1.6, i * 1.6 + 0.3, i * 1.6 + 1.5);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = strong ? '#ffffff' : tint.rim;
    ctx.lineWidth = strong ? 2 : 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.6, 0, Math.PI * 2);
    ctx.stroke();

    markPath(ctx, kind, strong ? 9.5 : 8.2);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20, 14, 52, 0.75)';
    ctx.lineWidth = strong ? 5 : 3.6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fill('evenodd');
    gloss(ctx, r);
  });
}

function stoneSprite(): Layer {
  const tint = TINTS.stone;
  return makeLayer(SIZE, SIZE, ctx => {
    ctx.translate(SIZE / 2, SIZE / 2);
    // A lumpy river pebble: dull, so it never reads as a bubble to match.
    const rng = createRng(5);
    const points: Array<[number, number]> = [];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const d = R - 1 - rng() * 3;
      points.push([Math.cos(a) * d, Math.sin(a) * d]);
    }
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    const g = ctx.createRadialGradient(-7, -9, 2, 0, 0, R);
    g.addColorStop(0, tint.rim);
    g.addColorStop(0.55, tint.body);
    g.addColorStop(1, tint.deep);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#2c2e40';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * (R - 7);
      disc(
        ctx,
        Math.cos(a) * d,
        Math.sin(a) * d,
        0.8 + rng() * 1.6,
        i % 3 ? tint.deep : tint.rim
      );
    }
  });
}

export function specialIcon(ctx: Ctx, special: Special, s: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const ink = '#241b52';
  if (special === 'bomb') {
    disc(ctx, -1, 2, s * 0.72, ink);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(3, -s * 0.45);
    ctx.quadraticCurveTo(s * 0.5, -s, s * 0.85, -s * 0.7);
    ctx.stroke();
    disc(ctx, s * 0.85, -s * 0.7, 3, '#ff7a3d');
    disc(ctx, -4, -1, 2.4, '#ffffff');
  } else if (special === 'rainbow') {
    ['#ff4d73', '#ffb52b', '#27c872', '#2f9bff', '#a764ff'].forEach(
      (color, i) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, s * 0.45, s * 1.05 - i * 2.5, Math.PI, 0);
        ctx.stroke();
      }
    );
  } else if (special === 'lightning') {
    ctx.fillStyle = '#ffc21c';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(s * 0.25, -s);
    ctx.lineTo(-s * 0.55, s * 0.15);
    ctx.lineTo(-s * 0.02, s * 0.12);
    ctx.lineTo(-s * 0.28, s);
    ctx.lineTo(s * 0.58, -s * 0.18);
    ctx.lineTo(s * 0.04, -s * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (special === 'freeze') {
    ctx.strokeStyle = '#1178b8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI - Math.PI / 2;
      const x = Math.cos(a) * s;
      const y = Math.sin(a) * s;
      ctx.moveTo(-x, -y);
      ctx.lineTo(x, y);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * s * 0.62;
      const y = Math.sin(a) * s * 0.62;
      for (const turn of [-0.8, 0.8]) {
        ctx.moveTo(x, y);
        ctx.lineTo(
          x + Math.cos(a + turn) * s * 0.36,
          y + Math.sin(a + turn) * s * 0.36
        );
      }
    }
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#d4700c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.moveTo(Math.cos(a) * 3.5, Math.sin(a) * 3.5);
      ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
    }
    ctx.stroke();
    disc(ctx, 0, 0, 3.6, '#d4700c');
  }
}

function pearlSprite(special: Special): Layer {
  return makeLayer(SIZE, SIZE, ctx => {
    ctx.translate(SIZE / 2, SIZE / 2);
    const r = R - 0.6;
    const g = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.7, '#e7edff');
    g.addColorStop(1, '#aab6e8');
    disc(ctx, 0, 0, r, '#e7edff');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#ffc53d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
    ctx.stroke();
    specialIcon(ctx, special, 11);
    gloss(ctx, r);
  });
}

/** A rotating rainbow sheen laid over every film bubble. */
function sheenSprite(): Layer {
  return makeLayer(SIZE, SIZE, ctx => {
    ctx.translate(SIZE / 2, SIZE / 2);
    const colors = ['#ff8ad8', '#ffe27a', '#7dffcf', '#7ac8ff', '#c79bff'];
    ctx.lineCap = 'round';
    colors.forEach((color, i) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, R - 3.6, i * 0.34, i * 0.34 + 0.4);
      ctx.stroke();
    });
  });
}

export class BubbleArt {
  private readonly cache = new Map<string, Layer>();
  private readonly sheen = sheenSprite();

  private sprite(shot: Shot | Kind, strong: boolean): Layer {
    const id = `${shot}${strong ? '!' : ''}`;
    let layer = this.cache.get(id);
    if (!layer) {
      layer =
        shot === 'stone'
          ? stoneSprite()
          : shot in TINTS
            ? colorSprite(shot as Kind, strong)
            : pearlSprite(shot as Special);
      this.cache.set(id, layer);
    }
    return layer;
  }

  draw(
    ctx: Ctx,
    shot: Shot | Kind,
    x: number,
    y: number,
    options: {
      scaleX?: number;
      scaleY?: number;
      shimmer?: number | null;
      strong?: boolean;
    } = {}
  ): void {
    const { scaleX = 1, scaleY = 1, shimmer = null, strong = false } = options;
    const layer = this.sprite(shot, strong);
    const w = SIZE * scaleX;
    const h = SIZE * scaleY;
    ctx.drawImage(layer.canvas, x - w / 2, y - h / 2, w, h);
    if (shimmer !== null && shot !== 'stone') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(shimmer);
      ctx.globalAlpha *= 0.5;
      blit(ctx, this.sheen, -SIZE / 2, -SIZE / 2);
      ctx.restore();
    }
  }
}
