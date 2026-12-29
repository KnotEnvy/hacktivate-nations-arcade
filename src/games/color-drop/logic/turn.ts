// Resolves a swap all at once into a list of waves. The tray is already in its
// final state when this returns; the view replays the waves at its own pace.

import {
  NO_COLOR,
  SIZE,
  findMatches,
  inside,
  isCombo,
  keyOf,
  same,
  swapCells,
  swapWorks,
  type Dispenser,
  type Drop,
  type Grid,
  type Match,
  type Pos,
  type Special,
} from './board';

export const DROP_POINTS = 10;
export const SPECIAL_POINTS = 50;
/** Chains stop paying more past this. */
export const MAX_MULTIPLIER = 6;

export const multiplier = (combo: number): number =>
  Math.min(MAX_MULTIPLIER, 1 + Math.max(0, combo - 1) * 0.5);

export interface Effect {
  kind: 'row' | 'col' | 'bomb' | 'prism' | 'big';
  at: Pos;
  color: number;
  /** Seconds after the wave starts. */
  delay: number;
  /** Prism only: the drops its arcs reach. */
  targets?: Pos[];
}

export interface Cleared {
  pos: Pos;
  drop: Drop;
  delay: number;
}

export interface Fall {
  drop: Drop;
  from: Pos;
  to: Pos;
}

export interface Wave {
  /** The swap's chain after this wave; 0 for the automatic boil over. */
  combo: number;
  cleared: Cleared[];
  effects: Effect[];
  /** Drops given a new special by a prism before they fire. */
  primed: { pos: Pos; special: Special; id: number }[];
  born: { pos: Pos; drop: Drop }[];
  crust: { pos: Pos; left: number }[];
  falls: Fall[];
  points: number;
  /** Separate lines or shapes made in this wave. */
  matches: number;
}

/**
 * A chain is what the player planned, inside one swap: a link for each wave
 * holding a match they could see coming, and one for each special already on
 * the tray that goes off. Matches made only by fresh drops still pay, but do
 * not lengthen it. Speed counts for nothing.
 */
class Chain {
  count = 0;
  private readonly seen: Set<number>;
  private readonly specials: Set<number>;

  constructor(grid: Grid) {
    const drops = grid.flat() as Drop[];
    this.seen = new Set(drops.map(d => d.id));
    this.specials = new Set(
      drops.filter(d => d.special !== 'none').map(d => d.id)
    );
  }

  /** True when every drop of one of these matches was there to be seen. */
  foresaw(grid: Grid, matches: Match[]): boolean {
    return matches.some(m =>
      m.cells.every(p => this.seen.has(grid[p.r][p.c]!.id))
    );
  }

  extend(cleared: Cleared[], foreseen: boolean): number {
    this.count +=
      Number(foreseen) +
      cleared.filter(c => this.specials.has(c.drop.id)).length;
    return this.count;
  }

  /** A special born of a match the player made is theirs to see too. */
  learn(born: Wave['born']): void {
    for (const b of born) this.seen.add(b.drop.id);
  }
}

export interface Board {
  grid: Grid;
  /** Layers of sugar crust under each cell. */
  crust: number[][];
}

export const noCrust = (): number[][] =>
  Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(0));

const STAGGER = 0.035;

interface Blast {
  pos: Pos;
  delay: number;
}

