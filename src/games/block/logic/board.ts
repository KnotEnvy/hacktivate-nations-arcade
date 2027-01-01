import { SHAPES, type Cell, type Kind, type Rotation } from './pieces';

export const COLS = 10;
export const VISIBLE_ROWS = 20;
/** Rows above the glass where pieces arrive. */
export const HIDDEN_ROWS = 3;
export const ROWS = VISIBLE_ROWS + HIDDEN_ROWS;

export type Board = (Kind | null)[][];

export interface Placed {
  kind: Kind;
  rot: Rotation;
  x: number;
  y: number;
}

const emptyRow = (): (Kind | null)[] => new Array(COLS).fill(null);

export const createBoard = (): Board => Array.from({ length: ROWS }, emptyRow);

export const cellsOf = (p: Placed): Cell[] =>
  SHAPES[p.kind][p.rot].map(([x, y]) => [p.x + x, p.y + y]);

export function fits(board: Board, p: Placed): boolean {
  for (const [dx, dy] of SHAPES[p.kind][p.rot]) {
    const x = p.x + dx;
    const y = p.y + dy;
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS || board[y][x]) return false;
  }
  return true;
}

export function dropDistance(board: Board, p: Placed): number {
  const probe = { ...p };
  let n = 0;
  probe.y++;
  while (fits(board, probe)) {
    n++;
    probe.y++;
  }
  return n;
}

export function place(board: Board, p: Placed): Cell[] {
  const cells = cellsOf(p);
  for (const [x, y] of cells) board[y][x] = p.kind;
  return cells;
}

export const fullRows = (board: Board): number[] =>
  board.reduce<number[]>((rows, row, y) => {
    if (row.every(Boolean)) rows.push(y);
    return rows;
  }, []);

export function removeRows(board: Board, rows: number[]): void {
  for (const y of [...rows].sort((a, b) => a - b)) {
    board.splice(y, 1);
    board.unshift(emptyRow());
  }
}

export const isEmpty = (board: Board): boolean =>
  board.every(row => row.every(cell => !cell));

/** Rows from the floor to the highest filled cell. */
export function stackHeight(board: Board): number {
  const top = board.findIndex(row => row.some(Boolean));
  return top < 0 ? 0 : ROWS - top;
}
