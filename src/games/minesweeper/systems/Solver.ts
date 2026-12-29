// Reading the field the way a player does.
//
// Three kinds of reasoning, simplest first, and nothing that needs trying a
// case out:
//
//   * one number: its mines are all found, so its other squares are safe; or
//     it has exactly as many hidden squares as mines, so all of them are.
//   * two numbers that share squares: if one needs so many more mines than
//     the other that its own squares can only just hold the difference, they
//     are all mines, and the other's own squares are safe.
//   * the count: every mine is found, or every hidden square must be one.
//
// The same rules lay a field that never forces a guess (the generator asks
// `solvable`) and explain a hint. Only numbers are trusted: a flag is the
// player's claim, not a fact.

export interface SolverField {
  cols: number;
  rows: number;
  mines: number;
}

/** How a square came to be known. Cells are indices, row * cols + col. */
export type Why =
  | { rule: 'single'; clue: number }
  /** `other` forces its own squares to be mines, which settles `clue`. */
  | { rule: 'pair'; clue: number; other: number }
  | { rule: 'count' };

export interface Found {
  cell: number;
  mine: boolean;
  why: Why;
}

const UNKNOWN = 0;
const MINE = 1;
const SAFE = 2;

export function neighbourTable(cols: number, rows: number): number[][] {
  const table: number[][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const out: number[] = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) {
            out.push(rr * cols + cc);
          }
        }
      }
      table.push(out);
    }
  }
  return table;
}

interface Clue {
  at: number;
  unknown: number[];
  /** Mines still to be found among `unknown`. */
  need: number;
}

/** What is known of a field: its open numbers and what follows from them. */
export class Knowledge {
  /** The number on an open square, or -1 while it is hidden. */
  readonly number: Int8Array;
  private readonly state: Uint8Array;
  private readonly around: number[][];
  private knownMines = 0;

  constructor(private readonly field: SolverField) {
    const total = field.cols * field.rows;
    this.number = new Int8Array(total).fill(-1);
    this.state = new Uint8Array(total);
    this.around = neighbourTable(field.cols, field.rows);
  }

  open(cell: number, number: number): void {
    this.number[cell] = number;
    this.state[cell] = SAFE;
  }

  markMine(cell: number): void {
    if (this.state[cell] === MINE) return;
    this.state[cell] = MINE;
    this.knownMines++;
  }

  isMine(cell: number): boolean {
    return this.state[cell] === MINE;
  }

  private clues(): Clue[] {
    const out: Clue[] = [];
    for (let at = 0; at < this.number.length; at++) {
      if (this.number[at] <= 0) continue;
      const unknown: number[] = [];
      let need = this.number[at];
      for (const n of this.around[at]) {
        if (this.state[n] === MINE) need--;
        else if (this.state[n] === UNKNOWN) unknown.push(n);
      }
      if (unknown.length > 0) out.push({ at, unknown, need });
    }
    return out;
  }

  /**
   * Everything that follows at the simplest level of reasoning which finds
   * anything at all. Empty when nothing is proven.
   */
  deduce(): Found[] {
    const found = new Map<number, Found>();
    const add = (cells: number[], mine: boolean, why: Why): void => {
      for (const cell of cells) {
        if (!found.has(cell)) found.set(cell, { cell, mine, why });
      }
    };
    const clues = this.clues();
    for (const c of clues) {
      if (c.need === 0) add(c.unknown, false, { rule: 'single', clue: c.at });
      else if (c.need === c.unknown.length) {
        add(c.unknown, true, { rule: 'single', clue: c.at });
      }
    }
    if (found.size > 0) return [...found.values()];

    for (const a of clues) {
      for (const b of clues) {
        if (a === b || !this.near(a.at, b.at)) continue;
        const onlyB = b.unknown.filter(x => !a.unknown.includes(x));
        if (onlyB.length === b.unknown.length) continue; // nothing shared
        if (b.need - a.need !== onlyB.length) continue;
        const onlyA = a.unknown.filter(x => !b.unknown.includes(x));
        add(onlyA, false, { rule: 'pair', clue: a.at, other: b.at });
        add(onlyB, true, { rule: 'pair', clue: b.at, other: a.at });
      }
    }
    if (found.size > 0) return [...found.values()];

    const left = this.field.mines - this.knownMines;
    const unknown: number[] = [];
    for (let i = 0; i < this.state.length; i++) {
      if (this.state[i] === UNKNOWN) unknown.push(i);
    }
    if (left === 0) add(unknown, false, { rule: 'count' });
    else if (left === unknown.length) add(unknown, true, { rule: 'count' });
    return [...found.values()];
  }

  /** Numbers more than two squares apart share nothing. */
  private near(a: number, b: number): boolean {
    const { cols } = this.field;
    return (
      Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) <= 2 &&
      Math.abs((a % cols) - (b % cols)) <= 2
    );
  }
}

/**
 * Whether a field with mines at `mines` can be finished from a first press at
 * `start` without ever guessing.
 */
export function solvable(
  field: SolverField,
  mines: readonly number[],
  start: number
): boolean {
  const total = field.cols * field.rows;
  const around = neighbourTable(field.cols, field.rows);
  const mine = new Uint8Array(total);
  for (const m of mines) mine[m] = 1;
  const count = (i: number): number =>
    around[i].reduce((n, j) => n + mine[j], 0);

  const known = new Knowledge(field);
  let opened = 0;
  const open = (cell: number): void => {
    const queue = [cell];
    while (queue.length > 0) {
      const i = queue.pop()!;
      if (mine[i] || known.number[i] >= 0) continue;
      const n = count(i);
      known.open(i, n);
      opened++;
      if (n === 0) queue.push(...around[i]);
    }
  };

  open(start);
  const safe = total - mines.length;
  while (opened < safe) {
    const found = known.deduce();
    if (found.length === 0) return false;
    for (const f of found) {
      if (f.mine) known.markMine(f.cell);
      else open(f.cell);
    }
  }
  return true;
}

/** One safe square, and the numbers that prove it. */
export interface Hint {
  safe: number;
  rule: Why['rule'];
  /** The numbers the reasoning reads: the one that clears `safe` first. */
  clues: number[];
  /** Mines the reasoning leans on, all proven. */
  mines: number[];
  /** The numbers that prove those mines. */
  support: number[];
}

/** The next safe square provable from the open numbers, or null. */
export function findHint(
  field: SolverField,
  open: ReadonlyArray<{ cell: number; number: number }>
): Hint | null {
  const known = new Knowledge(field);
  for (const o of open) known.open(o.cell, o.number);
  const around = neighbourTable(field.cols, field.rows);
  const provenBy = new Map<number, Why>();

  for (;;) {
    const found = known.deduce();
    if (found.length === 0) return null;
    const safe = found.find(f => !f.mine);
    if (!safe) {
      for (const f of found) {
        known.markMine(f.cell);
        provenBy.set(f.cell, f.why);
      }
      continue;
    }
    const why = safe.why;
    const clues =
      why.rule === 'single'
        ? [why.clue]
        : why.rule === 'pair'
          ? [why.clue, why.other]
          : [];
    const mines = [
      ...new Set(
        clues.flatMap(at => around[at].filter(n => known.isMine(n)))
      ),
    ];
    const support = [
      ...new Set(
        mines.flatMap(m => {
          const proof = provenBy.get(m);
          return proof && proof.rule !== 'count' ? [proof.clue] : [];
        })
      ),
    ].filter(at => !clues.includes(at));
    return { safe: safe.cell, rule: why.rule, clues, mines, support };
  }
}
