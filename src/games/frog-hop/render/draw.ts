// Small drawing helpers shared by the pond's painters.

export type Ctx = CanvasRenderingContext2D;

/** An offscreen painting, at twice the logical size unless told. Null without a canvas. */
export function makeLayer(
  w: number,
  h: number,
  paint: (g: Ctx) => void,
  scale = 2
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.save();
  g.scale(scale, scale);
  paint(g);
  g.restore();
  return canvas;
}

export function ellipse(g: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, angle = 0): void {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), angle, 0, Math.PI * 2);
  g.fill();
}

export function box(g: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

export function line(g: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width: number): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

export function poly(g: Ctx, points: ReadonlyArray<readonly [number, number]>, fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}

export function star(g: Ctx, x: number, y: number, r: number, fill: string): void {
  const points: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? r * 0.45 : r;
    points.push([x + Math.cos(a) * radius, y + Math.sin(a) * radius]);
  }
  poly(g, points, fill);
}
