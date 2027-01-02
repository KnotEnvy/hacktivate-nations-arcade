// ===== src/games/memory/systems/HudRenderer.ts =====
//
// Every pixel of chrome Memory Match draws. The house look: no floating
// panels. Values are set straight into the leather rails like engraving on
// a card table's edge — tracked caps in mauve, figures in ivory, a rose
// rhombus as the only ornament. Announcements are ivory placards laid on the
// baize, printed in ink, the way a dealer would set down a card.
//
// Platform type throughout (Orbitron figures, Inter prose, JetBrains Mono
// values). Emerald means earned, red means a problem, and amber is never
// used because nothing on this table is currency.

import {
  displayFont,
  edgeVignette,
  monoFont,
  roundRectPath,
  sansFont,
  tracked,
  trackedWidth,
  withAlpha,
} from '@/games/shared/hud/canvasUi';
import { cardInk } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { BOTTOM_BAND, bottomBand, isTall, topBand } from '../entities/Card';
import {
  arrowGlyph,
  cardPairMark,
  eye,
  flameMark,
  hourglass,
  keycap,
  lamp,
  rhombus,
} from './glyphs';
import { P } from './palette';
import { clockText, HINT_COST, Mode, PEEK_COST, TableResult } from './rules';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HudState {
  score: number;
  mode: Mode;
  bestText: string;
  table: number;
  tables: number;
  moves: number;
  par: number;
  /** Elapsed (CLASSIC) or remaining (TIMED) seconds on this table. */
  seconds: number;
  /** TIMED: the table's clock, for the hourglass. */
  clock: number;
  streak: number;
  pairsFound: number;
  pairsTotal: number;
  peekUsed: boolean;
  hintCooldown: number;
  hintMax: number;
  /** Power-ups can be used right now (no compare, peek or beat running). */
  powersOpen: boolean;
  hintLine: string;
  touch: boolean;
  hover: 'peek' | 'hint' | null;
  /** Monotonic seconds for flicker; read only. */
  time: number;
  /** False holds the low-clock vignette and streak flame steady. */
  flashes: boolean;
}

export interface Placard {
  eyebrow: string;
  title: string;
  lines: string[];
  /** Bonus figures, printed in emerald ink. */
  bonus?: string;
  tag?: string;
  /** Problem placards carry a red rule instead of a rose one. */
  problem?: boolean;
  /**
   * Upright, behind the results: the shell shows that picture shrunk, so
   * nothing on the card is set under 42.
   */
  big?: boolean;
  alpha: number;
}

const LABEL = P.textMuted;

/** The quieter inks on ivory; high contrast writes each one deep. */
const softInk = () => cardInk(P.inkSoft, P.ink);
const roseInk = () => cardInk(P.roseDeep, '#6e1f48');
const goodInk = () => cardInk(P.goodDim, '#0d5138');
/**
 * The phone's PEEK and HINT, tall in the margins beside the cards: the canvas
 * shows at under half size there, and 44 css px takes about 100 of these.
 */
const PLATE = { w: 132, h: 124, inset: 8 };
/** The phone mode card. */
const CARD_W = 712;
const CARD_H = 430;
/**
 * The upright table. The canvas is shown at 0.4 to 0.49 of its size there, so
 * type starts at 28 (11 css px) and a button is 110 or more (44 css px).
 */
const TALL_PLATE = { h: 132, inset: 16 };
/** The desk mode card, and how much larger than that it is drawn. */
const DESK_CARD = { w: 452, h: 330 };
const DESK_CARD_SCALE = 1.24;
const TALL_CARD = { w: 752, h: 720, ticket: 190, gap: 20 };

/** What an assist would take right now: the score never goes below zero. */
function price(cost: number, score: number): string {
  const paid = Math.min(cost, score);
  return paid === 0 ? 'free' : `\u2212${paid}`;
}

export class HudRenderer {
  /** Phone layout: the same rails and cards, set in type of 20px and up. */
  compact = false;

  constructor(
    private width: number,
    private height: number
  ) {}

  private band(): number {
    return bottomBand(this.compact, this.height);
  }

  private get tall(): boolean {
    return isTall(this.height);
  }

  private top(): number {
    return topBand(this.height);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /** Where the two power-up plates sit (also their touch targets). */
  plates(): { peek: Rect; hint: Rect } {
    if (this.tall) {
      // Side by side along the foot of the table, under the thumb.
      const { h, inset } = TALL_PLATE;
      const w = (this.width - inset * 3) / 2;
      const y = this.height - h - inset;
      return {
        peek: { x: inset, y, w, h },
        hint: { x: inset * 2 + w, y, w, h },
      };
    }
    if (this.compact) {
      const { w, h, inset } = PLATE;
      const y = Math.round(
        this.top() + (this.height - this.top() - this.band() - h) / 2
      );
      return {
        peek: { x: inset, y, w, h },
        hint: { x: this.width - inset - w, y, w, h },
      };
    }
    // Side by side at the right of the bottom rail, under the ladder.
    const w = 172;
    const h = 42;
    const y = this.height - BOTTOM_BAND + 8;
    const right = this.width - 14;
    return {
      peek: { x: right - w * 2 - 8, y, w, h },
      hint: { x: right - w, y, w, h },
    };
  }

  // ================================================================ rails ==

  renderRails(ctx: CanvasRenderingContext2D, s: HudState): void {
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    if (this.tall) {
      this.renderTallRails(ctx, s);
    } else if (this.compact) {
      this.renderCompactRails(ctx, s);
    } else {
      this.renderTop(ctx, s);
      this.renderBottom(ctx, s);
    }
    if (s.mode === 'timed' && s.seconds < 10 && s.seconds > 0) {
      if (s.flashes) {
        const pulse = 0.5 + 0.5 * Math.sin(s.time * 7);
        edgeVignette(ctx, this.width, this.height, P.bad, 0.5 + pulse * 0.35);
      } else {
        // A steady red frame: no wash over the table.
        ctx.strokeStyle = P.bad;
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, this.width - 6, this.height - 6);
      }
    }
    ctx.restore();
  }

