// Grid rules: what can be walked, where blocks may go, the route the toys will
// take, and when a straight run of blocks fuses.

import type { MapDef } from '../content/maps';
import {
  BASTION_RUN,
  CELLS,
  COLS,
  ROWS,
  type Block,
  type Terrain,
} from './types';

export const colOf = (cell: number): number => cell % COLS;
export const rowOf = (cell: number): number => Math.floor(cell / COLS);
export const cellAt = (col: number, row: number): number => row * COLS + col;
export const inside = (col: number, row: number): boolean =>
  col >= 0 && col < COLS && row >= 0 && row < ROWS;

const KEY: Record<string, Terrain> = {
  '.': 'paper',
  p: 'paper',
  '#': 'clutter',
  m: 'mug',
  L: 'lamp',
  f: 'fan',
  i: 'ink',
  b: 'brass',
  h: 'stud',
  '>': 'beltR',
  '<': 'beltL',
  '^': 'beltU',
  v: 'beltD',
  x: 'rulerA',
  y: 'rulerB',
  '1': 'entry',
  '2': 'entry',
  '3': 'entry',
  K: 'keep',
};

export interface Layout {
  terrain: Terrain[];
  /** Door cells in the order of their numbers. */
  entries: number[];
  keep: number;
  /** Cells that start with a fixed pine block. */
  fixed: number[];
  hasRulers: boolean;
}

export function readLayout(map: MapDef): Layout {
  const terrain: Terrain[] = new Array<Terrain>(CELLS).fill('paper');
  const doors: Array<[string, number]> = [];
  const fixed: number[] = [];
  let keep = 0;
  map.layout.forEach((line, r) => {
    for (let c = 0; c < COLS; c++) {
      const ch = line[c] ?? '.';
      const cell = cellAt(c, r);
      terrain[cell] = KEY[ch] ?? 'paper';
      if (ch === 'p') fixed.push(cell);
      if (ch === 'K') keep = cell;
      if (ch >= '1' && ch <= '3') doors.push([ch, cell]);
    }
  });
  doors.sort((a, b) => a[0].localeCompare(b[0]));
  return {
    terrain,
    entries: doors.map(d => d[1]),
    keep,
    fixed,
    hasRulers: terrain.some(t => t === 'rulerA' || t === 'rulerB'),
  };
}

export const buildable = (t: Terrain): boolean =>
  t === 'paper' || t === 'brass' || t === 'stud';

/** Which ruler is down during a wave: they trade places every third one. */
export const rulerPhase = (wave: number): 0 | 1 =>
  (Math.floor(wave / 3) % 2) as 0 | 1;

export function solidTerrain(t: Terrain, phase: 0 | 1): boolean {
  switch (t) {
    case 'clutter':
    case 'mug':
    case 'lamp':
    case 'fan':
      return true;
    case 'rulerA':
      return phase === 0;
    case 'rulerB':
      return phase === 1;
    default:
      return false;
  }
}

/** Steps to the toy box from every cell, or -1 where it cannot be reached. */
export function pathField(
  solid: (cell: number) => boolean,
  goal: number,
  out: Int16Array = new Int16Array(CELLS)
): Int16Array {
  out.fill(-1);
  const queue = new Int16Array(CELLS);
  let head = 0;
  let tail = 0;
  out[goal] = 0;
  queue[tail++] = goal;
  while (head < tail) {
    const cell = queue[head++];
    const d = out[cell] + 1;
    const c = colOf(cell);
    if (c + 1 < COLS) visit(cell + 1, d);
    if (c > 0) visit(cell - 1, d);
    if (cell + COLS < CELLS) visit(cell + COLS, d);
    if (cell >= COLS) visit(cell - COLS, d);
  }
  return out;

  function visit(next: number, d: number): void {
    if (out[next] !== -1 || solid(next)) return;
    out[next] = d;
    queue[tail++] = next;
  }
}

const HEADINGS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/**
 * The next cell downhill. Keeps the present heading when it can, so routes are
 * long straight lines rather than staircases, and the preview matches the march.
 */
export function downhill(
  field: Int16Array,
  cell: number,
  dx: number,
  dy: number
): number {
  const want = field[cell] - 1;
  if (want < 0) return cell;
  const c = colOf(cell);
  const r = rowOf(cell);
  if (inside(c + dx, r + dy) && (dx || dy)) {
    const ahead = cellAt(c + dx, r + dy);
    if (field[ahead] === want) return ahead;
  }
  for (const [hx, hy] of HEADINGS) {
    if (!inside(c + hx, r + hy)) continue;
    const next = cellAt(c + hx, r + hy);
    if (field[next] === want) return next;
  }
  return cell;
}

/** Which way a walker faces as it steps through its door. */
export function doorHeading(entry: number): [number, number] {
  if (colOf(entry) === 0) return [1, 0];
  if (colOf(entry) === COLS - 1) return [-1, 0];
  if (rowOf(entry) === 0) return [0, 1];
  return [0, -1];
}

/** The cells from a door to the toy box, both included. */
export function route(field: Int16Array, entry: number): number[] {
  if (field[entry] < 0) return [];
  const cells = [entry];
  let [dx, dy] = doorHeading(entry);
  let cell = entry;
  while (field[cell] > 0) {
    const next = downhill(field, cell, dx, dy);
    if (next === cell) break;
    dx = colOf(next) - colOf(cell);
    dy = rowOf(next) - rowOf(cell);
    cell = next;
    cells.push(cell);
  }
  return cells;
}

export interface Run {
  across: boolean;
  cells: number[];
}

/** Every unbroken row or column of blocks at least `min` long. */
export function blockRuns(
  blocks: ReadonlyArray<Block | null>,
  extra: ReadonlySet<number> | null = null,
  min = BASTION_RUN
): Run[] {
  const runs: Run[] = [];
  const filled = (cell: number) => blocks[cell] !== null || !!extra?.has(cell);
  for (const across of [true, false]) {
    const lines = across ? ROWS : COLS;
    const length = across ? COLS : ROWS;
    for (let line = 0; line < lines; line++) {
      let run: number[] = [];
      for (let i = 0; i <= length; i++) {
        const cell =
          i < length ? (across ? cellAt(i, line) : cellAt(line, i)) : -1;
        if (cell >= 0 && filled(cell)) {
          run.push(cell);
          continue;
        }
        if (run.length >= min) runs.push({ across, cells: run });
        run = [];
      }
    }
  }
  return runs;
}

/** Cells touching any of `cells`, corners included. */
export function neighbours(cells: readonly number[]): Set<number> {
  const out = new Set<number>();
  for (const cell of cells) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = colOf(cell) + dc;
        const r = rowOf(cell) + dr;
        if ((dc || dr) && inside(c, r)) out.add(cellAt(c, r));
      }
    }
  }
  return out;
}
