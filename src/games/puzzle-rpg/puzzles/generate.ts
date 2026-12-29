// Rooms for the Night Stair, grown from a seed. Each is built backwards from a
// solution and then checked by the family's solver, so the same id always opens
// the same solvable room.

import { PUZZLE_BY_ID, type PuzzleDef } from '../content/puzzles';
import { CHUTES, pour, solveInk, type Chute, type InkBoard, type InkState } from './ink';
import {
  initialLanterns,
  parseLanterns,
  shine,
  solveLanterns,
  type LanternBoard,
  type LanternState,
  type Screen,
} from './lanterns';
import { parseWards, slide, solveWards, type Dir } from './wards';

export type Family = PuzzleDef['family'];
export const FAMILIES: readonly Family[] = ['wards', 'lanterns', 'ink'];
export const TOP_TIER = 3;

type Roll = (n: number) => number;

function roller(seed: number): Roll {
  let a = seed >>> 0;
  return n => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

function shuffle<T>(list: T[], roll: Roll): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = roll(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const toRows = (cells: readonly string[], w: number): string[] =>
  Array.from({ length: cells.length / w }, (_, y) => cells.slice(y * w, (y + 1) * w).join(''));

// --- Sliding wards ----------------------------------------------------------

const WARD_TIERS = [
  { w: 5, h: 5, wards: 2, walls: 3, pools: 0, depth: 4 },
  { w: 6, h: 5, wards: 2, walls: 4, pools: 0, depth: 6 },
  { w: 6, h: 6, wards: 3, walls: 5, pools: 1, depth: 7 },
  { w: 7, h: 6, wards: 3, walls: 7, pools: 1, depth: 9 },
];

/** Scatter a room, walk every position reachable from it, seal a far one. */
function growWards(tier: number, roll: Roll): string[] | null {
  const t = WARD_TIERS[tier];
  const cells = Array<string>(t.w * t.h).fill('.');
  const free = shuffle(cells.map((_, i) => i), roll);
  for (let i = 0; i < t.walls; i++) cells[free.pop()!] = '#';
  for (let i = 0; i < t.pools; i++) cells[free.pop()!] = 'o';
  const starts = Array.from({ length: t.wards }, () => free.pop()!);
  // Parsed without seals: only the walls, pools and starts matter for sliding.
  const board = {
    w: t.w,
    h: t.h,
    wall: cells.map(c => c === '#'),
    pool: cells.map(c => c === 'o'),
    seals: [] as number[],
    start: starts,
  };
  const encode = (at: readonly number[]) => at.reduce((n, p) => n * 64 + p, 0);
  const seen = new Set([encode(starts)]);
  let level = [starts];
  let depth = 0;
  while (depth < t.depth) {
    const next: number[][] = [];
    for (const at of level) {
      for (let ward = 0; ward < at.length; ward++) {
        for (let dir = 0 as Dir; dir < 4; dir++) {
          const to = slide(board, at, ward, dir);
          if (to === at[ward]) continue;
          const moved = at.slice();
          moved[ward] = to;
          const key = encode(moved);
          if (seen.has(key)) continue;
          seen.add(key);
          next.push(moved);
        }
      }
    }
    if (!next.length) break;
    level = next;
    depth++;
  }
  if (depth < t.depth - 1) return null;
  const fit = level.filter(at => at.every(cell => !starts.includes(cell) && !board.pool[cell]));
  if (!fit.length) return null;
  const seals = fit[roll(fit.length)];
  starts.forEach((cell, i) => (cells[cell] = 'ABCD'[i]));
  seals.forEach((cell, i) => (cells[cell] = 'abcd'[i]));
  const rows = toRows(cells, t.w);
  const path = solveWards(parseWards(rows));
  // One stone doing all the work is a chore, not a room.
  if (!path || new Set(path.map(m => m.ward)).size < 2) return null;
  return rows;
}

// --- Lantern light ------------------------------------------------------------

const LANTERN_TIERS = [
  { w: 5, h: 5, turns: 2, spare: 1, turning: 1, lanterns: 2, moths: 0, rocks: 2, paper: false, split: false },
  { w: 6, h: 5, turns: 3, spare: 1, turning: 2, lanterns: 2, moths: 1, rocks: 3, paper: false, split: false },
  { w: 6, h: 6, turns: 4, spare: 2, turning: 2, lanterns: 3, moths: 1, rocks: 3, paper: true, split: false },
  { w: 6, h: 6, turns: 5, spare: 2, turning: 2, lanterns: 4, moths: 2, rocks: 3, paper: true, split: true },
];
const STEP = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** The screen that turns light travelling `from` into `to`. */
const turning = (from: number, to: number): Screen => ([1, 0, 3, 2][from] === to ? '/' : '\\');

/** Whether `touches` screens or fewer, set or turned, would be enough. */
function lanternShortcut(board: LanternBoard, state: LanternState, touches: number, from = 0): boolean {
  if (shine(board, state).solved) return true;
  if (!touches) return false;
  for (let i = from; i < board.cells.length; i++) {
    const c = board.cells[i];
    if (c === 'p' || c === 'q') {
      const turned = { ...state.turned, [i]: state.turned[i] === '/' ? ('\\' as const) : ('/' as const) };
      if (lanternShortcut(board, { turned, placed: state.placed }, touches - 1, i + 1)) return true;
    } else if (c === '.' && Object.keys(state.placed).length < board.spare) {
      for (const screen of ['/', '\\'] as const) {
        const placed = { ...state.placed, [i]: screen };
        if (lanternShortcut(board, { turned: state.turned, placed }, touches - 1, i + 1)) return true;
      }
    }
  }
  return false;
}

function growLanterns(tier: number, roll: Roll): { rows: string[]; spare: number } | null {
  const t = LANTERN_TIERS[tier];
  const cells = Array<string>(t.w * t.h).fill('.');
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < t.w && y < t.h;

  let dir = roll(4);
  let x = dir === 1 ? 0 : dir === 3 ? t.w - 1 : roll(t.w);
  let y = dir === 2 ? 0 : dir === 0 ? t.h - 1 : roll(t.h);
  const source = y * t.w + x;
  cells[source] = '^>v<'[dir];

  const walked = new Set<number>([source]);
  const corners: Array<{ at: number; from: number; to: number }> = [];
  const taken = new Set<number>([source]);
  const advance = (length: number): boolean => {
    for (let i = 0; i < length; i++) {
      x += STEP[dir][0];
      y += STEP[dir][1];
      if (!inside(x, y) || taken.has(y * t.w + x)) return false;
      walked.add(y * t.w + x);
    }
    return true;
  };
  for (let k = 0; k < t.turns; k++) {
    const before = new Set(walked);
    if (!advance(1 + roll(3))) return null;
    const at = y * t.w + x;
    // A screen may only stand where the light has not already passed.
    if (before.has(at)) return null;
    const to = (dir + (roll(2) ? 1 : 3)) % 4;
    if (!inside(x + STEP[to][0], y + STEP[to][1])) return null;
    corners.push({ at, from: dir, to });
    taken.add(at);
    dir = to;
  }
  while (inside(x + STEP[dir][0], y + STEP[dir][1])) {
    if (!advance(1)) return null;
  }

  const order = shuffle(corners.map((_, i) => i), roll);
  const split = t.split ? order.pop()! : -1;
  const placed: Record<number, Screen> = {};
  const turned: Record<number, Screen> = {};
  if (split >= 0) cells[corners[split].at] = turning(corners[split].from, corners[split].to) === '/' ? 'm' : 'n';
  let spare = 0;
  let turns = 0;
  for (const i of order) {
    const c = corners[i];
    const want = turning(c.from, c.to);
    if (turns < t.turning) {
      // It starts the wrong way round.
      cells[c.at] = want === '/' ? 'q' : 'p';
      turned[c.at] = want;
      turns++;
    } else if (spare < t.spare) {
      placed[c.at] = want;
      spare++;
    } else {
      cells[c.at] = want;
    }
  }
  if (spare < t.spare) return null;

  const open = (i: number) => cells[i] === '.' && !placed[i];
  if (t.paper) {
    const spots = [...walked].filter(open);
    if (!spots.length) return null;
    // Early in the walk, so that more of the road carries the colour.
    cells[spots[roll(Math.ceil(spots.length / 2))]] = roll(2) ? 'r' : 'u';
  }
  const intended: LanternState = { turned, placed };
  const trial = () => parseLanterns(toRows(cells, t.w), spare);
  const light = shine(trial(), intended);
  const reached = new Map<number, string>();
  for (const beam of light.beams) reached.set(beam.to, beam.hue);
  const spots = [...reached.keys()].filter(open);
  if (spots.length < t.lanterns) return null;
  // The far end of the road first, so every screen on the way matters.
  const chosen = [spots[spots.length - 1], ...shuffle(spots.slice(0, -1), roll)].slice(0, t.lanterns);
  for (const i of chosen) {
    const hue = reached.get(i)!;
    cells[i] = hue === 'red' ? 'R' : hue === 'blue' ? 'U' : 'L';
  }

  const lit = new Set(shine(trial(), intended).beams.map(b => b.to));
  const astray = [...new Set(shine(trial(), initialLanterns(trial())).beams.map(b => b.to))];
  const moths = shuffle(astray.filter(i => open(i) && !lit.has(i)), roll);
  const dark = shuffle(cells.map((_, i) => i).filter(i => open(i) && !lit.has(i)), roll);
  for (let n = 0; n < t.moths; n++) {
    const at = moths.pop() ?? dark.find(i => cells[i] === '.');
    if (at !== undefined) cells[at] = 'X';
  }
  for (let n = 0; n < t.rocks; n++) {
    const at = dark.pop();
    if (at !== undefined && cells[at] === '.') cells[at] = '#';
  }

  const board = trial();
  const tooShort = tier < 2 ? 1 : 2;
  if (!shine(board, intended).solved || lanternShortcut(board, initialLanterns(board), tooShort)) return null;
  if (!solveLanterns(board, 1).length) return null;
  return { rows: toRows(cells, t.w), spare };
}

// --- Ink flow -------------------------------------------------------------------

const INK_TIERS = [
  { w: 5, h: 5, spouts: 1, chutes: 2, forks: 0, fixed: 0, seals: 1, rocks: 2 },
  { w: 5, h: 6, spouts: 2, chutes: 3, forks: 0, fixed: 0, seals: 1, rocks: 3 },
  { w: 6, h: 6, spouts: 2, chutes: 4, forks: 1, fixed: 1, seals: 1, rocks: 3 },
  { w: 6, h: 6, spouts: 2, chutes: 5, forks: 1, fixed: 1, seals: 2, rocks: 4 },
];

/** Whether `touches` chutes or fewer would be enough. */
function inkShortcut(board: InkBoard, placed: InkState, touches: number, from = 0): boolean {
  if (pour(board, placed).solved) return true;
  if (!touches) return false;
  for (let i = from; i < board.cells.length; i++) {
    if (board.cells[i] !== '.') continue;
    for (const chute of CHUTES) {
      if (Object.values(placed).filter(c => c === chute).length >= board.spare[chute]) continue;
      if (inkShortcut(board, { ...placed, [i]: chute }, touches - 1, i + 1)) return true;
    }
  }
  return false;
}

function growInk(tier: number, roll: Roll): { rows: string[]; spare: Partial<Record<Chute, number>> } | null {
  const t = INK_TIERS[tier];
  const { w, h } = t;
  const cells = Array<string>(w * h).fill('.');
  for (let x = 0; x < w; x++) {
    cells[x] = '#';
    cells[(h - 1) * w + x] = '_';
  }
  const columns = shuffle(Array.from({ length: w }, (_, i) => i), roll).slice(0, t.spouts);
  columns.forEach((x, i) => (cells[x] = 'AB'[i]));

  /** What the ink found at a cell: it fell through, or a chute turned it. */
  const met = new Map<number, Chute | 'fall'>();
  const bowls = new Map<number, number>();
  const seen = new Set<string>();
  const queue = columns.map((x, i) => ({ from: x, at: x + w, ink: i }));
  let chutes = 0;
  let forks = 0;
  while (queue.length) {
    const { from, at, ink } = queue.pop()!;
    if (at >= (h - 1) * w) {
      if (bowls.has(at) && bowls.get(at) !== ink) return null;
      bowls.set(at, ink);
      continue;
    }
    const key = `${from}>${at}:${ink}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const x = at % w;
    const fits = (side: number) => x + side >= 0 && x + side < w && at + side !== from;
    let chute = met.get(at);
    if (!chute) {
      chute = 'fall';
      if (chutes < t.chutes && roll(100) < 45) {
        if (forks < t.forks && fits(-1) && fits(1) && roll(2)) {
          chute = 'Y';
          forks++;
          chutes++;
        } else {
          const side = roll(2) ? 1 : -1;
          if (fits(side)) {
            chute = side === 1 ? '>' : '<';
            chutes++;
          }
        }
      }
      met.set(at, chute);
    }
    if (chute === 'fall') {
      queue.push({ from: at, at: at + w, ink });
      continue;
    }
    for (const side of chute === 'Y' ? [-1, 1] : [chute === '>' ? 1 : -1]) {
      if (!fits(side)) return null;
      queue.push({ from: at, at: at + side, ink });
    }
  }
  if (chutes < t.chutes || forks < t.forks) return null;

  for (const [at, ink] of bowls) cells[at] = 'ab'[ink];
  const placed: InkState = {};
  const turned = shuffle([...met].filter(e => e[1] !== 'fall') as Array<[number, Chute]>, roll);
  const spare: Partial<Record<Chute, number>> = {};
  turned.forEach(([at, chute], i) => {
    if (i < t.fixed) cells[at] = chute;
    else {
      placed[at] = chute;
      spare[chute] = (spare[chute] ?? 0) + 1;
    }
  });
  const wet = shuffle(
    [...met].filter(([at, c]) => c === 'fall' && !columns.includes(at % w)).map(([at]) => at),
    roll
  );
  if (wet.length < t.seals) return null;
  for (const at of wet.slice(0, t.seals)) cells[at] = '*';
  const dry = shuffle(cells.map((_, i) => i).filter(i => cells[i] === '.' && !met.has(i)), roll);
  for (const at of dry.slice(0, t.rocks)) cells[at] = '#';

  const rows = toRows(cells, w);
  const board = { w, h, cells, spare: { '>': 0, '<': 0, Y: 0, ...spare } };
  if (!pour(board, placed).solved || pour(board, {}).solved) return null;
  if (inkShortcut(board, {}, tier < 2 ? 1 : 2) || !solveInk(board, 1).length) return null;
  return { rows, spare };
}

// --- Naming -------------------------------------------------------------------

const FIRST = ['Quiet', 'Cold', 'Folded', 'Hollow', 'Pale', 'Crooked', 'Last', 'Long', 'Sunken', 'Narrow'];
const SECOND = ['Landing', 'Step', 'Alcove', 'Gallery', 'Turning', 'Eave', 'Cellar', 'Window'];
const NUDGES: Record<Family, string> = {
  wards: 'Work back from one seal: what would stop a stone there?',
  lanterns: 'Follow the flame and fix the first bend it misses.',
  ink: 'Start from a bowl and trace the ink back up.',
};

export const stairId = (family: Family, seed: number, tier: number): string =>
  `stair-${family}-${seed >>> 0}-${tier}`;

function build(family: Family, seed: number, tier: number): PuzzleDef | null {
  const id = stairId(family, seed, tier);
  const names = roller(seed ^ 0x51ed);
  const title = `${FIRST[names(FIRST.length)]} ${SECOND[names(SECOND.length)]}`;
  const base = { id, title, nudge: NUDGES[family] };
  // A layout that does not work out is thrown away and the next one rolled.
  for (let attempt = 0; attempt < 6000; attempt++) {
    const roll = roller(seed + Math.imul(attempt, 0x9e3779b1) + tier);
    if (family === 'wards') {
      const rows = growWards(tier, roll);
      if (rows) return { ...base, family, rows };
    } else if (family === 'lanterns') {
      const room = growLanterns(tier, roll);
      if (room) return { ...base, family, ...room };
    } else {
      const room = growInk(tier, roll);
      if (room) return { ...base, family, ...room };
    }
  }
  return null;
}

const made = new Map<string, PuzzleDef>();

/** The room a stair id names, or undefined if it names none. */
export function stairRoom(id: string): PuzzleDef | undefined {
  const match = /^stair-(wards|lanterns|ink)-(\d{1,10})-([0-3])$/.exec(id);
  if (!match) return undefined;
  let room = made.get(id);
  if (!room) {
    room = build(match[1] as Family, Number(match[2]), Number(match[3])) ?? undefined;
    if (room) made.set(id, room);
  }
  return room;
}

/** An authored room or a stair room, by id. */
export const puzzleById = (id: string): PuzzleDef | undefined => PUZZLE_BY_ID.get(id) ?? stairRoom(id);
