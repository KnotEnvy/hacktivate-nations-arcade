// The one progression axis: a level asks for something in a set number of
// moves. Score, collect and crust take turns, each round a little harder.

import { COLORS, SIZE, type Pos } from './board';

export type Goal =
  | { kind: 'score'; need: number }
  | { kind: 'collect'; color: number; need: number }
  | { kind: 'crust'; need: number };

export interface LevelSpec {
  level: number;
  moves: number;
  colors: number;
  goal: Goal;
  /** Cells that start crusted over, with their layers. */
  crust: (Pos & { layers: number })[];
  /** Every third level arrives with a prism on the tray. */
  prism: boolean;
}

export const scoreTarget = (level: number): number => 1000 + (level - 1) * 500;

/** A symmetrical patch in the lower middle, grown a cell pair at a time. */
function crustPatch(
  pairs: number,
  layers: number
): (Pos & { layers: number })[] {
  const half: Pos[] = [];
  for (let r = SIZE - 1; r >= 2; r--) {
    for (let c = 0; c < SIZE / 2; c++) half.push({ r, c });
  }
  // Nearest the middle of the lower tray first.
  half.sort(
    (a, b) =>
      Math.abs(a.r - 4.5) +
        Math.abs(a.c - 3.5) -
        (Math.abs(b.r - 4.5) + Math.abs(b.c - 3.5)) ||
      a.r - b.r ||
      b.c - a.c
  );
  return half
    .slice(0, pairs)
    .flatMap(p => [p, { r: p.r, c: SIZE - 1 - p.c }])
    .map(p => ({ ...p, layers }));
}

export function levelSpec(level: number): LevelSpec {
  const cycle = Math.floor((level - 1) / 3);
  const step = (level - 1) % 3;
  const colors = level <= 3 ? COLORS - 1 : COLORS;
  const tighten = Math.min(6, Math.floor(cycle / 2));
  const base = { level, colors, crust: [], prism: level % 3 === 0 };

  if (step === 0) {
    // The target climbs 500 a level; the moves climb more slowly, so it tightens.
    return {
      ...base,
      moves: 20 + Math.min(cycle, 8) * 3,
      goal: { kind: 'score', need: scoreTarget(level) },
    };
  }
  if (step === 1) {
    return {
      ...base,
      moves: 24 - tighten,
      goal: {
        kind: 'collect',
        color: (cycle * 2 + 2) % colors,
        need: 22 + Math.min(cycle, 8) * 3,
      },
    };
  }
  const layers = cycle >= 2 ? 2 : 1;
  const patch = crustPatch(Math.min(16, 9 + cycle * 2), layers);
  return {
    ...base,
    moves: 24 - tighten,
    crust: patch,
    goal: { kind: 'crust', need: patch.length * layers },
  };
}
