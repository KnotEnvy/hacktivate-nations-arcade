// The parts of a hole that never move, painted once per hole into a cache.

import { createRng } from '@/games/shared/fx/juice';
import { RAIL_R } from '../logic/physics';
import type { Hole, Rect, Vec } from '../logic/types';
import { drawProp } from './props';
import { THEMES, type Theme } from './themes';
import { lean, VIEW_W, WIDE_VIEW, type GolfView } from './view';

type Ctx = CanvasRenderingContext2D;

export const trace = (ctx: Ctx, poly: readonly Vec[]): void => {
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.closePath();
};

/** A blob through the polygon's edge midpoints, so ponds and bunkers look natural. */
export const traceSoft = (ctx: Ctx, poly: readonly Vec[]): void => {
  const mid = (a: Vec, b: Vec) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const start = mid(poly[poly.length - 1], poly[0]);
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  for (let i = 0; i < poly.length; i++) {
    const m = mid(poly[i], poly[(i + 1) % poly.length]);
    ctx.quadraticCurveTo(poly[i].x, poly[i].y, m.x, m.y);
  }
  ctx.closePath();
};

export function greensPath(ctx: Ctx, hole: Hole): void {
  ctx.beginPath();
  for (const poly of hole.greens) {
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
    ctx.closePath();
  }
}

function distToPoly(x: number, y: number, poly: readonly Vec[]): number {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const b = poly[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * k, y - a.y - dy * k));
    if (b.y > y !== a.y > y && x < ((a.x - b.x) * (y - b.y)) / (a.y - b.y) + b.x) inside = !inside;
  }
  return inside ? -best : best;
}

export function makeLayer(width: number, height: number, scale: number): { canvas: HTMLCanvasElement; ctx: Ctx } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform?.(scale, 0, 0, scale, 0, 0);
  return { canvas, ctx };
}

