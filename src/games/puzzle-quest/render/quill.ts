// Hand-cut capitals written with a broad nib held at forty degrees. Used for
// titles and initials; everything read at length is set in the platform faces.

import { LayerCache, stamp } from './cache';

// Strokes on a grid six units tall. '~' marks a stroke drawn as a curve.
const GLYPHS: Record<string, [number, string]> = {
  A: [4, '0,6 2,0 4,6|0.8,4 3.2,4'],
  B: [3.5, '0,0 0,6|~0,0 2.4,0.1 3,1.4 2.2,2.8 0,3|~0,3 2.6,3.1 3.5,4.5 2.4,5.9 0,6'],
  C: [3.6, '~3.6,1 2.4,0 0.8,0.6 0,3 0.8,5.4 2.4,6 3.6,5'],
  D: [3.8, '0,0 0,6|~0,0 2.4,0.3 3.8,3 2.4,5.7 0,6'],
  E: [3, '3,0 0,0 0,6 3,6|0,3 2.2,3'],
  F: [3, '3,0 0,0 0,6|0,3 2.2,3'],
  G: [3.8, '~3.5,1 2.4,0 0.8,0.6 0,3 0.8,5.4 2.4,6 3.8,5.1|3.8,5.4 3.8,3.5 2.4,3.5'],
  H: [3.6, '0,0 0,6|3.6,0 3.6,6|0,3 3.6,3'],
  I: [1.2, '0.6,0 0.6,6|0,0 1.2,0|0,6 1.2,6'],
  J: [2.8, '2.8,0 2.8,4.4|~2.8,4.4 2.2,5.8 1,6 0,5'],
  K: [3.4, '0,0 0,6|3.2,0 0,3.4|1.1,2.4 3.4,6'],
  L: [3, '0,0 0,6 3,6'],
  M: [4.6, '0,6 0.3,0 2.3,4 4.3,0 4.6,6'],
  N: [3.8, '0,6 0,0 3.8,6 3.8,0'],
  O: [4, '~2,0 0.4,1 0,3 0.4,5 2,6 3.6,5 4,3 3.6,1 2,0'],
  P: [3.4, '0,0 0,6|~0,0 2.4,0.1 3.4,1.6 2.4,3.2 0,3.3'],
  Q: [4.2, '~2,0 0.4,1 0,3 0.4,5 2,6 3.6,5 4,3 3.6,1 2,0|2.2,4 4.4,6.8'],
  R: [3.6, '0,0 0,6|~0,0 2.4,0.1 3.4,1.6 2.4,3.1 0,3.2|1.4,3.2 3.6,6'],
  S: [3.2, '~3,0.9 1.8,0 0.3,0.6 0.2,1.8 1.2,2.7 2.6,3.4 3.2,4.4 2.7,5.6 1.4,6 0,5.2'],
  T: [3.6, '0,0 3.6,0|1.8,0 1.8,6'],
  U: [3.6, '~0,0 0,4 0.6,5.6 1.8,6 3,5.6 3.6,4|3.6,0 3.6,6'],
  V: [4, '0,0 2,6 4,0'],
  W: [5.2, '0,0 1.3,6 2.6,1.6 3.9,6 5.2,0'],
  X: [3.6, '0,0 3.6,6|3.6,0 0,6'],
  Y: [3.6, '0,0 1.8,3 3.6,0|1.8,3 1.8,6'],
  Z: [3.2, '0,0 3.2,0 0,6 3.2,6'],
  '0': [3, '~1.5,0 0.2,1.2 0,3 0.2,4.8 1.5,6 2.8,4.8 3,3 2.8,1.2 1.5,0'],
  '1': [2, '0,1.2 1.4,0 1.4,6'],
  '2': [3, '~0.2,1.3 1.4,0 2.8,0.8 2.6,2.4 0,6|0,6 3,6'],
  '3': [3, '~0.2,0.8 1.5,0 2.8,1.2 1.4,2.8|~1.4,2.8 3,4.2 1.6,6 0,5.2'],
  '4': [3.2, '2.4,6 2.4,0 0,4.2 3.2,4.2'],
  '5': [3, '2.8,0 0.4,0 0.2,2.8|~0.2,2.8 1.6,2.4 3,3.8 2.2,5.8 0,5.6'],
  '6': [3, '~2.6,0.3 1,1.4 0.1,3.8 0.8,5.8 2.2,5.9 3,4.5 2,3.2 0.3,3.8'],
  '7': [3, '0,0 3,0 1,6'],
  '8': [3, '~1.5,0 0.3,1.3 1.5,2.8 2.9,4.4 1.5,6 0.1,4.4 1.5,2.8 2.7,1.3 1.5,0'],
  '9': [3, '~2.8,2.2 1,3 0,1.6 1,0.1 2.4,0.3 2.9,1.8 2.4,4.6 0.6,6'],
  ' ': [1.8, ''],
  '.': [0.6, '0.3,5.6 0.3,6'],
  ',': [0.8, '0.5,5.6 0,7'],
  '’': [0.6, '0.5,0 0.2,1.4'],
  '-': [2, '0,3.4 2,3.4'],
  '!': [0.6, '0.3,0 0.3,4|0.3,5.6 0.3,6'],
  '?': [2.6, '~0,1 1.4,0 2.6,1 1.4,2.8 1.3,4|1.3,5.6 1.3,6'],
  ':': [0.6, '0.3,2 0.3,2.4|0.3,5 0.3,5.4'],
};

