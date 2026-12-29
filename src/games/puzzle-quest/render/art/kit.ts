// Brushes for marginalia: flat tempera shapes, a brown ink outline and fine
// white flourishes, the way book painters finished a beast.

import { INK } from '../theme';

export type Ctx = CanvasRenderingContext2D;
export type Pt = readonly [number, number];
export type Mood = 'calm' | 'attack' | 'hurt';
export type Painter = (c: Ctx, mood: Mood) => void;

/** A smooth curve through every point (Catmull-Rom as cubic Béziers). */
export function trace(c: Ctx, pts: readonly Pt[], closed: boolean): void {
  const n = pts.length;
  const at = (i: number): Pt =>
    closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  c.moveTo(pts[0][0], pts[0][1]);
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    c.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1]
    );
  }
  if (closed) c.closePath();
}

const outline = (c: Ctx, width: number, color = INK) => {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.stroke();
};

/** A soft filled shape with an ink edge. */
export function blob(c: Ctx, pts: readonly Pt[], fill: string, edge = 1.8): void {
  c.beginPath();
  trace(c, pts, true);
  c.fillStyle = fill;
  c.fill();
  if (edge) outline(c, edge);
}

/** A hard-edged shape, for blades, horns and cloth. */
export function poly(c: Ctx, pts: readonly Pt[], fill: string, edge = 1.8): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (edge) outline(c, edge);
}

export function curve(c: Ctx, pts: readonly Pt[], color = INK, width = 1.6): void {
  c.beginPath();
  trace(c, pts, false);
  outline(c, width, color);
}

/** A limb or tail: a thick coloured stroke with an ink edge around it. */
export function limb(c: Ctx, pts: readonly Pt[], color: string, width: number): void {
  curve(c, pts, INK, width + 3.2);
  curve(c, pts, color, width);
}

export function disc(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  fill: string,
  edge = 1.6
): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (edge) outline(c, edge);
}

export function oval(
  c: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  turn = 0,
  edge = 1.8
): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (edge) outline(c, edge);
}

/** The white penwork laid over colour. */
export function flourish(c: Ctx, pts: readonly Pt[], width = 1.2, alpha = 0.75): void {
  curve(c, pts, `rgba(255, 248, 225, ${alpha})`, width);
}

export function dots(c: Ctx, pts: readonly Pt[], color = 'rgba(255,248,225,0.8)', r = 1.3): void {
  c.fillStyle = color;
  for (const [x, y] of pts) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
}

/** An eye that can glare, narrow or screw shut. `dir` is where it looks. */
export function eye(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  mood: Mood,
  dir = -1,
  iris = INK
): void {
  if (mood === 'hurt') {
    curve(c, [[x - r, y - r * 0.6], [x + r * 0.4, y], [x - r, y + r * 0.6]], INK, 2.2);
    return;
  }
  oval(c, x, y, r, mood === 'attack' ? r * 0.82 : r, '#fff8e6', 0, 1.4);
  disc(c, x + dir * r * 0.32, y + r * 0.08, r * 0.52, iris, 0);
  disc(c, x + dir * r * 0.45, y - r * 0.2, r * 0.16, '#fff8e6', 0);
  if (mood === 'attack') {
    curve(c, [[x - r * 1.35 * -dir, y - r * 1.45], [x + r * 1.25 * -dir, y - r * 0.6]], INK, 2.6);
  }
}

/** A row of overlapping scale arcs. */
export function scales(
  c: Ctx,
  x: number,
  y: number,
  count: number,
  step: number,
  r: number,
  color = 'rgba(42,24,15,0.55)'
): void {
  for (let i = 0; i < count; i++) {
    c.beginPath();
    c.arc(x + i * step, y, r, 0.15 * Math.PI, 0.85 * Math.PI);
    c.lineWidth = 1.1;
    c.strokeStyle = color;
    c.stroke();
  }
}

/** A tongue of flame with its root at (x, y). */
export function flame(c: Ctx, x: number, y: number, h: number, lean = 0): void {
  const w = h * 0.34;
  blob(c, [[x - w, y], [x - w * 0.7, y - h * 0.45], [x + lean, y - h], [x + w * 0.25, y - h * 0.5], [x + w, y - h * 0.62], [x + w * 0.85, y - h * 0.15], [x + w * 0.4, y + h * 0.04]], '#d9391f', 1.2);
  blob(c, [[x - w * 0.45, y - 2], [x - w * 0.1, y - h * 0.42], [x + lean * 0.5, y - h * 0.6], [x + w * 0.5, y - h * 0.25], [x + w * 0.2, y - 1]], '#f6b23a', 0);
}
