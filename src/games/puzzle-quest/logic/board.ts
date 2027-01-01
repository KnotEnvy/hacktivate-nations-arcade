// The match-3 board: swaps, matches, special panes, cascades and reshuffles.
// Pure and seeded. A resolution is computed all at once and returned as steps
// that the view plays back.

import { nextFloat, shuffle, type Rng } from './rng';

export const SIZE = 8;
export const CELLS = SIZE * SIZE;

export const COLORS = ['ember', 'tide', 'leaf', 'dusk'] as const;
export type Color = (typeof COLORS)[number];

export const GEM_TYPES = [...COLORS, 'skull', 'florin'] as const;
export type BaseGem = (typeof GEM_TYPES)[number];
/** 'blot' is spilt ink: it falls, but only clears when a neighbour matches. */
export type GemType = BaseGem | 'blot';

export type Special = 'none' | 'row' | 'column' | 'burst' | 'rose';

export interface Gem {
  id: number;
  type: GemType;
  special: Special;
}

export interface Board {
  cells: Gem[];
  nextId: number;
}

export type GemWeights = Record<BaseGem, number>;

export const BASE_WEIGHTS: GemWeights = {
  ember: 1,
  tide: 1,
  leaf: 1,
  dusk: 1,
  skull: 0.8,
  florin: 0.5,
};

export type MatchShape = 'three' | 'four' | 'five' | 'angle';

export interface Match {
  type: GemType;
  cells: number[];
  shape: MatchShape;
  horizontal: boolean;
}

export interface Fall {
  id: number;
  from: number;
  to: number;
}

export interface Spawn {
  gem: Gem;
  to: number;
  /** Rows the gem travels from above the board. */
  drop: number;
}

export interface CascadeStep {
  matches: Match[];
  cleared: Array<{ index: number; gem: Gem }>;
  triggered: Array<{ index: number; special: Special }>;
  created: Array<{ index: number; gem: Gem }>;
  falls: Fall[];
  spawns: Spawn[];
}

export const rowOf = (i: number): number => Math.floor(i / SIZE);
export const colOf = (i: number): number => i % SIZE;
export const indexOf = (row: number, col: number): number => row * SIZE + col;

export const adjacent = (a: number, b: number): boolean =>
  Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b)) === 1;

export function neighbours(i: number): number[] {
  const r = rowOf(i);
  const c = colOf(i);
  const out: number[] = [];
  if (r > 0) out.push(i - SIZE);
  if (r < SIZE - 1) out.push(i + SIZE);
  if (c > 0) out.push(i - 1);
  if (c < SIZE - 1) out.push(i + 1);
  return out;
}

/** The 3x3 block around a cell, clipped to the board. */
export function block3(i: number): number[] {
  const out: number[] = [];
  for (let r = rowOf(i) - 1; r <= rowOf(i) + 1; r++) {
    for (let c = colOf(i) - 1; c <= colOf(i) + 1; c++) {
      if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) out.push(indexOf(r, c));
    }
  }
  return out;
}

export function rollType(rng: Rng, weights: GemWeights): BaseGem {
  let total = 0;
  for (const t of GEM_TYPES) total += weights[t];
  let roll = nextFloat(rng) * total;
  for (const t of GEM_TYPES) {
    roll -= weights[t];
    if (roll < 0) return t;
  }
  return 'ember';
}

const matchable = (gem: Gem | undefined): boolean =>
  gem !== undefined && gem.type !== 'blot';

/** Runs of three or more, merged where a row run and a column run cross. */
export function findMatches(cells: readonly Gem[]): Match[] {
  const runs: Array<{ cells: number[]; type: GemType; horizontal: boolean }> =
    [];
  for (let pass = 0; pass < 2; pass++) {
    const horizontal = pass === 0;
    for (let line = 0; line < SIZE; line++) {
      let start = 0;
      for (let k = 1; k <= SIZE; k++) {
        const first = horizontal
          ? cells[indexOf(line, start)]
          : cells[indexOf(start, line)];
        const next =
          k < SIZE
            ? horizontal
              ? cells[indexOf(line, k)]
              : cells[indexOf(k, line)]
            : undefined;
        if (next && matchable(first) && next.type === first.type) continue;
        if (k - start >= 3 && matchable(first)) {
          const run: number[] = [];
          for (let j = start; j < k; j++) {
            run.push(horizontal ? indexOf(line, j) : indexOf(j, line));
          }
          runs.push({ cells: run, type: first.type, horizontal });
        }
        start = k;
      }
    }
  }

  const matches: Array<Match & { longest: number; crossed: boolean }> = [];
  for (const run of runs) {
    let merged = {
      type: run.type,
      cells: run.cells,
      shape: 'three' as MatchShape,
      horizontal: run.horizontal,
      longest: run.cells.length,
      crossed: false,
    };
    for (let i = matches.length - 1; i >= 0; i--) {
      const other = matches[i];
      if (other.type !== run.type) continue;
      if (!other.cells.some(c => merged.cells.includes(c))) continue;
      merged = {
        ...merged,
        cells: Array.from(new Set([...other.cells, ...merged.cells])),
        longest: Math.max(other.longest, merged.longest),
        crossed: true,
      };
      matches.splice(i, 1);
    }
    matches.push(merged);
  }

  return matches.map(({ type, cells: group, longest, crossed, horizontal }) => ({
    type,
    cells: group,
    horizontal,
    shape:
      longest >= 5
        ? 'five'
        : crossed
          ? 'angle'
          : longest === 4
            ? 'four'
            : 'three',
  }));
}

