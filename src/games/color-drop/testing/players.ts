// Simulated players for the balance proof. They see only what a player sees:
// a foreseen swap refills with drops that can never match.
import { createRng } from '@/games/shared/fx/juice';
import {
  findMatches,
  findMoves,
  swapCells,
  type Dispenser,
  type Grid,
  type Pos,
  type Special,
} from '../logic/board';
import { ColorRun } from '../logic/run';
import { playSwap } from '../logic/turn';

export type Skill = 'casual' | 'keen' | 'planner' | 'builder';

function greedy(run: ColorRun, moves: [Pos, Pos][]): [Pos, Pos] {
  const grid = run.grid.map(row => [...row]);
  let best = moves[0];
  let top = -1;
  for (const [a, b] of moves) {
    const combo =
      grid[a.r][a.c]!.special !== 'none' && grid[b.r][b.c]!.special !== 'none';
    swapCells(grid, a, b);
    let worth = combo ? 100 : 0;
    for (const m of findMatches(grid))
      worth += m.cells.length + (m.makes === 'none' ? 0 : 10);
    swapCells(grid, a, b);
    worth += (a.r + b.r) * 0.05;
    if (worth > top) {
      top = worth;
      best = [a, b];
    }
  }
  return best;
}

/** What a swap would do with refills that can never match: all a player can see. */
function foresee(run: ColorRun, a: Pos, b: Pos) {
  let fresh = 100;
  const blank = {
    rng: () => 0.5,
    drop: (color = fresh++, special: Special = 'none') => ({
      id: -fresh++,
      color,
      special,
    }),
  } as unknown as Dispenser;
  const board = {
    grid: run.grid.map(row => row.map(d => (d ? { ...d } : d))) as Grid,
    crust: run.board.crust.map(row => [...row]),
  };
  const had = new Set(
    run.grid
      .flat()
      .filter(d => d!.special !== 'none')
      .map(d => d!.id)
  );
  const waves = playSwap(board, blank, a, b);
  return {
    chain: Math.max(0, ...waves.map(w => w.combo)),
    cleared: waves.reduce((n, w) => n + w.cleared.length, 0),
    born: waves.reduce((n, w) => n + w.born.length, 0),
    fired: waves.flatMap(w => w.cleared).filter(c => had.has(c.drop.id)).length,
  };
}

function best(
  run: ColorRun,
  moves: [Pos, Pos][],
  builder: boolean
): [Pos, Pos] {
  let pick = moves[0];
  let top = -Infinity;
  const stock = run.grid.flat().filter(d => d!.special !== 'none').length;
  for (const [a, b] of moves) {
    const s = foresee(run, a, b);
    let worth = s.chain * 30 + s.cleared + s.born * 8;
    if (builder) {
      // Saves specials up, then sets off as many together as it can.
      worth = s.chain * 30 + s.born * 45 + s.cleared * 0.5;
      if (s.fired > 0 && s.chain < 5 && stock < 8) worth -= 80 * s.fired;
      if (s.chain >= 6) worth += 400;
    }
    if (worth > top) {
      top = worth;
      pick = [a, b];
    }
  }
  return pick;
}

export function playRun(seed: number, skill: Skill) {
  const run = new ColorRun(seed);
  const pick = createRng(seed * 7919 + 1);
  let turns = 0;
  let lostTo = '';
  while (turns < 800) {
    if (run.goalMet) {
      run.clearLevel();
      if (run.moves > 0) run.boil();
      run.nextLevel();
      run.stirIfStuck();
      continue;
    }
    if (run.outOfMoves) {
      lostTo = run.spec.goal.kind;
      break;
    }
    run.stirIfStuck();
    const moves = findMoves(run.grid);
    let choice: [Pos, Pos];
    if (skill === 'casual') {
      // Mostly takes whatever catches the eye, sometimes the big one.
      choice =
        pick() < 0.3
          ? greedy(run, moves)
          : moves[Math.floor(pick() * moves.length)];
    } else if (skill === 'keen') choice = greedy(run, moves);
    else choice = best(run, moves, skill === 'builder');
    run.swap(choice[0], choice[1]);
    turns++;
  }
  return {
    level: run.level,
    score: run.score,
    chain: run.stats.maxCombo,
    specials: run.stats.specialGems,
    turns,
    lostTo,
  };
}

export function summarise(skill: Skill, runs: number): string {
  const all = Array.from({ length: runs }, (_, i) => playRun(i + 1, skill));
  const q = (
    key: 'level' | 'score' | 'chain' | 'turns' | 'specials',
    p: number
  ) => {
    const v = all.map(r => r[key]).sort((a, b) => a - b);
    return v[Math.min(v.length - 1, Math.floor(p * v.length))];
  };
  const share = (n: number) =>
    Math.round((100 * all.filter(r => r.chain >= n).length) / all.length);
  const lost = (kind: string) =>
    Math.round((100 * all.filter(r => r.lostTo === kind).length) / all.length);
  return (
    `${skill}: level p10/50/90 ${q('level', 0.1)}/${q('level', 0.5)}/${q('level', 0.9)}` +
    ` | peak chain p50/90/max ${q('chain', 0.5)}/${q('chain', 0.9)}/${q('chain', 1)}` +
    ` | runs x5 ${share(5)}% x10 ${share(10)}% | score p50 ${q('score', 0.5)} turns p50 ${q('turns', 0.5)} specials p50 ${q('specials', 0.5)}` +
    ` | lost to score/collect/crust ${lost('score')}/${lost('collect')}/${lost('crust')}%`
  );
}
