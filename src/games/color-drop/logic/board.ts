/** The tray: 8 by 8 drops, matched in lines of three or more. */
export const SIZE = 8;
export const COLORS = 6;
/** A prism has no colour of its own. */
export const NO_COLOR = -1;

export type Special = 'none' | 'row' | 'col' | 'bomb' | 'prism';

export interface Drop {
  id: number;
  color: number;
  special: Special;
}

export interface Pos {
  r: number;
  c: number;
}

export type Grid = (Drop | null)[][];

export interface Match {
  cells: Pos[];
  color: number;
  /** The special this shape earns, if any. */
  makes: Special;
}

export const inside = (r: number, c: number): boolean =>
  r >= 0 && r < SIZE && c >= 0 && c < SIZE;

export const adjacent = (a: Pos, b: Pos): boolean =>
  Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

export const same = (a: Pos, b: Pos): boolean => a.r === b.r && a.c === b.c;

export const keyOf = (p: Pos): number => p.r * SIZE + p.c;

export function swapCells(grid: Grid, a: Pos, b: Pos): void {
  const held = grid[a.r][a.c];
  grid[a.r][a.c] = grid[b.r][b.c];
  grid[b.r][b.c] = held;
}

interface Run {
  cells: Pos[];
  color: number;
  across: boolean;
}

function runs(grid: Grid): Run[] {
  const out: Run[] = [];
  for (const across of [true, false]) {
    for (let line = 0; line < SIZE; line++) {
      let start = 0;
      const at = (i: number) => (across ? grid[line][i] : grid[i][line]);
      for (let i = 1; i <= SIZE; i++) {
        const color = at(start)?.color ?? NO_COLOR;
        if (i < SIZE && color !== NO_COLOR && at(i)?.color === color) continue;
        if (i - start >= 3 && color !== NO_COLOR) {
          out.push({
            color,
            across,
            cells: Array.from({ length: i - start }, (_, k) =>
              across ? { r: line, c: start + k } : { r: start + k, c: line }
            ),
          });
        }
        start = i;
      }
    }
  }
  return out;
}

/**
 * Runs that share a drop join into one match. Four in a line earns a line
 * clearer; five, or an L or T, earns a bomb; six in a line earns a prism.
 */
export function findMatches(grid: Grid): Match[] {
  const groups: { runs: Run[]; keys: Set<number> }[] = [];
  for (const run of runs(grid)) {
    const keys = run.cells.map(keyOf);
    const touching = groups.filter(g => keys.some(k => g.keys.has(k)));
    const group = { runs: [run], keys: new Set(keys) };
    for (const other of touching) {
      group.runs.push(...other.runs);
      other.keys.forEach(k => group.keys.add(k));
      groups.splice(groups.indexOf(other), 1);
    }
    groups.push(group);
  }
  return groups.map(({ runs: parts, keys }) => {
    const longest = Math.max(...parts.map(p => p.cells.length));
    const crossed = parts.some(p => p.across) && parts.some(p => !p.across);
    const makes: Special =
      longest >= 6
        ? 'prism'
        : longest === 5 || crossed
          ? 'bomb'
          : longest === 4
            ? parts[0].across
              ? 'row'
              : 'col'
            : 'none';
    return {
      color: parts[0].color,
      makes,
      cells: [...keys].map(k => ({ r: Math.floor(k / SIZE), c: k % SIZE })),
    };
  });
}

function lineAt(grid: Grid, p: Pos): boolean {
  const color = grid[p.r][p.c]?.color;
  if (color === undefined || color === NO_COLOR) return false;
  for (const [dr, dc] of [
    [0, 1],
    [1, 0],
  ]) {
    let n = 1;
    for (const sign of [-1, 1]) {
      let r = p.r + dr * sign;
      let c = p.c + dc * sign;
      while (inside(r, c) && grid[r][c]?.color === color) {
        n++;
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (n >= 3) return true;
  }
  return false;
}

/** Two specials, or a prism with anything, fire on a swap without a match. */
export const isCombo = (a: Drop, b: Drop): boolean =>
  a.special === 'prism' ||
  b.special === 'prism' ||
  (a.special !== 'none' && b.special !== 'none');

export function swapWorks(grid: Grid, a: Pos, b: Pos): boolean {
  const da = grid[a.r][a.c];
  const db = grid[b.r][b.c];
  if (!da || !db || !adjacent(a, b)) return false;
  if (isCombo(da, db)) return true;
  swapCells(grid, a, b);
  const works = lineAt(grid, a) || lineAt(grid, b);
  swapCells(grid, a, b);
  return works;
}

export function findMoves(grid: Grid): [Pos, Pos][] {
  const moves: [Pos, Pos][] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (c + 1 < SIZE && swapWorks(grid, { r, c }, { r, c: c + 1 })) {
        moves.push([
          { r, c },
          { r, c: c + 1 },
        ]);
      }
      if (r + 1 < SIZE && swapWorks(grid, { r, c }, { r: r + 1, c })) {
        moves.push([
          { r, c },
          { r: r + 1, c },
        ]);
      }
    }
  }
  return moves;
}

/** Hands out drops with unique ids, so the view can follow each one. */
export class Dispenser {
  private nextId = 1;

  constructor(
    readonly rng: () => number,
    public colors = COLORS
  ) {}

  drop(
    color = Math.floor(this.rng() * this.colors),
    special: Special = 'none'
  ): Drop {
    return { id: this.nextId++, color, special };
  }

  /** A full tray with no ready-made lines and at least one move. */
  tray(): Grid {
    for (let attempt = 0; ; attempt++) {
      const grid: Grid = [];
      for (let r = 0; r < SIZE; r++) {
        grid.push([]);
        for (let c = 0; c < SIZE; c++) {
          let drop = this.drop();
          while (
            (c >= 2 &&
              grid[r][c - 1]!.color === drop.color &&
              grid[r][c - 2]!.color === drop.color) ||
            (r >= 2 &&
              grid[r - 1][c]!.color === drop.color &&
              grid[r - 2][c]!.color === drop.color)
          ) {
            drop = this.drop((drop.color + 1) % this.colors);
          }
          grid[r].push(drop);
        }
      }
      if (findMoves(grid).length || attempt > 50) return grid;
    }
  }

  /** Stir a tray with no moves left, keeping the same drops. */
  shuffle(grid: Grid): void {
    const drops = grid.flat() as Drop[];
    for (let attempt = 0; attempt < 200; attempt++) {
      for (let i = drops.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [drops[i], drops[j]] = [drops[j], drops[i]];
      }
      drops.forEach((d, i) => (grid[Math.floor(i / SIZE)][i % SIZE] = d));
      if (!findMatches(grid).length && findMoves(grid).length) return;
    }
    // Hopeless mix: pour a fresh tray.
    this.tray().forEach((row, r) => row.forEach((d, c) => (grid[r][c] = d)));
  }
}
