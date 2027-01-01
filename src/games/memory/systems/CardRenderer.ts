// ===== src/games/memory/systems/CardRenderer.ts =====
//
// How a card sits on the table: dealt in an arc from the stack, lifted by
// hover or the keyboard cursor, turned with a 3D scale-x and a highlight
// sweep as it passes edge-on, popped and ringed emerald on a match, shaken
// with a red edge on a miss, fanned away on a table clear. Every number it
// reads is advanced by the game's update; this only draws.

import { markBox } from '@/games/shared/fx/comfort';
import { ease, roundRectPath, withAlpha } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { Card, GridLayout } from '../entities/Card';
import { CardArt, cardRadius } from './CardArt';
import { checkBadge } from './glyphs';
import { drawIcon } from './icons';
import { P } from './palette';
import { GHOST_TIME, POP_TIME, PULSE_TIME, SHAKE_TIME } from './rules';

/** What the renderer needs to know about the table this frame. */
export interface TableView {
  cards: readonly Card[];
  layout: GridLayout | null;
  /** Table index, for the back design. */
  table: number;
  /** The stack is drawn only while dealing. */
  dealing: boolean;
  /** The card under the keyboard cursor, or null when it is hidden. */
  cursor: Card | null;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class CardRenderer {
  constructor(private art: CardArt) {}

  /** Where the deck sits while it is being dealt. */
  stackPos(l: GridLayout): { x: number; y: number } {
    if (l.stack) return l.stack;
    return {
      x: Math.max(18, l.originX - l.cardW - 44),
      y: l.originY + l.height / 2 - l.cardH / 2,
    };
  }

  private renderStack(ctx: CanvasRenderingContext2D, v: TableView): void {
    if (!v.dealing || !v.layout) return;
    const waiting = v.cards.filter(c => c.deal <= 0).length;
    if (waiting === 0) return;
    const { x, y } = this.stackPos(v.layout);
    const { cardW: w, cardH: h } = v.layout;
    const layers = Math.min(6, Math.ceil(waiting / 3));
    for (let i = 0; i < layers; i++) {
      const ox = x - i * 1.5;
      const oy = y - i * 1.5;
      ctx.fillStyle = 'rgba(8, 2, 6, 0.35)';
      roundRectPath(ctx, ox + 1, oy + 3, w, h, cardRadius(w));
      ctx.fill();
      this.art.drawBack(ctx, v.table, ox, oy, w, h);
    }
  }

  /** The stack (while dealing), every card, then the keyboard cursor. */
  render(ctx: CanvasRenderingContext2D, v: TableView): void {
    this.renderStack(ctx, v);
    const raised: Card[] = [];
    for (const c of v.cards) {
      if (c.deal <= 0) continue;
      const moving =
        c.deal < 1 ||
        c.leave > 0 ||
        c.pop > 0 ||
        c.hover > 0.01 ||
        (c.shown > 0 && c.shown < 1);
      if (moving) raised.push(c);
      else this.drawCard(ctx, c, v);
    }
    for (const c of raised) this.drawCard(ctx, c, v);
    if (v.cursor) this.renderCursor(ctx, v.cursor);
  }

  private drawCard(ctx: CanvasRenderingContext2D, c: Card, v: TableView): void {
    let x = c.x;
    let y = c.y;
    let rot = 0;
    let alpha = 1;
    const { reducedMotion: calm, flashes } = getPlayerSettings();
    if (c.deal < 1 && calm) {
      // Reduce motion: a card is dealt by fading in where it lies.
      alpha = ease.outCubic(c.deal);
    } else if (c.deal < 1) {
      const k = ease.outCubic(c.deal);
      const s = v.layout ? this.stackPos(v.layout) : { x: c.x, y: c.y };
      x = s.x + (c.x - s.x) * k;
      y = s.y + (c.y - s.y) * k - Math.sin(k * Math.PI) * 16;
      rot = (1 - k) * -0.3;
    }
    if (c.leave > 0) {
      const k = ease.inOutSine(c.leave);
      if (!calm) {
        x += k * 160;
        y -= k * 24;
        rot += k * 0.4;
      }
      alpha = 1 - k;
    }
    if (alpha <= 0) return;
    const reach = 4 * getPlayerSettings().screenShake;
    if (c.shake > 0 && reach > 0) {
      x +=
        Math.sin((SHAKE_TIME - c.shake) * 75) * reach * (c.shake / SHAKE_TIME);
    }

    const edge = Math.sin(c.shown * Math.PI);
    // How far a card comes off the felt scales with the card: it is picked
    // up to be turned, and a found pair hops.
    const unit = c.h / 140;
    const hop = c.pop > 0 ? Math.sin((1 - c.pop / POP_TIME) * Math.PI) : 0;
    const lift = calm ? 0 : (c.hover * 4 + edge * 10 + hop * 9) * unit;
    const pop = !calm ? 1 + 0.1 * hop : 1;
    const squash = Math.max(0.02, Math.abs(Math.cos(c.shown * Math.PI)));
    const hw = c.w / 2;
    const hh = c.h / 2;
    const r = cardRadius(c.w);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x + hw, y + hh);
    ctx.rotate(rot);

    // The shadow stays on the baize, and slides out from under the card as
    // it lifts: farther off and fainter the higher it is.
    ctx.fillStyle = `rgba(8, 2, 6, ${Math.max(0.2, 0.42 - lift * 0.012)})`;
    roundRectPath(
      ctx,
      -hw * squash * pop + 1 + lift * 0.35,
      -hh + 3 + lift * 0.5,
      c.w * squash * pop,
      c.h,
      r
    );
    ctx.fill();

    ctx.translate(0, -lift);
    ctx.scale(squash * pop, pop * (calm ? 1 : 1 + 0.05 * edge));
    const faceSide = c.shown >= 0.5;
    if (faceSide) {
      this.art.drawFace(ctx, c.value, -hw, -hh, c.w, c.h);
    } else {
      this.art.drawBack(ctx, v.table, -hw, -hh, c.w, c.h);
      if (c.ghost > 0) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.2 * (c.ghost / GHOST_TIME);
        drawIcon(ctx, c.value, 0, 0, Math.min(c.w, c.h) * 0.55);
        ctx.restore();
      }
    }

