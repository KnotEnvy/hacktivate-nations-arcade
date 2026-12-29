// One puzzle being played: moves, undo, reset, two free hints and a paid move,
// for all three families. Pure, so it can be saved, resumed and tested.

import type { PuzzleDef } from '../content/puzzles';
import { canHold, CHUTES, parseInk, pour, solveInk, type Chute, type InkBoard, type InkState } from './ink';
import { initialLanterns, parseLanterns, shine, solveLanterns, type LanternBoard, type LanternState, type Screen } from './lanterns';
import { parseWards, slide, solveWards, wardsSolved, type Dir, type WardBoard } from './wards';

export function mirrorPuzzle(def: PuzzleDef): PuzzleDef {
  const flip = (rows: readonly string[], swap: Record<string, string>) =>
    rows.map(r => [...r].reverse().map(c => swap[c] ?? c).join(''));
  if (def.family === 'wards') return { ...def, rows: flip(def.rows, {}) };
  if (def.family === 'ink') {
    return {
      ...def,
      rows: flip(def.rows, { '<': '>', '>': '<' }),
      spare: { '>': def.spare['<'] ?? 0, '<': def.spare['>'] ?? 0, Y: def.spare.Y ?? 0 },
    };
  }
  return {
    ...def,
    rows: flip(def.rows, { '<': '>', '>': '<', '/': '\\', '\\': '/', p: 'q', q: 'p', m: 'n', n: 'm' }),
  };
}

export type Board =
  | { family: 'wards'; board: WardBoard }
  | { family: 'lanterns'; board: LanternBoard }
  | { family: 'ink'; board: InkBoard };

export type PuzzleState = number[] | LanternState | InkState;

export interface Hint {
  text: string;
  /** Cell to draw the eye to. */
  cell?: number;
  moved?: boolean;
}

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const record = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

export class PuzzleSession {
  readonly data: Board;
  state: PuzzleState;
  history: PuzzleState[] = [];
  hints = 0;
  /** Moves the room made for the player; any at all holds its treasure back. */
  made = 0;

  constructor(
    readonly def: PuzzleDef,
    saved?: { state: unknown; history: unknown[]; hints: number; made?: number }
  ) {
    if (def.family === 'wards') this.data = { family: 'wards', board: parseWards(def.rows) };
    else if (def.family === 'lanterns') this.data = { family: 'lanterns', board: parseLanterns(def.rows, def.spare) };
    else this.data = { family: 'ink', board: parseInk(def.rows, def.spare) };
    this.state = this.opening();
    if (saved) {
      this.state = this.read(saved.state) ?? this.state;
      // Not flatMap: a ward position is itself an array and would be unrolled.
      this.history = saved.history
        .map(h => this.read(h))
        .filter((h): h is PuzzleState => h !== null);
      this.hints = saved.hints;
      this.made = saved.made ?? 0;
    }
  }

  private opening(): PuzzleState {
    const d = this.data;
    if (d.family === 'wards') return d.board.start.slice();
    if (d.family === 'lanterns') return initialLanterns(d.board);
    return {};
  }

  /** A saved position, or null if it could not have come from this board. */
  private read(raw: unknown): PuzzleState | null {
    const d = this.data;
    if (d.family === 'wards') {
      const ok =
        Array.isArray(raw) &&
        raw.length === d.board.start.length &&
        new Set(raw).size === raw.length &&
        raw.every(p => Number.isInteger(p) && p >= 0 && p < d.board.w * d.board.h && !d.board.wall[p as number]);
      return ok ? [...(raw as number[])] : null;
    }
    if (d.family === 'lanterns') {
      const out = initialLanterns(d.board);
      const turned = record(record(raw).turned);
      for (const key of Object.keys(out.turned)) {
        const v = turned[key];
        if (v === '/' || v === '\\') out.turned[Number(key)] = v;
      }
      for (const [key, v] of Object.entries(record(record(raw).placed))) {
        const cell = Number(key);
        if (d.board.cells[cell] === '.' && (v === '/' || v === '\\') && Object.keys(out.placed).length < d.board.spare) out.placed[cell] = v;
      }
      return out;
    }
    const out: InkState = {};
    const left = { ...d.board.spare };
    for (const [key, v] of Object.entries(record(raw))) {
      const cell = Number(key);
      if (canHold(d.board, cell) && CHUTES.includes(v as Chute) && left[v as Chute] > 0) {
        left[v as Chute]--;
        out[cell] = v as Chute;
      }
    }
    return out;
  }

  serialize(): { state: unknown; history: unknown[]; hints: number; made: number } {
    return { state: this.state, history: this.history.slice(-60), hints: this.hints, made: this.made };
  }

  get moves(): number {
    return this.history.length;
  }

  solved(): boolean {
    const d = this.data;
    if (d.family === 'wards') return wardsSolved(d.board, this.state as number[]);
    if (d.family === 'lanterns') return shine(d.board, this.state as LanternState).solved;
    return pour(d.board, this.state as InkState).solved;
  }

  private commit(next: PuzzleState): void {
    this.history.push(this.state);
    this.state = next;
  }

  /** Spare pieces not yet on the board. */
  stock(): Partial<Record<Chute | 'screen', number>> {
    const d = this.data;
    if (d.family === 'lanterns') {
      return { screen: d.board.spare - Object.keys((this.state as LanternState).placed).length };
    }
    if (d.family === 'ink') {
      const left = { ...d.board.spare };
      for (const c of Object.values(this.state as InkState)) left[c]--;
      return left;
    }
    return {};
  }

