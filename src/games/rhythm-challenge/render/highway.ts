/** The play field: lanes, beat lines, notes, receptors and hit marks. */
import { createRng, ParticlePool } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { LANES, type ChartNote } from '../chart/types';
import type { Beat } from '../content/compile';
import type { Palette } from '../content/types';
import type { Judgement, NoteState } from '../systems/judge';
import {
  cross,
  H,
  halftone,
  headline,
  laneShape,
  LayerCache,
  PAPER_WHITE,
  polygon,
  RED,
  stamp,
  type,
} from './print';
import { laneInk, SPRITE_H, SPRITE_W, Sprites } from './sprites';

export interface LaneLayout {
  x: number;
  w: number;
  receptorY: number;
  touch: boolean;
  /** The page's height: 600, or taller on an upright phone. */
  height: number;
  /** Where the lanes begin; the upright page prints its readouts above. */
  top: number;
  /** How much larger than 4:3's the shapes are printed. */
  zoom: number;
}

/** The upright page's readouts end here. */
export const TALL_TOP = 200;
/** The upright page's thumb pads: this far off the bottom, this tall. */
export const TALL_PAD = { from: 230, h: 218 };
const TOUCH_LINE = 478;
/** Half a shape's height in its sprite, for when it first shows. */
const SHAPE_HALF = 27;

export const laneLayout = (touch: boolean, height = H): LaneLayout => {
  if (height > H) {
    return {
      x: 16,
      w: 192,
      receptorY: height - 290,
      touch: true,
      height,
      top: TALL_TOP,
      zoom: 1.7,
    };
  }
  return touch
    ? {
        x: 136,
        w: 132,
        receptorY: TOUCH_LINE,
        touch,
        height: H,
        top: 0,
        zoom: 1.18,
      }
    : { x: 216, w: 92, receptorY: 500, touch, height: H, top: 0, zoom: 1 };
};

/**
 * How much faster shapes travel on a longer highway, so each is in sight for
 * exactly as long as on the 4:3 touch page: from its first edge showing to
 * reaching the line.
 */
export const travelStretch = (layout: LaneLayout): number =>
  layout.height > H
    ? (layout.receptorY - layout.top + SHAPE_HALF * layout.zoom) /
      (TOUCH_LINE + SHAPE_HALF * 1.18)
    : 1;

export const laneCenter = (layout: LaneLayout, lane: number): number =>
  layout.x + layout.w * (lane + 0.5);

/** Scroll speed setting 1-10 as pixels per second. */
export const scrollSpeed = (setting: number): number => 260 + 60 * setting;

export interface HighwayView {
  layout: LaneLayout;
  palette: Palette;
  /** Song time of the line, for drawing. */
  time: number;
  /** Units a second, already stretched to the layout. */
  speed: number;
  beats: Beat[];
  states: NoteState[];
  cursor: number;
  down: boolean[];
  keys: string[];
  noteStyle: string;
  /** Notes vanish before the line. */
  fade: boolean;
  /** A section name printed on the lanes, under everything that moves. */
  banner: { text: string; alpha: number } | null;
}

interface Popup {
  judgement: Judgement;
  delta: number;
  age: number;
}

const LABEL: Record<Judgement, string> = {
  perfect: 'PERFECT',
  great: 'GREAT',
  good: 'GOOD',
  miss: 'MISS',
};

/** Where a slide starts to lean into its next lane, before the step. */
const SLIDE_LEAD = 0.16;

export class Highway {
  readonly sprites = new Sprites();
  private readonly cache = new LayerCache(6);
  private readonly particles = new ParticlePool(160);
  private readonly rings = [0, 0, 0, 0];
  private readonly misses = [0, 0, 0, 0];
  private popup: Popup | null = null;
  private readonly rng = createRng(17);

  reset(): void {
    this.particles.clear();
    this.rings.fill(0);
    this.misses.fill(0);
    this.popup = null;
  }

  update(dt: number): void {
    this.particles.update(dt);
    for (let i = 0; i < LANES; i++) {
      this.rings[i] = Math.max(0, this.rings[i] - dt);
      this.misses[i] = Math.max(0, this.misses[i] - dt);
    }
    if (this.popup) {
      this.popup.age += dt;
      if (this.popup.age > 0.55) this.popup = null;
    }
  }