  /**
   * Phone rails: score, table, moves, clock, pairs and streak across the
   * top; PEEK and HINT as two large plates beside the cards. The best and the
   * dealer's line are left off: neither can be read at that size alongside
   * these.
   */
  private renderCompactRails(ctx: CanvasRenderingContext2D, s: HudState): void {
    const label = (
      text: string,
      x: number,
      align: 'left' | 'center' | 'right' = 'center'
    ): void => {
      ctx.font = sansFont(20, 700);
      ctx.fillStyle = LABEL;
      ctx.textAlign = align;
      ctx.fillText(text, x, 22);
    };
    const figure = (
      text: string,
      x: number,
      color: string = P.text,
      align: 'left' | 'center' | 'right' = 'center'
    ): void => {
      ctx.font = monoFont(27, 700);
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(text, x, 50);
    };
    label('SCORE', 18, 'left');
    figure(s.score.toLocaleString('en-US'), 18, P.text, 'left');
    label('TABLE', 212);
    figure(`${s.table}/${s.tables}`, 212);
    label('MOVES', 330);
    figure(`${s.moves}/${s.par}`, 330, s.moves > s.par ? P.textMuted : P.text);
    const low = s.mode === 'timed' && s.seconds < 10;
    label(s.mode === 'timed' ? 'CLOCK' : 'TIME', 472);
    figure(clockText(s.seconds), 472, low ? P.bad : P.text);
    label('PAIRS', 614);
    figure(`${s.pairsFound}/${s.pairsTotal}`, 614);
    label('STREAK', this.width - 16, 'right');
    figure(
      s.streak >= 2 ? `\u00d7${s.streak}` : '\u2014',
      this.width - 16,
      s.streak >= 2 ? P.rose : P.textFaint,
      'right'
    );

    const { peek, hint } = this.plates();
    const cooling = s.hintCooldown > 0;
    this.compactPlate(ctx, peek, {
      title: 'PEEK',
      sub: s.peekUsed ? 'used' : `${price(PEEK_COST, s.score)}, once`,
      ready: !s.peekUsed && s.powersOpen,
      icon: (x, y, c) => eye(ctx, x, y, 28, c),
    });
    this.compactPlate(ctx, hint, {
      title: 'HINT',
      sub: cooling
        ? `ready in ${Math.ceil(s.hintCooldown)}s`
        : `${price(HINT_COST, s.score)}, a pair`,
      ready: !cooling && s.powersOpen,
      icon: (x, y, c) => lamp(ctx, x, y + 1, 28, c, !cooling),
    });
  }

  private compactPlate(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    o: {
      title: string;
      sub: string;
      ready: boolean;
      icon: (x: number, y: number, color: string) => void;
    }
  ): void {
    ctx.save();
    ctx.globalAlpha = o.ready ? 1 : 0.6;
    roundRectPath(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 10);
    ctx.fillStyle = 'rgba(10, 4, 8, 0.45)';
    ctx.fill();
    ctx.strokeStyle = o.ready
      ? withAlpha(P.rose, 0.6)
      : 'rgba(244, 234, 216, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const mid = r.x + r.w / 2;
    o.icon(mid, r.y + 34, o.ready ? P.rose : P.textMuted);
    ctx.textAlign = 'center';
    ctx.font = sansFont(26, 800);
    ctx.fillStyle = o.ready ? P.text : P.textMuted;
    ctx.fillText(o.title, mid, r.y + 80);
    ctx.font = sansFont(20, 500);
    ctx.fillStyle = P.textMuted;
    ctx.fillText(o.sub, mid, r.y + 108);
    ctx.restore();
  }

