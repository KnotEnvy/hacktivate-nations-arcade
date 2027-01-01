// What makes a booth feel lit and alive: warm light painted once with the
// still scenery, and a little that moves over it, behind every target.

import { getPlayerSettings } from '@/lib/playerSettings';
import { makeLayer, type Ctx, type Layer } from '../kit';
import { glow } from './shared';

/** Painted once: a lamp thrown down from each top corner, footlights thrown up. */
export function paintLight(ctx: Ctx): void {
  ctx.save();
  for (const [x, lean] of [
    [70, 1],
    [730, -1],
  ] as const) {
    const beam = ctx.createLinearGradient(x, 60, x + lean * 170, 440);
    beam.addColorStop(0, 'rgba(255, 216, 148, 0.3)');
    beam.addColorStop(1, 'rgba(255, 216, 148, 0.02)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x - 12, 60);
    ctx.lineTo(x + 12, 60);
    ctx.lineTo(x + lean * 310, 450);
    ctx.lineTo(x + lean * 70, 450);
    ctx.closePath();
    ctx.fill();
  }
  const wash = ctx.createLinearGradient(0, 450, 0, 340);
  wash.addColorStop(0, 'rgba(255, 184, 92, 0.34)');
  wash.addColorStop(1, 'rgba(255, 184, 92, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 340, 800, 110);
  ctx.restore();
}

let lantern: Layer | null = null;

/** A paper lantern with its tassel: ribbed, so it never reads as a target. */
function lanternLayer(): Layer {
  lantern ??= makeLayer(34, 58, c => {
    c.fillStyle = '#b8453c';
    c.beginPath();
    c.ellipse(17, 24, 15, 19, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255, 214, 140, 0.55)';
    c.beginPath();
    c.ellipse(17, 24, 8, 17, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(70, 14, 24, 0.7)';
    c.lineWidth = 1.2;
    for (const y of [13, 19, 25, 31, 37]) {
      c.beginPath();
      c.moveTo(4, y);
      c.lineTo(30, y);
      c.stroke();
    }
    c.fillStyle = '#2a1420';
    c.fillRect(10, 3, 14, 5);
    c.fillRect(10, 40, 14, 5);
    c.fillStyle = '#e8b45a';
    c.fillRect(15, 45, 4, 12);
  });
  return lantern;
}

const MOTES = 16;

/**
 * Two lanterns swaying by the posts and a few sparks drifting up. `t` is zero
 * when motion is reduced; the sparks are left out then and in high contrast.
 */
export function nightAir(ctx: Ctx, t: number): void {
  for (const [i, x] of [92, 708].entries()) {
    const sway = Math.sin(t * 1.1 + i * 2.4) * 6;
    ctx.strokeStyle = 'rgba(16, 6, 18, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 58);
    ctx.lineTo(x + sway, 112);
    ctx.stroke();
    glow(ctx, x + sway, 134, 46, '255, 166, 90', 0.8);
    ctx.drawImage(lanternLayer().canvas, x + sway - 17, 110, 34, 58);
  }
  const settings = getPlayerSettings();
  if (settings.reducedMotion || settings.highContrast) return;
  ctx.fillStyle = '#ffe7a8';
  for (let i = 0; i < MOTES; i++) {
    const rise = (t * (8 + (i % 4) * 3) + i * 83) % 300;
    const x = 90 + ((i * 157) % 620) + Math.sin(t * 0.4 + i * 1.9) * 34;
    const y = 430 - rise + Math.sin(t * 1.3 + i) * 5;
    // In and out again, so none appears or vanishes on the spot.
    const alpha = Math.sin((Math.PI * rise) / 300) * (0.55 + 0.45 * Math.sin(t * 2.2 + i * 3));
    if (alpha <= 0.05) continue;
    glow(ctx, x, y, 10, '255, 214, 140', alpha);
    ctx.globalAlpha = alpha;
    ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    ctx.globalAlpha = 1;
  }
}
