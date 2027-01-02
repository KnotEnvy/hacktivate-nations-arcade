// ===== src/games/memory/systems/Tray.ts =====
//
// The pairs tray. A pair that is found stays on the table, and a small copy
// of its card flies to the next empty place in the tray, so the table's won
// pairs build up where the player can see them. It only shows what the rules
// already decided: nothing here is read back by the game.

import { ease } from '@/games/shared/hud/canvasUi';
import type { Box } from '../entities/Card';
import type { CardArt } from './CardArt';

/** The card waits for the pair's pop, then takes this long to arrive. */
const WAIT = 0.16;
const FLIGHT = 0.46;
/** The little bounce as it lands. */
const LAND = 0.28;

interface Won {
  value: number;
  fromX: number;
  fromY: number;
  t: number;
  landed: boolean;
}

/** On a desk a won pair is laid as two cards, the second this far along. */
export const FAN = 0.5;

/**
 * The tray's places for a table of `pairs`. On a desk they stand in one or
 * two columns down a well, each wide enough for a pair fanned out; upright
 * they lie in one row above the cards, a single card each.
 */
export function traySlots(area: Box, pairs: number, upright: boolean): Box[] {
  const slots: Box[] = [];
  if (upright) {
    const gap = pairs <= 8 ? 10 : 6;
    let h = area.h - 8;
    let w = Math.floor(h * 0.8);
    const fit = Math.floor((area.w - (pairs - 1) * gap) / pairs);
    if (w > fit) {
      w = fit;
      h = Math.round(w * 1.25);
    }
    const x0 = Math.round(
      area.x + (area.w - pairs * w - (pairs - 1) * gap) / 2
    );
    const y = Math.round(area.y + (area.h - h) / 2);
    for (let i = 0; i < pairs; i++) {
      slots.push({ x: x0 + i * (w + gap), y, w, h });
    }
    return slots;
  }
  const head = 38;
  const roomW = area.w - 20;
  const roomH = area.h - head - 10;
  // One column or two: whichever gives the larger card.
  let best = { cols: 1, w: 0, h: 0, gapY: 6 };
  for (const cols of [1, 2]) {
    const rows = Math.ceil(pairs / cols);
    const gapY = rows > 6 ? 5 : 7;
    const byW = (roomW - (cols - 1) * 8) / cols / (1 + FAN);
    const byH = (roomH - (rows - 1) * gapY) / rows / 1.25;
    const w = Math.floor(Math.min(byW, byH));
    if (w > best.w) best = { cols, w, h: Math.round(w * 1.25), gapY };
  }
  const { cols, w, h, gapY } = best;
  const rows = Math.ceil(pairs / cols);
  const fanW = w * (1 + FAN);
  const blockW = cols * fanW + (cols - 1) * 8;
  const blockH = rows * h + (rows - 1) * gapY;
  const x0 = area.x + (area.w - blockW) / 2;
  const y0 = area.y + head + (roomH - blockH) / 2;
  for (let i = 0; i < pairs; i++) {
    slots.push({
      x: Math.round(x0 + (i % cols) * (fanW + 8)),
      y: Math.round(y0 + Math.floor(i / cols) * (h + gapY)),
      w,
      h,
    });
  }
  return slots;
}

export class Tray {
  private won: Won[] = [];

  clear(): void {
    this.won = [];
  }

  /** A pair was found at (x, y): its card sets off for the tray. */
  add(value: number, x: number, y: number): void {
    this.won.push({ value, fromX: x, fromY: y, t: 0, landed: false });
  }

  /** Returns how many cards landed in the tray this step. */
  update(dt: number): number {
    let landed = 0;
    for (const w of this.won) {
      w.t += dt;
      if (!w.landed && w.t >= WAIT + FLIGHT) {
        w.landed = true;
        landed++;
      }
    }
    return landed;
  }

  /** `fan`: a settled pair shows both its cards (the desk's tray). */
  render(
    ctx: CanvasRenderingContext2D,
    art: CardArt,
    slots: readonly Box[],
    calm: boolean,
    fan = false
  ): void {
    const n = Math.min(this.won.length, slots.length);
    for (let i = 0; i < n; i++) {
      const w = this.won[i];
      const s = slots[i];
      if (w.landed) {
        const k = (w.t - WAIT - FLIGHT) / LAND;
        // The partner slides out from under the card as it lands.
        const spread = calm ? 1 : Math.min(1, Math.max(0, k));
        if (fan) {
          const dx = Math.round(s.w * FAN * ease.outCubic(spread));
          ctx.fillStyle = 'rgba(8, 2, 6, 0.4)';
          ctx.fillRect(s.x + dx + 1, s.y + s.h - 2, s.w - 2, 4);
          art.drawFace(ctx, w.value, s.x + dx, s.y, s.w, s.h);
        }
        if (k >= 1 || calm) {
          // Settled: the cached small card, drawn 1:1, and the shadow it
          // throws on its partner.
          ctx.fillStyle = 'rgba(8, 2, 6, 0.4)';
          ctx.fillRect(s.x + 1, s.y + s.h - 2, s.w - 2, 4);
          if (fan) {
            ctx.fillStyle = 'rgba(42, 27, 38, 0.3)';
            ctx.fillRect(s.x + s.w - 2, s.y + 2, 5, s.h - 4);
          }
          art.drawFace(ctx, w.value, s.x, s.y, s.w, s.h);
        } else {
          const pop = 1 + 0.16 * Math.sin(k * Math.PI) * (1 - k);
          ctx.save();
          ctx.translate(s.x + s.w / 2, s.y + s.h / 2);
          ctx.scale(pop, pop);
          art.drawFace(ctx, w.value, -s.w / 2, -s.h / 2, s.w, s.h);
          ctx.restore();
        }
        continue;
      }
      if (calm) {
        // Reduce motion: no flight; the card fades in where it will lie.
        ctx.save();
        ctx.globalAlpha = Math.min(1, w.t / (WAIT + FLIGHT));
        art.drawFace(ctx, w.value, s.x, s.y, s.w, s.h);
        ctx.restore();
        continue;
      }
      if (w.t < WAIT) continue;
      const k = ease.inOutSine((w.t - WAIT) / FLIGHT);
      const tx = s.x + s.w / 2;
      const ty = s.y + s.h / 2;
      const x = w.fromX + (tx - w.fromX) * k;
      // A lob: up and over, not a straight slide.
      const y = w.fromY + (ty - w.fromY) * k - Math.sin(k * Math.PI) * 46;
      const size = 1.5 - 0.5 * k;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((1 - k) * -0.5);
      ctx.scale(size, size);
      ctx.globalAlpha = Math.min(1, (w.t - WAIT) / 0.08);
      ctx.fillStyle = 'rgba(8, 2, 6, 0.35)';
      ctx.fillRect(-s.w / 2 + 2, -s.h / 2 + 5, s.w, s.h);
      art.drawFace(ctx, w.value, -s.w / 2, -s.h / 2, s.w, s.h);
      ctx.restore();
    }
  }
}