  /**
   * Upright rails: two rows of readouts on top; the dealer's line, then PEEK
   * and HINT, at the foot.
   */
  private renderTallRails(ctx: CanvasRenderingContext2D, s: HudState): void {
    const readout = (
      label: string,
      value: string,
      col: number,
      row: number,
      color: string = P.text
    ): void => {
      const x = (this.width / 8) * (col * 2 + 1);
      const y = 38 + row * 82;
      ctx.textAlign = 'center';
      ctx.font = sansFont(28, 700);
      ctx.fillStyle = LABEL;
      ctx.fillText(label, x, y);
      ctx.font = monoFont(36, 700);
      ctx.fillStyle = color;
      ctx.fillText(value, x, y + 38);
    };
    const low = s.mode === 'timed' && s.seconds < 10;
    readout('SCORE', s.score.toLocaleString('en-US'), 0, 0);
    readout('TABLE', `${s.table}/${s.tables}`, 1, 0);
    readout(
      'MOVES',
      `${s.moves}/${s.par}`,
      2,
      0,
      s.moves > s.par ? P.textMuted : P.text
    );
    readout(
      s.mode === 'timed' ? 'CLOCK' : 'TIME',
      clockText(s.seconds),
      3,
      0,
      low ? P.bad : P.text
    );
    readout(
      s.mode === 'classic' ? 'BEST MOVES' : 'BEST TIME',
      s.bestText,
      0,
      1,
      s.bestText === '\u2014' ? P.textFaint : P.text
    );
    readout('PAIRS', `${s.pairsFound}/${s.pairsTotal}`, 1, 1);
    readout(
      'STREAK',
      s.streak >= 2 ? `\u00d7${s.streak}` : '\u2014',
      2,
      1,
      s.streak >= 2 ? P.rose : P.textFaint
    );

    const { peek, hint } = this.plates();
    ctx.textAlign = 'center';
    ctx.font = sansFont(28, 500);
    ctx.fillStyle = P.textMuted;
    ctx.fillText(
      this.fit(ctx, s.hintLine, this.width - 32),
      this.width / 2,
      peek.y - 26
    );
    const cooling = s.hintCooldown > 0;
    this.tallPlate(ctx, peek, {
      title: 'PEEK',
      sub: s.peekUsed ? 'used' : `${price(PEEK_COST, s.score)}, once`,
      ready: !s.peekUsed && s.powersOpen,
      icon: (x, y, c) => eye(ctx, x, y, 46, c),
    });
    this.tallPlate(ctx, hint, {
      title: 'HINT',
      sub: cooling
        ? `ready in ${Math.ceil(s.hintCooldown)}s`
        : `${price(HINT_COST, s.score)}, a pair`,
      ready: !cooling && s.powersOpen,
      icon: (x, y, c) => lamp(ctx, x, y + 2, 46, c, !cooling),
    });
  }

  private tallPlate(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    o: {
      title: string;
      sub: string;
      ready: boolean;
      icon: (x: number, y: number, color: string) => void;
    }
  ): void {
    ctx.save();
    ctx.globalAlpha = o.ready ? 1 : 0.6;
    roundRectPath(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 14);
    ctx.fillStyle = 'rgba(10, 4, 8, 0.45)';
    ctx.fill();
    ctx.strokeStyle = o.ready
      ? withAlpha(P.rose, 0.6)
      : 'rgba(244, 234, 216, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();
    o.icon(r.x + 70, r.y + r.h / 2, o.ready ? P.rose : P.textMuted);
    ctx.textAlign = 'left';
    ctx.font = sansFont(42, 800);
    ctx.fillStyle = o.ready ? P.text : P.textMuted;
    ctx.fillText(o.title, r.x + 132, r.y + 62);
    ctx.font = sansFont(30, 500);
    ctx.fillStyle = P.textMuted;
    ctx.fillText(o.sub, r.x + 132, r.y + 106);
    ctx.restore();
  }

  private label(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    align: 'left' | 'center' | 'right' = 'left',
    ornament = false
  ): void {
    ctx.font = sansFont(10.5, 700);
    ctx.fillStyle = LABEL;
    ctx.textAlign = 'left';
    const w = trackedWidth(ctx, text, 1.8) + (ornament ? 10 : 0);
    let sx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    if (ornament) {
      rhombus(ctx, sx + 3, y - 4, 4, P.rose);
      sx += 10;
      ctx.fillStyle = LABEL;
    }
    tracked(ctx, text, sx, y, 1.8);
  }

  private divider(ctx: CanvasRenderingContext2D, x: number): void {
    ctx.fillStyle = 'rgba(244, 234, 216, 0.10)';
    ctx.fillRect(Math.round(x), 12, 1, 36);
  }