  hit(
    layout: LaneLayout,
    palette: Palette,
    lane: number,
    judgement: Judgement,
    delta: number
  ): void {
    this.popup = { judgement, delta, age: 0 };
    if (judgement === 'miss') {
      this.misses[lane] = 0.35;
      return;
    }
    this.rings[lane] = 0.22;
    const still = getPlayerSettings().reducedMotion;
    const count = judgement === 'perfect' ? 9 : 5;
    for (let i = 0; i < (still ? 3 : count); i++) {
      const a = -Math.PI * (0.1 + 0.8 * this.rng());
      const v = 120 + this.rng() * 220;
      this.particles.spawn({
        x: laneCenter(layout, lane) + (this.rng() - 0.5) * 30,
        y: layout.receptorY,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        gravity: 600,
        life: 0.28 + this.rng() * 0.2,
        size: 2.5 + this.rng() * 3.5,
        color: i % 3 === 0 ? palette.over : laneInk(palette, lane),
      });
    }
  }

  private backdrop(layout: LaneLayout, palette: Palette) {
    const width = layout.w * LANES;
    const { height } = layout;
    const plain = getPlayerSettings().highContrast;
    const key = `b:${layout.x}:${height}:${palette.paper}:${palette.inkB}:${plain}`;
    return this.cache.get(key, width + 24, height, ctx => {
      // High contrast: bare white lanes, heavier rules and strike line.
      ctx.fillStyle = plain ? PAPER_WHITE : 'rgba(255,253,246,0.62)';
      ctx.fillRect(12, 0, width, height);
      if (!plain) {
        halftone(ctx, 12, 0, width, 150, palette.inkB, 7, (_u, v) =>
          Math.max(0, 0.3 * (1 - v))
        );
      }
      ctx.fillStyle = palette.over;
      for (let i = 1; i < LANES; i++) {
        ctx.globalAlpha = plain ? 0.9 : i === 2 ? 0.5 : 0.22;
        ctx.fillRect(12 + i * layout.w - 1, 0, 2, height);
      }
      ctx.globalAlpha = 1;
      // Edge rules, with the second ink just off them.
      for (const [edge, side] of [
        [12, -1],
        [12 + width, 1],
      ]) {
        ctx.fillStyle = palette.inkA;
        ctx.fillRect(edge + side * 6 - 2.5, 0, 5, height);
        ctx.fillStyle = palette.over;
        ctx.fillRect(edge - 2.5, 0, 5, height);
      }
      // The strike line.
      ctx.fillStyle = palette.over;
      const strike = plain ? 8 : 4;
      ctx.fillRect(12, layout.receptorY - strike / 2, width, strike);
      if (plain) return;
      halftone(
        ctx,
        12,
        layout.receptorY + 4,
        width,
        height - layout.receptorY - 4,
        palette.inkA,
        6,
        (_u, v) => 0.07 + v * 0.3
      );
    });
  }

  render(ctx: CanvasRenderingContext2D, view: HighwayView): void {
    const { layout, palette } = view;
    const tall = layout.height > H;
    ctx.save();
    // Nothing shows above the lanes' start, so nothing is seen early.
    if (tall) {
      ctx.beginPath();
      ctx.rect(0, layout.top, 800, layout.height - layout.top);
      ctx.clip();
    }
    stamp(ctx, this.backdrop(layout, palette), layout.x - 12, 0);
    if (view.banner) {
      const plain = getPlayerSettings().highContrast;
      ctx.globalAlpha = view.banner.alpha * (plain ? 0.5 : 1);
      const at = tall
        ? layout.top + (layout.receptorY - layout.top) * 0.42
        : 236;
      headline(ctx, view.banner.text, layout.x + layout.w * 2, at, {
        size: tall ? 140 : 92,
        color: plain ? palette.over : palette.inkA,
        ghost: plain ? undefined : palette.inkB,
        off: 6,
        align: 'center',
        max: layout.w * LANES - 28,
      });
      ctx.globalAlpha = 1;
    }
    this.beatLines(ctx, view);
    this.laneLights(ctx, view);
    this.notes(ctx, view);
    this.receptors(ctx, view);
    this.effects(ctx, view);
    ctx.restore();
  }

  private y(view: HighwayView, t: number): number {
    return view.layout.receptorY - (t - view.time) * view.speed;
  }

