// Twelve designed tanks, then endless ones. In each row, even rows have eleven
// places and odd rows ten.  R O Y G B P = colours, # = stone, . = empty.

import { createRng } from '@/games/shared/fx/juice';
import { COLORS, type Board, type Kind } from '../core/board';
import { colsIn } from '../core/geometry';

export interface Level {
  name: string;
  /** Shots that pop nothing before the ceiling drops a row. */
  patience: number;
  rows: readonly string[];
  /** Shots that still earn three and two stars. */
  par?: readonly [number, number];
  /** The press also drops after this many shots, hit or miss. */
  creep?: number;
}

export const LEVELS: readonly Level[] = [
  {
    name: 'First Lather',
    patience: 7,
    par: [6, 12],
    rows: [
      'RRBBYYYBBRR',
      'RRBBYYBBRR',
      'YYRRBBBRRYY',
      '.YRRBBRRY.',
      '..BB...BB..',
    ],
  },
  {
    name: 'Washing Line',
    patience: 6,
    par: [8, 18],
    rows: [
      'RRGGBBYYGGR',
      'RGGBBYYGGR',
      'BB..RR..GG.',
      'BY..RG..GB',
      'YY..GG..BB.',
      '.Y...G...B',
      '.R...B...R.',
    ],
  },
  {
    name: 'Twin Spouts',
    patience: 6,
    par: [9, 22],
    rows: [
      'BBGGRYRGGBB',
      'BGGRRYRGGB',
      '.YYY...YYY.',
      '.PPY..YPP.',
      '.PBB...BBP.',
      '.RBR..RBR.',
      '..RR...RR..',
      '..G....G..',
    ],
  },
  {
    name: 'The Keystone',
    patience: 6,
    par: [12, 24],
    rows: [
      'RRGGBOBGGRR',
      'RGGBBOOGGR',
      'YY..PPP..YY',
      'YO..PP..OY',
      'OO.YYGYY.OO',
      '..GGBBGG..',
      '..RRBYBRR..',
    ],
  },
  {
    name: 'Chandelier',
    patience: 5,
    par: [11, 22],
    rows: [
      'OOBBGGRRBBO',
      'OBBGGRRBBO',
      '.P...Y...P.',
      '.P..YY..P.',
      'PGG.RRY.GGP',
      'GBG.RB..BG',
      '.BB..BB..BB',
      '.Y...Y...Y',
    ],
  },
  {
    name: 'Stepping Stones',
    patience: 5,
    par: [15, 33],
    rows: [
      'YYPPRGRPPYY',
      'YPPRGGRPPY',
      '##..RBR..##',
      'BB.BBOB.BB',
      'BOO.GOG.OOB',
      'OP..##..PO',
      'PPG.RRR.GPP',
      '.GG....GG.',
    ],
  },
  {
    name: 'Lantern Rings',
    patience: 4,
    creep: 4,
    par: [13, 33],
    rows: [
      'GGRRBOBYYPP',
      'GRRBBOBYYP',
      '.PP..Y..GG.',
      'P.P.YY.G.G',
      'B..B.O.B..B',
      'BOOB..BOOB',
      '.OR...ORR..',
      '.R....R...',
    ],
  },
  {
    name: 'Zigzag Drain',
    patience: 3,
    creep: 3,
    par: [11, 24],
    rows: [
      'RRYYGGBBPPO',
      'RYYGGBBPPO',
      'OOBB.....RR',
      '..BPPG...R',
      '...PGGYY.GG',
      '......YRRG',
      '....BBOOR..',
      '..GGBOP...',
      '..GY.PP....',
    ],
  },
  {
    name: 'Jellyfish',
    patience: 3,
    creep: 5,
    par: [12, 24],
    rows: [
      'OOGGPPPRRBB',
      'OGGPBBPRRB',
      '..PBBYYBP..',
      '..PYYYBPP.',
      '.PPBOOBBPP.',
      '.R.GRRG.R.',
      '.R..G.G..R.',
      'Y..OG.GO.Y',
      'Y..O...O..Y',
    ],
  },
  {
    name: 'The Sluice Gate',
    patience: 3,
    creep: 8,
    par: [21, 38],
    rows: [
      'BBGGRPRGGBB',
      'BGGRRPRRGG',
      '###YYOYY###',
      'BR..POP.RB',
      'BRR.PGP.RRB',
      'OOBBGGBBOO',
      'O.BY###YB.O',
      '..YYG.GY..',
    ],
  },
  {
    name: 'Whirlpool',
    patience: 4,
    creep: 4,
    par: [14, 33],
    rows: [
      'RRYYOOGGBBP',
      'RYYOOGGBBP',
      'RGBBPPRRYPP',
      'GG.....RYY',
      'G.PPOOB..OO',
      'BBP..OB.OG',
      'BY.RR..PPGG',
      'YYGR##YPBB',
      '.GG...YY...',
    ],
  },
  {
    name: 'The Great Foam',
    patience: 3,
    creep: 5,
    par: [16, 38],
    rows: [
      'RRYYBBOOGGP',
      'RYYBBOOGGP',
      'OOGG#P#PPRR',
      'OGGPPRRYYR',
      'BBPPRRGYYBB',
      'BPP##G##OB',
      'GG.YYBYY.OO',
      'G..YBBY..O',
      '...PRRRP...',
    ],
  },
];

const LETTERS: Record<string, Kind> = {
  R: 'red',
  O: 'orange',
  Y: 'yellow',
  G: 'green',
  B: 'blue',
  P: 'purple',
  '#': 'stone',
};

export function fillLevel(board: Board, level: Level): void {
  board.clear();
  level.rows.forEach((row, r) => {
    for (let c = 0; c < Math.min(row.length, colsIn(r)); c++) {
      const kind = LETTERS[row[c]];
      if (kind) board.set(r, c, kind);
    }
  });
  // A hole in the design must never leave a bubble hanging in mid air.
  for (const b of board.floating()) board.remove(b.r, b.c);
}

/** Level `index` (0-based); past the designed twelve they are generated. */
export function levelAt(index: number, seed: number): Level {
  if (index < LEVELS.length) return LEVELS[index];
  const n = index - LEVELS.length + 1;
  const rng = createRng(seed + index * 7919);
  const palette = COLORS.slice(0, Math.min(6, 4 + Math.floor(n / 2)));
  const height = Math.min(8, 5 + Math.floor(n / 3));
  const rows: string[] = [];
  for (let r = 0; r < height; r++) {
    let row = '';
    for (let c = 0; c < colsIn(r); c++) {
      // Runs of a colour make pockets worth aiming for.
      const same = row.length && rng() < 0.55;
      const letter = same
        ? row[row.length - 1]
        : palette[Math.floor(rng() * palette.length)][0].toUpperCase();
      row += r > 2 && rng() < 0.12 ? '.' : letter;
    }
    rows.push(row);
  }
  return {
    name: `Open Water ${n}`,
    patience: Math.max(3, 5 - Math.floor(n / 4)),
    // Endless water has to end: it presses harder the deeper you go.
    creep: Math.max(4, 10 - n),
    rows,
  };
}