  /**
   * The desk's top rail: score, moves against par, the clock, the streak.
   * Figures are 22 and up; the table and the pairs are on the felt itself.
   */
  private renderTop(ctx: CanvasRenderingContext2D, s: HudState): void {
    const labelY = 20;
    const figureY = 47;
    // Left: the score.
    this.label(ctx, 'SCORE', 22, labelY, 'left', true);
    ctx.textAlign = 'left';
    if (s.score > 0) {
      ctx.fillStyle = P.text;
      ctx.font = displayFont(26);
      ctx.fillText(s.score.toLocaleString('en-US'), 22, figureY);
    } else {
      this.nothingYet(ctx, 22, figureY - 2, 20);
    }

    // Centre: moves against par, then the clock.
    const c1 = this.width / 2 - 96;
    const c2 = this.width / 2 + 104;
    this.divider(ctx, this.width / 2 - 200);
    this.divider(ctx, this.width / 2 + 6);
    this.divider(ctx, this.width / 2 + 204);

    this.label(ctx, 'MOVES', c1, labelY, 'center');
    const over = s.moves > s.par;
    this.figureWithTail(
      ctx,
      String(s.moves),
      ` / par ${s.par}`,
      c1,
      figureY,
      P.text,
      over ? P.textFaint : P.textMuted
    );

    this.label(
      ctx,
      s.mode === 'timed' ? 'CLOCK' : 'TIME',
      c2,
      labelY,
      'center'
    );
    const low = s.mode === 'timed' && s.seconds < 10;
    const color = low ? P.bad : P.text;
    const txt = clockText(s.seconds);
    ctx.font = monoFont(23, 700);
    const tw = ctx.measureText(txt).width;
    const sand =
      s.mode === 'timed'
        ? s.seconds / Math.max(1, s.clock)
        : 1 - ((s.seconds / 30) % 1);
    hourglass(ctx, c2 - tw / 2 - 11, 38, 21, sand, low ? P.bad : P.textMuted);
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.font = monoFont(23, 700);
    ctx.fillText(txt, c2 - tw / 2 + 6, figureY);

    // Right: the streak, lit once there is one worth naming.
    const rx = this.width - 22;
    this.label(ctx, 'STREAK', rx, labelY, 'right');
    if (s.streak >= 2) {
      ctx.font = displayFont(26);
      const txt2 = `${s.streak}`;
      const w2 = ctx.measureText(txt2).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = P.text;
      ctx.fillText(txt2, rx, figureY);
      ctx.font = sansFont(14, 700);
      ctx.fillStyle = P.rose;
      const x2 = rx - w2 - 6;
      ctx.fillText('\u00d7', x2, figureY - 1);
      const still = !s.flashes || getPlayerSettings().reducedMotion;
      const flicker = still
        ? 0
        : Math.sin(s.time * 13) * 0.6 + Math.sin(s.time * 29) * 0.4;
      flameMark(
        ctx,
        x2 - 24,
        36,
        24 + Math.min(6, s.streak - 2) * 1.4,
        flicker
      );
    } else {
      ctx.textAlign = 'right';
      this.nothingYet(ctx, rx, figureY - 2, 20);
    }
  }

  /**
   * The rail's "nothing on the board yet": a faint mono dash, the same mark
   * BEST and STREAK use. Orbitron's lone zero reads as a slashed O, so a
   * headline figure is never drawn as a bare 0.
   */
  private nothingYet(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number
  ): number {
    ctx.fillStyle = P.textFaint;
    ctx.font = monoFont(size, 600);
    ctx.fillText('—', x, y);
    return ctx.measureText('—').width;
  }

  /** A big Orbitron figure with a small mono tail, centred as one unit. */
  private figureWithTail(
    ctx: CanvasRenderingContext2D,
    figure: string,
    tail: string,
    cx: number,
    y: number,
    color: string,
    tailColor: string = P.textMuted
  ): void {
    const empty = figure === '0';
    ctx.font = empty ? monoFont(20, 600) : displayFont(26);
    const fw = ctx.measureText(empty ? '—' : figure).width;
    ctx.font = monoFont(14, 600);
    const tw = ctx.measureText(tail).width;
    const x = cx - (fw + tw + 3) / 2;
    ctx.textAlign = 'left';
    if (empty) {
      this.nothingYet(ctx, x, y - 2, 20);
    } else {
      ctx.fillStyle = color;
      ctx.font = displayFont(26);
      ctx.fillText(figure, x, y);
    }
    ctx.fillStyle = tailColor;
    ctx.font = monoFont(14, 600);
    ctx.fillText(tail, x + fw + 3, y - 1);
  }

  private renderBottom(ctx: CanvasRenderingContext2D, s: HudState): void {
    const top = this.height - BOTTOM_BAND;
    const { peek, hint } = this.plates();

    // The dealer's line.
    ctx.textAlign = 'left';
    ctx.font = sansFont(15, 600);
    rhombus(ctx, 26, top + 29, 4.5, P.rose);
    ctx.fillStyle = P.text;
    ctx.fillText(this.fit(ctx, s.hintLine, peek.x - 60), 40, top + 34);

    this.plate(ctx, peek, {
      title: 'PEEK',
      sub: s.peekUsed
        ? 'used this table'
        : `${price(PEEK_COST, s.score)} · once a table`,
      key: 'P',
      ready: !s.peekUsed && s.powersOpen,
      hover: s.hover === 'peek',
      rail: null,
      touch: s.touch,
      icon: (x, y, c) => eye(ctx, x, y, 22, c),
    });
    const cooling = s.hintCooldown > 0;
    this.plate(ctx, hint, {
      title: 'HINT',
      sub: cooling
        ? `ready in ${Math.ceil(s.hintCooldown)}s`
        : `${price(HINT_COST, s.score)} · shows a pair`,
      key: 'H',
      ready: !cooling && s.powersOpen,
      hover: s.hover === 'hint',
      rail: cooling ? 1 - s.hintCooldown / s.hintMax : null,
      touch: s.touch,
      icon: (x, y, c) => lamp(ctx, x, y + 1, 22, c, !cooling),
    });
  }