/** Ground flock and props round the course, softened like a tilt-shift photo. */
function paintSurround(ctx: Ctx, hole: Hole, theme: Theme, seed: number, view: GolfView): void {
  const rng = createRng(seed);
  const H = view.height;
  // A taller table wants the same thickness of scenery on it.
  const more = H / 600;
  ctx.fillStyle = theme.ground;
  ctx.fillRect(0, 0, 800, H);
  for (let i = 0; i < Math.round(90 * more); i++) {
    ctx.fillStyle = i % 2 ? theme.groundAlt : theme.ground;
    ctx.beginPath();
    ctx.ellipse(rng() * 800, rng() * H, 20 + rng() * 50, 12 + rng() * 24, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = theme.speck;
  for (let i = 0; i < Math.round(2600 * more); i++) ctx.fillRect(rng() * 800, rng() * H, 2, 2);
  // Scatter props wherever the felt leaves room, far ones first.
  const greens = hole.greens.map(g => g.map(v => view.at(v.x, v.y)));
  const grow = view.tall ? 1.3 : 1;
  const placed: { x: number; y: number; s: number }[] = [];
  for (let i = 0; i < 900 * more && placed.length < 60 * more; i++) {
    const x = rng() * 800;
    const y = 56 + rng() * (H - 40);
    const s = (11 + rng() * (i < 250 * more ? 24 : 9)) * grow;
    const clear = greens.every(g => distToPoly(x, y - s * 0.5, g) > s * 0.95 + 10 * grow && distToPoly(x, y, g) > s * 0.6 + 9 * grow);
    if (!clear || placed.some(p => Math.hypot(p.x - x, p.y - y) < (p.s + s) * 1.05)) continue;
    placed.push({ x, y, s });
  }
  placed.sort((a, b) => a.y - b.y);
  placed.forEach(p => {
    const kind = theme.props[Math.floor(rng() * theme.props.length)];
    drawProp(ctx, kind, p.x, p.y, p.s, theme, rng);
  });
}

/** Blurs the top and bottom of the surround, the tilt-shift look. */
function tiltShift(layer: HTMLCanvasElement, ctx: Ctx, H: number): void {
  const soft = makeLayer(200, H / 4, 1);
  const masked = makeLayer(800, H, 1);
  if (!soft || !masked) return;
  soft.ctx.imageSmoothingEnabled = true;
  soft.ctx.drawImage(layer, 0, 0, 200, H / 4);
  masked.ctx.imageSmoothingEnabled = true;
  masked.ctx.drawImage(soft.canvas, 0, 0, 800, H);
  masked.ctx.globalCompositeOperation = 'destination-in';
  const g = masked.ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.2, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.34, 'rgba(0,0,0,0)');
  g.addColorStop(0.72, 'rgba(0,0,0,0)');
  g.addColorStop(0.9, 'rgba(0,0,0,0.9)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  masked.ctx.fillStyle = g;
  masked.ctx.fillRect(0, 0, 800, H);
  ctx.drawImage(masked.canvas, 0, 0, 800, H);
}

function paintFelt(ctx: Ctx, hole: Hole, theme: Theme, seed: number, turned: boolean): void {
  const rng = createRng(seed + 7);
  // The course is a raised model: a deep soft shadow, then its wooden plinth.
  ctx.save();
  ctx.translate(...lean(turned, 12, 16));
  greensPath(ctx, hole);
  ctx.lineWidth = RAIL_R * 2 + 6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(30, 18, 6, 0.28)';
  ctx.fillStyle = 'rgba(30, 18, 6, 0.28)';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  greensPath(ctx, hole);
  ctx.fillStyle = theme.felt;
  ctx.fill();
  ctx.clip();
  // Mown stripes and felt nap.
  ctx.fillStyle = theme.feltAlt;
  ctx.save();
  ctx.translate(400, 300);
  ctx.rotate(-0.32);
  for (let x = -600; x < 600; x += 56) ctx.fillRect(x, -500, 28, 1000);
  ctx.restore();
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(rng() * 800, rng() * 600, 1.5, 1.5);
  }
  // Rails shade the felt just inside them.
  greensPath(ctx, hole);
  ctx.strokeStyle = 'rgba(0, 30, 10, 0.18)';
  ctx.lineWidth = 34;
  ctx.stroke();
  ctx.lineWidth = 22;
  ctx.stroke();
  ctx.restore();
}

function paintSlopes(ctx: Ctx, hole: Hole, turned: boolean): void {
  ctx.save();
  greensPath(ctx, hole);
  ctx.clip();
  for (const s of hole.slopes ?? []) {
    if (s.kind === 'mound') {
      // Lit from the upper left: a mound shines there, a bowl on the far side.
      const up = s.push > 0 ? -1 : 1;
      const k = Math.min(1, Math.abs(s.push) / 130);
      const [lx, ly] = lean(turned, up * s.r * 0.35, up * s.r * 0.35);
      const g = ctx.createRadialGradient(s.x + lx, s.y + ly, 2, s.x, s.y, s.r);
      g.addColorStop(0, `rgba(255, 255, 210, ${0.42 * k})`);
      g.addColorStop(0.55, `rgba(255, 255, 210, ${0.1 * k})`);
      g.addColorStop(1, 'rgba(255, 255, 210, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      const [dx, dy] = lean(turned, up * s.r, up * s.r);
      const d = ctx.createRadialGradient(s.x - dx * 0.4, s.y - dy * 0.4, 2, s.x - dx * 0.2, s.y - dy * 0.2, s.r);
      d.addColorStop(0, `rgba(0, 28, 20, ${0.4 * k})`);
      d.addColorStop(1, 'rgba(0, 28, 20, 0)');
      ctx.fillStyle = d;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      // Contour rings, so height reads without relying on shade alone.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.5;
      for (const f of [0.34, 0.66, 0.96]) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * f, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      const len = Math.hypot(s.gx, s.gy) || 1;
      const ux = s.gx / len;
      const uy = s.gy / len;
      const cx = s.rect.x + s.rect.w / 2;
      const cy = s.rect.y + s.rect.h / 2;
      const half = (Math.abs(ux) * s.rect.w + Math.abs(uy) * s.rect.h) / 2;
      const g = ctx.createLinearGradient(cx - ux * half, cy - uy * half, cx + ux * half, cy + uy * half);
      g.addColorStop(0, 'rgba(255, 255, 200, 0.3)');
      g.addColorStop(1, 'rgba(0, 28, 20, 0.32)');
      ctx.fillStyle = g;
      ctx.fillRect(s.rect.x, s.rect.y, s.rect.w, s.rect.h);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(s.rect.x, s.rect.y, s.rect.w, s.rect.h);
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

function paintPatches(ctx: Ctx, hole: Hole, theme: Theme, seed: number): void {
  const rng = createRng(seed + 19);
  ctx.save();
  greensPath(ctx, hole);
  ctx.clip();
  for (const patch of hole.patches ?? []) {
    if (patch.kind === 'water') {
      traceSoft(ctx, patch.poly);
      ctx.lineWidth = 12;
      ctx.strokeStyle = theme.night ? '#53617a' : '#c9b489';
      ctx.stroke();
      ctx.fillStyle = theme.night ? '#1c4a7c' : '#2f97c9';
      ctx.fill();
      ctx.save();
      ctx.clip();
      traceSoft(ctx, patch.poly);
      ctx.lineWidth = 30;
      ctx.strokeStyle = 'rgba(8, 45, 90, 0.35)';
      ctx.stroke();
      ctx.restore();
    } else if (patch.kind === 'sand') {
      traceSoft(ctx, patch.poly);
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#b9934e';
      ctx.stroke();
      ctx.fillStyle = '#f2d28c';
      ctx.fill();
      ctx.save();
      ctx.clip();
      const xs = patch.poly.map(v => v.x);
      const ys = patch.poly.map(v => v.y);
      const x0 = Math.min(...xs);
      const y0 = Math.min(...ys);
      const w = Math.max(...xs) - x0;
      const h = Math.max(...ys) - y0;
      for (let i = 0; i < w * h * 0.05; i++) {
        ctx.fillStyle = i % 3 ? '#d9b263' : '#fff0c4';
        ctx.fillRect(x0 + rng() * w, y0 + rng() * h, 2, 2);
      }
      // Rake lines say "slow" even without the colour.
      ctx.strokeStyle = 'rgba(150, 110, 40, 0.4)';
      ctx.lineWidth = 1.5;
      for (let y = y0 + 8; y < y0 + h; y += 11) {
        ctx.beginPath();
        for (let x = x0; x <= x0 + w; x += 10) ctx.lineTo(x, y + Math.sin(x / 13) * 3);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      traceSoft(ctx, patch.poly);
      ctx.fillStyle = '#cdeefd';
      ctx.fill();
    }
  }
  ctx.restore();
}

const plank = (ctx: Ctx, b: Rect, turned: boolean) => {
  const [sx, sy] = lean(turned, 5, 9);
  ctx.fillStyle = 'rgba(10, 40, 60, 0.35)';
  ctx.fillRect(b.x + sx, b.y + sy, b.w, b.h);
  ctx.fillStyle = '#c98f55';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  for (let x = b.x; x < b.x + b.w; x += 18) {
    ctx.fillStyle = 'rgba(80, 45, 15, 0.45)';
    ctx.fillRect(x, b.y, 2, b.h);
    ctx.fillStyle = 'rgba(255, 230, 190, 0.35)';
    ctx.fillRect(x + 2, b.y, 2, b.h);
  }
  ctx.fillStyle = '#8a5a2e';
  ctx.fillRect(b.x, b.y - 2, b.w, 4);
  ctx.fillRect(b.x, b.y + b.h - 2, b.w, 4);
};

/** A painted wooden bar between two points. */
export function paintBar(ctx: Ctx, a: Vec, b: Vec, r: number, theme: Theme, turned = false): void {
  ctx.lineCap = 'round';
  const line = (sx: number, sy: number, w: number, c: string) => {
    const [dx, dy] = lean(turned, sx, sy);
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a.x + dx, a.y + dy);
    ctx.lineTo(b.x + dx, b.y + dy);
    ctx.stroke();
  };
  line(5, 8, r * 2, 'rgba(20, 20, 0, 0.25)');
  line(0, 2, r * 2, theme.railDark);
  line(0, -1, r * 2 - 2, theme.rail);
  line(-1, -r * 0.45, Math.max(2, r * 0.5), theme.railLight);
}

export function paintCourse(
  hole: Hole,
  index: number,
  scale: number,
  view: GolfView = WIDE_VIEW
): HTMLCanvasElement | null {
  const theme = THEMES[hole.theme];
  const layer = makeLayer(VIEW_W, view.height, scale);
  if (!layer) return null;
  const { ctx } = layer;
  const seed = 300 + index * 41;
  const turned = view.tall;
  paintSurround(ctx, hole, theme, seed, view);
  tiltShift(layer.canvas, ctx, view.height);
  // The course itself is painted in its own units, turned on a tall table.
  ctx.save();
  view.enter(ctx);
  paintFelt(ctx, hole, theme, seed, turned);
  paintSlopes(ctx, hole, turned);
  paintPatches(ctx, hole, theme, seed);
  for (const b of hole.bridges ?? []) plank(ctx, b, turned);

  // Outer rails.
  ctx.lineJoin = 'round';
  greensPath(ctx, hole);
  ctx.save();
  ctx.translate(...lean(turned, 0, 3));
  ctx.strokeStyle = theme.railDark;
  ctx.lineWidth = RAIL_R * 2 + 2;
  greensPath(ctx, hole);
  ctx.stroke();
  ctx.restore();
  greensPath(ctx, hole);
  ctx.strokeStyle = theme.rail;
  ctx.lineWidth = RAIL_R * 2;
  ctx.stroke();
  ctx.save();
  ctx.translate(...lean(turned, -1, -2.5));
  greensPath(ctx, hole);
  ctx.strokeStyle = theme.railLight;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();
  // Screw heads at the corners.
  for (const poly of hole.greens) {
    for (const v of poly) {
      ctx.fillStyle = theme.railDark;
      ctx.beginPath();
      ctx.arc(v.x, v.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const wall of hole.walls ?? []) {
    paintBar(ctx, wall.a, wall.b, wall.r, theme, turned);
    if (wall.low) {
      // Hazard chevrons mark a kerb a flying ball clears.
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      const len = Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y);
      for (let d = 12; d < len; d += 22) {
        const x = wall.a.x + ((wall.b.x - wall.a.x) * d) / len;
        const y = wall.a.y + ((wall.b.y - wall.a.y) * d) / len;
        ctx.beginPath();
        ctx.moveTo(x - 5, y - 3);
        ctx.lineTo(x, y + 3);
        ctx.lineTo(x + 5, y - 3);
        ctx.stroke();
      }
    }
  }

  for (const jump of hole.jumps ?? []) {
    const r = jump.rect;
    ctx.fillStyle = 'rgba(0, 25, 10, 0.3)';
    const [jx, jy] = lean(turned, 7, 7);
    ctx.fillRect(r.x + jx, r.y + jy, r.w, r.h);
    const g = ctx.createLinearGradient(r.x, 0, r.x + r.w, 0);
    g.addColorStop(0, '#b9772e');
    g.addColorStop(1, '#ffd36b');
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const x = r.x + 9 + i * 14;
      ctx.beginPath();
      ctx.moveTo(x, r.y + 9);
      ctx.lineTo(x + 10, r.y + r.h / 2);
      ctx.lineTo(x, r.y + r.h - 9);
      ctx.stroke();
    }
  }

  // Tee mat.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  const [tx, ty] = lean(turned, 3, 3);
  ctx.fillRect(hole.tee.x - 20 + tx, hole.tee.y - 20 + ty, 38, 40);
  ctx.fillStyle = '#2c3540';
  ctx.fillRect(hole.tee.x - 20, hole.tee.y - 20, 38, 40);
  ctx.fillStyle = '#4a5564';
  for (let i = -15; i <= 12; i += 9) for (let j = -15; j <= 15; j += 10) ctx.fillRect(hole.tee.x + i, hole.tee.y + j, 3, 3);

  ctx.restore();

  // Warm afternoon sun from the upper left, and a soft vignette.
  const reach = Math.max(760, view.height * 1.1);
  const sun = ctx.createRadialGradient(120, 40, 10, 200, 100, reach);
  sun.addColorStop(0, theme.night ? 'rgba(120, 150, 255, 0.16)' : 'rgba(255, 236, 170, 0.3)');
  sun.addColorStop(0.55, 'rgba(255, 220, 150, 0)');
  sun.addColorStop(1, theme.night ? 'rgba(4, 6, 24, 0.5)' : 'rgba(60, 25, 0, 0.26)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 800, view.height);
  return layer.canvas;
}
