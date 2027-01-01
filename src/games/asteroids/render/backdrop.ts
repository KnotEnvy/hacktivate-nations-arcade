// Behind the beam: the tube's glass, a dim vector scene for the kind of sector
// being flown, and stars that slide as the ship drifts. The scene is painted
// once per sector and stays faint, so nothing in it can be taken for a thing
// that hurts: no closed rock shapes, no dots that move like shots.
import { createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { VIEW } from '../data/constants';
import { waveDef, type WaveKind } from '../data/waves';
import type { World } from '../sim/world';
import type { Rect } from '../ui/layout';
import type { Ctx } from './beam';
import { toScreen, type Layout } from './layout';

interface Theme {
  /** The scene's line colour, as "r, g, b". */
  line: string;
  /** The glass at its middle and at its edge of glow. */
  core: string;
  rim: string;
}

const THEMES: Record<WaveKind, Theme> = {
  field: { line: '93, 255, 160', core: '#072016', rim: '#030b08' },
  shower: { line: '110, 190, 255', core: '#07172a', rim: '#030811' },
  patrol: { line: '200, 135, 255', core: '#160c2a', rim: '#080511' },
  monolith: { line: '150, 180, 255', core: '#0d1428', rim: '#05070f' },
  crystal: { line: '120, 245, 240', core: '#062125', rim: '#020c0f' },
  mines: { line: '255, 128, 108', core: '#240e0c', rim: '#0e0505' },
  well: { line: '160, 145, 255', core: '#110d2c', rim: '#060413' },
  swarm: { line: '180, 255, 120', core: '#14200a', rim: '#080c04' },
  mothership: { line: '255, 115, 220', core: '#250a22', rim: '#0f040e' },
};

const TAU = Math.PI * 2;

type Point = [number, number];

function path(ctx: Ctx, points: Point[], closed = false): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (closed) ctx.closePath();
}

const ring = (x: number, y: number, r: number, n: number, turn = 0): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * TAU;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });

function ellipse(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  tilt = 0,
  from = 0,
  to = TAU
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, tilt, from, to);
  ctx.stroke();
}

/** A soft glow and a stroke in the sector's colour. */
function pen(ctx: Ctx, rgb: string, alpha: number, width = 1.4): void {
  ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
  ctx.lineWidth = width;
}

function halo(ctx: Ctx, x: number, y: number, r: number, rgb: string, a = 0.1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb}, ${a})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A far world drawn as the monitor would draw it: parallels and meridians. */
function globe(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  rgb: string,
  tilt: number,
  ringed = false
): void {
  halo(ctx, x, y, r * 1.7, rgb, 0.09);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  pen(ctx, rgb, 0.3, 1.8);
  ellipse(ctx, 0, 0, r, r);
  pen(ctx, rgb, 0.15);
  for (const lat of [-0.7, -0.36, 0, 0.36, 0.7]) {
    const rx = r * Math.sqrt(1 - lat * lat);
    ellipse(ctx, 0, r * lat, rx, rx * 0.22);
  }
  for (const lon of [0.18, 0.52, 0.82]) ellipse(ctx, 0, 0, r * lon, r);
  if (ringed) {
    pen(ctx, rgb, 0.24, 2);
    ellipse(ctx, 0, 0, r * 1.75, r * 0.42, 0, -0.35, Math.PI + 0.35);
    pen(ctx, rgb, 0.14);
    ellipse(ctx, 0, 0, r * 1.5, r * 0.36, 0, -0.35, Math.PI + 0.35);
  }
  ctx.restore();
}

/** Each kind of sector, painted into the field's rectangle on the canvas. */
const SCENES: Record<
  WaveKind,
  (ctx: Ctx, f: Rect, rgb: string, well: Point | null) => void
