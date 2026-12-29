// The Steam Organ: a fairground organ whose pipes are shot away one by one,
// then its pipework, then the boiler that drives it.

import { dot, fill, line, poly } from '../places/shared';
import { bar, type Ctx } from '../kit';
import {
  bellows,
  BRONZE,
  BRONZE_HI,
  BRONZE_LO,
  gauge,
  IRON,
  IRON_HI,
  IRON_LO,
  iris,
  mask,
  panel,
  pipe,
  ringLine,
  rivets,
  slide,
  TIMBER_LO,
} from './kit';
import { still, type Machine, type MachineState, type Part } from './types';

const RED = '#5e1b28';
const PIPES = [160, 240, 320, 400, 480, 560, 640] as const;
const mouthY = (i: number): number => 190 + Math.abs(i - 3) * 34;
const BRASS_PIPE = ['#a8874a', '#80602c', '#3e2a10'] as const;

/** One pipe from its crown down to the chest, or what is left of it. */
function organPipe(ctx: Ctx, x: number, y: number, whole: boolean): void {
  const top = whole ? y - 74 : y + 30;
  bar(ctx, x - 30, top, 60, 372 - top, BRASS_PIPE, 4);
  if (!whole) {
    // Torn metal and the dark inside it.
    poly(ctx, TIMBER_LO, [
      [x - 30, top + 2],
      [x - 18, top - 14],
      [x - 9, top + 1],
      [x + 2, top - 9],
      [x + 12, top + 6],
      [x + 22, top - 17],
      [x + 30, top + 2],
    ]);
    return;
  }
  poly(ctx, BRONZE, [
    [x - 34, top + 2],
    [x - 22, top - 14],
    [x - 11, top - 3],
    [x, top - 20],
    [x + 11, top - 3],
    [x + 22, top - 14],
    [x + 34, top + 2],
  ]);
  fill(ctx, BRONZE_LO, x - 32, top + 6, 64, 7);
  poly(ctx, BRONZE_LO, [
    [x - 30, y + 36],
    [x, y + 56],
    [x + 30, y + 36],
    [x + 30, y + 44],
    [x, y + 66],
    [x - 30, y + 44],
  ]);
}

function chest(ctx: Ctx, s: MachineState, face: boolean): void {
  panel(ctx, 100, 362, 600, 100, RED, BRONZE, 12);
  fill(ctx, BRONZE, 100, 372, 600, 5);
  for (let i = 0; i < 6; i++) {
    const x = 122 + i * 98;
    if (face && i > 1 && i < 4) continue;
    panel(ctx, x, 386, 66, 54, '#3f1019', BRONZE_LO, 24);
    ringLine(ctx, x + 33, 413, 12, BRONZE, 3);
  }
  const beat = 0.5 + 0.5 * Math.sin(s.t * (6 - s.ruin * 4));
  bellows(ctx, 80, 446, 46, 92, beat);
  bellows(ctx, 720, 446, 46, 92, 1 - beat);
  if (face) mask(ctx, 400, 412, 40, s);
}

function organ(ctx: Ctx, s: MachineState): void {
  PIPES.forEach((x, i) => {
    const whole = s.run.targets.some(
      t => !t.gone && t.key && t.motion.type === 'fixed' && t.motion.x === x
    );
    organPipe(ctx, x, mouthY(i), whole);
  });
  chest(ctx, s, true);
}

/** The conductor: a brass head with pipes for hair. */
function conductor(
  ctx: Ctx,
  s: MachineState,
  x: number,
  y: number,
  r: number
): void {
  for (let i = -3; i <= 3; i++) {
    const tall = r * (0.5 + (3 - Math.abs(i)) * 0.16);
    bar(ctx, x + i * r * 0.27 - 5, y - r - tall + 14, 10, tall, BRASS_PIPE, 3);
  }
  mask(ctx, x, y, r, s);
}

function pipework(ctx: Ctx, s: MachineState): void {
  for (const x of [165, 635]) {
    pipe(
      ctx,
      [
        [x, 300],
        [x, 392],
      ],
      24
    );
    pipe(
      ctx,
      [
        [x, 300],
        [x + (x < 400 ? -84 : 84), 300],
        [x + (x < 400 ? -84 : 84), 112],
      ],
      16
    );
  }
  for (const x of [320, 480]) {
    pipe(
      ctx,
      [
        [x, 300],
        [x, 370],
      ],
      14,
      BRONZE_LO
    );
  }
  pipe(
    ctx,
    [
      [81, 130],
      [400, 130],
      [719, 130],
    ],
    12
  );
  conductor(ctx, s, 400, 196, 52);
  gauge(ctx, 270, 180, 24, 0.2 + s.damage * 0.8);
  gauge(ctx, 530, 180, 24, 0.2 + s.damage * 0.8);
  chest(ctx, s, false);
}