  private plate(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    o: {
      title: string;
      sub: string;
      key: string;
      ready: boolean;
      hover: boolean;
      rail: number | null;
      touch: boolean;
      icon: (x: number, y: number, color: string) => void;
    }
  ): void {
    ctx.save();
    ctx.globalAlpha = o.ready ? 1 : 0.55;
    // A raised key: a dark foot under a lit face.
    roundRectPath(ctx, r.x, r.y + 2, r.w, r.h, 9);
    ctx.fillStyle = 'rgba(6, 2, 5, 0.7)';
    ctx.fill();
    const lift = o.hover && o.ready ? 1 : 0;
    const y = r.y - lift;
    const g = ctx.createLinearGradient(0, y, 0, y + r.h);
    g.addColorStop(0, o.ready ? '#4a2742' : '#2a1624');
    g.addColorStop(1, o.ready ? '#331a2e' : '#1f101b');
    roundRectPath(ctx, r.x + 0.5, y + 0.5, r.w - 1, r.h - 1, 9);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = o.ready
      ? withAlpha(P.rose, o.hover ? 1 : 0.6)
      : 'rgba(244, 234, 216, 0.18)';
    ctx.lineWidth = o.hover && o.ready ? 1.5 : 1;
    ctx.stroke();

    const ink = o.ready ? P.text : P.textMuted;
    o.icon(r.x + 23, y + r.h / 2, o.ready ? P.rose : P.textMuted);
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = sansFont(14, 800);
    ctx.fillText(o.title, r.x + 44, y + 18);
    ctx.fillStyle = P.textMuted;
    ctx.font = sansFont(11, 600);
    ctx.fillText(o.sub, r.x + 44, y + 33);

    if (!o.touch) {
      const kx = r.x + r.w - 27;
      const ky = y + 7;
      keycap(ctx, kx, ky, 19, 19, withAlpha(P.ivory, 0.5));
      ctx.textAlign = 'center';
      ctx.fillStyle = P.text;
      ctx.font = monoFont(11, 700);
      ctx.fillText(o.key, kx + 9.5, ky + 13.5);
    }
    if (o.rail !== null) {
      ctx.fillStyle = 'rgba(244, 234, 216, 0.10)';
      ctx.fillRect(r.x + 10, y + r.h - 5, r.w - 20, 2);
      ctx.fillStyle = P.rose;
      ctx.fillRect(r.x + 10, y + r.h - 5, (r.w - 20) * o.rail, 2);
    }
    ctx.restore();
  }

  /** Pairs won on this table, in the corner of the tray's well. */
  renderTrayCount(
    ctx: CanvasRenderingContext2D,
    well: Rect,
    found: number,
    total: number
  ): void {
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'right';
    ctx.font = monoFont(12, 700);
    ctx.fillStyle = found > 0 ? P.text : P.textMuted;
    ctx.fillText(`${found}/${total}`, well.x + well.w - 12, well.y + 22);
    ctx.restore();
  }