  private beatLines(ctx: CanvasRenderingContext2D, view: HighwayView): void {
    const { beats, layout } = view;
    const from = view.time - 0.3;
    let low = 0;
    let high = beats.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (beats[mid].t < from) low = mid + 1;
      else high = mid;
    }
    ctx.fillStyle = view.palette.over;
    const plain = getPlayerSettings().highContrast;
    for (let i = low; i < beats.length; i++) {
      const y = this.y(view, beats[i].t);
      if (y < -4) break;
      ctx.globalAlpha = beats[i].down ? (plain ? 0.75 : 0.42) : plain ? 0.4 : 0.17;
      ctx.fillRect(
        layout.x,
        y - (beats[i].down ? 1.5 : 0.75),
        layout.w * LANES,
        beats[i].down ? 3 : 1.5
      );
    }
    ctx.globalAlpha = 1;
  }

  private laneLights(ctx: CanvasRenderingContext2D, view: HighwayView): void {
    const { layout, palette } = view;
    const { flashes } = getPlayerSettings();
    for (let lane = 0; lane < LANES; lane++) {
      const x = layout.x + lane * layout.w;
      // With flashes off the pad or key alone says it is down.
      if (view.down[lane] && flashes) {
        const beam = this.cache.get(
          `l:${lane}:${layout.w}:${palette.inkA}:${palette.inkB}`,
          layout.w,
          190,
          c =>
            halftone(
              c,
              0,
              0,
              layout.w,
              190,
              laneInk(palette, lane),
              8,
              (_u, v) => Math.max(0, v - 0.1) * 0.7
            )
        );
        stamp(ctx, beam, x, layout.receptorY - 190);
      }
      if (this.misses[lane] <= 0) continue;
      if (flashes) {
        ctx.fillStyle = RED;
        ctx.globalAlpha = this.misses[lane] * 0.6;
        ctx.fillRect(x, layout.receptorY - 120, layout.w, 120);
        ctx.globalAlpha = 1;
      } else {
        // A held frame round the foot of the lane instead of a red wash.
        ctx.strokeStyle = RED;
        ctx.lineWidth = layout.height > H ? 8 : 5;
        ctx.strokeRect(x + 5, layout.receptorY - 120, layout.w - 10, 120);
      }
    }
  }

  private noteAlpha(view: HighwayView, y: number): number {
    if (!view.fade) return 1;
    // In 4:3 units, so the shapes vanish as long before the line.
    const left = (view.layout.receptorY - y) / travelStretch(view.layout);
    return Math.max(0, Math.min(1, (left - 110) / 90));
  }

  private head(
    ctx: CanvasRenderingContext2D,
    view: HighwayView,
    lane: number,
    x: number,
    y: number,
    scale = 1
  ): void {
    const tall = view.layout.height > H;
    const sprite = this.sprites.note(
      lane,
      view.palette,
      view.noteStyle,
      getPlayerSettings().highContrast,
      tall ? view.layout.zoom : 1
    );
    const k = view.layout.zoom * scale;
    if (sprite) {
      ctx.drawImage(
        sprite.canvas,
        x - (SPRITE_W * k) / 2,
        y - (SPRITE_H * k) / 2,
        SPRITE_W * k,
        SPRITE_H * k
      );
    }
  }

  /** The points a held note passes through, from its head to its tail. */
  private route(view: HighwayView, note: ChartNote): [number, number][] {
    const { layout } = view;
    let lane = note.lane;
    let t = note.t;
    const out: [number, number][] = [
      [laneCenter(layout, lane), this.y(view, t)],
    ];
    for (const step of note.path) {
      const lean = Math.min(SLIDE_LEAD, (step.t - t) * 0.6);
      out.push([laneCenter(layout, lane), this.y(view, step.t - lean)]);
      lane = step.lane;
      t = step.t;
      out.push([laneCenter(layout, lane), this.y(view, t)]);
    }
    out.push([laneCenter(layout, lane), this.y(view, note.end)]);
    return out;
  }

  private ribbon(
    ctx: CanvasRenderingContext2D,
    view: HighwayView,
    state: NoteState
  ): void {
    const { note } = state;
    const { layout, palette } = view;
    const broken = state.result !== null && state.result !== 'hit';
    const width = layout.w > 150 ? 64 : layout.w > 100 ? 44 : 32;
    const points = this.route(view, note);
    ctx.save();
    // A hold being played is used up from the line.
    if (state.status === 'holding') {
      ctx.beginPath();
      ctx.rect(0, 0, 800, layout.receptorY);
      ctx.clip();
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';
    const trace = () => {
      ctx.beginPath();
      points.forEach(([x, y], i) =>
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
      );
      ctx.stroke();
    };
    ctx.globalAlpha = broken ? 0.3 : this.noteAlpha(view, points[0][1]);
    ctx.strokeStyle = palette.over;
    ctx.lineWidth = width + 6;
    trace();
    ctx.strokeStyle = broken ? '#8a8580' : laneInk(palette, note.lane);
    ctx.lineWidth = width;
    trace();
    ctx.strokeStyle = PAPER_WHITE;
    ctx.lineWidth = state.status === 'holding' ? width * 0.5 : width * 0.18;
    trace();
    // Tail cap.
    const [endX, endY] = points[points.length - 1];
    ctx.fillStyle = palette.over;
    ctx.fillRect(endX - width / 2 - 6, endY - 4, width + 12, 8);
    ctx.restore();

    // Turn markers: which lane to strike as the slide crosses.
    note.path.forEach((step, i) => {
      if (i < state.step) return;
      const y = this.y(view, step.t);
      if (y < -40 || y > layout.height) return;
      ctx.globalAlpha = broken ? 0.3 : this.noteAlpha(view, y);
      this.head(ctx, view, step.lane, laneCenter(layout, step.lane), y, 0.82);
      ctx.globalAlpha = 1;
    });
  }

  private notes(ctx: CanvasRenderingContext2D, view: HighwayView): void {
    const { states, layout } = view;
    const horizon = view.time + (layout.receptorY + 60) / view.speed;
    const from = Math.max(0, view.cursor - 14);
    let to = from;
    while (to < states.length && states[to].note.t <= horizon) to++;

    // Far notes first, so nearer ones print on top.
    for (let i = to - 1; i >= from; i--) {
      const state = states[i];
      const { note } = state;
      if (note.kind !== 'tap') {
        if (state.result === 'hit') continue;
        if (this.y(view, note.end) > layout.height + 20) continue;
        this.ribbon(ctx, view, state);
      } else if (state.result === 'hit') {
        continue;
      }

      const x = laneCenter(layout, note.lane);
      const holding = state.status === 'holding';
      const y = holding ? layout.receptorY : this.y(view, note.t);
      if (y > layout.height + 40) continue;

      // Chord partners are tied together.
      const next = states[i + 1]?.note;
      if (next && note.chord && Math.abs(next.t - note.t) < 0.005) {
        const nx = laneCenter(layout, next.lane);
        ctx.fillStyle = view.palette.over;
        ctx.globalAlpha = this.noteAlpha(view, y);
        ctx.fillRect(Math.min(x, nx), y - 4, Math.abs(nx - x), 8);
        ctx.globalAlpha = 1;
      }

      // Struck notes were skipped above, so any result here is a failure.
      const missed = state.result !== null;
      ctx.globalAlpha = missed ? 0.35 : this.noteAlpha(view, y);
      if (holding) {
        const lane = note.path.reduce(
          (l, s) => (view.time >= s.t ? s.lane : l),
          note.lane
        );
        this.head(ctx, view, lane, laneCenter(layout, lane), y, 1.08);
      } else {
        this.head(ctx, view, note.lane, x, y);
      }
      ctx.globalAlpha = 1;
      if (missed && y > layout.receptorY + 16) {
        cross(ctx, x, y, 13, RED, 5);
      }
    }
  }

  private receptors(ctx: CanvasRenderingContext2D, view: HighwayView): void {
    const { layout, palette } = view;
    for (let lane = 0; lane < LANES; lane++) {
      const x = laneCenter(layout, lane);
      const down = view.down[lane];
      const sprite = this.sprites.receptor(
        lane,
        palette,
        down,
        layout.height > H ? layout.zoom : 1
      );
      const k = layout.zoom * (down ? 1.06 : 1);
      // Under the notes' feet: a held note keeps its own head on top.
      const busy = view.states
        .slice(view.cursor, view.cursor + 8)
        .some(s => s.status === 'holding' && s.note.lane === lane);
      if (sprite && !busy) {
        ctx.globalAlpha = down ? 1 : 0.92;
        ctx.drawImage(
          sprite.canvas,
          x - (SPRITE_W * k) / 2,
          layout.receptorY - (SPRITE_H * k) / 2,
          SPRITE_W * k,
          SPRITE_H * k
        );
        ctx.globalAlpha = 1;
      }
      if (this.rings[lane] > 0) {
        const t = 1 - this.rings[lane] / 0.22;
        ctx.strokeStyle = laneInk(palette, lane);
        ctx.lineWidth = 6 * (1 - t) + 1;
        ctx.globalAlpha = 1 - t;
        const reach = layout.height > H ? 1.7 : 1;
        // Reduce motion: the ring fades where it is instead of growing.
        const grown = getPlayerSettings().reducedMotion ? 0.5 : t;
        laneShape(ctx, lane, x, layout.receptorY, (30 + grown * 22) * reach);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (layout.touch) this.pad(ctx, view, lane);
      else this.keycap(ctx, view, lane);
    }
  }

  private keycap(
    ctx: CanvasRenderingContext2D,
    view: HighwayView,
    lane: number
  ): void {
    const { layout, palette } = view;
    const x = laneCenter(layout, lane);
    const down = view.down[lane];
    const y = 548 + (down ? 3 : 0);
    ctx.fillStyle = palette.over;
    ctx.fillRect(x - 19, y - 14, 38, 34);
    ctx.fillStyle = down ? laneInk(palette, lane) : PAPER_WHITE;
    ctx.fillRect(x - 17, y - 12, 34, down ? 30 : 27);
    type(ctx, keyLabel(view.keys[lane]), x, y + 7, {
      size: 17,
      weight: 800,
      color: down ? PAPER_WHITE : palette.over,
      align: 'center',
      max: 30,
    });
  }

  private pad(
    ctx: CanvasRenderingContext2D,
    view: HighwayView,
    lane: number
  ): void {
    const { layout, palette } = view;
    const tall = layout.height > H;
    const x = layout.x + lane * layout.w;
    const top = tall ? layout.height - TALL_PAD.from : 524;
    const h = tall ? TALL_PAD.h : 70;
    const { flashes, highContrast } = getPlayerSettings();
    // Flashes off: a pressed pad gets a thick border, not a new face.
    const lit = view.down[lane] && flashes;
    ctx.fillStyle = lit ? laneInk(palette, lane) : PAPER_WHITE;
    ctx.globalAlpha = lit ? 0.9 : highContrast ? 1 : 0.75;
    ctx.fillRect(x + 5, top, layout.w - 10, h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = palette.over;
    ctx.lineWidth = view.down[lane] && !flashes ? 9 : 3;
    ctx.beginPath();
    ctx.rect(x + 5, top, layout.w - 10, h);
    ctx.stroke();
    ctx.fillStyle = lit ? PAPER_WHITE : laneInk(palette, lane);
    laneShape(ctx, lane, x + layout.w / 2, top + h / 2, tall ? 42 : 17);
    ctx.fill();
  }

  private effects(ctx: CanvasRenderingContext2D, view: HighwayView): void {
    this.particles.forEach((p, t) => {
      ctx.globalAlpha = Math.min(1, t * 1.6);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    this.word(ctx, view);
  }

  /**
   * The verdict, kept out of the reading zone: with keys it prints under the
   * strike line; on touch the pads are there, so it goes up where notes are
   * still far off.
   */
  private word(ctx: CanvasRenderingContext2D, view: HighwayView): void {
    const popup = this.popup;
    if (!popup) return;
    const { layout, palette } = view;
    const miss = popup.judgement === 'miss';
    const pop = getPlayerSettings().reducedMotion
      ? 0
      : Math.max(0, 0.1 - popup.age) * 2;
    const tall = layout.height > H;
    const x = layout.x + layout.w * 2;
    const y = tall
      ? layout.top + (layout.receptorY - layout.top) * 0.22
      : layout.touch
        ? 156
        : 592;
    const size = tall ? 48 : layout.touch ? 28 : 24;
    const half = tall ? 170 : layout.touch ? 92 : 104;
    ctx.save();
    ctx.globalAlpha = popup.age > 0.4 ? (0.55 - popup.age) / 0.15 : 1;
    ctx.translate(x, y);
    ctx.scale(1 + pop, 1 + pop);
    ctx.fillStyle = PAPER_WHITE;
    polygon(ctx, [
      [-half, -size * 0.92],
      [half, -size * 0.92 - 3],
      [half - 3, 7],
      [-half + 3, 9],
    ]);
    ctx.fill();
    const off =
      !miss && popup.judgement !== 'perfect' && popup.delta !== 0
        ? popup.delta < 0
          ? ' / EARLY'
          : ' / LATE'
        : '';
    const width = headline(
      ctx,
      `${LABEL[popup.judgement]}${off}`,
      miss ? 12 : 0,
      0,
      {
        size,
        color: miss ? RED : palette.over,
        ghost: miss
          ? undefined
          : popup.judgement === 'good'
            ? palette.inkB
            : palette.inkA,
        align: 'center',
        max: half * 2 - 16,
      }
    );
    if (miss) cross(ctx, -width / 2 - 6, -size * 0.36, 7, RED, 4);
    ctx.restore();
  }
}

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const named: Record<string, string> = {
    Space: 'SPC',
    ArrowLeft: 'LFT',
    ArrowRight: 'RGT',
    ArrowUp: 'UP',
    ArrowDown: 'DWN',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    ShiftLeft: 'LSH',
    ShiftRight: 'RSH',
  };
  return named[code] ?? code.slice(0, 3).toUpperCase();
}
