// ===== src/games/minesweeper/systems/HudRenderer.ts =====
//
// Fieldmark's chrome. It is an instrument, so the chrome is hardware:
// numerals sit in recessed readout windows, difficulty is a row of physical
// keys that latch down, flag mode is a toggle switch, and results arrive as
// a survey tag with an eyelet and a loop of flagging tape. Type is the
// platform's (Orbitron for titles, Inter for prose, JetBrains Mono for
// values); red means a problem; amber never appears.

import {
  UI,
  displayFont,
  monoFont,
  roundRectPath,
  sansFont,
  tracked,
} from '@/games/shared/hud/canvasUi';
import type { Difficulty } from './Board';
import { DIFFICULTIES, DIFFICULTY_ORDER } from './Board';
import type { FieldLayout, Rect } from './Layout';
import { FIELD, NUMBER_COLORS } from './palette';
import { Mood, drawFace, drawPlate, pennantIcon } from '../entities/TileArt';

export interface TagSegment {
  text: string;
  color?: string;
}

export interface BannerView {
  kind: 'clear' | 'boom';
  title: string;
  sub: TagSegment[];
  /** 0..1 fade and drop-in. */
  t: number;
}

/** Break at the last space that keeps the first line inside `width`. */
function wrapTwo(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number
): string[] {
  if (ctx.measureText(text).width <= width) return [text];
  const words = text.split(' ');
  let cut = words.length - 1;
  while (
    cut > 1 &&
    ctx.measureText(words.slice(0, cut).join(' ')).width > width
  ) {
    cut--;
  }
  return [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
}

export interface HudView {
  layout: FieldLayout;
  /** A finger, not a mouse: no key legends, taps and holds in the card. */
  touch: boolean;
  now: number;
  difficulty: Difficulty;
  minesLeft: number;
  /** The all-flags-placed pulse on the mines readout, 0..1 strength. */
  minesPulse: number;
  time: number;
  mood: Mood;
  facePressed: boolean;
  keysLocked: boolean;
  keyPressed: Difficulty | null;
  /** 0..1 wobble on locked keys that were pressed anyway. */
  keyNudge: number;
  flagMode: boolean;
  switchPressed: boolean;
  best: number | null;
  hint: string;
  /** A proof is on the field: the HINT key stays down. */
  hintOn: boolean;
  hintPressed: boolean;
  /** The HINT key's answer, for screens too small for the hint line. */
  proof: string | null;
  /** 0..1 fade of the READY card. */
  readyCard: number;
  banner: BannerView | null;
}

const KEY_LABEL: Record<Difficulty, string> = {
  easy: 'EASY',
  medium: 'MEDIUM',
  hard: 'HARD',
};
const KEY_LEGEND: Record<Difficulty, string> = {
  easy: '1',
  medium: '2',
  hard: '3',
};

export class HudRenderer {
  /** The readout strip. Drawn inside the instrument's shake. */
  renderHeader(ctx: CanvasRenderingContext2D, v: HudView): void {
    const L = v.layout;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    this.readout(
      ctx,
      L.minesReadout,
      'MINES',
      v.minesLeft,
      v.minesLeft < 0 ? UI.bad : UI.ink,
      v.minesPulse,
      L.compact
    );
    this.readout(
      ctx,
      L.timeReadout,
      'TIME',
      Math.min(999, Math.floor(v.time)),
      UI.ink,
      0,
      L.compact
    );
    drawFace(ctx, L.face.x, L.face.y, L.face.r, v.mood, v.facePressed);
    ctx.restore();
  }

  private readout(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    label: string,
    value: number,
    color: string,
    pulse: number,
    compact: boolean
  ): void {
    const mid = r.y + r.h / 2;
    ctx.font = sansFont(compact ? 20 : 9, 700);
    ctx.fillStyle = compact ? UI.inkMuted : UI.inkFaint;
    ctx.textAlign = 'left';
    tracked(ctx, label, r.x + 10, mid + (compact ? 7 : 3.5), 1.6);

    // Three places, like the dial it replaces; unused leading zeros are
    // printed faint so the value reads at a glance. Over-flagging shows a
    // minus sign, in red, because it is a problem.
    const negative = value < 0;
    const abs = String(Math.abs(value));
    const shown = negative ? `-${abs.padStart(2, '0')}` : abs.padStart(3, '0');
    const leadCount = negative ? 0 : Math.max(0, 3 - abs.length);

    ctx.font = monoFont(compact ? 30 : 20, 700);
    ctx.textAlign = 'left';
    const cw = ctx.measureText('0').width || 12;
    let x = r.x + r.w - 10 - cw * shown.length;
    for (let i = 0; i < shown.length; i++) {
      const faint = i < leadCount;
      ctx.fillStyle = faint ? 'rgba(237, 239, 245, 0.16)' : color;
      if (pulse > 0 && !faint) {
        ctx.fillStyle = FIELD.lit;
        ctx.globalAlpha = 0.55 + 0.45 * pulse;
      }
      ctx.fillText(shown[i], x, mid + (compact ? 10.5 : 7));
      ctx.globalAlpha = 1;
      x += cw;
    }
  }

  /** The desk strip: keys, switch, best time, hint. Never shakes. */
  renderFooter(ctx: CanvasRenderingContext2D, v: HudView): void {
    const L = v.layout;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    const wobble =
      v.keyNudge > 0 ? Math.sin(v.keyNudge * 28) * 3 * v.keyNudge : 0;
    for (const id of DIFFICULTY_ORDER) {
      const spec = DIFFICULTIES[id];
      const r = L.keys[id];
      this.keycap(
        ctx,
        { ...r, x: r.x + wobble },
        {
          legend: KEY_LEGEND[id],
          label: KEY_LABEL[id],
          sub: `${spec.cols}×${spec.rows}`,
          latched: id === v.difficulty,
          pressed: id === v.keyPressed && !v.keysLocked,
          locked: v.keysLocked && id !== v.difficulty,
          compact: L.compact,
          touch: v.touch,
        }
      );
    }
    this.flagSwitch(ctx, L, v);
    this.hintKey(ctx, L, v);
    this.best(ctx, L.best, v.best, L.compact);
    // A hint line cannot be read at phone size; the card and switch say it.
    if (L.compact) {
      ctx.restore();
      return;
    }

    ctx.font = sansFont(11, 500);
    ctx.fillStyle = UI.inkMuted;
    ctx.textAlign = 'center';
    ctx.fillText(v.hint, L.footer.x + L.footer.w / 2, L.hintY);
    ctx.restore();
  }

  private keycap(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    o: {
      legend: string;
      label: string;
      sub: string;
      latched: boolean;
      pressed: boolean;
      locked: boolean;
      compact: boolean;
      touch: boolean;
    }
  ): void {
    const down = o.latched || o.pressed ? 2 : 0;
    const faceH = r.h - 3;
    ctx.save();
    ctx.globalAlpha = o.locked ? 0.38 : 1;
    ctx.fillStyle = '#0a0e10';
    roundRectPath(ctx, r.x, r.y + 3, r.w, faceH, 6);
    ctx.fill();

    const top = r.y + down;
    const g = ctx.createLinearGradient(0, top, 0, top + faceH);
    g.addColorStop(0, o.latched ? '#22343a' : '#313b43');
    g.addColorStop(1, o.latched ? '#1b2a2f' : '#262f36');
    ctx.fillStyle = g;
    roundRectPath(ctx, r.x, top, r.w, faceH, 6);
    ctx.fill();
    ctx.strokeStyle = o.latched
      ? 'rgba(114, 220, 203, 0.45)'
      : FIELD.housingEdge;
    ctx.lineWidth = 1;
    roundRectPath(ctx, r.x + 0.5, top + 0.5, r.w - 1, faceH - 1, 6);
    ctx.stroke();

    const mid = top + faceH / 2;
    if (o.compact) {
      // Name over size; no shortcut legend on a screen this small.
      ctx.textAlign = 'center';
      ctx.font = sansFont(20, 700);
      ctx.fillStyle = o.latched ? UI.ink : UI.inkMuted;
      ctx.fillText(o.label, r.x + r.w / 2, mid - 3);
      ctx.font = monoFont(19, 600);
      ctx.fillStyle = o.latched ? FIELD.lit : UI.inkMuted;
      ctx.fillText(o.sub, r.x + r.w / 2, mid + 20);
      ctx.restore();
      return;
    }
    if (!o.touch) this.miniCap(ctx, r.x + 7, mid - 7, o.legend, o.latched);
    ctx.textAlign = 'left';
    ctx.font = sansFont(10.5, 700);
    ctx.fillStyle = o.latched ? UI.ink : UI.inkMuted;
    tracked(ctx, o.label, r.x + 27, mid + 4, 1.1);
    ctx.textAlign = 'right';
    ctx.font = monoFont(10, 600);
    ctx.fillStyle = o.latched ? FIELD.lit : UI.inkFaint;
    ctx.fillText(o.sub, r.x + r.w - 8, mid + 4);
    ctx.restore();
  }

  /** A tiny keycap carrying the keyboard shortcut. */
  private miniCap(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    legend: string,
    lit: boolean
  ): void {
    ctx.fillStyle = lit ? FIELD.litDeep : '#11171b';
    roundRectPath(ctx, x, y, 14, 14, 3);
    ctx.fill();
    ctx.strokeStyle = lit ? FIELD.lit : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, x + 0.5, y + 0.5, 13, 13, 3);
    ctx.stroke();
    ctx.font = monoFont(9, 700);
    ctx.textAlign = 'center';
    ctx.fillStyle = lit ? UI.ink : UI.inkMuted;
    ctx.fillText(legend, x + 7, y + 10.5);
  }

  private flagSwitch(
    ctx: CanvasRenderingContext2D,
    L: FieldLayout,
    v: HudView
  ): void {
    const r = L.flagSwitch;
    const on = v.flagMode;
    const faceH = r.h - 3;
    const top = r.y + (v.switchPressed ? 2 : 0);
    ctx.save();
    ctx.fillStyle = '#0a0e10';
    roundRectPath(ctx, r.x, r.y + 3, r.w, faceH, 6);
    ctx.fill();
    ctx.fillStyle = '#2b343b';
    roundRectPath(ctx, r.x, top, r.w, faceH, 6);
    ctx.fill();
    ctx.strokeStyle = on ? 'rgba(255, 79, 154, 0.55)' : FIELD.housingEdge;
    ctx.lineWidth = 1;
    roundRectPath(ctx, r.x + 0.5, top + 0.5, r.w - 1, faceH - 1, 6);
    ctx.stroke();

    const mid = top + faceH / 2;
    if (!L.compact && !v.touch) {
      this.miniCap(ctx, r.x + 7, mid - 7, 'F', false);
    }

    // The switch: a track with a bone knob that throws left or right.
    const tx = r.x + (L.compact ? 14 : 27);
    const tw = L.compact ? 52 : 26;
    const th = L.compact ? 28 : 14;
    ctx.fillStyle = on ? FIELD.tape : '#0b1013';
    roundRectPath(ctx, tx, mid - th / 2, tw, th, th / 2);
    ctx.fill();
    ctx.strokeStyle = on ? FIELD.tapeDeep : 'rgba(255, 255, 255, 0.14)';
    roundRectPath(ctx, tx + 0.5, mid - th / 2 + 0.5, tw - 1, th - 1, th / 2);
    ctx.stroke();
    const kx = on ? tx + tw - th / 2 : tx + th / 2;
    ctx.fillStyle = FIELD.bone;
    ctx.beginPath();
    ctx.arc(kx, mid, th / 2 - 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = on ? UI.ink : UI.inkMuted;
    if (L.compact) {
      ctx.font = sansFont(21, 700);
      ctx.fillText('FLAG', tx + tw + 12, mid - 3);
      ctx.fillStyle = on ? FIELD.tape : UI.inkMuted;
      ctx.fillText(on ? 'ON' : 'OFF', tx + tw + 12, mid + 21);
    } else {
      ctx.font = sansFont(10.5, 700);
      tracked(ctx, 'FLAG MODE', tx + tw + 9, mid + 4, 1.1);
    }
    ctx.restore();
  }

  private hintKey(
    ctx: CanvasRenderingContext2D,
    L: FieldLayout,
    v: HudView
  ): void {
    const r = L.hintKey;
    const faceH = r.h - 3;
    const top = r.y + (v.hintOn || v.hintPressed ? 2 : 0);
    ctx.save();
    ctx.fillStyle = '#0a0e10';
    roundRectPath(ctx, r.x, r.y + 3, r.w, faceH, 6);
    ctx.fill();
    ctx.fillStyle = '#2b343b';
    roundRectPath(ctx, r.x, top, r.w, faceH, 6);
    ctx.fill();
    ctx.strokeStyle = v.hintOn ? FIELD.lit : FIELD.housingEdge;
    ctx.lineWidth = 1;
    roundRectPath(ctx, r.x + 0.5, top + 0.5, r.w - 1, faceH - 1, 6);
    ctx.stroke();

    const mid = top + faceH / 2;
    const legend = !L.compact && !v.touch;
    if (legend) this.miniCap(ctx, r.x + 7, mid - 7, 'H', false);
    ctx.textAlign = 'center';
    ctx.fillStyle = v.hintOn ? UI.ink : UI.inkMuted;
    ctx.font = sansFont(L.compact ? 21 : 10.5, 700);
    ctx.fillText(
      'HINT',
      r.x + r.w / 2 + (legend ? 9 : 0),
      mid + (L.compact ? 7 : 4)
    );
    ctx.restore();
  }

  /**
   * On a phone the hint line is not drawn, so the answer takes the readout
   * strip until the next move.
   */
  renderProof(ctx: CanvasRenderingContext2D, v: HudView): void {
    const L = v.layout;
    if (!L.compact || v.proof === null) return;
    const r = L.header;
    ctx.save();
    ctx.fillStyle = FIELD.readout;
    roundRectPath(ctx, r.x + 4, r.y + 2, r.w - 8, r.h - 2, 8);
    ctx.fill();
    ctx.strokeStyle = FIELD.lit;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = sansFont(20, 600);
    ctx.fillStyle = UI.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const lines = wrapTwo(ctx, v.proof, r.w - 28);
    const mid = r.y + 2 + (r.h - 2) / 2;
    const first = lines.length === 1 ? mid + 7 : mid - 4;
    lines.forEach((line, i) => {
      ctx.fillText(line, r.x + r.w / 2, first + i * 23);
    });
    ctx.restore();
  }

  /** The best time for this field, in a recessed window like the header's. */
  private best(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    best: number | null,
    compact: boolean
  ): void {
    const h = r.h - 3;
    const mid = r.y + 1 + h / 2;
    ctx.save();
    ctx.fillStyle = FIELD.readout;
    roundRectPath(ctx, r.x, r.y + 1, r.w, h, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r.x + 6, r.y + 1 + h + 0.5);
    ctx.lineTo(r.x + r.w - 6, r.y + 1 + h + 0.5);
    ctx.stroke();
    ctx.font = sansFont(compact ? 20 : 9, 700);
    ctx.fillStyle = compact ? UI.inkMuted : UI.inkFaint;
    ctx.textAlign = 'left';
    tracked(ctx, 'BEST', r.x + 9, mid + (compact ? 7 : 3.5), 1.6);
    ctx.textAlign = 'right';
    ctx.font = monoFont(compact ? 24 : 14, 700);
    ctx.fillStyle = best === null ? 'rgba(237, 239, 245, 0.2)' : UI.ink;
    ctx.fillText(
      best === null ? '--.-' : `${best.toFixed(1)}s`,
      r.x + r.w - 9,
      mid + (compact ? 9 : 5)
    );
    ctx.restore();
  }

  // ------------------------------------------------------ the ready card ----

  renderReadyCard(ctx: CanvasRenderingContext2D, v: HudView): void {
    if (v.readyCard <= 0) return;
    const L = v.layout;
    const spec = DIFFICULTIES[v.difficulty];
    const c = L.compact;
    const rows: Array<{
      icon: 'tap' | 'flag' | 'number' | 'keys';
      lead: string;
      rest: string;
    }> = v.touch
      ? [
          { icon: 'tap', lead: 'Tap', rest: 'open a tile' },
          { icon: 'flag', lead: 'Hold', rest: 'plant a flag' },
          { icon: 'number', lead: 'Tap a number', rest: 'open around it' },
        ]
      : [
          { icon: 'tap', lead: 'Click', rest: 'open a tile' },
          { icon: 'flag', lead: 'Hold or right-click', rest: 'plant a flag' },
          {
            icon: 'number',
            lead: 'Click a number',
            rest: 'open around it once flagged',
          },
          { icon: 'keys', lead: 'Arrows, Space, F', rest: 'play by keyboard' },
        ];
    const w = c ? 500 : 348;
    const rowStep = c ? 42 : 27;
    const head = c ? 92 : 64;
    const h = head + rows.length * rowStep + (c ? 40 : 24);
    const cx = L.board.x + L.board.w / 2;
    const cy = L.board.y + L.board.h / 2;
    const x = Math.round(cx - w / 2);
    const y = Math.round(Math.max(8, Math.min(L.footer.y - 8 - h, cy - h / 2)));

    ctx.save();
    ctx.globalAlpha = Math.min(1, v.readyCard);
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    roundRectPath(ctx, x, y + 5, w, h, 10);
    ctx.fill();
    ctx.fillStyle = '#1a2126';
    roundRectPath(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = FIELD.housingEdge;
    ctx.lineWidth = 1;
    roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 10);
    ctx.stroke();

    // A strip of flagging tape holding the card to the instrument.
    ctx.save();
    ctx.translate(x + 30, y + 4);
    ctx.rotate(-0.5);
    ctx.fillStyle = FIELD.tape;
    ctx.globalAlpha *= 0.9;
    ctx.fillRect(-26, -7, 52, 14);
    ctx.restore();

    const size = `${spec.mines} MINES · ${spec.cols}×${spec.rows}`;
    ctx.textAlign = 'left';
    ctx.font = displayFont(c ? 28 : 15, 800);
    ctx.fillStyle = UI.ink;
    ctx.fillText('SURVEY THE FIELD', x + 24, y + (c ? 44 : 34));
    ctx.font = monoFont(c ? 20 : 11, 600);
    ctx.fillStyle = UI.inkMuted;
    if (c) {
      ctx.fillText(size, x + 24, y + 72);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(size, x + w - 20, y + 34);
    }

    let ry = y + head + (c ? 24 : 0);
    const textX = x + (c ? 76 : 56);
    const textSize = c ? 24 : 12;
    for (const row of rows) {
      ctx.save();
      ctx.translate(x + (c ? 44 : 34), ry - (c ? 8 : 4));
      if (c) ctx.scale(1.8, 1.8);
      this.cardIcon(ctx, row.icon, 0, 0);
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.font = sansFont(textSize, 700);
      ctx.fillStyle = UI.ink;
      ctx.fillText(row.lead, textX, ry);
      const lw = ctx.measureText(row.lead).width;
      ctx.font = sansFont(textSize, 500);
      ctx.fillStyle = UI.inkMuted;
      ctx.fillText(`  ${row.rest}`, textX + lw, ry);
      ry += rowStep;
    }
    const rule = c ? 46 : 32.5;
    ctx.strokeStyle = FIELD.housingEdge;
    ctx.beginPath();
    ctx.moveTo(x + 20, y + h - rule);
    ctx.lineTo(x + w - 20, y + h - rule);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = sansFont(c ? 22 : 12, 700);
    ctx.fillStyle = FIELD.lit;
    ctx.fillText(
      `First ${v.touch ? 'tap' : 'click'} is safe · never a forced guess`,
      x + w / 2,
      y + h - (c ? 16 : 12)
    );
    ctx.restore();
  }

  private cardIcon(
    ctx: CanvasRenderingContext2D,
    icon: 'tap' | 'flag' | 'number' | 'keys',
    cx: number,
    cy: number
  ): void {
    ctx.save();
    if (icon === 'tap') {
      ctx.fillStyle = UI.ink;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = UI.inkMuted;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (icon === 'flag') {
      pennantIcon(ctx, cx, cy, 16);
    } else if (icon === 'number') {
      drawPlate(ctx, cx - 9, cy - 9, 18);
      ctx.font = monoFont(12, 800);
      ctx.textAlign = 'center';
      ctx.fillStyle = NUMBER_COLORS[2];
      ctx.fillText('2', cx, cy + 4.5);
    } else {
      ctx.strokeStyle = UI.inkMuted;
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, cx - 9, cy - 8, 18, 16, 3);
      ctx.stroke();
      ctx.fillStyle = UI.ink;
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy + 3);
      ctx.lineTo(cx, cy - 3);
      ctx.lineTo(cx + 4, cy + 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ the tag ----

  /**
   * The result, as a survey tag: a chamfered card with a punched eyelet and
   * a loop of flagging tape. Bone for a clear; charred slate edged in red
   * for a loss.
   */
  renderTag(ctx: CanvasRenderingContext2D, v: HudView): void {
    const b = v.banner;
    if (!b || b.t <= 0) return;
    const L = v.layout;
    const clear = b.kind === 'clear';
    const k = Math.min(1, b.t);
    const drop = (1 - k) * -14;

    ctx.save();
    ctx.globalAlpha = k;
    ctx.textBaseline = 'alphabetic';
    const titleSize = L.compact ? 46 : 30;
    const subSize = L.compact ? 24 : 13;
    ctx.font = displayFont(titleSize, 800);
    const tw = ctx.measureText(b.title).width;
    ctx.font = monoFont(subSize, 600);
    let sw = 0;
    for (const seg of b.sub) sw += ctx.measureText(seg.text).width;
    const w = Math.max(L.compact ? 380 : 250, Math.max(tw, sw) + 120);
    const h = L.compact ? 136 : 90;
    const cx = L.board.x + L.board.w / 2;
    const cy = L.board.y + L.board.h / 2 + drop;
    const x = cx - w / 2;
    const y = cy - h / 2;

    const path = (): void => {
      const ch = 20;
      ctx.beginPath();
      ctx.moveTo(x + ch, y);
      ctx.lineTo(x + w - 7, y);
      ctx.arcTo(x + w, y, x + w, y + 7, 7);
      ctx.lineTo(x + w, y + h - 7);
      ctx.arcTo(x + w, y + h, x + w - 7, y + h, 7);
      ctx.lineTo(x + ch, y + h);
      ctx.lineTo(x, y + h - ch);
      ctx.lineTo(x, y + ch);
      ctx.closePath();
    };

    ctx.save();
    ctx.translate(0, 5);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    path();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = clear ? FIELD.bone : '#171b1e';
    path();
    ctx.fill();
    ctx.strokeStyle = clear ? 'rgba(0, 0, 0, 0.25)' : UI.bad;
    ctx.lineWidth = clear ? 1 : 1.5;
    path();
    ctx.stroke();

    // Eyelet, and the tape looped through it.
    const hx = x + 22;
    ctx.fillStyle = FIELD.deskDeep;
    ctx.beginPath();
    ctx.arc(hx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = clear ? FIELD.boneDeep : UI.badDim;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (clear) {
      // Two tails of flagging tape knotted through the eyelet.
      tapeTail(ctx, hx, cy, hx - 40, cy + 20, 7, FIELD.tapeDeep);
      tapeTail(ctx, hx, cy, hx - 22, cy + 38, 7, FIELD.tape);
      ctx.fillStyle = FIELD.tape;
      ctx.beginPath();
      ctx.arc(hx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const tx = cx + 12;
    ctx.textAlign = 'center';
    ctx.font = displayFont(titleSize, 800);
    ctx.fillStyle = clear ? '#1d1a16' : UI.bad;
    ctx.fillText(b.title, tx, y + (L.compact ? 66 : 44));

    ctx.font = monoFont(subSize, 600);
    let total = 0;
    for (const seg of b.sub) total += ctx.measureText(seg.text).width;
    let sx = tx - total / 2;
    ctx.textAlign = 'left';
    for (const seg of b.sub) {
      ctx.fillStyle = seg.color ?? (clear ? '#4a453d' : UI.inkMuted);
      ctx.fillText(seg.text, sx, y + (L.compact ? 106 : 70));
      sx += ctx.measureText(seg.text).width;
    }
    ctx.restore();
  }
}

/** A strip of tape from (x0, y0) to (x1, y1), its free end cut in a V. */
function tapeTail(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  color: string
): void {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const dx = (x1 - x0) / len;
  const dy = (y1 - y0) / len;
  const nx = -dy * (width / 2);
  const ny = dx * (width / 2);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x0 + nx, y0 + ny);
  ctx.lineTo(x1 + nx, y1 + ny);
  ctx.lineTo(x1 - dx * width * 0.7, y1 - dy * width * 0.7);
  ctx.lineTo(x1 - nx, y1 - ny);
  ctx.lineTo(x0 - nx, y0 - ny);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