function boiler(ctx: Ctx, s: MachineState): void {
  for (const x of [236, 564]) {
    pipe(
      ctx,
      [
        [x, 330],
        [x, 150],
        [x + (x < 400 ? -90 : 90), 112],
      ],
      22,
      IRON
    );
  }
  dot(ctx, 400, 282, 150, IRON_LO);
  dot(ctx, 400, 282, 142, IRON);
  dot(ctx, 356, 236, 80, 'rgba(160, 180, 220, 0.12)');
  ringLine(ctx, 400, 282, 122, BRONZE_LO, 9);
  rivets(ctx, 400, 282, 134, 30);
  // Cracks spread, and the fire shows through them.
  const cracks = Math.floor(s.damage * 7);
  for (let i = 0; i < cracks; i++) {
    const a = i * 2.3 + 0.6;
    const at = (r: number, turn: number): readonly [number, number] => [
      400 + Math.cos(a + turn) * r,
      282 + Math.sin(a + turn) * r,
    ];
    const points = [at(68, 0), at(92, 0.14), at(108, -0.06), at(138, 0.08)];
    line(ctx, '#160a10', 6, points);
    line(ctx, '#ff9a48', 2, points);
  }
  // The firebox.
  panel(ctx, 330, 392, 140, 62, IRON_LO, IRON_HI, 16);
  const heat = 0.7 + Math.sin(s.t * 11) * 0.15 + s.damage * 0.3;
  fill(ctx, `rgba(255, 130, 40, ${Math.min(1, heat)})`, 344, 408, 112, 34);
  for (let x = 356; x < 452; x += 18) fill(ctx, IRON_LO, x, 404, 7, 42);
  conductor(ctx, s, 400, 122, 34);
  gauge(ctx, 276, 392, 22, 0.3 + s.damage * 0.7);
  gauge(ctx, 524, 392, 22, 0.3 + s.damage * 0.7);
  // Pistons either side, labouring harder the worse it gets.
  for (const [x, lag] of [
    [138, 0],
    [662, Math.PI],
  ]) {
    const stroke = Math.sin(s.t * (5 + s.damage * 7) + lag) * 22;
    panel(ctx, x - 22, 330, 44, 116, IRON, IRON_HI, 8);
    bar(ctx, x - 7, 272 + stroke, 14, 66 - stroke, BRASS_PIPE, 3);
    panel(ctx, x - 20, 260 + stroke, 40, 18, BRONZE, BRONZE_LO, 6);
    rivets(ctx, x, 392, 14, 4, 0.8);
  }
}

const trumpet = (ctx: Ctx) => {
  poly(ctx, BRONZE, [
    [-30, -5],
    [6, -8],
    [30, -24],
    [30, 24],
    [6, 8],
    [-30, 5],
  ]);
  fill(ctx, BRONZE_HI, 27, -24, 5, 48);
};

const scroll = (ctx: Ctx) => {
  ringLine(ctx, -12, 0, 11, BRONZE, 5);
  ringLine(ctx, 12, 0, 11, BRONZE, 5);
  dot(ctx, 0, -6, 6, BRONZE_HI);
};

const cymbal = (ctx: Ctx) => {
  dot(ctx, 0, 0, 24, '#98743a');
  ringLine(ctx, 0, 0, 15, BRONZE_LO, 2);
  dot(ctx, 0, 0, 6, BRONZE_HI);
};

const PARTS: readonly (readonly Part[])[] = [
  [
    { at: 0.14, place: still(92, 214), draw: cymbal },
    { at: 0.28, place: still(708, 214), draw: cymbal },
    { at: 0.43, place: still(203, 366), draw: scroll },
    { at: 0.57, place: still(597, 366), draw: scroll },
    { at: 0.72, place: still(88, 300, Math.PI), draw: trumpet },
    { at: 0.86, place: still(712, 300), draw: trumpet },
  ],
  [
    { at: 0.2, place: still(120, 190, Math.PI), draw: trumpet },
    { at: 0.4, place: still(680, 190), draw: trumpet },
    { at: 0.6, place: still(330, 376), draw: scroll },
    { at: 0.8, place: still(470, 376), draw: scroll },
  ],
  [
    { at: 0.14, place: still(150, 108, -0.3), draw: cymbal },
    { at: 0.28, place: still(650, 108, 0.3), draw: cymbal },
    { at: 0.42, place: still(108, 210, Math.PI), draw: trumpet },
    { at: 0.56, place: still(692, 210), draw: trumpet },
    { at: 0.7, place: still(214, 420), draw: scroll },
    { at: 0.84, place: still(586, 420), draw: scroll },
  ],
];

export const ORGAN: Machine = {
  draw(ctx, s) {
    if (s.phase === 0) organ(ctx, s);
    else if (s.phase === 1) pipework(ctx, s);
    else boiler(ctx, s);
  },
  parts: phase => PARTS[phase] ?? [],
  vents: phase =>
    phase === 2
      ? [
          [146, 110],
          [654, 110],
          [300, 200],
          [500, 200],
        ]
      : [
          [160, 190],
          [640, 190],
          [400, 110],
        ],
  shutter: (ctx, target, x, y, open, front) =>
    target.kind === 'hub'
      ? iris(ctx, x, y, target.r, open, front)
      : slide(ctx, x, y, target.r, open, front),
  shed: (target, phase) =>
    phase === 0 && target.kind === 'disc'
      ? ctx => {
          bar(ctx, -26, -44, 52, 88, BRASS_PIPE, 4);
          fill(ctx, BRONZE, -30, -48, 60, 9);
        }
      : null,
};
