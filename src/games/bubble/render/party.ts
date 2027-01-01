// The parts of the soap works that only celebrate: the fever pipe over an
// upright tank, the foam bath under it, the glowing frame and the last bubble.

import { idleTime } from '@/games/shared/fx/comfort';
import { createRng } from '@/games/shared/fx/juice';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { COLORS, type Kind } from '../core/board';
import { LINE_Y, WALL_L, WALL_R } from '../core/geometry';
import {
  FEVER_MULTIPLIERS,
  FEVER_NAMES,
  FEVER_STEPS,
  type BubbleRun,
} from '../core/run';
import type { BubbleArt } from './bubbles';
import {
  blit,
  disc,
  makeLayer,
  MUTED,
  NAVY,
  plaque,
  text,
  type Ctx,
  type Layer,
} from './kit';

export const FEVER_COLORS = [
  '#ffb561',
  '#ffa23a',
  '#ff7b2b',
  '#ff5a6e',
  '#f7479f',
  '#ffd21f',
] as const;

// ------------------------------------------------------------------- foam

const FOAM_STEP = 64;
const FOAM_ROW = 50;
const FOAM_COLUMNS = 13;

/** White lather along the foot, there before anything has been freed. */
function lather(ctx: Ctx, height: number): void {
  const rng = createRng(34);
  for (let i = 0; i < 70; i++) {
    const x = rng() * 800;
    const r = 7 + rng() * 22;
    const y = height - rng() * 26;
    disc(ctx, x, y, r, 'rgba(214, 242, 255, 0.16)');
    ctx.strokeStyle = 'rgba(235, 250, 255, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    disc(ctx, x - r * 0.4, y - r * 0.45, r * 0.14, 'rgba(255,255,255,0.75)');
  }
}

/**
 * Every bubble freed from a tank settles in the water under it, so the bath
 * rises as the tank empties. Bubbles are stamped onto one layer as they arrive.
 */
export class FoamBath {
  private kinds: Kind[] = [];
  private layer: Layer | null = null;
  private stamped = 0;
  private readonly spots = (() => {
    const rng = createRng(33);
    return Array.from({ length: FOAM_COLUMNS * 8 }, (_, i) => {
      const row = Math.floor(i / FOAM_COLUMNS);
      // Five and thirteen share nothing: a row fills here and there.
      const col = (i * 5 + row * 3) % FOAM_COLUMNS;
      return {
        row,
        x: 18 + col * FOAM_STEP + (row % 2 ? 26 : -4) + (rng() - 0.5) * 16,
        dy: (rng() - 0.5) * 14,
        size: 1.12 + rng() * 0.34,
      };
    });
  })();

  get count(): number {
    return this.kinds.length;
  }

  clear(): void {
    this.kinds = [];
    this.stamped = 0;
    this.layer = null;
  }

  add(kind: Kind): void {
    if (this.kinds.length < this.spots.length) this.kinds.push(kind);
  }

