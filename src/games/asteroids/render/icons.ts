// One small drawing per refit, so the cards read without the words.
import type { UpgradeId } from '../data/upgrades';
import type { Point } from './beam';

const ship = (dx = 0, dy = 0, k = 1): Point[] =>
  (
    [
      [0, -16],
      [11, 11],
      [4, 6],
      [-4, 6],
      [-11, 11],
      [0, -16],
    ] as Point[]
  ).map(([x, y]) => [x * k + dx, y * k + dy]);

const circle = (cx: number, cy: number, r: number, n = 14): Point[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

/** Polylines in a box roughly 56 units across, about the origin. */
export const ICONS: Record<UpgradeId, Point[][]> = {
  coils: [-14, 0, 14].map(y => [
    [-18, y + 8],
    [0, y - 8],
    [18, y + 8],
  ]),
  twin: [-10, 10].flatMap(x => [
    [
      [x, 22],
      [x, -22],
    ],
    [
      [x - 7, -12],
      [x, -22],
      [x + 7, -12],
    ],
  ]) as Point[][],
  glass: [
    circle(-12, 0, 14),
    [
      [6, 0],
      [28, 0],
    ],
    [
      [20, -7],
      [28, 0],
      [20, 7],
    ],
  ],
  pierce: [
    circle(-11, 0, 9),
    circle(11, 0, 9),
    [
      [-28, 0],
      [28, 0],
    ],
    [
      [19, -8],
      [28, 0],
      [19, 8],
    ],
  ],
  slugs: [
    [
      [-10, 22],
      [-10, -6],
      [0, -24],
      [10, -6],
      [10, 22],
      [-10, 22],
    ],
    [
      [-10, 10],
      [10, 10],
    ],
  ],
  deflector: [
    [
      [0, -24],
      [21, -12],
      [21, 10],
      [0, 24],
      [-21, 10],
      [-21, -12],
      [0, -24],
    ],
    ship(0, 2, 0.6),
  ],
  burner: [
    ship(0, -8, 0.9),
    [
      [-5, 4],
      [0, 24],
      [5, 4],
    ],
    [
      [-12, 8],
      [-10, 18],
    ],
    [
      [12, 8],
      [10, 18],
    ],
  ],
  retro: [
    ship(0, 4, 0.9),
    [
      [-18, -20],
      [18, -20],
    ],
    [
      [-12, -26],
      [12, -26],
    ],
  ],
  magnet: [
    [
      [-18, -20],
      [-18, 6],
      [-9, 18],
      [9, 18],
      [18, 6],
      [18, -20],
      [8, -20],
      [8, 4],
      [4, 9],
      [-4, 9],
      [-8, 4],
      [-8, -20],
      [-18, -20],
    ],
  ],
  tail: [
    ship(0, -8, 0.9),
    [
      [0, 6],
      [0, 24],
    ],
    [
      [-6, 17],
      [0, 24],
      [6, 17],
    ],
  ],
  cooler: [0, 1, 2].map(i => {
    const a = (i / 3) * Math.PI;
    return [
      [Math.cos(a) * 22, Math.sin(a) * 22],
      [-Math.cos(a) * 22, -Math.sin(a) * 22],
    ];
  }),
  hull: [
    ship(-8, 0, 1.1),
    [
      [12, -14],
      [26, -14],
    ],
    [
      [19, -21],
      [19, -7],
    ],
  ],
  chain: [
    circle(-20, 12, 6),
    circle(20, -12, 6),
    [
      [-15, 8],
      [-2, -6],
      [2, 6],
      [15, -8],
    ],
  ],
  seeker: [
    circle(16, -14, 7),
    [
      [-22, 22],
      [-20, 2],
      [-9, -10],
      [6, -14],
    ],
    [
      [-2, -20],
      [6, -14],
      [0, -6],
    ],
  ],
};