  /** Touch a cell: turn a screen, or cycle what is set on the floor. */
  tap(cell: number): boolean {
    const d = this.data;
    if (d.family === 'lanterns') {
      const s = copy(this.state as LanternState);
      if (s.turned[cell]) {
        s.turned[cell] = s.turned[cell] === '/' ? '\\' : '/';
      } else if (d.board.cells[cell] === '.') {
        const at = s.placed[cell];
        if (at === '/') s.placed[cell] = '\\';
        else if (at === '\\') delete s.placed[cell];
        else if (this.stock().screen) s.placed[cell] = '/';
        else return false;
      } else return false;
      this.commit(s);
      return true;
    }
    if (d.family === 'ink') {
      if (!canHold(d.board, cell)) return false;
      const s = copy(this.state as InkState);
      const at = s[cell];
      const left = this.stock();
      const next = CHUTES.slice(at ? CHUTES.indexOf(at) + 1 : 0).find(c => left[c]);
      if (next) s[cell] = next;
      else if (at) delete s[cell];
      else return false;
      this.commit(s);
      return true;
    }
    return false;
  }

  slide(ward: number, dir: Dir): boolean {
    const d = this.data;
    if (d.family !== 'wards') return false;
    const at = this.state as number[];
    const to = slide(d.board, at, ward, dir);
    if (to === at[ward]) return false;
    const next = at.slice();
    next[ward] = to;
    this.commit(next);
    return true;
  }

  undo(): boolean {
    const prev = this.history.pop();
    if (prev === undefined) return false;
    this.state = prev;
    return true;
  }

  reset(): boolean {
    if (!this.history.length) return false;
    this.commit(this.opening());
    return true;
  }

  /**
   * Nudge, then point, then one right move for each ask after that. A made
   * move is never the last one: the room has to be finished by hand.
   */
  hint(): Hint {
    this.hints++;
    if (this.hints === 1) return { text: this.def.nudge };
    const step = this.nextStep();
    if (!step) return { text: 'No way through from here. Undo or reset.' };
    if (this.hints === 2) return { text: step.point, cell: step.cell };
    const before = this.state;
    const length = this.history.length;
    step.apply();
    if (this.solved()) {
      this.state = before;
      this.history.length = length;
      return { text: `${step.point} The last move is yours.`, cell: step.cell };
    }
    this.made++;
    return { text: 'One move made for you.', cell: step.cell, moved: true };
  }

  private nextStep(): { point: string; cell: number; apply: () => void } | null {
    const d = this.data;
    if (d.family === 'wards') {
      const path = solveWards(d.board, this.state as number[]);
      const move = path?.[0];
      if (!move) return null;
      const way = ['up', 'right', 'down', 'left'][move.dir];
      return {
        point: `Push the marked stone ${way}.`,
        cell: (this.state as number[])[move.ward],
        apply: () => this.slide(move.ward, move.dir),
      };
    }
    if (d.family === 'lanterns') {
      const now = this.state as LanternState;
      // Aim for whichever answer is closest to what is already on the board.
      const distance = (s: LanternState) =>
        Object.entries(s.turned).filter(([k, v]) => now.turned[+k] !== v).length +
        Object.entries(s.placed).filter(([k, v]) => now.placed[+k] !== v).length * 2 +
        Object.keys(now.placed).filter(k => !s.placed[+k]).length;
      const goal = solveLanterns(d.board, 16).sort((a, b) => distance(a) - distance(b))[0];
      if (!goal) return null;
      const set = (cell: number, v: Screen | null, turning: boolean) => () => {
        const next = copy(this.state as LanternState);
        if (turning) next.turned[cell] = v!;
        else if (v) next.placed[cell] = v;
        else delete next.placed[cell];
        this.commit(next);
      };
      const stray = Object.keys(now.placed).map(Number).find(c => !goal.placed[c]);
      if (stray !== undefined) return { point: 'This screen is in the wrong place.', cell: stray, apply: set(stray, null, false) };
      for (const [k, v] of Object.entries(goal.turned)) {
        if (now.turned[+k] !== v) return { point: 'Turn this screen.', cell: +k, apply: set(+k, v, true) };
      }
      for (const [k, v] of Object.entries(goal.placed)) {
        if (now.placed[+k] !== v) return { point: 'A screen belongs here.', cell: +k, apply: set(+k, v, false) };
      }
      return null;
    }
    const now = this.state as InkState;
    const distance = (s: InkState) =>
      Object.entries(s).filter(([k, v]) => now[+k] !== v).length * 2 +
      Object.keys(now).filter(k => !s[+k]).length;
    const goal = solveInk(d.board, 16).sort((a, b) => distance(a) - distance(b))[0];
    if (!goal) return null;
    const set = (cell: number, v: Chute | null) => () => {
      const next = copy(this.state as InkState);
      if (v) next[cell] = v;
      else delete next[cell];
      this.commit(next);
    };
    const stray = Object.keys(now).map(Number).find(c => goal[c] !== now[c]);
    if (stray !== undefined) return { point: 'This chute is wrong.', cell: stray, apply: set(stray, null) };
    for (const [k, v] of Object.entries(goal)) {
      if (now[+k] !== v) return { point: 'A chute belongs here.', cell: +k, apply: set(+k, v) };
    }
    return null;
  }
}
