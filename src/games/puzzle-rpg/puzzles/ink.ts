// Ink flow: ink falls from the spouts. Set paper chutes so that every bowl
// receives its own colour, nothing spills and every seal gets wet.
//
// Rows: '.' floor, '#' paper block, 'A' 'B' spout (black, red), '>' '<' fixed
// chute sending ink right or left, 'Y' fixed fork, '*' seal the ink must cross,
// 'a' 'b' bowl. The last row holds only bowls and bare boards ('_').

export type Chute = '>' | '<' | 'Y';
export const CHUTES: readonly Chute[] = ['>', '<', 'Y'];
export type Ink = 1 | 2;

export interface InkBoard {
  w: number;
  h: number;
  cells: string[];
  spare: Record<Chute, number>;
}

export type InkState = Record<number, Chute>;

export interface Stream {
  from: number;
  to: number;
  ink: Ink;
}

export interface FlowResult {
  streams: Stream[];
  /** Cells where ink was lost. */
  spills: number[];
  filled: Map<number, Set<Ink>>;
  solved: boolean;
}

export const parseInk = (
  rows: readonly string[],
  spare: Partial<Record<Chute, number>>
): InkBoard => ({
  w: rows[0].length,
  h: rows.length,
  cells: rows.join('').split(''),
  spare: { '>': 0, '<': 0, Y: 0, ...spare },
});

export const canHold = (b: InkBoard, cell: number): boolean =>
  b.cells[cell] === '.';

/** `ask` returns true when the flow reaches a cell the solver must decide. */
export function pour(
  b: InkBoard,
  placed: InkState,
  ask?: (cell: number) => boolean
): FlowResult {
  const streams: Stream[] = [];
  const spills: number[] = [];
  const filled = new Map<number, Set<Ink>>();
  const wet = new Set<number>();
  const seen = new Set<string>();
  const queue: Array<{ from: number; at: number; ink: Ink }> = [];
  let halted = false;

  b.cells.forEach((c, i) => {
    if (c === 'A' || c === 'B') {
      queue.push({ from: i, at: i + b.w, ink: c === 'A' ? 1 : 2 });
    }
  });

  while (queue.length && !halted) {
    const { from, at, ink } = queue.pop()!;
    if (at < 0 || at >= b.cells.length) {
      spills.push(from);
      continue;
    }
    const c = b.cells[at];
    if (c === '#' || c === '_' || c === 'A' || c === 'B') {
      spills.push(from);
      continue;
    }
    // Coming round to a cell the same way twice means the ink is trapped.
    const key = `${from}>${at}:${ink}`;
    if (seen.has(key)) {
      spills.push(at);
      continue;
    }
    seen.add(key);
    streams.push({ from, to: at, ink });
    wet.add(at);
    if (c === 'a' || c === 'b') {
      if (!filled.has(at)) filled.set(at, new Set());
      filled.get(at)!.add(ink);
      continue;
    }
    let chute: Chute | undefined =
      c === '>' || c === '<' || c === 'Y' ? c : undefined;
    if (c === '.') {
      if (ask && ask(at)) {
        halted = true;
        break;
      }
      chute = placed[at];
    }
    if (!chute) {
      queue.push({ from: at, at: at + b.w, ink });
      continue;
    }
    const sides = chute === 'Y' ? [-1, 1] : [chute === '>' ? 1 : -1];
    for (const side of sides) {
      const x = (at % b.w) + side;
      // Ink turned back into the chute it came from has nowhere to go.
      if (x < 0 || x >= b.w || at + side === from) spills.push(at);
      else queue.push({ from: at, at: at + side, ink });
    }
  }

  let solved = !halted && spills.length === 0;
  b.cells.forEach((c, i) => {
    if (c === 'a' || c === 'b') {
      const got = filled.get(i);
      solved &&= got?.size === 1 && got.has(c === 'a' ? 1 : 2);
    }
    if (c === '*') solved &&= wet.has(i);
  });
  return { streams, spills, filled, solved };
}

/** Every solution, found by deciding only the cells the ink reaches. */
export function solveInk(b: InkBoard, max = 8): InkState[] {
  const found: InkState[] = [];
  const keys = new Set<string>();
  const choice = new Map<number, Chute | null>();
  const left = { ...b.spare };
  const view = (): InkState =>
    Object.fromEntries(
      [...choice].filter((e): e is [number, Chute] => e[1] !== null)
    );

  const visit = () => {
    if (found.length >= max) return;
    let open = -1;
    const result = pour(b, view(), cell => {
      if (choice.has(cell) || !(left['>'] || left['<'] || left.Y)) return false;
      open = cell;
      return true;
    });
    if (open < 0) {
      if (result.solved) {
        const state = view();
        const key = JSON.stringify(state);
        if (!keys.has(key)) {
          keys.add(key);
          found.push(state);
        }
      }
      return;
    }
    const cell = open;
    choice.set(cell, null);
    visit();
    for (const chute of CHUTES) {
      if (!left[chute]) continue;
      left[chute]--;
      choice.set(cell, chute);
      visit();
      left[chute]++;
    }
    choice.delete(cell);
  };
  visit();
  return found;
}
