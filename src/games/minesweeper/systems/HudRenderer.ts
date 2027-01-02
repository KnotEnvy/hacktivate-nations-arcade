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
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Board, Difficulty } from './Board';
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

/** Wrap to `width`; a newline in the text always starts a new line. */
function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number
): string[] {
  const out: string[] = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (const word of part.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/** A readout's type: label and digit sizes, and their drop from its middle. */
interface ReadoutType {
  label: number;
  digits: number;
  labelDrop: number;
  digitDrop: number;
  /** The label along the top, the digits standing on the bottom edge. */
  stacked?: boolean;
}
const READOUT: Record<
  'desk' | 'side' | 'compact' | 'tall' | 'over',
  ReadoutType
> = {
  desk: { label: 10, digits: 22, labelDrop: 3.5, digitDrop: 8 },
  // The desk's console: readouts read from across the room.
  side: { label: 11.5, digits: 34, labelDrop: 4, digitDrop: 12 },
  compact: { label: 20, digits: 30, labelDrop: 7, digitDrop: 10.5 },
  tall: { label: 28, digits: 56, labelDrop: 10, digitDrop: 20 },
  // The shrunk picture behind the results.
  over: { label: 42, digits: 48, labelDrop: 15, digitDrop: 17 },
};

export interface HudView {
  layout: FieldLayout;
  /** For the little map of a field that scrolls. */
  board: Board;
  /** The map has taken the size keys' row. */
  mapShown: boolean;
  /** The square a hint has proven, as row * cols + col. */
  safe: number | null;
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

/** The best time's dashes before there is one: plain, not a ghost. */
const NO_BEST = 'rgba(237, 239, 245, 0.55)';
/** The upright readout's height before its header grows. */
const TALL_READOUT = 92;
/** Grown this much taller, a readout stands its label over its digits. */
const STACK_AT = 48;
/** A size key that cannot be pressed mid-run: set back, still readable. */
const LOCKED = 0.62;

/** On the desk's full-height field the card and the tag are drawn larger. */
const SIDE_CARD = 1.3;
const SIDE_TAG = 1.45;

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

/** How far a refused key is off its seat: not at all with shaking off. */
const nudgeOffset = (nudge: number, reach: number): number =>
  nudge > 0
    ? Math.sin(nudge * 28) * reach * nudge * getPlayerSettings().screenShake
    : 0;

/** With shaking off a locked key says no with a red edge instead. */
const refused = (nudge: number): boolean =>
  nudge > 0 && getPlayerSettings().screenShake === 0;

export class HudRenderer {
  /** The readout strip. Drawn inside the instrument's shake. */
  renderHeader(ctx: CanvasRenderingContext2D, v: HudView): void {
    const L = v.layout;
    const size = L.tall
      ? 'tall'
      : L.compact
        ? 'compact'
        : L.side
          ? 'side'
          : 'desk';
    let type = READOUT[L.done ? 'over' : size];
    // Upright, a header that has grown has taller readouts: the digits grow
    // with them, and past a point the label stands over the digits.
    const spare = L.tall && !L.done ? L.minesReadout.h - TALL_READOUT : 0;
    if (spare > 0) {
      const digits = Math.min(108, Math.round(56 + spare * 0.62));
      type =
        spare >= STACK_AT
          ? { label: 28, digits, labelDrop: 0, digitDrop: 0, stacked: true }
          : { ...type, digits, digitDrop: Math.round(digits * 0.36) };
    }
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    this.readout(
      ctx,
      L.minesReadout,
      'MINES',
      v.minesLeft,
      v.minesLeft < 0 ? UI.bad : UI.ink,
      v.minesPulse,
      type
    );
    this.readout(
      ctx,
      L.timeReadout,
      'TIME',
      Math.min(999, Math.floor(v.time)),
      UI.ink,
      0,
      type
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
    type: ReadoutType
  ): void {
    const mid = r.y + r.h / 2;
    ctx.font = sansFont(type.label, 700);
    ctx.fillStyle = UI.inkMuted;
    if (type === READOUT.side || type.stacked) ctx.fillStyle = FIELD.lit;
    ctx.textAlign = 'left';
    // Stacked: the label along the top, the digits standing on the bottom.
    const labelY = type.stacked ? r.y + 40 : mid + type.labelDrop;
    const digitY = type.stacked ? r.y + r.h - 18 : mid + type.digitDrop;
    tracked(ctx, label, r.x + (type.stacked ? 16 : 10), labelY, 1.6);

    // Three places, like the dial it replaces; unused leading zeros are
    // printed faint so the value reads at a glance. Over-flagging shows a
    // minus sign, in red, because it is a problem.
    const negative = value < 0;
    const abs = String(Math.abs(value));
    const shown = negative ? `-${abs.padStart(2, '0')}` : abs.padStart(3, '0');
    const leadCount = negative ? 0 : Math.max(0, 3 - abs.length);

    ctx.font = monoFont(type.digits, 700);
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
      ctx.fillText(shown[i], x, digitY);
      ctx.globalAlpha = 1;
      x += cw;
    }
  }

  /** The desk strip: keys, switch, best time, hint. Never shakes. */
  renderFooter(ctx: CanvasRenderingContext2D, v: HudView): void {
    const L = v.layout;
    if (L.tall) {
      this.tallFooter(ctx, v);
      return;
    }
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    const wobble = nudgeOffset(v.keyNudge, 3);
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
          big: L.side,
          touch: v.touch,
        }
      );
    }
    this.flagSwitch(ctx, L, v);
    this.hintKey(ctx, L, v);
    this.best(ctx, L.best, v.best, L.compact, L.side);
    // A hint line cannot be read at phone size; the card and switch say it.
    if (L.compact) {
      ctx.restore();
      return;
    }
    if (L.note) {
      this.noteWindow(ctx, L.note, v);
      ctx.restore();
      return;
    }

    ctx.font = sansFont(12, 500);
    ctx.fillStyle = UI.inkMuted;
    ctx.textAlign = 'center';
    ctx.fillText(v.hint, L.footer.x + L.footer.w / 2, L.hintY);
    ctx.restore();
  }

  // ------------------------------------------------- the upright desk ----

  /**
   * Upright: the flag switch, HINT and BEST in one thumb row, and under it
   * the size keys, which a scrolling field swaps for its map once under way.
   */
  private tallFooter(ctx: CanvasRenderingContext2D, v: HudView): void {
    const L = v.layout;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    this.tallSwitch(ctx, L.flagSwitch, v.flagMode, v.switchPressed);

    const h = L.hintKey;
    const top = this.slab(ctx, h, v.hintOn || v.hintPressed);
    ctx.strokeStyle = v.hintOn ? FIELD.lit : FIELD.housingEdge;
    ctx.lineWidth = v.hintOn ? 4 : 2;
    roundRectPath(ctx, h.x + 1, top + 1, h.w - 2, h.h - 8, 12);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = sansFont(40, 700);
    ctx.fillStyle = UI.ink;
    ctx.fillText('HINT', h.x + h.w / 2, top + (h.h - 6) / 2 + 14);

    this.tallBest(ctx, L.best, v.best);
    this.tallGauge(ctx, v);

    if (v.mapShown && L.map) {
      this.miniMap(ctx, v);
    } else {
      const wobble = nudgeOffset(v.keyNudge, 6);
      for (const id of DIFFICULTY_ORDER) {
        const spec = DIFFICULTIES[id];
        const r = L.keys[id];
        const latched = id === v.difficulty;
        const locked = v.keysLocked && !latched;
        ctx.save();
        ctx.globalAlpha = locked ? LOCKED : 1;
        const y = this.slab(
          ctx,
          { ...r, x: r.x + wobble },
          latched || (id === v.keyPressed && !v.keysLocked)
        );
        ctx.strokeStyle = latched ? FIELD.lit : FIELD.housingEdge;
        if (locked && refused(v.keyNudge)) ctx.strokeStyle = UI.bad;
        ctx.lineWidth = latched ? 4 : 2;
        roundRectPath(ctx, r.x + wobble + 1, y + 1, r.w - 2, r.h - 8, 12);
        ctx.stroke();
        const mid = y + (r.h - 6) / 2;
        ctx.textAlign = 'center';
        ctx.font = sansFont(34, 700);
        ctx.fillStyle = latched ? UI.ink : UI.inkMuted;
        ctx.fillText(KEY_LABEL[id], r.x + wobble + r.w / 2, mid - 3);
        ctx.font = monoFont(28, 600);
        ctx.fillStyle = latched ? FIELD.lit : UI.inkMuted;
        ctx.fillText(
          `${spec.cols}×${spec.rows}`,
          r.x + wobble + r.w / 2,
          mid + 34
        );
        ctx.restore();
      }
    }

    if (L.noteY !== null && v.hint) {
      ctx.font = sansFont(v.proof ? 29 : 28, 600);
      ctx.fillStyle = v.proof ? UI.ink : UI.inkMuted;
      ctx.textAlign = 'center';
      wrapTwo(ctx, v.hint, L.footer.w - 48).forEach((line, i) => {
        ctx.fillText(line, L.footer.w / 2, L.noteY! + i * 36);
      });
    }
    ctx.restore();
  }

  /** A raised slab; returns the top of its face, lower when held down. */
  private slab(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    down: boolean,
    face = '#2b343b'
  ): number {
    const top = r.y + (down ? 4 : 0);
    ctx.fillStyle = '#0a0e10';
    roundRectPath(ctx, r.x, r.y + 6, r.w, r.h - 6, 12);
    ctx.fill();
    ctx.fillStyle = face;
    roundRectPath(ctx, r.x, top, r.w, r.h - 6, 12);
    ctx.fill();
    return top;
  }

  /** The flag switch: the whole key turns pink while a tap plants flags. */
  private tallSwitch(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    on: boolean,
    pressed: boolean
  ): void {
    const top = this.slab(ctx, r, pressed, on ? '#5a1f3c' : '#2b343b');
    ctx.save();
    ctx.strokeStyle = on ? FIELD.tape : FIELD.housingEdge;
    ctx.lineWidth = on ? 6 : 2;
    roundRectPath(ctx, r.x + 2, top + 2, r.w - 4, r.h - 10, 11);
    ctx.stroke();
    const mid = top + (r.h - 6) / 2;
    const tx = r.x + 22;
    const tw = 92;
    const th = 50;
    ctx.fillStyle = on ? FIELD.tape : '#0b1013';
    roundRectPath(ctx, tx, mid - th / 2, tw, th, th / 2);
    ctx.fill();
    ctx.fillStyle = FIELD.bone;
    ctx.beginPath();
    const kx = on ? tx + tw - th / 2 : tx + th / 2;
    ctx.arc(kx, mid, th / 2 - 4, 0, Math.PI * 2);
    ctx.fill();
    pennantIcon(ctx, kx, mid, 30);

    ctx.textAlign = 'left';
    ctx.font = sansFont(34, 700);
    ctx.fillStyle = UI.ink;
    ctx.fillText('FLAG MODE', tx + tw + 20, mid - 6);
    ctx.font = sansFont(28, 700);
    ctx.fillStyle = on ? '#ffc2da' : UI.inkMuted;
    ctx.fillText(
      on ? 'ON · tap flags' : 'OFF · tap opens',
      tx + tw + 20,
      mid + 34
    );
    ctx.restore();
  }

  private tallBest(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    best: number | null
  ): void {
    ctx.save();
    ctx.fillStyle = FIELD.readout;
    roundRectPath(ctx, r.x, r.y, r.w, r.h - 6, 12);
    ctx.fill();
    const mid = r.y + (r.h - 6) / 2;
    ctx.textAlign = 'center';
    ctx.font = sansFont(28, 700);
    ctx.fillStyle = FIELD.lit;
    ctx.fillText('BEST', r.x + r.w / 2, mid - 10);
    ctx.font = monoFont(34, 700);
    ctx.fillStyle = best === null ? NO_BEST : UI.ink;
    ctx.fillText(
      best === null ? '--.-' : `${best.toFixed(1)}s`,
      r.x + r.w / 2,
      mid + 34
    );
    ctx.restore();
  }

  /** The whole field at a few units a square, and the window on it. */
  private miniMap(ctx: CanvasRenderingContext2D, v: HudView): void {
    const L = v.layout;
    const { hit, board: m } = L.map!;
    const s = m.w / L.cols;
    ctx.save();
    ctx.fillStyle = FIELD.readout;
    roundRectPath(ctx, L.footer.x + 8, hit.y, L.footer.w - 16, hit.h, 12);
    ctx.fill();
    for (let r = 0; r < L.rows; r++) {
      for (let c = 0; c < L.cols; c++) {
        const cell = v.board.cells[r][c];
        ctx.fillStyle =
          v.safe === r * L.cols + c
            ? '#9dff6b'
            : cell.flagged
              ? FIELD.tape
              : cell.revealed
                ? cell.mine
                  ? UI.bad
                  : '#4a443d'
                : FIELD.tile;
        ctx.fillRect(m.x + c * s, m.y + r * s, s - 1, s - 1);
      }
    }
    ctx.strokeStyle = FIELD.bone;
    ctx.lineWidth = 3;
    ctx.strokeRect(
      m.x + ((L.window.x - L.board.x) / L.cell) * s,
      m.y + ((L.window.y - L.board.y) / L.cell) * s,
      (L.window.w / L.cell) * s,
      (L.window.h / L.cell) * s
    );
    const tx = m.x + m.w + 40;
    ctx.textAlign = 'left';
    ctx.font = sansFont(34, 700);
    ctx.fillStyle = UI.ink;
    ctx.fillText('DRAG THE FIELD', tx, hit.y + hit.h / 2 - 8);
    ctx.font = sansFont(28, 600);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText('or tap the map to jump', tx, hit.y + hit.h / 2 + 34);
    ctx.restore();
  }

  /**
   * Upright, where there is room between the note under the field and the
   * thumb row: how much of the field is surveyed, as a count and a gauge.
   */
  private tallGauge(ctx: CanvasRenderingContext2D, v: HudView): void {
    const L = v.layout;
    if (L.noteY === null || L.done) return;
    const top = L.well.y + L.well.h + 88;
    const room = L.footer.y - 8 - top;
    if (room < 72) return;
    const y = Math.round(top + (room - 64) / 2);
    const x = L.housing.x + 16;
    const w = L.housing.w - 32;
    const done = v.board.safeOpened;
    const total = Math.max(1, v.board.safeTotal);
    ctx.textAlign = 'left';
    ctx.font = sansFont(28, 700);
    ctx.fillStyle = FIELD.lit;
    tracked(ctx, 'SURVEYED', x, y + 28, 3);
    ctx.textAlign = 'right';
    ctx.font = monoFont(30, 700);
    ctx.fillStyle = UI.ink;
    ctx.fillText(`${done}/${total}`, x + w, y + 29);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    roundRectPath(ctx, x, y + 46, w, 16, 8);
    ctx.fill();
    const fill = Math.round((w * done) / total);
    if (fill > 0) {
      ctx.fillStyle = FIELD.lit;
      roundRectPath(ctx, x, y + 46, Math.max(16, fill), 16, 8);
      ctx.fill();
    }
  }

  /**
   * The console's window: how much of the field is surveyed, as a count and
   * a gauge, over the guidance written out in lines. A proof is in full ink.
   */
  private noteWindow(ctx: CanvasRenderingContext2D, n: Rect, v: HudView): void {
    const x = n.x + 11;
    const w = n.w - 22;
    const done = v.board.safeOpened;
    const total = Math.max(1, v.board.safeTotal);
    ctx.textAlign = 'left';
    ctx.font = sansFont(10.5, 700);
    ctx.fillStyle = FIELD.lit;
    tracked(ctx, 'SURVEYED', x, n.y + 20, 1.6);
    ctx.textAlign = 'right';
    ctx.font = monoFont(13, 700);
    ctx.fillStyle = UI.ink;
    ctx.fillText(`${done}/${total}`, x + w, n.y + 21);
    // The gauge: a dark slot that fills with the key colour, lit.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    roundRectPath(ctx, x, n.y + 28, w, 6, 3);
    ctx.fill();
    const fill = Math.round((w * done) / total);
    if (fill > 0) {
      ctx.fillStyle = FIELD.lit;
      roundRectPath(ctx, x, n.y + 28, Math.max(6, fill), 6, 3);
      ctx.fill();
    }

    ctx.textAlign = 'left';
    const top = n.y + 53;
    const room = n.y + n.h - 8 - top;
    const text = v.hint.replace(/ · /g, '\n');
    // A long proof drops a size before it loses a line.
    for (const size of [13, 12, 11]) {
      ctx.font = sansFont(size, v.proof ? 600 : 500);
      const lines = wrapLines(ctx, text, w);
      const step = size + 4;
      if ((lines.length - 1) * step > room && size > 11) continue;
      ctx.fillStyle = v.proof ? UI.ink : UI.inkMuted;
      lines.forEach((line, i) => {
        if (i * step <= room) ctx.fillText(line, x, top + i * step);
      });
      break;
    }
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
      /** The desk console's larger key. */
      big?: boolean;
      touch: boolean;
    }
  ): void {
    const down = o.latched || o.pressed ? 2 : 0;
    const faceH = r.h - 3;
    ctx.save();
    ctx.globalAlpha = o.locked ? LOCKED : 1;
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
    if (o.big) {
      if (!o.touch) {
        this.miniCap(ctx, r.x + 8, mid - 9, o.legend, o.latched, 18);
      }
      ctx.textAlign = 'left';
      ctx.font = sansFont(13.5, 700);
      ctx.fillStyle = o.latched ? UI.ink : UI.inkMuted;
      tracked(ctx, o.label, r.x + (o.touch ? 12 : 34), mid + 5, 1.1);
      ctx.textAlign = 'right';
      ctx.font = monoFont(12.5, 600);
      ctx.fillStyle = o.latched ? FIELD.lit : UI.inkMuted;
      ctx.fillText(o.sub, r.x + r.w - 10, mid + 5);
      ctx.restore();
      return;
    }
    if (!o.touch) this.miniCap(ctx, r.x + 7, mid - 7, o.legend, o.latched);
    ctx.textAlign = 'left';
    ctx.font = sansFont(12, 700);
    ctx.fillStyle = o.latched ? UI.ink : UI.inkMuted;
    tracked(ctx, o.label, r.x + 27, mid + 4.5, 1.1);
    ctx.textAlign = 'right';
    ctx.font = monoFont(11, 600);
    ctx.fillStyle = o.latched ? FIELD.lit : UI.inkMuted;
    ctx.fillText(o.sub, r.x + r.w - 8, mid + 4.5);
    ctx.restore();
  }

  /** A tiny keycap carrying the keyboard shortcut. */
  private miniCap(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    legend: string,
    lit: boolean,
    size = 14
  ): void {
    ctx.fillStyle = lit ? FIELD.litDeep : '#11171b';
    roundRectPath(ctx, x, y, size, size, 3);
    ctx.fill();
    ctx.strokeStyle = lit ? FIELD.lit : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, x + 0.5, y + 0.5, size - 1, size - 1, 3);
    ctx.stroke();
    ctx.font = monoFont(size >= 18 ? 11.5 : 9, 700);
    ctx.textAlign = 'center';
    ctx.fillStyle = lit ? UI.ink : UI.inkMuted;
    ctx.fillText(legend, x + size / 2, y + size * 0.75);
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
    if (L.side) {
      // The console's switch: the whole key warms to tape pink when thrown.
      if (on) {
        ctx.fillStyle = 'rgba(255, 79, 154, 0.16)';
        roundRectPath(ctx, r.x, top, r.w, faceH, 6);
        ctx.fill();
      }
      const sw = 38;
      const sh = 20;
      const sx = r.x + 10;
      ctx.fillStyle = on ? FIELD.tape : '#0b1013';
      roundRectPath(ctx, sx, mid - sh / 2, sw, sh, sh / 2);
      ctx.fill();
      ctx.strokeStyle = on ? FIELD.tapeDeep : 'rgba(255, 255, 255, 0.14)';
      roundRectPath(ctx, sx + 0.5, mid - sh / 2 + 0.5, sw - 1, sh - 1, sh / 2);
      ctx.stroke();
      const knob = on ? sx + sw - sh / 2 : sx + sh / 2;
      ctx.fillStyle = FIELD.bone;
      ctx.beginPath();
      ctx.arc(knob, mid, sh / 2 - 2.5, 0, Math.PI * 2);
      ctx.fill();
      pennantIcon(ctx, knob + 1, mid, 11);
      ctx.textAlign = 'left';
      ctx.font = sansFont(13.5, 700);
      ctx.fillStyle = on ? UI.ink : UI.inkMuted;
      tracked(ctx, 'FLAG MODE', sx + sw + 10, mid + 5, 1.1);
      if (!v.touch) this.miniCap(ctx, r.x + r.w - 26, mid - 9, 'F', false, 18);
      ctx.restore();
      return;
    }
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
      ctx.font = sansFont(12, 700);
      tracked(ctx, 'FLAG MODE', tx + tw + 8, mid + 4.5, 1.1);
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
    if (L.side) {
      if (legend) this.miniCap(ctx, r.x + 8, mid - 9, 'H', false, 18);
      ctx.textAlign = 'center';
      ctx.fillStyle = v.hintOn ? UI.ink : UI.inkMuted;
      ctx.font = sansFont(13.5, 700);
      ctx.fillText('HINT', r.x + r.w / 2 + (legend ? 13 : 0), mid + 5);
      ctx.restore();
      return;
    }
    if (legend) this.miniCap(ctx, r.x + 7, mid - 7, 'H', false);
    ctx.textAlign = 'center';
    ctx.fillStyle = v.hintOn ? UI.ink : UI.inkMuted;
    ctx.font = sansFont(L.compact ? 21 : 12, 700);
    ctx.fillText(
      'HINT',
      r.x + r.w / 2 + (legend ? 9 : 0),
      mid + (L.compact ? 7 : 4.5)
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
    // Upright with room under the field, the answer is written there.
    if (L.noteY !== null) return;
    const r = L.header;
    const size = L.tall ? 29 : 20;
    const step = L.tall ? 36 : 23;
    ctx.save();
    ctx.fillStyle = FIELD.readout;
    roundRectPath(ctx, r.x + 4, r.y + 2, r.w - 8, r.h - 2, 8);
    ctx.fill();
    ctx.strokeStyle = FIELD.lit;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = sansFont(size, 600);
    ctx.fillStyle = UI.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const lines = wrapTwo(ctx, v.proof, r.w - 28);
    const mid = r.y + 2 + (r.h - 2) / 2;
    const first = mid + size * 0.35 - ((lines.length - 1) * step) / 2;
    lines.forEach((line, i) => {
      ctx.fillText(line, r.x + r.w / 2, first + i * step);
    });
    ctx.restore();
  }

  /** The best time for this field, in a recessed window like the header's. */
  private best(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    best: number | null,
    compact: boolean,
    big = false
  ): void {
    const h = r.h - 3;
    const mid = r.y + 1 + h / 2;
    if (big) {
      // The console's window: the label over the time.
      ctx.save();
      ctx.fillStyle = FIELD.readout;
      roundRectPath(ctx, r.x, r.y + 1, r.w, h, 6);
      ctx.fill();
      ctx.font = sansFont(10, 700);
      ctx.fillStyle = FIELD.lit;
      ctx.textAlign = 'left';
      tracked(ctx, 'BEST', r.x + 9, r.y + 13, 1.6);
      ctx.textAlign = 'right';
      ctx.font = monoFont(15, 700);
      ctx.fillStyle = best === null ? NO_BEST : UI.ink;
      ctx.fillText(
        best === null ? '--.-' : `${best.toFixed(1)}s`,
        r.x + r.w - 9,
        r.y + h - 5
      );
      ctx.restore();
      return;
    }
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
    ctx.font = sansFont(compact ? 20 : 10, 700);
    ctx.fillStyle = FIELD.lit;
    ctx.textAlign = 'left';
    tracked(ctx, 'BEST', r.x + 9, mid + (compact ? 7 : 3.5), 1.6);
    ctx.textAlign = 'right';
    ctx.font = monoFont(compact ? 24 : 15, 700);
    ctx.fillStyle = best === null ? NO_BEST : UI.ink;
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
    if (v.layout.tall) {
      this.tallReadyCard(ctx, v);
      return;
    }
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
    const floor = L.side ? L.board.y + L.board.h : L.footer.y;
    const y = Math.round(Math.max(8, Math.min(floor - 8 - h, cy - h / 2)));

    ctx.save();
    ctx.globalAlpha = Math.min(1, v.readyCard);
    ctx.textBaseline = 'alphabetic';
    if (L.side) {
      // The larger field takes a larger card, drawn up about its middle.
      ctx.translate(cx, cy);
      ctx.scale(SIDE_CARD, SIDE_CARD);
      ctx.translate(-cx, -cy);
    }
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

  /** The same card for an upright phone: nothing under 28 units. */
  private tallReadyCard(ctx: CanvasRenderingContext2D, v: HudView): void {
    const L = v.layout;
    const spec = DIFFICULTIES[v.difficulty];
    const rows: Array<['tap' | 'flag' | 'number' | 'drag', string, string]> = [
      ['tap', 'Tap', 'open a tile'],
      ['flag', 'Hold', 'plant a flag'],
      ['number', 'Tap a number', 'open around it'],
    ];
    if (L.scroll) rows.push(['drag', 'Drag', 'look around the field']);
    const w = 680;
    const rowStep = 64;
    const head = 148;
    const h = head + rows.length * rowStep + 70;
    const x = Math.round(L.window.x + L.window.w / 2 - w / 2);
    const y = Math.round(L.window.y + L.window.h / 2 - h / 2);

    ctx.save();
    ctx.globalAlpha = Math.min(1, v.readyCard);
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    roundRectPath(ctx, x, y + 8, w, h, 16);
    ctx.fill();
    ctx.fillStyle = '#1a2126';
    roundRectPath(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = FIELD.housingEdge;
    ctx.lineWidth = 2;
    roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, 16);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = displayFont(42, 800);
    ctx.fillStyle = UI.ink;
    ctx.fillText('SURVEY THE FIELD', x + 36, y + 68);
    ctx.font = monoFont(30, 600);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText(
      `${spec.mines} MINES · ${spec.cols}×${spec.rows}`,
      x + 36,
      y + 112
    );

    let ry = y + head + 36;
    for (const [icon, lead, rest] of rows) {
      ctx.save();
      ctx.translate(x + 64, ry - 11);
      ctx.scale(2.6, 2.6);
      if (icon === 'drag') {
        ctx.strokeStyle = UI.ink;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(8, 0);
        ctx.moveTo(-4, -4);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-4, 4);
        ctx.moveTo(4, -4);
        ctx.lineTo(8, 0);
        ctx.lineTo(4, 4);
        ctx.stroke();
      } else {
        this.cardIcon(ctx, icon, 0, 0);
      }
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.font = sansFont(34, 700);
      ctx.fillStyle = UI.ink;
      ctx.fillText(lead, x + 118, ry);
      const lw = ctx.measureText(lead).width;
      ctx.font = sansFont(34, 500);
      ctx.fillStyle = UI.inkMuted;
      ctx.fillText(`  ${rest}`, x + 118 + lw, ry);
      ry += rowStep;
    }
    ctx.textAlign = 'center';
    ctx.font = sansFont(30, 700);
    ctx.fillStyle = FIELD.lit;
    ctx.fillText(
      'First tap is safe · never a forced guess',
      x + w / 2,
      y + h - 30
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
    const drop = getPlayerSettings().reducedMotion ? 0 : (1 - k) * -14;

    ctx.save();
    ctx.globalAlpha = k;
    ctx.textBaseline = 'alphabetic';
    // Upright, the finished picture is shown shrunk: nothing under 42.
    const titleSize = L.tall ? 80 : L.compact ? 46 : 30;
    const subSize = L.tall ? 42 : L.compact ? 24 : 13;
    ctx.font = displayFont(titleSize, 800);
    const tw = ctx.measureText(b.title).width;
    ctx.font = monoFont(subSize, 600);
    let sw = 0;
    for (const seg of b.sub) sw += ctx.measureText(seg.text).width;
    const min = L.tall ? 600 : L.compact ? 380 : 250;
    const w = Math.max(min, Math.max(tw, sw) + 120);
    const h = L.tall ? 224 : L.compact ? 136 : 90;
    const cx = L.window.x + L.window.w / 2;
    const cy = L.window.y + L.window.h / 2 + drop;
    const x = cx - w / 2;
    const y = cy - h / 2;
    if (L.side) {
      ctx.translate(cx, cy);
      ctx.scale(SIDE_TAG, SIDE_TAG);
      ctx.translate(-cx, -cy);
    }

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
    ctx.fillText(b.title, tx, y + (L.tall ? 112 : L.compact ? 66 : 44));

    ctx.font = monoFont(subSize, 600);
    let total = 0;
    for (const seg of b.sub) total += ctx.measureText(seg.text).width;
    let sx = tx - total / 2;
    ctx.textAlign = 'left';
    for (const seg of b.sub) {
      ctx.fillStyle = seg.color ?? (clear ? '#4a453d' : UI.inkMuted);
      ctx.fillText(seg.text, sx, y + (L.tall ? 180 : L.compact ? 106 : 70));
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