function hasRunThrough(cells: readonly Gem[], i: number): boolean {
  const gem = cells[i];
  if (!matchable(gem)) return false;
  const r = rowOf(i);
  const c = colOf(i);
  let n = 1;
  for (let k = c - 1; k >= 0 && cells[indexOf(r, k)].type === gem.type; k--) n++;
  for (let k = c + 1; k < SIZE && cells[indexOf(r, k)].type === gem.type; k++) n++;
  if (n >= 3) return true;
  n = 1;
  for (let k = r - 1; k >= 0 && cells[indexOf(k, c)].type === gem.type; k--) n++;
  for (let k = r + 1; k < SIZE && cells[indexOf(k, c)].type === gem.type; k++) n++;
  return n >= 3;
}

const swapCells = (cells: Gem[], a: number, b: number): void => {
  const t = cells[a];
  cells[a] = cells[b];
  cells[b] = t;
};

/** Adjacent, neither blotted, and the exchange makes a match. */
export function isLegalSwap(board: Board, a: number, b: number): boolean {
  const { cells } = board;
  if (!cells[a] || !cells[b] || !adjacent(a, b)) return false;
  if (cells[a].type === 'blot' || cells[b].type === 'blot') return false;
  if (cells[a].type === cells[b].type) return false;
  swapCells(cells, a, b);
  const legal = hasRunThrough(cells, a) || hasRunThrough(cells, b);
  swapCells(cells, a, b);
  return legal;
}

export function legalMoves(board: Board): Array<[number, number]> {
  const moves: Array<[number, number]> = [];
  for (let i = 0; i < CELLS; i++) {
    if (colOf(i) < SIZE - 1 && isLegalSwap(board, i, i + 1)) {
      moves.push([i, i + 1]);
    }
    if (rowOf(i) < SIZE - 1 && isLegalSwap(board, i, i + SIZE)) {
      moves.push([i, i + SIZE]);
    }
  }
  return moves;
}

export function swap(board: Board, a: number, b: number): void {
  swapCells(board.cells, a, b);
}

const newGem = (
  board: Board,
  type: GemType,
  special: Special = 'none'
): Gem => ({ id: board.nextId++, type, special });

export function cloneBoard(board: Board): Board {
  return { cells: board.cells.slice(), nextId: board.nextId };
}

/** A fresh board with no standing match and at least one move. */
export function createBoard(rng: Rng, weights: GemWeights): Board {
  for (;;) {
    const board: Board = { cells: [], nextId: 1 };
    for (let i = 0; i < CELLS; i++) {
      const r = rowOf(i);
      const c = colOf(i);
      let type = rollType(rng, weights);
      for (let tries = 0; tries < 20; tries++) {
        const row =
          c >= 2 &&
          board.cells[i - 1].type === type &&
          board.cells[i - 2].type === type;
        const column =
          r >= 2 &&
          board.cells[i - SIZE].type === type &&
          board.cells[i - 2 * SIZE].type === type;
        if (!row && !column) break;
        type = rollType(rng, weights);
      }
      board.cells.push(newGem(board, type));
    }
    if (findMatches(board.cells).length === 0 && legalMoves(board).length > 0) {
      return board;
    }
  }
}

/** Rearranges the gems on a stuck board; repaints it if no order can work. */
export function reshuffle(board: Board, rng: Rng, weights: GemWeights): void {
  for (let attempt = 0; attempt < 60; attempt++) {
    shuffle(rng, board.cells);
    if (findMatches(board.cells).length === 0 && legalMoves(board).length > 0) {
      return;
    }
  }
  const fresh = createBoard(rng, weights);
  board.cells = fresh.cells.map(gem => newGem(board, gem.type));
}

