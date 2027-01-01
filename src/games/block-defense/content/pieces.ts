// The wooden block set: polyomino shapes and the four paints. Paint is not
// decoration; it changes the tower mounted on the block.

import type { Paint } from '../sim/types';

export type Offset = readonly [number, number];

const parse = (rows: string): Offset[] =>
  rows
    .split('/')
    .flatMap((row, r) =>
      [...row].flatMap((ch, c) => (ch === '#' ? [[c, r] as const] : []))
    );

export const SHAPES: Record<string, Offset[]> = {
  dowel: parse('#'),
  d2: parse('##'),
  i3: parse('###'),
  l3: parse('##/#.'),
  i4: parse('####'),
  o4: parse('##/##'),
  t4: parse('###/.#.'),
  s4: parse('.##/##.'),
  z4: parse('##./.##'),
  l4: parse('###/#..'),
  j4: parse('###/..#'),
  i5: parse('#####'),
  l5: parse('####/#...'),
  p5: parse('###/##.'),
  t5: parse('###/.#./.#.'),
  u5: parse('#.#/###'),
  v5: parse('#../#../###'),
  w5: parse('#../##./.##'),
  x5: parse('.#./###/.#.'),
  y5: parse('####/.#..'),
};

/** The everyday bag. */
export const BASIC_BAG = [
  'd2',
  'i3',
  'l3',
  'i4',
  'o4',
  't4',
  's4',
  'z4',
  'l4',
  'j4',
];

/** Shapes with a run of three or more: what a wall or a bastion grows from. */
export const WALL_SHAPES: ReadonlySet<string> = new Set([
  'i3',
  'i4',
  'l4',
  'j4',
  'i5',
  'l5',
  'p5',
  'y5',
]);

/** The big offcuts. */
export const OFFCUT_BAG = [
  'i5',
  'l5',
  'p5',
  't5',
  'u5',
  'v5',
  'w5',
  'x5',
  'y5',
];

export const PAINTS: readonly Paint[] = ['coral', 'moss', 'plum', 'pine'];

export const PAINT_INFO: Record<
  Paint,
  { name: string; bonus: string; short: string }
> = {
  coral: {
    name: 'Coral',
    bonus: 'Towers hit 20% harder',
    short: '+20% damage',
  },
  moss: {
    name: 'Moss',
    bonus: 'Towers fire 20% faster',
    short: '+20% speed',
  },
  plum: {
    name: 'Plum',
    bonus: 'Towers reach 0.6 squares further',
    short: '+range',
  },
  pine: {
    name: 'Bare pine',
    bonus: 'Towers here cost 25% less',
    short: '-25% cost',
  },
};

/** Cells of a shape after `rot` quarter turns, shifted back to (0, 0). */
export function orient(shape: string, rot: number): Offset[] {
  let cells: Array<[number, number]> = (SHAPES[shape] ?? SHAPES.dowel).map(
    ([c, r]) => [c, r]
  );
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) {
    cells = cells.map(([c, r]) => [-r, c]);
  }
  const minC = Math.min(...cells.map(([c]) => c));
  const minR = Math.min(...cells.map(([, r]) => r));
  return cells.map(([c, r]) => [c - minC, r - minR] as const);
}

/** The cell of a shape a pointer holds it by: the one nearest its middle. */
export function grip(cells: readonly Offset[]): Offset {
  const mx = cells.reduce((s, [c]) => s + c, 0) / cells.length;
  const my = cells.reduce((s, [, r]) => s + r, 0) / cells.length;
  let best = cells[0];
  let dist = Infinity;
  for (const cell of cells) {
    const d = (cell[0] - mx) ** 2 + (cell[1] - my) ** 2;
    if (d < dist - 1e-9) {
      best = cell;
      dist = d;
    }
  }
  return best;
}

/** Rotations that look different from each other. */
export function distinctRotations(shape: string): number[] {
  const seen = new Set<string>();
  const out: number[] = [];
  for (let rot = 0; rot < 4; rot++) {
    const key = orient(shape, rot)
      .map(([c, r]) => `${c},${r}`)
      .sort()
      .join(' ');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(rot);
    }
  }
  return out;
}
