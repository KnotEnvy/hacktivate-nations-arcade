// Framed miniatures of every beast and hero. The frame and the figure are
// cached apart so the figure can flinch and lunge inside its frame.

import { chapterDef } from '../content/chapters';
import { ENEMY_BY_ID } from '../content/enemies';
import { APOCRYPHA } from './art/apocrypha';
import { BESTIARY } from './art/bestiary';
import type { Mood, Painter } from './art/kit';
import { MARGINS } from './art/margins';
import { PORTOLAN } from './art/portolan';
import { LayerCache, stamp } from './cache';
import { diaper, goldBorder, quatrefoil, vine } from './ornaments';
import { GOLD_LIGHT, INK, LAPIS, VERMILION } from './theme';

export const PAINTERS: Record<string, Painter> = {
  ...MARGINS,
  ...BESTIARY,
  ...PORTOLAN,
  ...APOCRYPHA,
};

const ART_W = 164;
const ART_H = 190;

const cache = new LayerCache(90);

const GROUNDS: Record<string, [string, string]> = {
  '1': [LAPIS, VERMILION],
  '2': ['#8e2a1c', '#2a58a8'],
  '3': ['#1d5560', VERMILION],
  '4': ['#3c2154', '#c98a2b'],
  hero: ['#2c5a3c', VERMILION],
};

const groundFor = (id: string) =>
  GROUNDS[ENEMY_BY_ID[id] ? String(ENEMY_BY_ID[id].chapter) : 'hero'];

/** Draws the framed ground of a miniature at (x, y), sized w x h. */
export function frame(
  c: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const layer = cache.get(`frame:${id}:${w}x${h}`, w, h, p => {
    const [ground, accent] = groundFor(id);
    diaper(p, 0, 0, w, h, ground, accent);
    // A turf line for the figure to stand on.
    const floor = h - 22;
    p.fillStyle = '#5c7a34';
    p.beginPath();
    p.moveTo(0, floor + 4);
    for (let i = 0; i <= 8; i++) {
      p.quadraticCurveTo((i - 0.5) * (w / 8), floor - 4, i * (w / 8), floor + 3);
    }
    p.lineTo(w, h);
    p.lineTo(0, h);
    p.closePath();
    p.fill();
    p.strokeStyle = INK;
    p.lineWidth = 1.4;
    p.stroke();
    p.strokeStyle = '#a9c46a';
    for (let i = 6; i < w; i += 13) {
      p.beginPath();
      p.moveTo(i, floor + 14 + (i % 3) * 2);
      p.lineTo(i - 2, floor + 8);
      p.moveTo(i, floor + 14 + (i % 3) * 2);
      p.lineTo(i + 3, floor + 9);
      p.stroke();
    }
    vine(p, 9, h - 14, 9, 14, id.length * 7 + 3);
    vine(p, w - 9, 14, w - 9, h - 14, id.length * 11 + 5);
    goldBorder(p, 0, 0, w, h, 7);
    for (const [cx, cy] of [[6, 6], [w - 6, 6], [6, h - 6], [w - 6, h - 6]]) {
      quatrefoil(p, cx, cy, 7, GOLD_LIGHT);
    }
  });
  stamp(c, layer, x, y);
}

export interface Pose {
  /** Offset from rest, logical pixels. */
  dx?: number;
  dy?: number;
  scaleY?: number;
  alpha?: number;
}

/** The figure alone, standing with its feet on the foot of the box. */
export function figure(
  c: CanvasRenderingContext2D,
  id: string,
  mood: Mood,
  x: number,
  y: number,
  w: number,
  h: number,
  pose: Pose = {}
): void {
  const painter = PAINTERS[id];
  if (!painter) return;
  const layer = cache.get(`fig:${id}:${mood}`, ART_W, ART_H, p => {
    p.translate(2, 2);
    painter(p, mood);
  });
  const scale = Math.min(w / ART_W, h / ART_H);
  const dw = ART_W * scale;
  const dh = ART_H * scale * (pose.scaleY ?? 1);
  c.save();
  c.globalAlpha *= pose.alpha ?? 1;
  c.drawImage(
    layer.canvas,
    x + (w - dw) / 2 + (pose.dx ?? 0),
    y + h - dh + (pose.dy ?? 0),
    dw,
    dh
  );
  c.restore();
}

/** Frame and figure together, clipped to the frame. */
export function miniature(
  c: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  mood: Mood = 'calm',
  pose: Pose = {},
  /** Above 1 the figure fills more of its frame, still standing on its turf. */
  zoom = 1
): void {
  frame(c, id, x, y, w, h);
  c.save();
  c.beginPath();
  c.rect(x + 7, y + 7, w - 14, h - 14);
  c.clip();
  const wide = (w - 12) * zoom;
  const high = (h - 12) * zoom;
  figure(c, id, mood, x + w / 2 - wide / 2, y + h - 4 - high, wide, high, pose);
  c.restore();
}

export const chapterGround = (chapter: number): string => chapterDef(chapter).ground;
