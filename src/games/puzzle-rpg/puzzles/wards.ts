// Sliding wards: a pushed stone runs until something stops it. Every ward has
// to come to rest on the seal that carries its mark.
//
// Rows: '#' rock, '.' floor, 'o' wet ink (stops a stone that enters it),
// 'A'-'D' ward, 'a'-'d' its seal.

export const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export type Dir = 0 | 1 | 2 | 3;

export interface WardBoard {
  w: number;
  h: number;
  wall: boolean[];
  pool: boolean[];
  /** Cell each ward must reach, by ward index. */
  seals: number[];
  start: number[];
}

export interface WardMove {
  ward: number;
  dir: Dir;
}

export function parseWards(rows: readonly string[]): WardBoard {
  const w = rows[0].length;
  const h = rows.length;
  const board: WardBoard = {
    w,
    h,
    wall: [],
    pool: [],
    seals: [],
    start: [],
  };
  rows.join('').split('').forEach((c, i) => {
    board.wall[i] = c === '#';
    board.pool[i] = c === 'o';
    if (c >= 'a' && c <= 'd') board.seals[c.charCodeAt(0) - 97] = i;
    if (c >= 'A' && c <= 'D') board.start[c.charCodeAt(0) - 65] = i;
  });
  if (board.start.length !== board.seals.length) {
    throw new Error('Every ward needs a seal.');
  }
  return board;
}

/** Where ward `ward` comes to rest if pushed; its own cell if it cannot move. */
export function slide(
  b: WardBoard,
  at: readonly number[],
  ward: number,
  dir: Dir
): number {
  const [dx, dy] = DIRS[dir];
  let x = at[ward] % b.w;
  let y = Math.floor(at[ward] / b.w);
  for (;;) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h) break;
    const next = ny * b.w + nx;
    if (b.wall[next] || at.includes(next)) break;
    x = nx;
    y = ny;
    if (b.pool[next]) break;
  }
  return y * b.w + x;
}

export const wardsSolved = (b: WardBoard, at: readonly number[]): boolean =>
  b.seals.every((seal, i) => at[i] === seal);

const encode = (at: readonly number[]): number =>
  at.reduce((n, p) => n * 64 + p, 0);

/** Shortest list of pushes from `from`, or null if there is none. */
export function solveWards(
  b: WardBoard,
  from: readonly number[] = b.start,
  limit = 400_000
): WardMove[] | null {
  if (wardsSolved(b, from)) return [];
  const seen = new Map<number, { prev: number; move: WardMove } | null>();
  seen.set(encode(from), null);
  let frontier: number[][] = [[...from]];
  while (frontier.length && seen.size < limit) {
    const next: number[][] = [];
    for (const at of frontier) {
      const key = encode(at);
      for (let ward = 0; ward < at.length; ward++) {
        for (let dir = 0 as Dir; dir < 4; dir++) {
          const to = slide(b, at, ward, dir);
          if (to === at[ward]) continue;
          const moved = at.slice();
          moved[ward] = to;
          const movedKey = encode(moved);
          if (seen.has(movedKey)) continue;
          seen.set(movedKey, { prev: key, move: { ward, dir } });
          if (wardsSolved(b, moved)) {
            const path: WardMove[] = [];
            for (let k = movedKey; ; ) {
              const step = seen.get(k);
              if (!step) break;
              path.unshift(step.move);
              k = step.prev;
            }
            return path;
          }
          next.push(moved);
        }
      }
    }
    frontier = next;
  }
  return null;
}
