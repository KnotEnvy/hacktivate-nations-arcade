// Buttons drawn on the canvas, reachable by pointer, finger and keys alike.

export interface Widget {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** A disabled button can still be focused and read, but does nothing. */
  enabled: boolean;
  /** A labelled button, as against a map node or a card. */
  button?: boolean;
  press: () => void;
  draw: (c: CanvasRenderingContext2D, focused: boolean) => void;
}

export type Direction = 'left' | 'right' | 'up' | 'down';

export const contains = (w: Widget, x: number, y: number): boolean =>
  x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h;

export const widgetAt = (
  widgets: readonly Widget[],
  x: number,
  y: number
): number => widgets.findIndex(w => contains(w, x, y));

/** The nearest button in a direction, or the same one if there is none. */
export function neighbour(
  widgets: readonly Widget[],
  from: number,
  direction: Direction
): number {
  const current = widgets[from];
  if (!current) return 0;
  const cx = current.x + current.w / 2;
  const cy = current.y + current.h / 2;
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;
  let best = from;
  let bestScore = Infinity;
  widgets.forEach((w, i) => {
    if (i === from) return;
    const dx = w.x + w.w / 2 - cx;
    const dy = w.y + w.h / 2 - cy;
    const along = (horizontal ? dx : dy) * sign;
    if (along <= 4) return;
    const across = Math.abs(horizontal ? dy : dx);
    const score = along + across * 2;
    if (score < bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}
