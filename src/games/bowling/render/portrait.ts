// The league's faces, drawn from a few parts.

import type { Portrait } from '../content/rivals';
import type { Ctx } from './camera';

export type Mood = 'calm' | 'happy' | 'sad';

const circle = (ctx: Ctx, x: number, y: number, rx: number, ry = rx) => {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
};

/** A head and shoulders about `size` tall, its base centred on (x, y). */
export function drawPortrait(ctx: Ctx, p: Portrait, x: number, y: number, size: number, mood: Mood = 'calm'): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  // Bowling shirt with a two-tone collar.
  ctx.fillStyle = p.shirt;
  ctx.beginPath();
  ctx.moveTo(-42, 0);
  ctx.quadraticCurveTo(-40, -32, -14, -36);
  ctx.lineTo(14, -36);
  ctx.quadraticCurveTo(40, -32, 42, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = p.collar;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(side * 24, -34);
    ctx.lineTo(side * 8, -40);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(side * 27 - 2, -28, 4, 28);
  }
  ctx.fillStyle = p.skin;
  ctx.fillRect(-8, -46, 16, 14);
  if (p.style === 'twin') {
    ctx.fillStyle = p.hair;
    circle(ctx, -30, -66, 10, 16);
    circle(ctx, 30, -66, 10, 16);
  }
  if (p.style === 'bouffant' || p.style === 'bun') {
    ctx.fillStyle = p.hair;
    circle(ctx, 0, -68, p.style === 'bouffant' ? 31 : 25, p.style === 'bouffant' ? 29 : 24);
    if (p.style === 'bun') circle(ctx, 0, -94, 11);
  }
  ctx.fillStyle = p.skin;
  circle(ctx, -22, -62, 5, 7);
  circle(ctx, 22, -62, 5, 7);
  circle(ctx, 0, -63, 22, 25);
  ctx.fillStyle = p.hair;
  if (p.style === 'slick') {
    ctx.beginPath();
    ctx.ellipse(0, -77, 23, 14, 0, Math.PI, 0);
    ctx.fill();
  } else if (p.style === 'pompadour') {
    circle(ctx, -4, -86, 24, 13);
    circle(ctx, 10, -90, 17, 11);
    ctx.fillRect(-23, -82, 7, 20);
    ctx.fillRect(16, -82, 7, 20);
  } else if (p.style === 'bald') {
    for (const side of [-1, 1]) {
      circle(ctx, side * 20, -66, 5, 9);
      circle(ctx, side * 18, -76, 5, 6);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    circle(ctx, -7, -82, 6, 3);
  } else {
    ctx.beginPath();
    ctx.ellipse(0, -76, 22, 13, 0, Math.PI, 0);
    ctx.fill();
  }
  // Face.
  ctx.fillStyle = '#2a1710';
  ctx.strokeStyle = '#2a1710';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  if (p.extra === 'shades') {
    ctx.fillRect(-19, -69, 16, 10);
    ctx.fillRect(3, -69, 16, 10);
    ctx.fillRect(-4, -68, 8, 3);
  } else if (mood === 'happy') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 9, -64, 4, Math.PI, 0);
      ctx.stroke();
    }
  } else {
    circle(ctx, -9, -65, 2.6);
    circle(ctx, 9, -65, 2.6);
  }
  ctx.beginPath();
  if (mood === 'happy') {
    ctx.arc(0, -53, 8, 0.1, Math.PI - 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (mood === 'sad') {
    ctx.arc(0, -44, 7, Math.PI + 0.4, -0.4);
    ctx.stroke();
  } else {
    ctx.arc(0, -54, 7, 0.45, Math.PI - 0.45);
    ctx.stroke();
  }
  if (p.extra === 'moustache') {
    ctx.fillStyle = p.hair;
    circle(ctx, -5, -52, 7, 3.2);
    circle(ctx, 5, -52, 7, 3.2);
  }
  if (p.extra === 'glasses') {
    ctx.strokeStyle = '#d9b56a';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 9.5, -65, 7.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-2, -65);
    ctx.lineTo(2, -65);
    ctx.stroke();
  }
  if (p.extra === 'headband') {
    ctx.fillStyle = p.collar;
    ctx.fillRect(-23, -79, 46, 7);
  }
  if (p.extra === 'pearls') {
    ctx.fillStyle = '#fff8ec';
    for (let i = -3; i <= 3; i++) circle(ctx, i * 5, -37 + Math.abs(i) * -1.4 + 5, 2.6);
  }
  ctx.restore();
}