> = {
  field(ctx, f, rgb) {
    const u = Math.min(f.w, f.h);
    globe(ctx, f.x + f.w * 0.76, f.y + f.h * 0.28, u * 0.19, rgb, -0.4);
    globe(ctx, f.x + f.w * 0.13, f.y + f.h * 0.84, u * 0.06, rgb, 0.5);
    pen(ctx, rgb, 0.08);
    ctx.setLineDash([3, 11]);
    ellipse(ctx, f.x + f.w * 0.76, f.y + f.h * 0.28, u * 0.42, u * 0.12, -0.4);
    ctx.setLineDash([]);
  },
  shower(ctx, f, rgb) {
    const u = Math.min(f.w, f.h);
    globe(ctx, f.x + f.w * 0.18, f.y + f.h * 0.78, u * 0.15, rgb, 0.45, true);
    const rng = createRng(12);
    for (let i = 0; i < 26; i++) {
      const x = f.x + rng() * f.w;
      const y = f.y + rng() * f.h;
      const long = 40 + rng() * 120;
      const g = ctx.createLinearGradient(x, y, x + long, y + long * 0.4);
      g.addColorStop(0, `rgba(${rgb}, 0)`);
      g.addColorStop(1, `rgba(${rgb}, 0.2)`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.2;
      path(ctx, [
        [x, y],
        [x + long, y + long * 0.4],
      ]);
      ctx.stroke();
    }
  },
  patrol(ctx, f, rgb) {
    const u = Math.min(f.w, f.h);
    const x = f.x + f.w * 0.72;
    const y = f.y + f.h * 0.3;
    halo(ctx, x, y, u * 0.42, rgb);
    pen(ctx, rgb, 0.24, 1.8);
    path(ctx, ring(x, y, u * 0.19, 8, Math.PI / 8), true);
    ctx.stroke();
    path(ctx, ring(x, y, u * 0.155, 8, Math.PI / 8), true);
    ctx.stroke();
    pen(ctx, rgb, 0.14);
    for (const [px, py] of ring(x, y, u * 0.155, 8, Math.PI / 8)) {
      path(ctx, [
        [x + (px - x) * 0.3, y + (py - y) * 0.3],
        [px, py],
      ]);
      ctx.stroke();
    }
    path(ctx, ring(x, y, u * 0.047, 8), true);
    ctx.stroke();
    ctx.setLineDash([14, 12]);
    ellipse(ctx, x, y, u * 0.46, u * 0.15, -0.25);
    ctx.setLineDash([]);
  },
  monolith(ctx, f, rgb) {
    const u = Math.min(f.w, f.h);
    const x = f.x + f.w / 2;
    const y = f.y + f.h / 2;
    halo(ctx, x, y, u * 0.55, rgb, 0.08);
    for (let k = 1; k <= 7; k++) {
      pen(ctx, rgb, 0.2 - k * 0.018);
      path(ctx, ring(x, y, u * 0.1 * k, 6, k * 0.14), true);
      ctx.stroke();
    }
  },
  crystal(ctx, f, rgb) {
    const rng = createRng(5);
    const stars: Point[] = Array.from({ length: 34 }, () => [
      f.x + 20 + rng() * (f.w - 40),
      f.y + 20 + rng() * (f.h - 40),
    ]);
    pen(ctx, rgb, 0.13, 1);
    stars.forEach(([x, y], i) => {
      const near = stars
        .map((s, j) => ({ j, d: Math.hypot(s[0] - x, s[1] - y) }))
        .filter(o => o.j > i && o.d < 210)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      for (const { j } of near) {
        path(ctx, [[x, y], stars[j]]);
        ctx.stroke();
      }
    });
    pen(ctx, rgb, 0.32);
    stars.forEach(([x, y], i) => {
      const r = i % 5 ? 3 : 7;
      path(ctx, ring(x, y, r, 4), true);
      ctx.stroke();
    });
  },
  mines(ctx, f, rgb) {
    const x = f.x + f.w / 2;
    const y = f.y + f.h / 2;
    const reach = Math.hypot(f.w, f.h) / 2;
    halo(ctx, x, y, reach * 0.7, rgb, 0.07);
    pen(ctx, rgb, 0.13, 1.2);
    for (let r = 70; r < reach; r += 74) ellipse(ctx, x, y, r, r);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      path(ctx, [
        [x + Math.cos(a) * 44, y + Math.sin(a) * 44],
        [x + Math.cos(a) * reach, y + Math.sin(a) * reach],
      ]);
      ctx.stroke();
    }
    pen(ctx, rgb, 0.28);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      const r = 292;
      const long = i % 6 ? 6 : 14;
      path(ctx, [
        [x + Math.cos(a) * r, y + Math.sin(a) * r],
        [x + Math.cos(a) * (r + long), y + Math.sin(a) * (r + long)],
      ]);
      ctx.stroke();
    }
  },
  well(ctx, f, rgb, well) {
    const [wx, wy] = well ?? [f.x + f.w / 2, f.y + f.h / 2];
    // Space itself, bent toward the hole: a grid that sags into it.
    const bend = (x: number, y: number): Point => {
      const d = Math.hypot(wx - x, wy - y) || 1;
      const pull = Math.min(d * 0.82, 130 * Math.exp(-d / 190));
      return [x + ((wx - x) / d) * pull, y + ((wy - y) / d) * pull];
    };
    halo(ctx, wx, wy, 260, rgb, 0.12);
    pen(ctx, rgb, 0.17, 1.2);
    const step = 50;
    for (let x = f.x - step; x <= f.x + f.w + step; x += step) {
      const line: Point[] = [];
      for (let y = f.y - step; y <= f.y + f.h + step; y += 14) {
        line.push(bend(x, y));
      }
      path(ctx, line);
      ctx.stroke();
    }
    for (let y = f.y - step; y <= f.y + f.h + step; y += step) {
      const line: Point[] = [];
      for (let x = f.x - step; x <= f.x + f.w + step; x += 14) {
        line.push(bend(x, y));
      }
      path(ctx, line);
      ctx.stroke();
    }
  },
  swarm(ctx, f, rgb) {
    const x = f.x + f.w / 2;
    const y = f.y + f.h / 2;
    const u = Math.min(f.w, f.h);
    halo(ctx, x, y, u * 0.6, rgb, 0.07);
    for (const [rx, ry, dash, a] of [
      [0.62, 0.2, 3, 0.34],
      [0.7, 0.25, 14, 0.15],
      [0.8, 0.31, 2, 0.24],
      [0.5, 0.14, 24, 0.12],
    ]) {
      pen(ctx, rgb, a, 2);
      ctx.setLineDash([dash, 12]);
      ellipse(ctx, x, y, u * rx, u * ry, -0.38);
    }
    ctx.setLineDash([]);
    globe(ctx, x, y, u * 0.09, rgb, -0.38);
  },
  mothership(ctx, f, rgb) {
    const horizon = f.y + f.h * 0.6;
    const x = f.x + f.w / 2;
    const u = Math.min(f.w, f.h);
    halo(ctx, x, f.y + f.h * 0.22, u * 0.55, rgb, 0.1);
    // a floor running to the horizon
    pen(ctx, rgb, 0.22, 1.2);
    for (let k = 0; k < 10; k++) {
      const y = horizon + (f.y + f.h - horizon) * (k / 9) ** 1.8;
      path(ctx, [
        [f.x, y],
        [f.x + f.w, y],
      ]);
      ctx.stroke();
    }
    for (let i = -9; i <= 9; i++) {
      path(ctx, [
        [x + i * 18, horizon],
        [x + i * 130, f.y + f.h],
      ]);
      ctx.stroke();
    }
    pen(ctx, rgb, 0.18);
    ctx.setLineDash([22, 14]);
    ellipse(ctx, x, f.y + f.h * 0.22, u * 0.4, u * 0.1);
    ctx.setLineDash([]);
  },
};