function commonest(grid: Grid, skip: Set<number>): number {
  const count = new Map<number, number>();
  grid.forEach((row, r) =>
    row.forEach((d, c) => {
      if (d && d.color !== NO_COLOR && !skip.has(keyOf({ r, c }))) {
        count.set(d.color, (count.get(d.color) ?? 0) + 1);
      }
    })
  );
  return [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
}

const colored = (grid: Grid, color: number): Pos[] => {
  const out: Pos[] = [];
  grid.forEach((row, r) =>
    row.forEach((d, c) => {
      if (d?.color === color) out.push({ r, c });
    })
  );
  return out;
};

/** The cells a special reaches, each with how long the blast takes to arrive. */
function reach(grid: Grid, at: Pos, kind: Effect['kind'], radius = 1): Blast[] {
  const out: Blast[] = [];
  if (kind === 'row') {
    for (let c = 0; c < SIZE; c++)
      out.push({ pos: { r: at.r, c }, delay: Math.abs(c - at.c) * STAGGER });
  } else if (kind === 'col') {
    for (let r = 0; r < SIZE; r++)
      out.push({ pos: { r, c: at.c }, delay: Math.abs(r - at.r) * STAGGER });
  } else {
    for (let r = at.r - radius; r <= at.r + radius; r++) {
      for (let c = at.c - radius; c <= at.c + radius; c++) {
        if (inside(r, c)) out.push({ pos: { r, c }, delay: 0.06 });
      }
    }
  }
  return out.filter(b => grid[b.pos.r][b.pos.c]);
}

class Clearing {
  readonly cells = new Map<number, Cleared>();
  readonly effects: Effect[] = [];
  private readonly fired = new Set<number>();
  private readonly queue: Cleared[] = [];

  constructor(private readonly grid: Grid) {}

  take(pos: Pos, delay: number): void {
    const drop = this.grid[pos.r][pos.c];
    const key = keyOf(pos);
    if (!drop || this.cells.has(key)) return;
    const hit = { pos, drop, delay };
    this.cells.set(key, hit);
    this.queue.push(hit);
  }

  /** Marks a special as already used, so being swept up does not fire it. */
  spend(pos: Pos): void {
    this.fired.add(keyOf(pos));
  }

  fire(
    kind: Effect['kind'],
    at: Pos,
    delay: number,
    color: number,
    radius = 1
  ): void {
    this.effects.push({ kind, at, delay, color });
    for (const b of reach(this.grid, at, kind, radius))
      this.take(b.pos, delay + b.delay);
  }

  prism(at: Pos, color: number, delay: number): void {
    const targets = colored(this.grid, color);
    this.effects.push({ kind: 'prism', at, delay, color, targets });
    targets.forEach((p, i) => this.take(p, delay + 0.14 + i * 0.012));
  }

  /** Lets every special caught in the wave go off, and whatever they catch. */
  chain(): void {
    while (this.queue.length) {
      const { pos, drop, delay } = this.queue.shift()!;
      if (drop.special === 'none' || this.fired.has(keyOf(pos))) continue;
      this.fired.add(keyOf(pos));
      if (drop.special === 'prism') {
        this.prism(
          pos,
          commonest(this.grid, new Set(this.cells.keys())),
          delay + 0.08
        );
      } else {
        this.fire(drop.special, pos, delay + 0.05, drop.color);
      }
    }
  }
}

/** The wave two specials make when swapped together. `a` is where the drag ended. */
function combine(
  board: Board,
  dispenser: Dispenser,
  clearing: Clearing,
  a: Pos,
  b: Pos,
  primed: Wave['primed']
): void {
  const { grid } = board;
  const da = grid[a.r][a.c]!;
  const db = grid[b.r][b.c]!;
  const [prism, other, prismAt, otherAt] =
    da.special === 'prism' ? [da, db, a, b] : [db, da, b, a];

  if (prism.special === 'prism') {
    clearing.spend(prismAt);
    clearing.take(prismAt, 0);
    if (other.special === 'prism') {
      clearing.spend(otherAt);
      clearing.effects.push({ kind: 'big', at: a, color: NO_COLOR, delay: 0 });
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          clearing.take(
            { r, c },
            (Math.abs(r - a.r) + Math.abs(c - a.c)) * STAGGER
          );
        }
      }
      return;
    }
    if (other.special !== 'none') {
      // Every drop of that colour picks up the partner's trick, then fires.
      for (const p of colored(grid, other.color)) {
        const d = grid[p.r][p.c]!;
        if (d.special !== 'none') continue;
        d.special =
          other.special === 'bomb'
            ? 'bomb'
            : dispenser.rng() < 0.5
              ? 'row'
              : 'col';
        primed.push({ pos: p, special: d.special, id: d.id });
      }
    }
    clearing.prism(prismAt, other.color, 0);
    return;
  }

  // Two ordinary specials, fired from where the drag ended.
  clearing.spend(a);
  clearing.spend(b);
  clearing.take(a, 0);
  clearing.take(b, 0);
  const bombs = Number(da.special === 'bomb') + Number(db.special === 'bomb');
  if (bombs === 2) {
    clearing.fire('big', a, 0, da.color, 2);
  } else if (bombs === 1) {
    for (let k = -1; k <= 1; k++) {
      if (inside(a.r + k, a.c))
        clearing.fire('row', { r: a.r + k, c: a.c }, 0.05, da.color);
      if (inside(a.r, a.c + k))
        clearing.fire('col', { r: a.r, c: a.c + k }, 0.05, da.color);
    }
  } else {
    clearing.fire('row', a, 0, da.color);
    clearing.fire('col', a, 0, da.color);
  }
}

