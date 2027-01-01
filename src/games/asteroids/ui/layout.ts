export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The refit cards on a 4:3 canvas: three side by side. */
export const cardRects: Rect[] = [0, 1, 2].map(i => ({
  x: 22 + i * 256,
  y: 178,
  w: 244,
  h: 290,
}));

const stacks = new Map<number, Rect[]>();

/** Where the refit cards sit on a canvas this tall: stacked when upright. */
export function cardsFor(height: number): Rect[] {
  if (height <= 600) return cardRects;
  let cards = stacks.get(height);
  if (cards) return cards;
  const head = 190;
  const foot = 90;
  const gap = 18;
  const h = Math.min(260, Math.floor((height - head - foot) / 3) - gap);
  const top = head + Math.floor((height - head - foot - 3 * (h + gap)) / 2);
  cards = [0, 1, 2].map(i => ({ x: 24, y: top + i * (h + gap), w: 752, h }));
  stacks.set(height, cards);
  return cards;
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