type P = [number, number];

const parsed = new Map<string, P[][]>();

function strokesOf(ch: string): P[][] {
  let strokes = parsed.get(ch);
  if (strokes) return strokes;
  const source = GLYPHS[ch]?.[1] ?? '';
  strokes = source
    ? source.split('|').map(text => {
        const curved = text.startsWith('~');
        const pts = (curved ? text.slice(1) : text)
          .split(' ')
          .map(pair => pair.split(',').map(Number) as P);
        return curved ? sampled(pts) : pts;
      })
    : [];
  parsed.set(ch, strokes);
  return strokes;
}

/** Catmull-Rom samples, so the nib can sweep a curve as short straights. */
function sampled(pts: P[]): P[] {
  const out: P[] = [];
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 5; k++) {
      const t = k / 5;
      const axis = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      out.push([axis(0), axis(1)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const known = (text: string) => text.toUpperCase().replace(/'/g, '’');

export function quillWidth(text: string, size: number): number {
  const unit = size / 6;
  let total = 0;
  for (const ch of known(text)) total += ((GLYPHS[ch]?.[0] ?? 2) + 1.35) * unit;
  return Math.max(0, total - 1.35 * unit);
}

/** Writes `text` with its cap line at y. Paint the fill before calling. */
export function writeQuill(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  weight = 1
): void {
  const unit = size / 6;
  const nib = unit * 0.72 * weight;
  const nx = Math.cos(-0.7) * nib;
  const ny = Math.sin(-0.7) * nib;
  let cursor = x;
  c.lineCap = 'round';
  c.lineWidth = nib * 0.62;
  c.strokeStyle = c.fillStyle;
  for (const ch of known(text)) {
    for (const stroke of strokesOf(ch)) {
      for (let i = 0; i < stroke.length - 1; i++) {
        const ax = cursor + stroke[i][0] * unit;
        const ay = y + stroke[i][1] * unit;
        const bx = cursor + stroke[i + 1][0] * unit;
        const by = y + stroke[i + 1][1] * unit;
        c.beginPath();
        c.moveTo(ax + nx, ay + ny);
        c.lineTo(bx + nx, by + ny);
        c.lineTo(bx - nx, by - ny);
        c.lineTo(ax - nx, ay - ny);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(ax, ay);
        c.lineTo(bx, by);
        c.stroke();
      }
    }
    cursor += ((GLYPHS[ch]?.[0] ?? 2) + 1.35) * unit;
  }
}

export type LetterStyle = 'ink' | 'gold' | 'red' | 'ivory';

const cache = new LayerCache(80);

/** A cached line of capitals centred on (cx, cy). */
export function heading(
  c: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  size: number,
  style: LetterStyle = 'ink',
  maxWidth = Infinity
): void {
  const fitted = Math.min(size, (size * maxWidth) / Math.max(1, quillWidth(text, size)));
  const w = quillWidth(text, fitted) + fitted;
  const h = fitted * 1.7;
  const layer = cache.get(`${style}:${fitted.toFixed(1)}:${text}`, w, h, p => {
    const x = fitted * 0.5;
    const y = fitted * 0.3;
    const pass = (fill: string | CanvasGradient, dx: number, dy: number, weight: number) => {
      p.fillStyle = fill;
      writeQuill(p, text, x + dx, y + dy, fitted, weight);
    };
    const depth = Math.max(1, fitted * 0.06);
    if (style === 'gold') {
      pass('#1c0f08', depth, depth * 1.4, 1.35);
      pass('#4a2a0a', 0, 0, 1.45);
      const g = p.createLinearGradient(0, y, 0, y + fitted);
      g.addColorStop(0, '#fff3b8');
      g.addColorStop(0.45, '#e2b344');
      g.addColorStop(0.55, '#b77f1f');
      g.addColorStop(1, '#f4d277');
      pass(g, 0, 0, 1);
    } else if (style === 'ivory') {
      pass('rgba(12,8,6,0.85)', depth, depth, 1.35);
      pass('#f6eed5', 0, 0, 1);
    } else if (style === 'red') {
      pass('rgba(90,40,10,0.3)', depth * 0.7, depth * 0.7, 1);
      pass('#a32614', 0, 0, 1.05);
    } else {
      pass('#2a180f', 0, 0, 1.05);
    }
  });
  stamp(c, layer, cx - w / 2, cy - h / 2);
}
