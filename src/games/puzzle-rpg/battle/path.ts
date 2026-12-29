// Pure geometry of a brush stroke on the rune grid.

export const COLS = 6;
export const ROWS = 5;
export const CELLS = COLS * ROWS;

export const colOf = (i: number): number => i % COLS;
export const rowOf = (i: number): number => Math.floor(i / COLS);
export const cellAt = (x: number, y: number): number => y * COLS + x;

export function adjacent(a: number, b: number): boolean {
  if (a === b) return false;
  return (
    Math.abs(colOf(a) - colOf(b)) <= 1 && Math.abs(rowOf(a) - rowOf(b)) <= 1
  );
}

export function neighbours(i: number, diagonal = true): number[] {
  const out: number[] = [];
  const x = colOf(i);
  const y = rowOf(i);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (!diagonal && dx && dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS)
        out.push(cellAt(nx, ny));
    }
  }
  return out;
}

/**
 * Cells a ring shuts in. The stroke must end beside where it began; the
 * flood runs on straight neighbours so a diagonal step still holds water.
 */
export function enclosed(path: readonly number[], ringAt: number): number[] {
  if (path.length < ringAt || path.length < 4) return [];
  if (!adjacent(path[0], path[path.length - 1])) return [];
  const wall = new Set(path);
  const outside = new Set<number>();
  const stack: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    const x = colOf(i);
    const y = rowOf(i);
    const border = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1;
    if (border && !wall.has(i)) {
      outside.add(i);
      stack.push(i);
    }
  }
  while (stack.length) {
    for (const n of neighbours(stack.pop()!, false)) {
      if (!wall.has(n) && !outside.has(n)) {
        outside.add(n);
        stack.push(n);
      }
    }
  }
  const inside: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    if (!wall.has(i) && !outside.has(i)) inside.push(i);
  }
  return inside;
}

export interface Shapes {
  line: boolean;
  hook: boolean;
  zigzag: boolean;
  ring: number[];
}

export function readShapes(
  path: readonly number[],
  lineAt: number,
  ringAt: number
): Shapes {
  const dirs: Array<[number, number]> = [];
  for (let i = 1; i < path.length; i++) {
    dirs.push([
      colOf(path[i]) - colOf(path[i - 1]),
      rowOf(path[i]) - rowOf(path[i - 1]),
    ]);
  }
  const same = (a: [number, number], b: [number, number]) =>
    a[0] === b[0] && a[1] === b[1];

  // Straight segments: [direction, steps].
  const segments: Array<{ d: [number, number]; n: number }> = [];
  for (const d of dirs) {
    const last = segments[segments.length - 1];
    if (last && same(last.d, d)) last.n++;
    else segments.push({ d, n: 1 });
  }

  const line = segments.some(s => s.n >= lineAt - 1);

  let hook = false;
  for (let i = 1; i < segments.length; i++) {
    const a = segments[i - 1];
    const b = segments[i];
    const straight = (d: [number, number]) => d[0] === 0 || d[1] === 0;
    if (
      a.n >= 2 &&
      b.n >= 2 &&
      straight(a.d) &&
      straight(b.d) &&
      a.d[0] * b.d[0] + a.d[1] * b.d[1] === 0
    ) {
      hook = true;
    }
  }

  // Four steps that swing back and forth between two directions.
  let zigzag = false;
  for (let i = 3; i < dirs.length; i++) {
    const [a, b, c, d] = [dirs[i - 3], dirs[i - 2], dirs[i - 1], dirs[i]];
    const reversing = a[0] === -b[0] && a[1] === -b[1];
    if (same(a, c) && same(b, d) && !same(a, b) && !reversing) zigzag = true;
  }

  return { line, hook, zigzag, ring: enclosed(path, ringAt) };
}

export const runPower = (n: number): number => n + 0.25 * ((n * (n - 1)) / 2);