function settle(grid: Grid, dispenser: Dispenser): Fall[] {
  const falls: Fall[] = [];
  for (let c = 0; c < SIZE; c++) {
    let write = SIZE - 1;
    for (let r = SIZE - 1; r >= 0; r--) {
      const d = grid[r][c];
      if (!d) continue;
      if (r !== write) {
        grid[write][c] = d;
        grid[r][c] = null;
        falls.push({ drop: d, from: { r, c }, to: { r: write, c } });
      }
      write--;
    }
    const missing = write + 1;
    for (let r = write; r >= 0; r--) {
      const d = dispenser.drop();
      grid[r][c] = d;
      falls.push({ drop: d, from: { r: r - missing, c }, to: { r, c } });
    }
  }
  return falls;
}

/** Removes what the wave took, places new specials and lets the tray refill. */
function finishWave(
  board: Board,
  dispenser: Dispenser,
  clearing: Clearing,
  /** Given what was taken, the chain to show and the multiplier's step. */
  link: (cleared: Cleared[]) => { combo: number; step: number },
  born: { pos: Pos; color: number; special: Special }[],
  primed: Wave['primed'],
  matches = 1
): Wave {
  clearing.chain();
  const { grid, crust } = board;
  const cleared = [...clearing.cells.values()];
  const { combo, step } = link(cleared);
  for (const { pos } of cleared) grid[pos.r][pos.c] = null;

  const made = born.map(({ pos, color, special }) => {
    const drop = dispenser.drop(
      special === 'prism' ? NO_COLOR : color,
      special
    );
    grid[pos.r][pos.c] = drop;
    return { pos, drop };
  });

  const cracked: Wave['crust'] = [];
  for (const { pos } of cleared) {
    if (crust[pos.r][pos.c] > 0) {
      crust[pos.r][pos.c]--;
      cracked.push({ pos, left: crust[pos.r][pos.c] });
    }
  }

  const points = Math.floor(
    (cleared.length * DROP_POINTS + made.length * SPECIAL_POINTS) *
      multiplier(step)
  );
  return {
    combo,
    cleared,
    effects: clearing.effects,
    primed,
    born: made,
    crust: cracked,
    falls: settle(grid, dispenser),
    points,
    matches,
  };
}

/** Where a new special appears: the swapped drop if it took part, else the middle. */
function birthplace(match: Match, prefer: Pos[]): Pos {
  const chosen = prefer.find(p => match.cells.some(c => same(c, p)));
  if (chosen) return chosen;
  const sorted = [...match.cells].sort((x, y) => keyOf(x) - keyOf(y));
  return sorted[Math.floor(sorted.length / 2)];
}

function matchWave(
  board: Board,
  dispenser: Dispenser,
  matches: Match[],
  link: Parameters<typeof finishWave>[3],
  prefer: Pos[]
): Wave {
  const clearing = new Clearing(board.grid);
  const born: { pos: Pos; color: number; special: Special }[] = [];
  for (const match of matches) {
    for (const p of match.cells) clearing.take(p, 0);
    if (match.makes !== 'none') {
      born.push({
        pos: birthplace(match, prefer),
        color: match.color,
        special: match.makes,
      });
    }
  }
  return finishWave(board, dispenser, clearing, link, born, [], matches.length);
}

/** Settles whatever lines the falls have made, until the tray is still. */
function cascade(
  board: Board,
  dispenser: Dispenser,
  waves: Wave[],
  link: (matches: Match[]) => Parameters<typeof finishWave>[3]
): void {
  // The guard only matters if luck fills the tray with lines for ever.
  for (let guard = 0; guard < 60; guard++) {
    const matches = findMatches(board.grid);
    if (!matches.length) return;
    const fell = waves[waves.length - 1]?.falls.map(f => f.to) ?? [];
    waves.push(matchWave(board, dispenser, matches, link(matches), fell));
  }
}

/**
 * Play a swap from `from` onto `to`. Returns no waves, and leaves the tray
 * alone, when the swap makes nothing.
 */
