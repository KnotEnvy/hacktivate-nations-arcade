// Where things stand on the battle screen.

import { COLS, ROWS } from '../battle/path';
import { ENEMIES, type EnemyLook } from '../content/enemies';

/** A rune board on the canvas: its corner and the size of one square. */
export interface Grid {
  x: number;
  y: number;
  cell: number;
}

export const BOARD: Grid = { x: 220, y: 292, cell: 60 };

export interface Spot {
  x: number;
  y: number;
}

export const cellCentre = (cell: number, grid: Grid = BOARD): Spot => ({
  x: grid.x + ((cell % COLS) + 0.5) * grid.cell,
  y: grid.y + (Math.floor(cell / COLS) + 0.5) * grid.cell,
});

/**
 * The cell the brush is on. Its catch is round and smaller than the square,
 * so a diagonal pull does not snag the runes on either side.
 */
export function cellAtPoint(x: number, y: number, reach = 0.43, grid: Grid = BOARD): number | null {
  const cx = Math.floor((x - grid.x) / grid.cell);
  const cy = Math.floor((y - grid.y) / grid.cell);
  if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return null;
  const cell = cy * COLS + cx;
  const c = cellCentre(cell, grid);
  return Math.hypot(x - c.x, y - c.y) <= grid.cell * reach ? cell : null;
}

/** Within a finger's slip of the board: 0.3 of a square past its edge. */
export const onBoard = (x: number, y: number, grid: Grid = BOARD): boolean => {
  const margin = grid.cell * 0.3;
  return (
    x >= grid.x - margin &&
    y >= grid.y - margin &&
    x <= grid.x + COLS * grid.cell + margin &&
    y <= grid.y + ROWS * grid.cell + margin
  );
};

/** Party members stand leader-first, nearest the foes. */
export const heroSpot = (i: number): Spot => ({ x: 284 - i * 74, y: 236 - (i % 2) * 8 });

const FOE_X = [[590], [505, 685], [458, 590, 718], [430, 535, 645, 742]];

export const foeSpot = (i: number, count: number): Spot => ({
  x: FOE_X[Math.min(4, count) - 1][Math.min(i, 3)],
  y: 234 - (count > 2 && i % 2 ? 14 : 0),
});

/** A great foe takes the middle of its side; whatever it calls stands around. */
export function foeSpots(looks: readonly EnemyLook[]): Spot[] {
  const great = looks.findIndex(look => ENEMIES[look].boss);
  if (great < 0) return looks.map((_, i) => foeSpot(i, looks.length));
  const sides = [{ x: 432, y: 242 }, { x: 758, y: 242 }, { x: 494, y: 246 }];
  let next = 0;
  return looks.map((_, i) => (i === great ? { x: 612, y: 236 } : sides[next++ % 3]));
}

/** The side card of party slot `i`: two left of the board, two right. */
export const slotBox = (i: number): Spot => ({
  x: i < 2 ? 8 : 592,
  y: 282 + (i % 2) * 132,
});

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The battle on an upright phone: scene, what the stroke will do, board, party. */
export interface BattleFrame {
  height: number;
  /**
   * The scene keeps the 4:3 page's coordinates, scaled by `s` and set down
   * with its top at `y`; `cx` is the scene's x that lands mid-page.
   */
  stage: { y: number; s: number; cx: number };
  readout: Rect;
  grid: Grid;
  flee: Rect;
  party: Rect[];
}

/** How much of the 4:3 page is scene: the sky down to the foes' health. */
export const STAGE_H = 284;

/** Who is in the fight, for how closely the scene can frame them. */
export interface Cast {
  heroes: number;
  foes: number;
}

export function battleFrame(height: number, cast: Cast = { heroes: 4, foes: 4 }): BattleFrame {
  const extra = Math.max(0, height - 1300);
  const least = Math.min(1.15, 1 + extra / 1800);
  const partyH = Math.round(Math.min(180, 136 + extra * 0.16));
  const readoutH = height >= 1380 ? 150 : 118;
  const gap = 8;
  /** The slips above the board that show what falls next. */
  const next = 32;
  const stageH = Math.round(STAGE_H * least);
  const room = height - stageH - readoutH - next - partyH - 3 * gap;
  const cell = Math.min(130, Math.floor(room / ROWS));
  const partyY = height - gap - partyH;
  const gridY = partyY - gap - cell * ROWS;
  const readoutY = gridY - next - readoutH;
  // The scene may close in on a small fight, as far as the room above the
  // board allows, so long as everyone in it stays on the page.
  const left = heroSpot(cast.heroes - 1).x - 70;
  const right = FOE_X[Math.min(4, cast.foes) - 1][Math.min(4, cast.foes) - 1] + 88;
  const close = Math.min(1.5, 800 / (right - left), (readoutY - gap) / STAGE_H);
  const s = Math.max(least, close);
  const half = 400 / s;
  const cx = close > least ? Math.max(half, Math.min(800 - half, (left + right) / 2)) : 400;
  return {
    height,
    stage: { y: Math.max(0, readoutY - gap - Math.round(STAGE_H * s)), s, cx },
    readout: { x: 8, y: readoutY, w: 784, h: readoutH },
    grid: { x: 400 - (COLS * cell) / 2, y: gridY, cell },
    flee: { x: 8, y: 6, w: 140, h: 112 },
    party: [0, 1, 2, 3].map(i => ({ x: 8 + i * 198, y: partyY, w: 190, h: partyH })),
  };
}
