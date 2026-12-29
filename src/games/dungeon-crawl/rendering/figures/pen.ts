// The cast is carved, not pixelled: flat cut facets, straight edges, a few bold
// shapes each. Everything here draws in world pixels around a figure's feet,
// with +x the way it faces. Polygons and arcs only, so it draws anywhere.

/** Materials shared by the whole cast, lit face first. */
export const INK = {
  soot: '#0d0807',
  skin: '#e6ab7c',
  skinShade: '#b0704c',
  bone: '#ece3c8',
  boneShade: '#b09f7e',
  iron: '#c3cbd8',
  ironShade: '#6b7488',
  brass: '#e0ab45',
  brassShade: '#8a5c1c',
  crimson: '#d2492f',
  crimsonShade: '#7e2016',
  leather: '#b0702f',
  leatherShade: '#673a18',
  cloth: '#f1e8d2',
  clothShade: '#bfae8b',
  ember: '#ff9a2e',
  flame: '#ffd45e',
  white: '#fff7e6',
} as const;

export type Act = 'idle' | 'walk' | 'windup' | 'strike' | 'hurt';

/** Frames in each loop; a death has its own four. */
export const FRAMES: Readonly<Record<Act, number>> = {
  idle: 4,
  walk: 4,
  windup: 2,
  strike: 2,
  hurt: 1,
};

export interface Pose {
  act: Act;
  f: number;
  /** Loop position, 0..1, for anything that sways or turns. */
  t: number;
  /** Rise and fall of the body, px (negative is up). */
  bob: number;
  /** Stride, -1..1. */
  step: number;
  /** Anticipation, 0..1. */
  wind: number;
  /** Strike reach, 0..1. */
  hit: number;
  /** Recoil, 0..1. */
  hurt: number;
  /** False while a hero's weapon is drawn separately, at the aim. */
  armed: boolean;
}

export function pose(act: Act, f: number): Pose {
  const n = FRAMES[act];
  const i = ((f % n) + n) % n;
  const o: Pose = { act, f: i, t: i / n, bob: 0, step: 0, wind: 0, hit: 0, hurt: 0, armed: true };
  if (act === 'idle') o.bob = [0, -0.6, -1.2, -0.6][i];
  if (act === 'walk') {
    o.step = [1, 0, -1, 0][i];
    o.bob = [0, -1.6, 0, -1.6][i];
  }
  if (act === 'windup') o.wind = [0.8, 1][i];
  if (act === 'strike') o.hit = [0.65, 1][i];
  if (act === 'hurt') o.hurt = 1;
  return o;
}

export type Death = 'topple' | 'melt' | 'fall' | 'scatter';

export interface Figure {
  id: string;
  /** Room the drawing needs: half width, height above the feet, depth below. */
  w: number;
  h: number;
  d?: number;
  death: Death;
  /** Rides above its footprint. */
  hover?: boolean;
  /** A mark or a shadow: no outline or lighting. */
  raw?: boolean;
  paint(p: Pen, o: Pose): void;
}

export class Pen {
  /** The box round everything drawn, so a cached pose carries no empty margin. */
  left = Infinity;
  top = Infinity;
  right = -Infinity;
  bottom = -Infinity;

  constructor(readonly g: CanvasRenderingContext2D) {}

  private cover(x: number, y: number, r = 0): void {
    this.left = Math.min(this.left, x - r);
    this.top = Math.min(this.top, y - r);
    this.right = Math.max(this.right, x + r);
    this.bottom = Math.max(this.bottom, y + r);
  }

  /** A cut facet: flat colour, straight edges. */
  poly(color: string, ...p: number[]): void {
    const g = this.g;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(p[0], p[1]);
    this.cover(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) {
      g.lineTo(p[i], p[i + 1]);
      this.cover(p[i], p[i + 1]);
    }
    g.closePath();
    g.fill();
  }

  box(color: string, x: number, y: number, w: number, h: number): void {
    this.poly(color, x, y, x + w, y, x + w, y + h, x, y + h);
  }

  /** A many-sided stone: heads, bellies, bosses. */
  gem(color: string, cx: number, cy: number, rx: number, ry = rx, sides = 8, turn = Math.PI / 8): void {
    const p: number[] = [];
    for (let i = 0; i < sides; i++) {
      const a = turn + (i * Math.PI * 2) / sides;
      p.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
    }
    this.poly(color, ...p);
  }

  dot(color: string, cx: number, cy: number, r: number): void {
    this.cover(cx, cy, r);
    const g = this.g;
    g.fillStyle = color;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
  }

  /** A tapered bar: limbs, hafts, horns. */
  bar(color: string, x1: number, y1: number, x2: number, y2: number, w1: number, w2 = w1): void {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / len / 2;
    const ny = (x2 - x1) / len / 2;
    this.poly(
      color,
      x1 + nx * w1,
      y1 + ny * w1,
      x2 + nx * w2,
      y2 + ny * w2,
      x2 - nx * w2,
      y2 - ny * w2,
      x1 - nx * w1,
      y1 - ny * w1,
    );
  }

  line(color: string, width: number, ...p: number[]): void {
    const g = this.g;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(p[0], p[1]);
    this.cover(p[0], p[1], width);
    for (let i = 2; i < p.length; i += 2) {
      g.lineTo(p[i], p[i + 1]);
      this.cover(p[i], p[i + 1], width);
    }
    g.stroke();
  }

  ring(color: string, cx: number, cy: number, r: number, width: number, from = 0, to = Math.PI * 2): void {
    this.cover(cx, cy, r + width);
    const g = this.g;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(cx, cy, r, from, to);
    g.stroke();
  }

  /** A burning slit, the only eyes anyone gets. */
  eye(color: string, x: number, y: number, w = 2.4, h = 1.4): void {
    this.poly(color, x - w / 2, y, x, y - h / 2, x + w / 2, y - h / 4, x, y + h / 2);
  }

  /** A tongue of flame standing on (x, y). */
  flame(x: number, y: number, w: number, h: number, sway: number): void {
    this.poly(INK.ember, x - w / 2, y, x - w * 0.6, y - h * 0.45, x + sway, y - h, x + w * 0.55, y - h * 0.5, x + w / 2, y);
    this.poly(INK.flame, x - w / 4, y, x + sway * 0.5, y - h * 0.55, x + w / 4, y);
  }
}

export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

export const wave = (t: number, offset = 0): number => Math.sin((t + offset) * Math.PI * 2);
