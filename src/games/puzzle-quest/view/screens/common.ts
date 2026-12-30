// What every page of the book shares: the leaded surround, the vellum leaf,
// buttons and the game's actions.

import { dimScenery } from '@/games/shared/fx/comfort';
import type { ClassId, Difficulty } from '../../content/types';
import type { Run, ShrineChoice } from '../../logic/campaign';
import { CACHE_SCALE, makeLayer, stamp, type Layer } from '../../render/cache';
import { goldBorder, plaque, quatrefoil, vellum, vine } from '../../render/ornaments';
import { heading } from '../../render/quill';
import { paragraph, text } from '../../render/text';
import { GOLD_LIGHT, INK, INK_SOFT, LEAD, VERMILION } from '../../render/theme';
import type { Meta } from '../../state/save';
import type { Widget } from '../../ui/widgets';

export type Ctx = CanvasRenderingContext2D;

export interface Model {
  run: Run | null;
  meta: Meta;
  classId: ClassId;
  difficulty: Difficulty;
  /** "New campaign" was pressed once while one is in progress. */
  confirmNew: boolean;
  touch: boolean;
}

export interface Actions {
  go(to: 'title' | 'howto' | 'setup' | 'spellbook' | 'campaign'): void;
  newCampaign(): void;
  pickClass(id: ClassId): void;
  pickDifficulty(d: Difficulty): void;
  begin(): void;
  enter(nodeId: number): void;
  turnPage(): void;
  toggleSpell(id: string): void;
  take(index: number | null): void;
  shrine(choice: ShrineChoice): void;
  buy(index: number): void;
  leaveShop(): void;
  choose(index: number): void;
  leaveEvent(): void;
  retry(): void;
  nextChapter(): void;
  endless(): void;
  closeBook(): void;
}

export interface Screen {
  widgets: Widget[];
  /** Everything behind the buttons. `focus` is the focused widget's id. */
  draw(c: Ctx, focus: string, time: number): void;
  /** Drawn over the buttons. */
  overlay?(c: Ctx, focus: string, time: number): void;
  /** Id of the button focused when the page opens. */
  initial?: string;
  /** The button Backspace or X stands for. */
  back?: () => void;
}

const PANES = ['#1b2f66', '#5e1a10', '#14452a', '#3a1d55', '#6b4a10', '#10404a'];

let surroundLayer: Layer | null = null;

/** Dark jewel glass in lead, the ground every page rests on. */
export function surround(c: Ctx, height = 600): void {
  if (surroundLayer && surroundLayer.h !== height) surroundLayer = null;
  surroundLayer ??= makeLayer(800, height, p => {
    p.fillStyle = LEAD;
    p.fillRect(0, 0, 800, height);
    const size = 50;
    for (let row = -1; row * size < height + 20; row++) {
      for (let col = -1; col * size < 820; col++) {
        const x = col * size + (row % 2 ? size / 2 : 0);
        const y = row * size;
        const k = Math.abs((col * 7 + row * 13 + col * row) % PANES.length);
        p.fillStyle = PANES[k];
        p.beginPath();
        p.moveTo(x + size / 2, y + 3);
        p.lineTo(x + size - 3, y + size / 2);
        p.lineTo(x + size / 2, y + size - 3);
        p.lineTo(x + 3, y + size / 2);
        p.closePath();
        p.fill();
        p.fillStyle = 'rgba(255,240,200,0.09)';
        p.beginPath();
        p.moveTo(x + size / 2, y + 3);
        p.lineTo(x + size / 2, y + size / 2);
        p.lineTo(x + 3, y + size / 2);
        p.closePath();
        p.fill();
      }
    }
    // Held back, so whatever rests on it reads first.
    p.fillStyle = 'rgba(8,6,16,0.45)';
    p.fillRect(0, 0, 800, height);
  });
  stamp(c, surroundLayer, 0, 0);
  dimScenery(c, 0, 0, 800, height, 0.65);
}

const leaves = new Map<string, Layer>();

