export const KINDS = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'] as const;
export type Kind = (typeof KINDS)[number];
export type Cell = readonly [x: number, y: number];
export type Rotation = 0 | 1 | 2 | 3;

/** Spawn orientation inside each shape's square box. */
const BASE: Record<Kind, { size: number; cells: Cell[] }> = {
  I: {
    size: 4,
    cells: [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
  },
  O: {
    size: 2,
    cells: [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ],
  },
  T: {
    size: 3,
    cells: [
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
  S: {
    size: 3,
    cells: [
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
    ],
  },
  Z: {
    size: 3,
    cells: [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1],
    ],
  },
  J: {
    size: 3,
    cells: [
      [0, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
  L: {
    size: 3,
    cells: [
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
};

const turn = (cells: Cell[], size: number): Cell[] =>
  cells.map(([x, y]) => [size - 1 - y, x]);

export const SHAPES = Object.fromEntries(
  KINDS.map(kind => {
    const { size, cells } = BASE[kind];
    const r1 = turn(cells, size);
    const r2 = turn(r1, size);
    return [kind, [cells, r1, r2, turn(r2, size)]];
  })
) as Record<Kind, Cell[][]>;

export const boxSize = (kind: Kind): number => BASE[kind].size;

/**
 * Where a turned piece may be nudged, tried in order. `s` leads with the side
 * the turn swings toward, sinking is preferred over climbing, and only the last
 * three entries lift the piece.
 */
export function kickOffsets(dir: 1 | -1): Cell[] {
  const s = -dir;
  return [
    [0, 0],
    [s, 0],
    [-s, 0],
    [0, 1],
    [s, 1],
    [-s, 1],
    [0, 2],
    [s, 2],
    [-s, 2],
    [s * 2, 0],
    [-s * 2, 0],
    [0, -1],
    [s, -1],
    [-s, -1],
  ];
}