  private fit(
    ctx: CanvasRenderingContext2D,
    text: string,
    max: number
  ): string {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}...`).width > max)
      t = t.slice(0, -1);
    return `${t}...`;
  }

  // ============================================================= placards ==

  private placardMiddle(): number {
    return this.top() + (this.height - this.top() - this.band()) / 2;
  }

  private placardHeight(p: Placard): number {
    const z = p.big
      ? { base: 186, step: 58, bonus: 58, tag: 74 }
      : this.tall
        ? { base: 136, step: 42, bonus: 46, tag: 52 }
        : this.compact
          ? { base: 100, step: 30, bonus: 34, tag: 40 }
          : { base: 88, step: 24, bonus: 27, tag: 34 };
    return (
      z.base +
      p.lines.length * z.step +
      (p.bonus ? z.bonus : 0) +
      (p.tag ? z.tag : 0)
    );
  }

  /** The top edge of a placard laid in the middle of the table. */
  placardTop(p: Placard): number {
    return Math.round(this.placardMiddle() - this.placardHeight(p) / 2);
  }

  /** An ivory placard laid on the baize, printed in ink. */
  renderPlacard(ctx: CanvasRenderingContext2D, p: Placard, cy?: number): void {
    if (p.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.alpha);
    ctx.textBaseline = 'alphabetic';

    // Type and spacing, at desk size or phone size.
    const z = p.big
      ? {
          title: 64,
          line: 42,
          eyebrow: 42,
          step: 58,
          first: 208,
          bonus: 58,
          min: 660,
        }
      : this.tall
        ? {
            title: 46,
            line: 30,
            eyebrow: 28,
            step: 42,
            first: 142,
            bonus: 46,
            min: 560,
          }
        : this.compact
          ? {
              title: 34,
              line: 22,
              eyebrow: 20,
              step: 30,
              first: 108,
              bonus: 34,
              min: 440,
            }
          : {
              title: 26,
              line: 15,
              eyebrow: 11,
              step: 24,
              first: 96,
              bonus: 27,
              min: 340,
            };
    ctx.font = displayFont(z.title);
    let w = ctx.measureText(p.title).width;
    // Upright, a long table name is set smaller rather than run off the card.
    const room = this.width - 64;
    const title =
      this.tall && w > room
        ? Math.max(p.big ? 46 : 30, Math.floor((z.title * room) / w))
        : z.title;
    w = Math.min(w, room);
    ctx.font = sansFont(z.line, 600);
    for (const l of p.lines) w = Math.max(w, ctx.measureText(l).width);
    if (p.bonus) {
      ctx.font = monoFont(z.line, 700);
      w = Math.max(w, ctx.measureText(p.bonus).width);
    }
    w = Math.min(this.width - 16, Math.max(z.min, w + 64));
    const h = this.placardHeight(p);
    const x = Math.round(this.width / 2 - w / 2);
    const midY = cy ?? this.placardMiddle();
    const y = Math.round(midY - h / 2);

    this.paper(ctx, x, y, w, h);

    const rule = p.problem ? P.bad : P.roseDeep;
    const ruleY = y + (p.big ? 42 : this.tall || this.compact ? 22 : 27);
    ctx.fillStyle = rule;
    ctx.fillRect(x + 22, ruleY, w - 44, 1);
    ctx.font = sansFont(z.eyebrow, 800);
    const ew = trackedWidth(ctx, p.eyebrow, 2);
    const eh = z.eyebrow + 3;
    ctx.fillStyle = P.ivory;
    ctx.fillRect(this.width / 2 - ew / 2 - 10, ruleY - eh / 2, ew + 20, eh);
    ctx.fillStyle = p.problem ? cardInk(P.bad, '#8f0f2b') : roseInk();
    ctx.textAlign = 'left';
    tracked(
      ctx,
      p.eyebrow,
      this.width / 2 - ew / 2,
      ruleY + z.eyebrow * 0.4,
      2
    );

    ctx.textAlign = 'center';
    ctx.fillStyle = P.ink;
    ctx.font = displayFont(title);
    ctx.fillText(
      p.title,
      this.width / 2,
      y + (p.big ? 136 : this.tall ? 94 : this.compact ? 70 : 68)
    );

    let ly = y + z.first;
    ctx.font = sansFont(z.line, 600);
    ctx.fillStyle = softInk();
    for (const l of p.lines) {
      ctx.fillText(l, this.width / 2, ly);
      ly += z.step;
    }
    if (p.bonus) {
      ctx.font = monoFont(z.line, 700);
      ctx.fillStyle = goodInk();
      ctx.fillText(p.bonus, this.width / 2, ly + (this.compact ? 4 : 3));
    }
    if (p.tag) {
      const size = p.big ? 42 : this.tall ? 28 : this.compact ? 20 : 11;
      const th = size + 7;
      ctx.font = sansFont(size, 800);
      const tw = trackedWidth(ctx, p.tag, 1.6) + 16;
      const tx = this.width / 2 - tw / 2;
      const ty = y + h - th - 18;
      roundRectPath(ctx, tx, ty, tw, th, th / 2);
      ctx.fillStyle = P.roseDeep;
      ctx.fill();
      ctx.fillStyle = P.ivory;
      ctx.textAlign = 'left';
      tracked(ctx, p.tag, tx + 8, ty + th / 2 + size * 0.36, 1.6);
    }
    ctx.restore();
  }

  /** Ivory stock with a soft contact shadow and a hairline border. */
  private paper(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    roundRectPath(ctx, x + 2, y + 5, w, h, 12);
    ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, P.ivory);
    g.addColorStop(1, P.ivoryShade);
    ctx.fillStyle = g;
    roundRectPath(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = P.ivoryEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    roundRectPath(ctx, x + 6, y + 6, w - 12, h - 12, 8);
    ctx.strokeStyle = 'rgba(110, 88, 102, 0.25)';
    ctx.stroke();
  }

  // ============================================================ mode card ==

  /** Mode tickets, as touch targets. */
  modeTickets(): { classic: Rect; timed: Rect } {
    if (this.tall) {
      const x = this.width / 2 - 350;
      const size = { x, w: 700, h: TALL_CARD.ticket };
      const y = this.tallCardY() + 150;
      return {
        classic: { ...size, y },
        timed: { ...size, y: y + TALL_CARD.ticket + TALL_CARD.gap },
      };
    }
    if (this.compact) {
      const size = { y: this.compactCardY() + 126, w: 330, h: 180 };
      return {
        classic: { x: this.width / 2 - 340, ...size },
        timed: { x: this.width / 2 + 10, ...size },
      };
    }
    const w = 190;
    const h = 100;
    const y = this.deskCardMiddle() - 54;
    return {
      classic: this.deskScaled({ x: this.width / 2 - w - 8, y, w, h }),
      timed: this.deskScaled({ x: this.width / 2 + 8, y, w, h }),
    };
  }

  /** The desk mode card is drawn larger than it is laid out, about its middle. */
  private deskCardMiddle(): number {
    return this.top() + (this.height - this.top() - BOTTOM_BAND) / 2;
  }

  private deskScaled(r: Rect): Rect {
    const cx = this.width / 2;
    const cy = this.deskCardMiddle();
    return {
      x: cx + (r.x - cx) * DESK_CARD_SCALE,
      y: cy + (r.y - cy) * DESK_CARD_SCALE,
      w: r.w * DESK_CARD_SCALE,
      h: r.h * DESK_CARD_SCALE,
    };
  }

  /** The mode card's outline, for the cards fanned out from under it. */
  modeCardBox(): Rect {
    if (this.tall) {
      return {
        x: this.width / 2 - TALL_CARD.w / 2,
        y: this.tallCardY(),
        w: TALL_CARD.w,
        h: TALL_CARD.h,
      };
    }
    if (this.compact) {
      return {
        x: this.width / 2 - CARD_W / 2,
        y: this.compactCardY(),
        w: CARD_W,
        h: CARD_H,
      };
    }
    return this.deskScaled({
      x: this.width / 2 - DESK_CARD.w / 2,
      y: this.deskCardMiddle() - DESK_CARD.h / 2,
      w: DESK_CARD.w,
      h: DESK_CARD.h,
    });
  }

  renderModeCard(
    ctx: CanvasRenderingContext2D,
    selected: Mode,
    hover: Mode | null,
    touch: boolean,
    bests: { classic: string; timed: string }
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 3, 7, 0.28)';
    ctx.fillRect(
      0,
      this.top(),
      this.width,
      this.height - this.top() - this.band()
    );
    if (this.tall) {
      this.tallModeCard(ctx, selected, touch, bests);
      ctx.restore();
      return;
    }
    if (this.compact) {
      this.compactModeCard(ctx, selected, touch, bests);
      ctx.restore();
      return;
    }

    const { w, h } = DESK_CARD;
    const x = this.width / 2 - w / 2;
    const y = this.deskCardMiddle() - h / 2;
    const cx = this.width / 2;
    // Laid out at reading-glass size, then drawn a quarter larger.
    ctx.translate(cx, this.deskCardMiddle());
    ctx.scale(DESK_CARD_SCALE, DESK_CARD_SCALE);
    ctx.translate(-cx, -this.deskCardMiddle());
    this.paper(ctx, x, y, w, h);

    ctx.fillStyle = P.roseDeep;
    ctx.fillRect(cx - 90, y + 30, 70, 1);
    ctx.fillRect(cx + 20, y + 30, 70, 1);
    rhombus(ctx, cx, y + 30, 6, P.roseDeep);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = P.ink;
    ctx.font = displayFont(26);
    ctx.fillText('MEMORY MATCH', cx, y + 70);
    ctx.fillStyle = softInk();
    ctx.font = sansFont(12, 500);
    ctx.fillText(
      'Five tables, each one bigger. Every pair starts face down.',
      cx,
      y + 92
    );

    const ty = this.deskCardMiddle() - 54;
    const t = {
      classic: { x: cx - 198, y: ty, w: 190, h: 100 },
      timed: { x: cx + 8, y: ty, w: 190, h: 100 },
    };
    this.ticket(
      ctx,
      t.classic,
      'CLASSIC',
      ['No clock.', 'Play for the fewest moves.'],
      bests.classic,
      selected === 'classic',
      hover === 'classic',
      'classic'
    );
    this.ticket(
      ctx,
      t.timed,
      'TIMED',
      ['A clock on every table.', 'Run out and the night ends.'],
      bests.timed,
      selected === 'timed',
      hover === 'timed',
      'timed'
    );

    // How to deal.
    const ly = y + h - 58;
    ctx.font = sansFont(11, 600);
    ctx.fillStyle = softInk();
    if (touch) {
      ctx.textAlign = 'center';
      ctx.fillText('Tap a mode to deal.', cx, ly);
    } else {
      const parts = 'Click a mode, or';
      const after = 'then SPACE to deal.';
      const pw = ctx.measureText(parts).width;
      const aw = ctx.measureText(after).width;
      const total = pw + 8 + 40 + 8 + aw;
      let sx = cx - total / 2;
      ctx.textAlign = 'left';
      ctx.fillText(parts, sx, ly);
      sx += pw + 8;
      for (const d of [-1, 1] as const) {
        keycap(ctx, sx, ly - 12, 17, 16, withAlpha(P.ink, 0.45));
        arrowGlyph(ctx, sx + 8.5, ly - 4.5, d, softInk());
        sx += 21;
      }
      sx += 6;
      ctx.fillStyle = softInk();
      ctx.fillText(after, sx, ly);
    }
    ctx.font = sansFont(11, 500);
    ctx.fillStyle = cardInk(withAlpha(P.ink, 0.55), P.ink);
    ctx.textAlign = 'center';
    ctx.fillText(
      touch
        ? 'In play: tap a card to turn it. PEEK and HINT sit on the rail.'
        : 'In play: click a card, or arrows + SPACE.  P peek  ·  H hint',
      cx,
      ly + 22
    );
    ctx.restore();
  }

  private compactCardY(): number {
    return this.top() + (this.height - this.top() - this.band() - CARD_H) / 2;
  }

  private tallCardY(): number {
    return Math.round(
      this.top() + (this.height - this.top() - this.band() - TALL_CARD.h) / 2
    );
  }

  /** The two modes one above the other, each a button the width of a phone. */
  private tallModeCard(
    ctx: CanvasRenderingContext2D,
    selected: Mode,
    touch: boolean,
    bests: { classic: string; timed: string }
  ): void {
    const cx = this.width / 2;
    const y = this.tallCardY();
    this.paper(ctx, cx - TALL_CARD.w / 2, y, TALL_CARD.w, TALL_CARD.h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = P.ink;
    ctx.font = displayFont(50);
    ctx.fillText('MEMORY MATCH', cx, y + 76);
    ctx.fillStyle = softInk();
    ctx.font = sansFont(30, 500);
    ctx.fillText('Five tables, each one bigger.', cx, y + 124);

    const t = this.modeTickets();
    for (const mode of ['classic', 'timed'] as const) {
      this.phoneTicket(ctx, t[mode], mode, selected === mode, bests[mode], {
        name: 46,
        line: 30,
        best: 28,
        rows: [62, 106, 140, 174],
      });
    }

    const foot = t.timed.y + t.timed.h;
    ctx.fillStyle = P.ink;
    ctx.font = sansFont(34, 700);
    ctx.fillText(
      touch ? 'Tap a mode to deal.' : 'Click a mode to deal.',
      cx,
      foot + 66
    );
    ctx.fillStyle = softInk();
    ctx.font = sansFont(30, 500);
    ctx.fillText(
      touch ? 'Tap cards to find the pairs.' : 'Find every pair of cards.',
      cx,
      foot + 112
    );
  }

  /** One mode, as a large ticket on a phone. */
  private phoneTicket(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    mode: Mode,
    on: boolean,
    best: string,
    z: { name: number; line: number; best: number; rows: number[] }
  ): void {
    ctx.save();
    roundRectPath(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fillStyle = on ? P.felt : 'rgba(42, 20, 38, 0.05)';
    ctx.fill();
    ctx.strokeStyle = on ? P.rose : withAlpha(P.ink, 0.35);
    ctx.lineWidth = on ? 3 : 2;
    ctx.stroke();
    const mx = r.x + r.w / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = on ? P.text : P.ink;
    ctx.font = displayFont(z.name);
    ctx.fillText(mode === 'classic' ? 'CLASSIC' : 'TIMED', mx, r.y + z.rows[0]);
    ctx.fillStyle = on ? P.textMuted : softInk();
    ctx.font = sansFont(z.line, 600);
    ctx.fillText(
      mode === 'classic' ? 'No clock.' : 'A clock on every table.',
      mx,
      r.y + z.rows[1]
    );
    ctx.fillText(
      mode === 'classic' ? 'Fewest moves wins.' : 'Run out and it ends.',
      mx,
      r.y + z.rows[2]
    );
    ctx.fillStyle = on ? P.rose : roseInk();
    ctx.font = monoFont(z.best, 700);
    ctx.fillText(best, mx, r.y + z.rows[3]);
    ctx.restore();
  }

  private compactModeCard(
    ctx: CanvasRenderingContext2D,
    selected: Mode,
    touch: boolean,
    bests: { classic: string; timed: string }
  ): void {
    const cx = this.width / 2;
    const y = this.compactCardY();
    this.paper(ctx, cx - CARD_W / 2, y, CARD_W, CARD_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = P.ink;
    ctx.font = displayFont(40);
    ctx.fillText('MEMORY MATCH', cx, y + 62);
    ctx.fillStyle = softInk();
    ctx.font = sansFont(22, 500);
    ctx.fillText('Five tables, each one bigger.', cx, y + 98);

    const t = this.modeTickets();
    for (const mode of ['classic', 'timed'] as const) {
      this.phoneTicket(ctx, t[mode], mode, selected === mode, bests[mode], {
        name: 32,
        line: 22,
        best: 20,
        rows: [52, 94, 122, 162],
      });
    }

    ctx.fillStyle = P.ink;
    ctx.font = sansFont(26, 700);
    ctx.fillText(
      touch ? 'Tap a mode to deal.' : 'Click a mode to deal.',
      cx,
      y + 356
    );
    ctx.fillStyle = softInk();
    ctx.font = sansFont(22, 500);
    ctx.fillText(
      touch ? 'Tap cards to find the pairs.' : 'Find every pair of cards.',
      cx,
      y + 394
    );
  }

  private ticket(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    title: string,
    lines: string[],
    best: string,
    selected: boolean,
    hover: boolean,
    mode: Mode
  ): void {
    ctx.save();
    roundRectPath(ctx, r.x, r.y, r.w, r.h, 10);
    if (selected) {
      ctx.fillStyle = P.felt;
      ctx.fill();
      ctx.strokeStyle = P.rose;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = hover
        ? 'rgba(42, 20, 38, 0.08)'
        : 'rgba(42, 20, 38, 0.03)';
      ctx.fill();
      ctx.strokeStyle = withAlpha(P.ink, hover ? 0.5 : 0.25);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const ink = selected ? P.text : P.ink;
    const soft = selected ? P.textMuted : softInk();
    if (mode === 'classic')
      cardPairMark(ctx, r.x + 22, r.y + 24, 20, selected ? P.rose : P.roseDeep);
    else
      hourglass(
        ctx,
        r.x + 22,
        r.y + 24,
        18,
        0.6,
        selected ? P.rose : P.roseDeep
      );
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = displayFont(15);
    ctx.fillText(title, r.x + 40, r.y + 30);
    ctx.font = sansFont(11, 500);
    ctx.fillStyle = soft;
    ctx.fillText(lines[0], r.x + 16, r.y + 56);
    ctx.fillText(lines[1], r.x + 16, r.y + 72);
    ctx.font = monoFont(10, 600);
    ctx.fillStyle = selected ? P.rose : roseInk();
    ctx.fillText(best, r.x + 16, r.y + 90);
    ctx.restore();
  }

  // ======================================================= table results ==

  static clearPlacard(r: TableResult, name: string, alpha: number): Placard {
    const bonusParts = [
      r.parBonus > 0 ? `PAR +${r.parBonus}` : 'PAR  -',
      `TIME +${r.timeBonus}`,
    ];
    return {
      eyebrow: `TABLE ${r.table} CLEARED`,
      title: name.toUpperCase(),
      lines: [`${r.moves} moves  ·  par ${r.par}  ·  ${clockText(r.seconds)}`],
      bonus: bonusParts.join('    '),
      tag: r.newBest ? 'NEW BEST' : undefined,
      alpha,
    };
  }
}