  /** Fills the canvas between `top` and `floor`. */
  draw(
    ctx: Ctx,
    art: BubbleArt,
    top: number,
    floor: number,
    time: number
  ): void {
    const height = Math.round(floor - top);
    if (height < 60 || getPlayerSettings().highContrast) return;
    if (this.layer?.h !== height) {
      this.layer = makeLayer(800, height, into => lather(into, height), 1);
      this.stamped = 0;
    }
    const pen = this.stamped < this.kinds.length;
    const into = pen ? this.layer.canvas.getContext('2d') : null;
    for (; into && this.stamped < this.kinds.length; this.stamped++) {
      const spot = this.spots[this.stamped];
      const y = height - 28 - spot.row * FOAM_ROW + spot.dy;
      if (y < -20) continue;
      art.draw(into, this.kinds[this.stamped], spot.x, y, {
        scaleX: spot.size,
        scaleY: spot.size,
      });
    }
    const bob = Math.sin(idleTime(time) * 1.4) * 3;
    ctx.save();
    ctx.globalAlpha = 0.86;
    ctx.drawImage(this.layer.canvas, 0, top + 3 + bob, 800, height);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ fever

export interface Gauge {
  x: number;
  y: number;
  w: number;
  h: number;
}

function paintGauge(ctx: Ctx, run: BubbleRun, b: Gauge): void {
  const level = run.feverLevel;
  const mid = b.y + b.h / 2;
  plaque(ctx, b.x, b.y, b.w, b.h);
  if (level) {
    ctx.strokeStyle = FEVER_COLORS[level];
    ctx.lineWidth = 7;
    roundRectPath(ctx, b.x + 2, b.y + 2, b.w - 4, b.h - 4, 13);
    ctx.stroke();
  }
  text(ctx, level ? FEVER_NAMES[level] : 'FEVER', b.x + 112, mid - 10, {
    size: 30,
    align: 'center',
    color: level ? '#c2410c' : MUTED,
    max: 190,
  });
  text(ctx, `×${FEVER_MULTIPLIERS[level]}`, b.x + 112, mid + 32, {
    size: 44,
    align: 'center',
    display: true,
  });
  const panes = FEVER_STEPS.length - 1;
  const left = b.x + 228;
  const gap = 8;
  const w = (b.w - 228 - 20 - gap * (panes - 1)) / panes;
  const h = Math.min(58, b.h - 28);
  for (let i = 0; i < panes; i++) {
    const x = left + i * (w + gap);
    ctx.fillStyle = 'rgba(27, 35, 80, 0.14)';
    roundRectPath(ctx, x, mid - h / 2, w, h, 12);
    ctx.fill();
    const span = FEVER_STEPS[i + 1] - FEVER_STEPS[i];
    const k = Math.max(0, Math.min(1, (run.meter - FEVER_STEPS[i]) / span));
    if (k > 0) {
      ctx.fillStyle = FEVER_COLORS[i + 1];
      roundRectPath(ctx, x, mid - h / 2, Math.max(16, w * k), h, 12);
      ctx.fill();
    }
    // What each pane is worth, once it is full.
    text(ctx, `×${FEVER_MULTIPLIERS[i + 1]}`, x + w / 2, mid + 11, {
      size: 30,
      align: 'center',
      color: k >= 1 ? '#ffffff' : NAVY,
      outline: k >= 1,
    });
  }
}

let painted: { key: string; layer: Layer } | null = null;

/**
 * The fever pipe across the top of an upright tank: a pane for each level. It
 * only changes with the meter, so it is painted once and blitted.
 */
export function drawFeverGauge(ctx: Ctx, run: BubbleRun, b: Gauge): void {
  const key = [run.meter, b.h, getPlayerSettings().highContrast].join();
  if (painted?.key !== key) {
    const layer = makeLayer(b.w + 8, b.h + 8, into => {
      into.translate(-b.x, -b.y);
      paintGauge(into, run, b);
    });
    painted = { key, layer };
  }
  blit(ctx, painted.layer, b.x, b.y);
}

/** The tank's frame burns while the fever lasts. In tank coordinates. */
export function drawFeverFrame(ctx: Ctx, level: number, time: number): void {
  if (!level) return;
  const color = FEVER_COLORS[level];
  const x = WALL_L - 8;
  const w = WALL_R - WALL_L + 16;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.22 + level * 0.04;
  ctx.lineWidth = 12 + level * 3;
  roundRectPath(ctx, x, 6, w, 510, 16);
  ctx.stroke();
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = 3;
  ctx.stroke();
  if (!getPlayerSettings().reducedMotion) {
    // Little bubbles boiling up the glass.
    const n = 4 + level * 3;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const k = (time * (0.28 + (i % 4) * 0.07) + i * 0.37) % 1;
      const side = i % 2 ? x + 3 : x + w - 3;
      const cx = side + Math.sin(time * 5 + i) * 4;
      // They shrink to nothing as they reach the top.
      const r = (2.5 + (i % 3) * 1.4) * Math.min(1, (1 - k) * 2);
      ctx.moveTo(cx + r, 510 - k * 500);
      ctx.arc(cx, 510 - k * 500, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------ last bubble

/** Light and a rush of bubbles behind the card. `age` is since the tank emptied. */
export function drawLastBubble(ctx: Ctx, art: BubbleArt, age: number): void {
  const calm = getPlayerSettings().reducedMotion;
  const grow = calm ? 1 : Math.min(1, age / 0.35);
  const turn = calm ? 0 : age * 0.35;
  ctx.save();
  ctx.globalAlpha = 0.3 * Math.min(1, age * 6);
  ctx.fillStyle = '#ffd86a';
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = turn + (i / 14) * Math.PI * 2;
    ctx.moveTo(400, 248);
    ctx.arc(400, 248, 236 * grow, a, a + 0.2);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
  if (calm || age > 2.4) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (2.4 - age) * 1.6);
  for (let i = 0; i < 24; i++) {
    const speed = 210 + ((i * 53) % 170);
    const y = LINE_Y - (age * speed - ((i * 37) % 120));
    // They stay behind the glass: nothing strays onto the dish below.
    if (y < 20 || y > LINE_Y - 12) continue;
    const x = WALL_L + 24 + ((i * 131) % (WALL_R - WALL_L - 48));
    const size = 0.4 + ((i * 7) % 6) / 10;
    art.draw(ctx, COLORS[i % COLORS.length], x + Math.sin(age * 5 + i) * 8, y, {
      scaleX: size,
      scaleY: size,
    });
  }
  ctx.restore();
}