    // Highlight sweep across the card as it passes edge-on.
    if (edge > 0.15 && flashes && !calm) {
      const u = clamp01((c.shown - 0.2) / 0.6);
      const g = ctx.createLinearGradient(-hw, -hh, hw, hh);
      const a = Math.max(0, u - 0.25);
      const b = Math.min(1, u + 0.25);
      g.addColorStop(a, 'rgba(255, 246, 236, 0)');
      g.addColorStop(u, `rgba(255, 246, 236, ${0.5 * edge * edge})`);
      g.addColorStop(b, 'rgba(255, 246, 236, 0)');
      ctx.fillStyle = g;
      roundRectPath(ctx, -hw, -hh, c.w, c.h, r);
      ctx.fill();
    }

    if (!faceSide && c.hover > 0.02) {
      // A rose edge makes the card about to be turned unmistakable.
      ctx.strokeStyle = withAlpha(P.rose, 0.85 * c.hover);
      ctx.lineWidth = 2;
      roundRectPath(ctx, -hw + 1, -hh + 1, c.w - 2, c.h - 2, r);
      ctx.stroke();
    }
    if (faceSide && c.faceUp && !c.matched && c.miss <= 0 && c.shown >= 1) {
      // The card in hand, waiting for its partner: a rose rim.
      ctx.strokeStyle = P.rose;
      ctx.lineWidth = 3;
      roundRectPath(ctx, -hw - 1.5, -hh - 1.5, c.w + 3, c.h + 3, r + 1.5);
      ctx.stroke();
    }
    if (faceSide && c.matched) this.decorateMatched(ctx, c, r);
    if (c.miss > 0 && faceSide) {
      ctx.strokeStyle = withAlpha(P.bad, Math.min(1, c.miss / 0.15));
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, -hw + 1, -hh + 1, c.w - 2, c.h - 2, r);
      ctx.stroke();
    }
    this.outline(ctx, c, faceSide, r);
    ctx.restore();
  }

  /**
   * High contrast: a pale edge round every back, a ring round the card you
   * have turned, brackets round a pair that did not match.
   */
  private outline(
    ctx: CanvasRenderingContext2D,
    c: Card,
    faceSide: boolean,
    r: number
  ): void {
    if (!getPlayerSettings().highContrast) return;
    const x = -c.w / 2;
    const y = -c.h / 2;
    if (!faceSide) {
      ctx.strokeStyle = P.ivory;
      ctx.lineWidth = 2;
      roundRectPath(ctx, x + 1, y + 1, c.w - 2, c.h - 2, r);
      ctx.stroke();
      return;
    }
    if (c.matched) return;
    // A peek or the time-out turns cards too; those are not the player's.
    if (c.miss > 0) markBox(ctx, 'danger', x, y, c.w, c.h, 2, 3);
    else if (c.faceUp) markBox(ctx, 'player', x, y, c.w, c.h, 2, 3);
  }

  /** Emerald pulse once, then settle: a plum wash and a check badge. */
  private decorateMatched(
    ctx: CanvasRenderingContext2D,
    c: Card,
    r: number
  ): void {
    const hw = c.w / 2;
    const hh = c.h / 2;
    if (c.pulse > 0) {
      const k = c.pulse / PULSE_TIME;
      ctx.strokeStyle = withAlpha(P.good, 0.95 * k);
      ctx.lineWidth = 3;
      roundRectPath(ctx, -hw - 2, -hh - 2, c.w + 4, c.h + 4, r + 2);
      ctx.stroke();
    }
    const settle = 1 - c.pulse / PULSE_TIME;
    ctx.fillStyle = `rgba(36, 16, 32, ${0.24 * settle})`;
    roundRectPath(ctx, -hw, -hh, c.w, c.h, r);
    ctx.fill();
    if (settle > 0.5) {
      const br = Math.max(5, c.w * 0.1);
      ctx.save();
      ctx.globalAlpha *= (settle - 0.5) * 2;
      checkBadge(ctx, hw - br - 3, -hh + br + 3, br);
      ctx.restore();
    }
  }

  /** The keyboard cursor: rose corner brackets around the card. */
  private renderCursor(ctx: CanvasRenderingContext2D, c: Card): void {
    const pad = 4;
    const x = c.x - pad;
    const y = c.y - pad - c.hover * 2;
    const w = c.w + pad * 2;
    const h = c.h + pad * 2;
    const len = Math.min(14, w * 0.25);
    ctx.save();
    const sharp = getPlayerSettings().highContrast;
    ctx.strokeStyle = sharp ? '#000000' : P.rose;
    ctx.lineWidth = sharp ? 8 : 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [cx, cy, sx, sy] of [
      [x, y, 1, 1],
      [x + w, y, -1, 1],
      [x, y + h, 1, -1],
      [x + w, y + h, -1, -1],
    ]) {
      ctx.moveTo(cx, cy + sy * len);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * len, cy);
    }
    ctx.stroke();
    if (sharp) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
  }
}