/** A gilt-edged vellum leaf. */
export function leaf(c: Ctx, x: number, y: number, w: number, h: number, seed = 5): void {
  const key = `${w}x${h}:${seed}`;
  let layer = leaves.get(key);
  if (!layer) {
    layer = makeLayer(w + 8, h + 8, p => {
      p.fillStyle = 'rgba(0,0,0,0.5)';
      p.fillRect(8, 9, w - 2, h - 2);
      vellum(p, 4, 4, w, h, seed);
      goldBorder(p, 12, 12, w - 16, h - 16, 5);
      vine(p, 26, 22, 26, h - 14, seed + 1);
      for (const [cx, cy] of [[14, 14], [w - 6, 14], [14, h - 6], [w - 6, h - 6]]) {
        quatrefoil(p, cx, cy, 9, GOLD_LIGHT);
      }
    });
    leaves.set(key, layer);
  }
  stamp(c, layer, x - 4, y - 4);
}

export const RESOLUTION = CACHE_SCALE;

/** A vellum banner with forked, folded tails. */
export function banner(c: Ctx, x: number, y: number, w: number, h: number): void {
  for (const side of [-1, 1]) {
    const edge = side < 0 ? x : x + w;
    c.beginPath();
    c.moveTo(edge - side * 14, y + 8);
    c.lineTo(edge + side * 34, y + 8);
    c.lineTo(edge + side * 20, y + 8 + h / 2);
    c.lineTo(edge + side * 34, y + 8 + h);
    c.lineTo(edge - side * 14, y + 8 + h);
    c.closePath();
    c.fillStyle = '#c3a25e';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.stroke();
  }
  c.fillStyle = '#f3e6c2';
  c.fillRect(x, y, w, h);
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  c.strokeRect(x, y, w, h);
  c.strokeStyle = VERMILION;
  c.lineWidth = 1;
  c.strokeRect(x + 4, y + 4, w - 8, h - 8);
}

export interface ButtonLook {
  detail?: string;
  enabled?: boolean;
  size?: number;
}

export function button(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  press: () => void,
  look: ButtonLook = {}
): Widget {
  const enabled = look.enabled ?? true;
  return {
    id,
    x,
    y,
    w,
    h,
    enabled,
    button: true,
    press,
    draw(c, focused) {
      plaque(c, x, y, w, h, focused, enabled);
      const size = look.size ?? 23;
      const color = enabled ? INK : '#4d4230';
      if (look.detail) {
        text(c, label, x + w / 2, y + h / 2 - 4, { size, weight: 800, align: 'center', color, maxWidth: w - 14 });
        text(c, look.detail, x + w / 2, y + h / 2 + (size >= 30 ? size + 2 : 22), { size: 23, weight: 500, align: 'center', color: enabled ? INK_SOFT : color, maxWidth: w - 14 });
      } else {
        text(c, label, x + w / 2, y + h / 2 + size * 0.36, { size, weight: 800, align: 'center', color, maxWidth: w - 14 });
      }
    },
  };
}

/** A card-shaped button whose face the caller paints. */
export function card(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  press: () => void,
  face: (c: Ctx, focused: boolean) => void,
  enabled = true
): Widget {
  return {
    id,
    x,
    y,
    w,
    h,
    enabled,
    press,
    draw(c, focused) {
      // Lift the focused card a touch, so the choice is unmistakable.
      c.save();
      if (focused) c.translate(0, -3);
      plaque(c, x, y, w, h, focused, enabled);
      face(c, focused);
      c.restore();
    },
  };
}

export function title(c: Ctx, value: string, cx: number, y: number, size = 28, maxWidth = 640): void {
  heading(c, value, cx, y, size, 'red', maxWidth);
}

export function centred(c: Ctx, value: string, cx: number, y: number, width: number, size = 23, color: string = INK_SOFT): number {
  return paragraph(c, value, cx, y, width, { size, weight: 600, align: 'center', color }, size * 1.25);
}
