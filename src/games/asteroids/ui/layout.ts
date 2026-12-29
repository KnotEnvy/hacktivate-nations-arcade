export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const cardRects: Rect[] = [0, 1, 2].map(i => ({
  x: 22 + i * 256,
  y: 178,
  w: 244,
  h: 290,
}));

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
