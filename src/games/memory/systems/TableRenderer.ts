// ===== src/games/memory/systems/TableRenderer.ts =====
//
// The card table: plum baize under a warm lamp, a nap of fine fibres, a
// vignette, a play mat inlaid around the cards, and the padded leather rails
// top and bottom that carry the HUD. On a desk the felt either side of the
// cards holds two wells: the tray the won pairs are laid in, and the night's
// five tables. All of it changes only when a table does, so it is painted
// once into an offscreen canvas and blitted.

import {
  monoFont,
  roundRectPath,
  sansFont,
  tracked,
  withAlpha,
} from '@/games/shared/hud/canvasUi';
import { BACKS, P } from './palette';
import {
  BOTTOM_BAND,
  Box,
  GridLayout,
  isTall,
  topBand,
} from '../entities/Card';
import { paintBack, paintFace } from './CardArt';
import { checkBadge, rhombus } from './glyphs';
import type { TableDef } from './rules';
import { FAN } from './Tray';

/** Small deterministic PRNG so the felt nap never shimmers between builds. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** One rung of the night: a table, and how it went if it has been played. */
export interface Rung {
  def: TableDef;
  state: 'done' | 'now' | 'ahead';
  /** Under the name: the moves it took, or this table's best. */
  note: string;
  /** A cleared table at or under par. */
  atPar: boolean;
}

/** What is laid on the felt besides the cards. */
export interface Dressing {
  /** Anything that changes the picture changes this. */
  key: string;
  /** The empty places in the pairs tray. */
  slots: readonly Box[];
  /** The desk's two wells, with the ladder's rungs. */
  wells: { tray: Box; ladder: Box; rungs: readonly Rung[] } | null;
  /** Upright: the tray the won pairs lie in, above the cards. */
  trayWell?: Box | null;
  /** The mode card is up: cards are fanned out from under it instead. */
  fan: Box | null;
}

/** Upright: a tray shallower than this sets its name beside its places. */
export const SHALLOW_TRAY = 150;

export const NO_DRESSING: Dressing = {
  key: '',
  slots: [],
  wells: null,
  fan: null,
};

export class TableRenderer {
  private cache: HTMLCanvasElement | null = null;
  private key = '';

  draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    layout: GridLayout | null,
    bottom: number = BOTTOM_BAND,
    dress: Dressing = NO_DRESSING
  ): void {
    const key = layout
      ? `${w}x${h}-${bottom}:${layout.originX},${layout.originY},${layout.width},${layout.height}|${dress.key}`
      : `${w}x${h}-${bottom}:none|${dress.key}`;
    if (key !== this.key) {
      this.key = key;
      this.cache = this.build(w, h, layout, bottom, dress);
    }
    if (this.cache) {
      ctx.drawImage(this.cache, 0, 0);
    } else {
      this.paint(ctx, w, h, layout, bottom, dress);
    }
  }

  private build(
    w: number,
    h: number,
    layout: GridLayout | null,
    bottom: number,
    dress: Dressing
  ): HTMLCanvasElement | null {
    try {
      if (typeof document === 'undefined') return null;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const c = canvas.getContext('2d');
      if (!c) return null;
      this.paint(c, w, h, layout, bottom, dress);
      return canvas;
    } catch {
      return null;
    }
  }

  private paint(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    layout: GridLayout | null,
    bottom: number,
    dress: Dressing
  ): void {
    ctx.save();
    const tall = isTall(h);
    const feltTop = topBand(h);
    const feltBottom = h - bottom;
    const cy = layout
      ? layout.originY + layout.height / 2
      : feltTop + (feltBottom - feltTop) * 0.5;

    // Baize, lit from above.
    const reach = Math.max(w * 0.66, (feltBottom - feltTop) * 0.62);
    const g = ctx.createRadialGradient(w / 2, cy, 30, w / 2, cy, reach);
    g.addColorStop(0, P.feltLit);
    g.addColorStop(0.5, P.felt);
    g.addColorStop(1, P.feltDeep);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // The lamp's warm pool, an oval over the middle of the table.
    ctx.save();
    ctx.translate(w / 2, cy);
    ctx.scale(1, tall ? 1.25 : 0.7);
    const pool = ctx.createRadialGradient(0, 0, 20, 0, 0, w * 0.5);
    pool.addColorStop(0, withAlpha(P.lamp, 0.17));
    pool.addColorStop(0.6, withAlpha(P.lamp, 0.06));
    pool.addColorStop(1, withAlpha(P.lamp, 0));
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Nap: short fibres, a few light and a few dark.
    const rand = lcg(1873);
    // The same nap to the square inch on the longer upright table.
    const fibres = tall ? Math.round((2600 * h) / 600) : 2600;
    for (let i = 0; i < fibres; i++) {
      const x = rand() * w;
      const y = feltTop + rand() * (feltBottom - feltTop);
      const light = rand() < 0.5;
      ctx.fillStyle = light
        ? 'rgba(255, 220, 240, 0.04)'
        : 'rgba(0, 0, 0, 0.07)';
      ctx.fillRect(x, y, 1 + rand() * 1.5, 1);
    }

    // Vignette.
    const v = ctx.createRadialGradient(
      w / 2,
      cy,
      tall ? w * 0.5 : h * 0.42,
      w / 2,
      cy,
      tall ? h * 0.62 : w * 0.74
    );
    v.addColorStop(0, 'rgba(0, 0, 0, 0)');
    v.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
    ctx.fillStyle = v;
    ctx.fillRect(0, feltTop, w, feltBottom - feltTop);

    if (dress.fan) this.paintFans(ctx, dress.fan, tall);
    if (layout) this.paintMat(ctx, layout);
    if (dress.wells) {
      this.paintWell(ctx, dress.wells.tray, 'PAIRS');
      this.paintWell(ctx, dress.wells.ladder, 'THE NIGHT');
      this.paintLadder(ctx, dress.wells.ladder, dress.wells.rungs);
    }
    // The rail above already counts the pairs; the tray says what is in it.
    if (dress.trayWell) this.paintWell(ctx, dress.trayWell, 'FOUND', true);
    this.paintSlots(ctx, dress.slots, dress.wells ? FAN : 0);

    // Shadows the rails cast on the baize.
    const st = ctx.createLinearGradient(0, feltTop, 0, feltTop + 16);
    st.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
    st.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = st;
    ctx.fillRect(0, feltTop, w, 16);
    const sb = ctx.createLinearGradient(0, feltBottom - 12, 0, feltBottom);
    sb.addColorStop(0, 'rgba(0, 0, 0, 0)');
    sb.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
    ctx.fillStyle = sb;
    ctx.fillRect(0, feltBottom - 12, w, 12);

    this.paintRail(ctx, 0, feltTop, w, 'top');
    this.paintRail(ctx, feltBottom, h - feltBottom, w, 'bottom');
    ctx.restore();
  }

  /**
   * The play mat: a paler panel of felt under the cards, a hairline round it
   * and a rhombus at each corner.
   */
  private paintMat(ctx: CanvasRenderingContext2D, layout: GridLayout): void {
    const m = 10;
    const x = layout.originX - m;
    const y = layout.originY - m;
    const w = layout.width + m * 2;
    const h = layout.height + m * 2;
    roundRectPath(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(255, 226, 240, 0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 234, 216, 0.13)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244, 234, 216, 0.3)';
    for (const [cx, cy] of [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx + 3.5, cy);
      ctx.lineTo(cx, cy + 5);
      ctx.lineTo(cx - 3.5, cy);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** A well let into the felt, with its name engraved along the top. */
  private paintWell(
    ctx: CanvasRenderingContext2D,
    r: Box,
    name: string,
    /** The upright tray: lettered for a phone held at arm's length. */
    big = false
  ): void {
    ctx.save();
    roundRectPath(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fillStyle = big ? 'rgba(12, 5, 10, 0.58)' : 'rgba(12, 5, 10, 0.5)';
    ctx.fill();
    // The near wall's shadow falls into the well.
    ctx.save();
    roundRectPath(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.clip();
    const sh = ctx.createLinearGradient(0, r.y, 0, r.y + 18);
    sh.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
    sh.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sh;
    ctx.fillRect(r.x, r.y, r.w, 18);
    ctx.restore();
    // The well's lip catches the lamp: a light line round it, brighter below.
    ctx.strokeStyle = 'rgba(244, 234, 216, 0.3)';
    ctx.lineWidth = big ? 2 : 1;
    roundRectPath(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 12);
    ctx.stroke();

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = P.text;
    if (big) {
      // A shallow tray has its name beside its places, not over them.
      const mid = r.h < SHALLOW_TRAY ? r.y + r.h / 2 : r.y + 27;
      ctx.font = sansFont(28, 700);
      rhombus(ctx, r.x + 26, mid, 8, P.rose);
      tracked(ctx, name, r.x + 44, mid + 10, 3.4);
    } else {
      ctx.font = sansFont(11, 700);
      rhombus(ctx, r.x + 14, r.y + 18.5, 3.5, P.rose);
      tracked(ctx, name, r.x + 22, r.y + 22.5, 1.6);
      ctx.fillStyle = 'rgba(244, 234, 216, 0.2)';
      ctx.fillRect(r.x + 10, r.y + 31, r.w - 20, 1);
    }
    ctx.restore();
  }

  /** The night's five tables, top to bottom, joined like a ladder. */
  private paintLadder(
    ctx: CanvasRenderingContext2D,
    r: Box,
    rungs: readonly Rung[]
  ): void {
    const top = r.y + 40;
    const step = (r.h - 48) / Math.max(1, rungs.length);
    const mx = r.x + 22;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // The rail the rungs hang on.
    ctx.fillStyle = 'rgba(244, 234, 216, 0.3)';
    ctx.fillRect(mx - 0.5, top + step / 2, 1, step * (rungs.length - 1));
    rungs.forEach((rung, i) => {
      const cy = top + step * (i + 0.5);
      const now = rung.state === 'now';
      const done = rung.state === 'done';
      if (now) {
        roundRectPath(ctx, r.x + 6, cy - step / 2 + 4, r.w - 12, step - 8, 9);
        ctx.fillStyle = 'rgba(242, 166, 194, 0.10)';
        ctx.fill();
        ctx.strokeStyle = withAlpha(P.rose, 0.55);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // The medallion: a tick once cleared, the table's number otherwise.
      if (done) {
        checkBadge(ctx, mx, cy, 11);
      } else {
        ctx.beginPath();
        ctx.arc(mx, cy, 11, 0, Math.PI * 2);
        ctx.fillStyle = now ? P.rose : P.feltDeep;
        ctx.fill();
        ctx.strokeStyle = now ? P.rose : 'rgba(244, 234, 216, 0.62)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = monoFont(12, 700);
        ctx.textAlign = 'center';
        ctx.fillStyle = now ? P.ink : P.text;
        ctx.fillText(String(rung.def.number), mx, cy + 4.5);
      }
      const tx = mx + 17;
      ctx.textAlign = 'left';
      // Every table reads at a glance; the one in play is only the boldest.
      ctx.font = sansFont(11.5, 700);
      ctx.fillStyle = now ? '#ffffff' : P.text;
      ctx.fillText(rung.def.name.replace(/^The /, ''), tx, cy - 6);
      ctx.font = monoFont(10, 600);
      ctx.fillStyle = now ? P.text : P.rung;
      ctx.fillText(
        `${rung.def.rows}\u00d7${rung.def.cols}  par ${rung.def.par}`,
        tx,
        cy + 8
      );
      if (rung.note) {
        ctx.fillStyle =
          done && rung.atPar ? P.good : now ? P.rose : P.textMuted;
        ctx.fillText(rung.note, tx, cy + 21);
      }
    });
    ctx.restore();
  }

  /**
   * The tray's empty places: a dashed outline the size of the small cards,
   * and on a desk a second one for the pair's other card.
   */
  private paintSlots(
    ctx: CanvasRenderingContext2D,
    slots: readonly Box[],
    fan: number
  ): void {
    if (slots.length === 0) return;
    ctx.save();
    const wide = slots[0].w >= 60;
    ctx.lineWidth = wide ? 2 : 1;
    ctx.setLineDash(wide ? [8, 7] : [4, 3]);
    for (const s of slots) {
      const r = Math.max(3, s.w * 0.1);
      for (const dx of fan > 0 ? [Math.round(s.w * fan), 0] : [0]) {
        roundRectPath(ctx, s.x + dx, s.y, s.w, s.h, r);
        ctx.fillStyle = 'rgba(10, 4, 8, 0.36)';
        ctx.fill();
        // A crisp cream outline: an empty place is a place to fill.
        ctx.strokeStyle = 'rgba(244, 234, 216, 0.66)';
        roundRectPath(ctx, s.x + dx + 0.5, s.y + 0.5, s.w - 1, s.h - 1, r);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Behind the mode card: cards spread out from under its edges, backs in
   * each table's colour and a few faces, so the first screen shows the game.
   */
  private paintFans(ctx: CanvasRenderingContext2D, card: Box, tall: boolean) {
    const cw = tall ? 168 : 100;
    const ch = Math.round(cw * 1.25);
    // [x, y, turn, back (table) or face (icon)]
    const left = card.x;
    const right = card.x + card.w;
    const midY = card.y + card.h / 2;
    const spots: Array<[number, number, number, 'b' | 'f', number]> = tall
      ? [
          [left + 110, card.y - 30, -0.2, 'b', 0],
          [left + 290, card.y - 58, 0.1, 'f', 2],
          [right - 290, card.y - 58, -0.08, 'b', 1],
          [right - 110, card.y - 30, 0.22, 'f', 11],
          [left + 110, card.y + card.h + 30, 0.18, 'f', 7],
          [left + 290, card.y + card.h + 58, -0.1, 'b', 2],
          [right - 290, card.y + card.h + 58, 0.09, 'f', 16],
          [right - 110, card.y + card.h + 30, -0.2, 'b', 3],
        ]
      : [
          [left - 40, midY - 116, -0.26, 'b', 1],
          [left - 58, midY + 4, -0.08, 'f', 2],
          [left - 38, midY + 124, 0.2, 'b', 0],
          [right + 40, midY - 116, 0.26, 'f', 11],
          [right + 58, midY + 4, 0.07, 'b', 2],
          [right + 38, midY + 124, -0.22, 'f', 7],
        ];
    for (const [x, y, turn, side, which] of spots) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.fillStyle = 'rgba(8, 2, 6, 0.45)';
      roundRectPath(ctx, -cw / 2 + 2, -ch / 2 + 5, cw, ch, cw * 0.09);
      ctx.fill();
      ctx.translate(-cw / 2, -ch / 2);
      if (side === 'b') paintBack(ctx, cw, ch, which % BACKS.length);
      else paintFace(ctx, cw, ch, which);
      ctx.restore();
    }
  }

  /** Padded leather: a soft roll of light, a stitch line, a hard lip. */
  private paintRail(
    ctx: CanvasRenderingContext2D,
    y: number,
    h: number,
    w: number,
    side: 'top' | 'bottom'
  ): void {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    if (side === 'top') {
      g.addColorStop(0, P.railLit);
      g.addColorStop(0.55, P.rail);
      g.addColorStop(1, P.railDark);
    } else {
      g.addColorStop(0, P.railDark);
      g.addColorStop(0.25, P.railLit);
      g.addColorStop(1, P.rail);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, y, w, h);

    // Stitching along the felt side.
    const sy = side === 'top' ? y + h - 6.5 : y + 6.5;
    ctx.save();
    ctx.strokeStyle = P.stitch;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(10, sy);
    ctx.lineTo(w - 10, sy);
    ctx.stroke();
    ctx.restore();

    // The lip where leather meets baize.
    const ly = side === 'top' ? y + h - 0.5 : y + 0.5;
    ctx.strokeStyle = 'rgba(255, 228, 236, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, ly);
    ctx.lineTo(w, ly);
    ctx.stroke();
  }
}