export function playSwap(
  board: Board,
  dispenser: Dispenser,
  from: Pos,
  to: Pos
): Wave[] {
  const { grid } = board;
  if (!swapWorks(grid, from, to)) return [];
  const chain = new Chain(grid);
  swapCells(grid, from, to);
  const waves: Wave[] = [];
  const link =
    (foreseen: boolean) =>
    (cleared: Cleared[]): { combo: number; step: number } => {
      const combo = Math.max(1, chain.extend(cleared, foreseen));
      return { combo, step: combo };
    };
  const moved = grid[to.r][to.c]!;
  const other = grid[from.r][from.c]!;
  if (isCombo(moved, other)) {
    const clearing = new Clearing(grid);
    const primed: Wave['primed'] = [];
    combine(board, dispenser, clearing, to, from, primed);
    waves.push(finishWave(board, dispenser, clearing, link(true), [], primed));
  } else {
    waves.push(
      matchWave(board, dispenser, findMatches(grid), link(true), [to, from])
    );
  }
  cascade(board, dispenser, waves, matches => {
    chain.learn(waves[waves.length - 1].born);
    return link(chain.foresaw(board.grid, matches));
  });
  return waves;
}

/** What the first blast of a special swap is sure to take. */
export interface Preview {
  points: number;
  /** Layers of sugar crust it breaks. */
  crust: number;
  /** The colour of every drop it takes. */
  colors: number[];
  /** The coin flips may hand it more than this. */
  open: boolean;
}

/**
 * The blast a swap would set off, worked out before the move. Nothing on the
 * tray moves and nothing is drawn from the dispenser, so asking changes
 * nothing. Refills and the falls after them are not foreseen. Null when the
 * swap would set no special off.
 */
export function previewSwap(board: Board, from: Pos, to: Pos): Preview | null {
  if (!swapWorks(board.grid, from, to)) return null;
  const grid: Grid = board.grid.map(row => row.map(d => d && { ...d }));
  const chain = new Chain(grid);
  swapCells(grid, from, to);
  const moved = grid[to.r][to.c]!;
  const other = grid[from.r][from.c]!;
  const clearing = new Clearing(grid);
  let born = 0;
  let open = false;
  if (isCombo(moved, other)) {
    const primed: Wave['primed'] = [];
    const still = { rng: () => 0 } as Dispenser;
    combine({ grid, crust: board.crust }, still, clearing, to, from, primed);
    // Which way a primed line runs is a coin flip, so count the drop alone.
    for (const p of primed) {
      if (p.special === 'bomb') continue;
      grid[p.pos.r][p.pos.c]!.special = 'none';
      open = true;
    }
  } else {
    for (const match of findMatches(grid)) {
      for (const p of match.cells) clearing.take(p, 0);
      if (match.makes !== 'none') born++;
    }
  }
  clearing.chain();
  if (!clearing.effects.length) return null;
  const cleared = [...clearing.cells.values()];
  const step = Math.max(1, chain.extend(cleared, true));
  return {
    points: Math.floor(
      (cleared.length * DROP_POINTS + born * SPECIAL_POINTS) * multiplier(step)
    ),
    crust: cleared.filter(c => board.crust[c.pos.r][c.pos.c] > 0).length,
    colors: cleared.map(c => c.drop.color),
    open,
  };
}

/**
 * The end-of-level boil over: each unused move turns a drop into a line
 * clearer, and they all go off. It pays more the longer it runs, but nobody
 * planned it, so it is no chain.
 */
export function boilOver(
  board: Board,
  dispenser: Dispenser,
  moves: number
): Wave[] {
  const plain: Pos[] = [];
  board.grid.forEach((row, r) =>
    row.forEach((d, c) => {
      if (d?.special === 'none') plain.push({ r, c });
    })
  );
  const clearing = new Clearing(board.grid);
  const primed: Wave['primed'] = [];
  for (let i = 0; i < Math.min(moves, 8) && plain.length; i++) {
    const p = plain.splice(Math.floor(dispenser.rng() * plain.length), 1)[0];
    const d = board.grid[p.r][p.c]!;
    d.special = dispenser.rng() < 0.5 ? 'row' : 'col';
    primed.push({ pos: p, special: d.special, id: d.id });
  }
  // Specials already on the tray join in.
  board.grid.forEach((row, r) =>
    row.forEach((d, c) => {
      if (d && d.special !== 'none')
        clearing.take({ r, c }, clearing.cells.size * 0.05);
    })
  );
  if (!clearing.cells.size) return [];
  let step = 0;
  const pay = () => ({ combo: 0, step: ++step });
  const waves = [finishWave(board, dispenser, clearing, pay, [], primed)];
  cascade(board, dispenser, waves, () => pay);
  return waves;
}
