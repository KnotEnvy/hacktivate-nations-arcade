export type Ctx = CanvasRenderingContext2D;

export const WIDTH = 800;
export const HEIGHT = 600;

/** An offscreen layer painted once, at twice the logical size. */
export function makeLayer(w: number, h: number, paint: (g: Ctx) => void, scale = 2): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.save();
  g.scale(scale, scale);
  paint(g);
  g.restore();
  return canvas;
}

export function quad(
  g: Ctx,
  ax: number, ay: number,
  bx: number, by: number,
  cx: number, cy: number,
  dx: number, dy: number,
  fill: string
): void {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(ax, ay);
  g.lineTo(bx, by);
  g.lineTo(cx, cy);
  g.lineTo(dx, dy);
  g.fill();
}

export function poly(g: Ctx, points: ReadonlyArray<number>, fill: string | CanvasGradient): void {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
  g.fill();
}

export function box(g: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient): void {
  const k = Math.min(r, w / 2, h / 2);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x + k, y);
  g.arcTo(x + w, y, x + w, y + h, k);
  g.arcTo(x + w, y + h, x, y + h, k);
  g.arcTo(x, y + h, x, y, k);
  g.arcTo(x, y, x + w, y, k);
  g.closePath();
  g.fill();
}

export function disc(g: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient, ry = r): void {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, r), Math.max(0, ry), 0, 0, Math.PI * 2);
  g.fill();
}

export function stroke(g: Ctx, points: ReadonlyArray<number>, colour: string, width: number): void {
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.stroke();
}

export const FONT = '"Segoe UI", "Trebuchet MS", system-ui, sans-serif';

export function label(
  g: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  colour: string,
  align: CanvasTextAlign = 'left',
  italic = true
): void {
  g.font = `${italic ? 'italic ' : ''}800 ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(3, size * 0.18);
  g.strokeStyle = 'rgba(14,6,34,0.85)';
  g.strokeText(text, x, y);
  g.fillStyle = colour;
  g.fillText(text, x, y);
}

/** Blend two #rrggbb colours. */
export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const channel = (shift: number) => {
    const from = (x >> shift) & 255;
    return Math.round(from + (((y >> shift) & 255) - from) * t);
  };
  return `#${((1 << 24) | (channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).slice(1)}`;
}
