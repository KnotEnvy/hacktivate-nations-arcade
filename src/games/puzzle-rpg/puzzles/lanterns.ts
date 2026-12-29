// Lantern light: turn the fixed screens and place the spare ones until every
// lantern is lit, in its colour, and every moth lantern stays dark.
//
// Rows: '.' floor, '#' rock, '^' '>' 'v' '<' flame, '/' '\' fixed screen,
// 'p' 'q' turning screen (starts / or \), 'm' 'n' half screen (/ or \),
// 'r' 'u' red or blue paper, 'L' lantern, 'R' 'U' lantern wanting a colour,
// 'X' moth lantern.

export type Screen = '/' | '\\';
export type Hue = 'white' | 'red' | 'blue';

export interface LanternBoard {
  w: number;
  h: number;
  cells: string[];
  /** Spare screens the player may set on floor cells. */
  spare: number;
}

export interface LanternState {
  /** Turning screens, keyed by cell. */
  turned: Record<number, Screen>;
  placed: Record<number, Screen>;
}

export interface Beam {
  from: number;
  to: number;
  hue: Hue;
  dir: number;
}

export interface LightResult {
  beams: Beam[];
  /** Hues reaching each lantern cell. */
  lit: Map<number, Set<Hue>>;
  solved: boolean;
}

const STEP = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
const SOURCES = '^>v<';
const BOUNCE: Record<Screen, number[]> = {
  '/': [1, 0, 3, 2],
  '\\': [3, 2, 1, 0],
};

export const parseLanterns = (
  rows: readonly string[],
  spare: number
): LanternBoard => ({
  w: rows[0].length,
  h: rows.length,
  cells: rows.join('').split(''),
  spare,
});

export function initialLanterns(b: LanternBoard): LanternState {
  const turned: Record<number, Screen> = {};
  b.cells.forEach((c, i) => {
    if (c === 'p') turned[i] = '/';
    if (c === 'q') turned[i] = '\\';
  });
  return { turned, placed: {} };
}

const isLantern = (c: string) => c === 'L' || c === 'R' || c === 'U' || c === 'X';

/** A cell whose contents are not yet chosen, met by the light. */
type Ask = (cell: number, kind: 'turn' | 'floor') => boolean;

export function shine(
  b: LanternBoard,
  s: LanternState,
  ask?: Ask
): LightResult {
  const beams: Beam[] = [];
  const lit = new Map<number, Set<Hue>>();
  const heads: Array<{ at: number; dir: number; hue: Hue }> = [];
  b.cells.forEach((c, i) => {
    const dir = SOURCES.indexOf(c);
    if (dir >= 0) heads.push({ at: i, dir, hue: 'white' });
  });
  const seen = new Set<string>();
  let halted = false;
  while (heads.length && !halted) {
    let { at, dir, hue } = heads.pop()!;
    for (;;) {
      const x = (at % b.w) + STEP[dir][0];
      const y = Math.floor(at / b.w) + STEP[dir][1];
      if (x < 0 || y < 0 || x >= b.w || y >= b.h) break;
      const next = y * b.w + x;
      const key = `${next},${dir},${hue}`;
      if (seen.has(key)) break;
      seen.add(key);
      beams.push({ from: at, to: next, hue, dir });
      at = next;
      const c = b.cells[at];
      if (c === '#' || SOURCES.includes(c)) break;
      if (isLantern(c)) {
        if (!lit.has(at)) lit.set(at, new Set());
        lit.get(at)!.add(hue);
      } else if (c === 'r') hue = 'red';
      else if (c === 'u') hue = 'blue';
      else if (c === '/' || c === '\\') dir = BOUNCE[c][dir];
      else if (c === 'm' || c === 'n') {
        heads.push({ at, dir: BOUNCE[c === 'm' ? '/' : '\\'][dir], hue });
      } else if (c === 'p' || c === 'q') {
        if (ask && ask(at, 'turn')) {
          halted = true;
          break;
        }
        dir = BOUNCE[s.turned[at] ?? (c === 'p' ? '/' : '\\')][dir];
      } else {
        if (ask && ask(at, 'floor')) {
          halted = true;
          break;
        }
        const screen = s.placed[at];
        if (screen) dir = BOUNCE[screen][dir];
      }
    }
  }
  let solved = !halted;
  b.cells.forEach((c, i) => {
    if (!isLantern(c)) return;
    const hues = lit.get(i);
    if (c === 'X') solved &&= !hues;
    else if (c === 'R') solved &&= !!hues?.has('red');
    else if (c === 'U') solved &&= !!hues?.has('blue');
    else solved &&= !!hues;
  });
  return { beams, lit, solved };
}

/**
 * Every way to solve the board, found by following the light and choosing
 * only for the cells it actually reaches.
 */
export function solveLanterns(b: LanternBoard, max = 8): LanternState[] {
  const found: LanternState[] = [];
  const seenKeys = new Set<string>();
  const turned = new Map<number, Screen>();
  const floor = new Map<number, Screen | null>();
  let spent = 0;

  const view = (): LanternState => ({
    turned: Object.fromEntries(turned),
    placed: Object.fromEntries(
      [...floor].filter((e): e is [number, Screen] => e[1] !== null)
    ),
  });

  const visit = () => {
    if (found.length >= max) return;
    let open: { cell: number; kind: 'turn' | 'floor' } | null = null;
    const result = shine(b, view(), (cell, kind) => {
      const chosen = kind === 'turn' ? turned.has(cell) : floor.has(cell);
      if (chosen || (kind === 'floor' && spent >= b.spare)) return false;
      open = { cell, kind };
      return true;
    });
    const branch = open as { cell: number; kind: 'turn' | 'floor' } | null;
    if (!branch) {
      if (result.solved) {
        const state = view();
        const key = JSON.stringify(state);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          found.push(state);
        }
      }
      return;
    }
    const { cell, kind } = branch;
    if (kind === 'turn') {
      for (const screen of ['/', '\\'] as const) {
        turned.set(cell, screen);
        visit();
      }
      turned.delete(cell);
      return;
    }
    floor.set(cell, null);
    visit();
    spent++;
    for (const screen of ['/', '\\'] as const) {
      floor.set(cell, screen);
      visit();
    }
    spent--;
    floor.delete(cell);
  };
  visit();
  return found;
}