/** Where a new special pane appears within its match. */
function anchorFor(match: Match, preferred: readonly number[]): number {
  const swapped = preferred.find(i => match.cells.includes(i));
  if (swapped !== undefined) return swapped;
  if (match.shape === 'angle') {
    const corner = match.cells.find(
      i =>
        match.cells.filter(j => rowOf(j) === rowOf(i)).length >= 3 &&
        match.cells.filter(j => colOf(j) === colOf(i)).length >= 3
    );
    if (corner !== undefined) return corner;
  }
  return match.cells[Math.floor(match.cells.length / 2)];
}

const specialFor = (match: Match): Special => {
  if (match.shape === 'five') return 'rose';
  if (match.shape === 'angle') return 'burst';
  if (match.shape === 'four') return match.horizontal ? 'row' : 'column';
  return 'none';
};

/** Cells a special pane takes with it when it is cleared. */
function reachOf(cells: readonly Gem[], i: number): number[] {
  const gem = cells[i];
  switch (gem.special) {
    case 'row':
      return Array.from({ length: SIZE }, (_, c) => indexOf(rowOf(i), c));
    case 'column':
      return Array.from({ length: SIZE }, (_, r) => indexOf(r, colOf(i)));
    case 'burst':
      return block3(i);
    case 'rose':
      return cells.reduce<number[]>((out, other, j) => {
        if (other.type === gem.type) out.push(j);
        return out;
      }, []);
    default:
      return [];
  }
}

export interface ResolveOptions {
  rng: Rng;
  weights: GemWeights;
  /** Cells the player just moved: new special panes appear there. */
  preferred?: readonly number[];
  /** Cells a spell destroys before anything else matches. */
  destroy?: readonly number[];
  /** For look-ahead: refills become blots so nobody peeks at future gems. */
  blind?: boolean;
}

const MAX_STEPS = 40;

/** Clears, drops and refills until the board is still. Mutates the board. */
export function resolve(board: Board, options: ResolveOptions): CascadeStep[] {
  const { rng, weights, blind = false } = options;
  const steps: CascadeStep[] = [];
  let preferred = options.preferred ?? [];
  let destroy = options.destroy ?? [];

  while (steps.length < MAX_STEPS) {
    const matches = destroy.length ? [] : findMatches(board.cells);
    if (matches.length === 0 && destroy.length === 0) break;
    const { cells } = board;

    const gone = new Set<number>(destroy);
    for (const match of matches) for (const i of match.cells) gone.add(i);

    // Ink washes off when a gem beside it matches.
    for (const match of matches) {
      for (const i of match.cells) {
        for (const j of neighbours(i)) {
          if (cells[j].type === 'blot') gone.add(j);
        }
      }
    }

    const created: CascadeStep['created'] = [];
    for (const match of matches) {
      const special = specialFor(match);
      if (special === 'none') continue;
      const index = anchorFor(match, preferred);
      created.push({
        index,
        gem: newGem(board, match.type, special),
      });
    }

    const triggered: CascadeStep['triggered'] = [];
    const queue = Array.from(gone);
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k];
      if (cells[i].special === 'none') continue;
      triggered.push({ index: i, special: cells[i].special });
      for (const j of reachOf(cells, i)) {
        if (!gone.has(j)) {
          gone.add(j);
          queue.push(j);
        }
      }
    }

    const cleared = Array.from(gone)
      .sort((a, b) => a - b)
      .map(index => ({ index, gem: cells[index] }));

    const next: Array<Gem | null> = cells.slice();
    for (const i of gone) next[i] = null;
    for (const made of created) next[made.index] = made.gem;

    const falls: Fall[] = [];
    const spawns: Spawn[] = [];
    for (let c = 0; c < SIZE; c++) {
      let write = SIZE - 1;
      for (let r = SIZE - 1; r >= 0; r--) {
        const gem = next[indexOf(r, c)];
        if (!gem) continue;
        if (write !== r) {
          next[indexOf(write, c)] = gem;
          next[indexOf(r, c)] = null;
          falls.push({
            id: gem.id,
            from: indexOf(r, c),
            to: indexOf(write, c),
          });
        }
        write--;
      }
      const missing = write + 1;
      for (let r = write; r >= 0; r--) {
        const gem = newGem(board, blind ? 'blot' : rollType(rng, weights));
        next[indexOf(r, c)] = gem;
        spawns.push({ gem, to: indexOf(r, c), drop: missing });
      }
    }

    board.cells = next as Gem[];
    steps.push({ matches, cleared, triggered, created, falls, spawns });
    preferred = [];
    destroy = [];
  }
  return steps;
}
