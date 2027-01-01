// The thirty-three authored puzzles, in the order the road meets them. Each is
// proven solvable by its solver in the tests. See the puzzle modules for the
// meaning of each mark.

import type { Chute } from '../puzzles/ink';

interface Base {
  id: string;
  title: string;
  rows: readonly string[];
  /** First hint layer: the idea, not the move. */
  nudge: string;
}

export type PuzzleDef =
  | (Base & { family: 'wards' })
  | (Base & { family: 'lanterns'; spare: number })
  | (Base & { family: 'ink'; spare: Partial<Record<Chute, number>> });

const wards = (
  id: string,
  title: string,
  rows: string[],
  nudge: string
): PuzzleDef => ({ family: 'wards', id, title, rows, nudge });

const lanterns = (
  id: string,
  title: string,
  spare: number,
  rows: string[],
  nudge: string
): PuzzleDef => ({ family: 'lanterns', id, title, spare, rows, nudge });

const ink = (
  id: string,
  title: string,
  spare: Partial<Record<Chute, number>>,
  rows: string[],
  nudge: string
): PuzzleDef => ({ family: 'ink', id, title, spare, rows, nudge });

export const PUZZLES: readonly PuzzleDef[] = [
  // Paper Marsh
  wards(
    'w1',
    'The First Stone',
    ['....a', '.....', '.....', '.....', 'A....'],
    'A stone runs until something stops it. Think in two pushes.'
  ),
  lanterns(
    'l1',
    'A Turned Screen',
    0,
    ['>...p', '.....', '.....', '....L'],
    'Touch the screen to turn it.'
  ),
  ink(
    'i1',
    'The Leaning Chute',
    { '>': 1 },
    ['##A##', '.....', '.....', '___a_'],
    'A chute nudges the ink one square aside.'
  ),
  lanterns(
    'l2',
    'Your Own Screen',
    1,
    ['.....', '>....', '.....', '..L..'],
    'Set your spare screen where the light passes above the lantern.'
  ),
  wards(
    'w2',
    'Two Keepers',
    ['.#b..', '....B', '.A.a#', '.....', '.#..#'],
    'One stone can be the wall that another needs.'
  ),
  ink(
    'i2',
    'There and Back',
    { '>': 1, '<': 1 },
    ['####A', '.....', '....#', '.....', '____a'],
    'Go round the paper block, then come back.'
  ),
  lanterns(
    'l3',
    'The Long Way',
    1,
    ['.#.L.', '.....', '....#', '....#', '>....'],
    'The lantern can only be reached from below.'
  ),
  // Cinder Orchard
  wards(
    'w3',
    'Orchard Wall',
    ['......', '......', 'bA..B#', 'a.#...', '......', '......'],
    'Settle one stone first, then use it as a post.'
  ),
  ink(
    'i3',
    'Three Leans',
    { '>': 3 },
    ['#A###', '..#..', '..#..', '#....', '____a'],
    'The ink can only cross beneath the wall of paper.'
  ),
  lanterns(
    'l4',
    'Two Windows',
    2,
    ['.....', '.....', '...#.', '.L..<', '.L...'],
    'Both lanterns stand in one column. One beam can take them both.'
  ),
  wards(
    'w4',
    'Fallen Pears',
    ['.A..#.', '.#...B', '....#.', '......', '......', '.ab#..'],
    'The seals are side by side. Whoever arrives second stops against the first.'
  ),
  ink(
    'i4',
    'Black and Red',
    { '>': 1, '<': 2 },
    ['#A###B', '......', '.#...#', '......', 'a____b'],
    'One stream has far to travel. The other barely needs to.'
  ),
  lanterns(
    'l5',
    'Under the Eaves',
    2,
    ['.Lv.#', '..L..', '#....', '..#..', '.....'],
    'Turn the flame aside, then send it back up.'
  ),
  wards(
    'w5',
    'The Cut Trees',
    ['......', '....#.', '...#A.', '.#..a.', '.....#', '...B.b'],
    'Sometimes a stone must leave its place so that it can return.'
  ),
  // Bell Quarry
  ink(
    'i5',
    'The Fork',
    { '<': 2, Y: 1 },
    ['###A#', '.....', '..#..', '.....', 'a_a__'],
    'Fork once. Then each half has its own road.'
  ),
  lanterns(
    'l6',
    'Moth Glass',
    2,
    ['.....L', 'p..L..', '..X..<', '..X...', '.#...#'],
    'Never let the light run down the third column past the moths.'
  ),
  wards(
    'w6',
    'Quarry Steps',
    ['.b.#..', '...#..', 'a..B..', '....A.', '#.....', '#.#...'],
    'The top seal needs a stop beneath it, or a wall to run into.'
  ),
  ink(
    'i6',
    'Crossing Streams',
    { '>': 3 },
    ['#B#A##', '....#.', '.#....', '....#.', '__b__a'],
    'Streams may cross. Only the bowls care about colour.'
  ),
  lanterns(
    'l7',
    'The Night Gallery',
    2,
    ['q.p...', '#X.LX.', '>..L..', '..#L.#', '...#..', '......'],
    'Three lanterns stand in a column. Send the light along it once.'
  ),
  wards(
    'w7',
    'Wet Ink',
    ['.o..#.', '.B....', '..A...', '...#..', '....b.', '.#...a'],
    'The wet ink catches a passing stone. Borrow it as a resting place.'
  ),
  ink(
    'i7',
    'The Sealed Page',
    { '<': 3 },
    ['###A#B', '..#...', '.#.*.#', '......', '_a__b_'],
    'Start with the stream that must cross the seal.'
  ),
  // Kite Cliffs
  lanterns(
    'l8',
    'Red Paper',
    2,
    ['...p.#', 'X.#..L', '.#...L', 'X.#.q.', '....L.', '.r^...'],
    'The paper only dyes the light. These lanterns do not mind.'
  ),
  wards(
    'w8',
    'Three Posts',
    ['...c..B', 'b...#..', 'C...a..', '......A', '.......', '#....#.'],
    'Decide which stone goes home last, and build it a post.'
  ),
  ink(
    'i8',
    'Two Cups of Red',
    { '>': 2, Y: 1 },
    ['B####A', '..#...', '#.....', '....#.', '_b_b_a'],
    'Two red bowls, one red spout: the fork belongs to red.'
  ),
  lanterns(
    'l9',
    'Three Reds',
    3,
    ['>.....', '......', '.r...#', 'p.R.R.', '.....R', 'XX....'],
    'Dye the light first. Every lantern after that paper is fed.'
  ),
  wards(
    'w9',
    'High Wind',
    ['.....Bb', '...a..c', '.......', '..#..#.', '.#.#.A#', '....C.#'],
    'The right edge is a long wall. Two seals lean on it.'
  ),
  ink(
    'i9',
    'Sealed Fork',
    { '>': 2, Y: 1 },
    ['##A#B#', '.#....', '....*.', '......', '__aa_b'],
    'Fork black early, then steer its stray half back.'
  ),
  // The Summit
  lanterns(
    'l10',
    'Blue Hour',
    3,
    ['..v...', 'r....q', '...U#.', '...U..', '..#.mu', 'XX..U.'],
    'The half screen sends one beam two ways. Find the blue paper.'
  ),
  wards(
    'w10',
    'The Long Stair',
    ['aC.....', '.......', '....#..', '.B.A...', '....b..', 'c.#....'],
    'The stones must take turns holding one another. Patience.'
  ),
  ink(
    'i10',
    'Twice Forked',
    { '<': 1, Y: 2 },
    ['###B#A', '......', '....#.', '......', '_bb_ba'],
    'Black needs no help at all. Red must fork twice.'
  ),
  lanterns(
    'l11',
    'Every Window',
    3,
    ['>.....', 'qLu...', '....q.', 'RR..#.', 'X.r...', '.n..X#'],
    'The red pair share a row. Dye the light before it gets there.'
  ),
  wards(
    'w11',
    'The Last Ward',
    ['.#..b..', '.....#.', 'A..#...', 'a......', '.#..cC.', '..B....'],
    'The first push you want is not the one that looks closest.'
  ),
  ink(
    'i11',
    'The Long River',
    { '>': 3, '<': 1 },
    ['##A#B#', '.*....', '#..>..', '.Y#...', '.>....', '____ab'],
    'The fixed chutes are part of the answer. Feed them.'
  ),
];

export const PUZZLE_BY_ID: ReadonlyMap<string, PuzzleDef> = new Map(
  PUZZLES.map(p => [p.id, p])
);