/** The field's corners, and the edges things wrap across. */
function frame(ctx: Ctx, f: Rect, rgb: string, edge = 0.2): void {
  pen(ctx, rgb, edge, 1.5);
  ctx.setLineDash([2, 10]);
  ctx.strokeRect(f.x + 1, f.y + 1, f.w - 2, f.h - 2);
  ctx.setLineDash([]);
  pen(ctx, rgb, 0.75, 3);
  const long = 28;
  for (const [x, y, dx, dy] of [
    [f.x, f.y, 1, 1],
    [f.x + f.w, f.y, -1, 1],
    [f.x, f.y + f.h, 1, -1],
    [f.x + f.w, f.y + f.h, -1, -1],
  ]) {
    path(ctx, [
      [x + dx * 1.5, y + dy * long],
      [x + dx * 1.5, y + dy * 1.5],
      [x + dx * long, y + dy * 1.5],
    ]);
    ctx.stroke();
  }
}

function paintScene(
  ctx: Ctx,
  layout: Layout,
  kind: WaveKind,
  well: Point | null
): void {
  const theme = THEMES[kind];
  const { field: f } = layout;
  const cx = f.x + f.w / 2;
  const cy = f.y + f.h / 2;
  ctx.fillStyle = '#010302';
  ctx.fillRect(0, 0, layout.w, layout.h);
  const g = ctx.createRadialGradient(
    cx,
    cy,
    40,
    cx,
    cy,
    Math.max(f.w, f.h) * 0.68
  );
  g.addColorStop(0, theme.core);
  g.addColorStop(0.65, theme.rim);
  g.addColorStop(1, '#010302');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, layout.w, layout.h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(f.x, f.y, f.w, f.h);
  ctx.clip();
  // the graticule
  ctx.fillStyle = `rgba(${theme.line}, 0.15)`;
  for (let x = f.x + 40; x < f.x + f.w; x += 40) {
    for (let y = f.y + 20; y < f.y + f.h; y += 40) ctx.fillRect(x, y, 1, 1);
  }
  // far off: clouds of the sector's colour and stars that never move
  const rng = createRng(kind.length * 31 + kind.charCodeAt(0));
  const reach = Math.min(f.w, f.h);
  for (let i = 0; i < 3; i++) {
    const x = f.x + f.w * (0.1 + rng() * 0.8);
    const y = f.y + f.h * ((i + 0.2 + rng() * 0.6) / 3);
    halo(ctx, x, y, reach * (0.24 + rng() * 0.2), theme.line, 0.075);
  }
  ctx.fillStyle = 'rgba(210, 230, 255, 0.2)';
  for (let i = 0; i < 130; i++) {
    ctx.fillRect(f.x + rng() * f.w, f.y + rng() * f.h, 1, 1);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  SCENES[kind](ctx, f, theme.line, well);
  ctx.restore();
  frame(ctx, f, theme.line);
}

interface Star {
  x: number;
  y: number;
}

/** A sheet of stars: the nearer it is, the faster it slides and the brighter. */
interface Sheet {
  depth: number;
  size: number;
  color: string;
  stars: Star[];
}

const SHEETS: Array<[count: number, depth: number, size: number, a: number]> = [
  [34, 0.18, 1.4, 0.32],
  [22, 0.45, 2, 0.47],
  [10, 1, 3, 0.64],
];

export class Backdrop {
  private canvas: HTMLCanvasElement | null = null;
  private key = '';
  private readonly sheets: Sheet[];
  private slideX = 0;
  private slideY = 0;

  constructor() {
    const rng = createRng(7);
    this.sheets = SHEETS.map(([count, depth, size, alpha]) => ({
      depth,
      size,
      color: `rgba(200, 245, 255, ${alpha})`,
      stars: Array.from({ length: count }, () => ({
        x: rng() * VIEW.w,
        y: rng() * VIEW.h,
      })),
    }));
  }

  /** Stars slide against the ship's drift, the nearer ones further, and never
   * quite stand still. */
  update(dt: number, world: World): void {
    if (getPlayerSettings().reducedMotion) return;
    const p = world.ship;
    if (!p.alive) return;
    this.slideX -= (p.vx * 0.07 + 5) * dt;
    this.slideY -= (p.vy * 0.07 - 2) * dt;
  }

  /** Paints over the whole canvas: the base every frame is built on. */
  draw(ctx: Ctx, layout: Layout, world: World): void {
    if (getPlayerSettings().highContrast) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, layout.w, layout.h);
      // the field's edge stays marked: things wrap across it
      frame(ctx, layout.field, '255, 255, 255', 0.6);
      return;
    }
    const kind = waveDef(world.wave).kind;
    const layer = this.layer(ctx, layout, kind, world);
    if (layer) ctx.drawImage(layer, 0, 0, layout.w, layout.h);
    else {
      ctx.fillStyle = THEMES[kind].rim;
      ctx.fillRect(0, 0, layout.w, layout.h);
    }
    this.drawStars(ctx, layout);
  }

  private drawStars(ctx: Ctx, layout: Layout): void {
    const wrap = (v: number, by: number) => ((v % by) + by) % by;
    for (const sheet of this.sheets) {
      // one fill for the whole sheet
      ctx.beginPath();
      for (const s of sheet.stars) {
        const x = wrap(s.x + this.slideX * sheet.depth, VIEW.w);
        const y = wrap(s.y + this.slideY * sheet.depth, VIEW.h);
        const at = toScreen(layout, x, y);
        ctx.rect(at.x, at.y, sheet.size, sheet.size);
      }
      ctx.fillStyle = sheet.color;
      ctx.fill();
    }
  }

  private layer(
    ctx: Ctx,
    layout: Layout,
    kind: WaveKind,
    world: World
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const scale = deviceScale(ctx);
    const at = world.well && toScreen(layout, world.well.x, world.well.y);
    const well: Point | null = at ? [at.x, at.y] : null;
    const key = `${kind}:${layout.h}:${scale}:${well?.map(Math.round) ?? ''}`;
    if (key === this.key && this.canvas) return this.canvas;
    const canvas = this.canvas ?? document.createElement('canvas');
    canvas.width = Math.round(layout.w * scale);
    canvas.height = Math.round(layout.h * scale);
    const own = canvas.getContext('2d');
    if (!own) return null;
    own.save();
    own.scale(scale, scale);
    paintScene(own, layout, kind, well);
    own.restore();
    this.canvas = canvas;
    this.key = key;
    return canvas;
  }
}

/** Device pixels per canvas unit, so the scene's fine lines land sharp. */
function deviceScale(ctx: Ctx): number {
  const proto =
    typeof CanvasRenderingContext2D === 'undefined'
      ? null
      : CanvasRenderingContext2D.prototype;
  const m = proto?.getTransform?.call(ctx);
  if (!m) return 1;
  const scale = Math.hypot(m.a, m.b);
  return Math.min(2, Math.max(1, Math.round(scale * 4) / 4)) || 1;
}
