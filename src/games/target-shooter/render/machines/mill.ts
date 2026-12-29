// Old Grinder, the mill: a water wheel with a face at its axle, then the drive
// train behind it, then the face itself guarding the hub.

import { dot, fill, line, masonry, poly } from '../places/shared';
import type { Ctx } from '../kit';
import {
  bellows,
  BRONZE,
  BRONZE_HI,
  BRONZE_LO,
  cog,
  eye,
  gauge,
  iris,
  mask,
  mouth,
  panel,
  pipe,
  ringLine,
  rivets,
  TIMBER,
  TIMBER_HI,
  TIMBER_LO,
} from './kit';
import { still, type Machine, type MachineState, type Part } from './types';

function house(ctx: Ctx, s: MachineState): void {
  masonry(
    ctx,
    168,
    300,
    464,
    150,
    44,
    22,
    ['#4a3c40', '#54454a', '#413438'],
    '#241a20',
    3
  );
  fill(ctx, TIMBER_LO, 168, 176, 464, 126);
  for (let x = 172; x < 628; x += 38) {
    fill(ctx, x % 76 < 38 ? '#3a2117' : '#432619', x, 178, 36, 122);
  }
  poly(ctx, '#5a2430', [
    [140, 186],
    [400, 82],
    [660, 186],
  ]);
  for (let row = 0; row < 5; row++) {
    const y = 108 + row * 17;
    const half = ((y - 82) / 104) * 260;
    for (let x = 400 - half + 8; x < 400 + half - 8; x += 24) {
      dot(ctx, x + (row % 2) * 12, y, 9, 'rgba(20, 6, 14, 0.32)');
    }
  }
  line(ctx, BRONZE_LO, 7, [
    [140, 186],
    [400, 82],
    [660, 186],
  ]);
  // A chimney, and lit slits either side that dim as it fails.
  panel(ctx, 556, 92, 34, 66, '#3c2a30');
  for (const x of [190, 588]) {
    fill(
      ctx,
      `rgba(255, 184, 96, ${0.55 * (1 - s.ruin * 0.8)})`,
      x,
      214,
      22,
      34
    );
    fill(ctx, TIMBER_LO, x + 10, 214, 3, 34);
  }
}

/** The mill race: a trough pouring on to the wheel, and the pool below. */
function water(ctx: Ctx, s: MachineState): void {
  poly(ctx, TIMBER, [
    [56, 108],
    [262, 134],
    [258, 152],
    [56, 130],
  ]);
  line(ctx, '#7fc4e0', 5, [
    [58, 112],
    [262, 138],
  ]);
  const fall = 1 - s.ruin * 0.75;
  for (let i = 0; i < 16; i++) {
    const k = (s.t * 1.5 + i / 16) % 1;
    fill(
      ctx,
      `rgba(150, 210, 236, ${0.5 * fall})`,
      258 + k * 22 + (i % 3) * 5,
      142 + k * k * 280,
      3,
      12
    );
  }
  fill(ctx, '#1d4660', 150, 432, 500, 20);
  for (let i = 0; i < 10; i++) {
    const x = 160 + i * 50 + Math.sin(s.t * 2 + i) * 9;
    fill(ctx, 'rgba(180, 226, 244, 0.45)', x, 436 + (i % 2) * 6, 22, 2);
  }
}

const CX = 400;
const CY = 265;
const spin = (s: MachineState): number => s.run.movers.spinners[0]?.angle ?? 0;

function paddle(ctx: Ctx): void {
  panel(ctx, -15, -20, 30, 34, TIMBER_HI, TIMBER_LO, 4);
  fill(ctx, BRONZE_LO, -15, 4, 30, 5);
  dot(ctx, -8, -12, 2.4, BRONZE_HI);
  dot(ctx, 8, -12, 2.4, BRONZE_HI);
}

const PADDLES: readonly Part[] = Array.from({ length: 12 }, (_, i) => {
  // Every third one first, so the gaps spread round the wheel.
  const slot = (i * 5) % 12;
  return {
    at: (i + 1) / 13,
    place: (s: MachineState) => {
      const a = spin(s) + ((slot + 0.5) / 12) * Math.PI * 2;
      return [
        CX + Math.cos(a) * 184,
        CY + Math.sin(a) * 184,
        a + Math.PI / 2,
      ] as const;
    },
    draw: paddle,
  };
});

function wheel(ctx: Ctx, s: MachineState): void {
  ringLine(ctx, CX, CY, 172, TIMBER_LO, 20);
  ringLine(ctx, CX, CY, 172, TIMBER_HI, 12);
  ringLine(ctx, CX, CY, 165, BRONZE, 3);
  ringLine(ctx, CX, CY, 100, TIMBER, 10);
  ctx.save();
  ctx.translate(CX, CY);
  ctx.rotate(spin(s));
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    fill(ctx, TIMBER, 52, -5, 118, 10);
    fill(ctx, BRONZE_LO, 96, -7, 9, 14);
  }
  ctx.restore();
  mask(ctx, CX, CY, 60, s);
}

const GEARS = [
  [165, 390, 66],
  [635, 390, 66],
  [400, 160, 52],
] as const;

function driveTrain(ctx: Ctx, s: MachineState): void {
  const turn = s.t * (1.4 - s.ruin);
  for (const [x, y, r] of GEARS) {
    // Belt down to the axle, its stitching running.
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -turn * 40;
    for (const side of [-1, 1]) {
      const a = Math.atan2(285 - y, x - 400) + (side * Math.PI) / 2;
      line(ctx, '#2a1a14', 7, [
        [x + Math.sin(a) * r * 0.7, y + Math.cos(a) * r * 0.7],
        [400 + Math.sin(a) * 30, 285 + Math.cos(a) * 30],
      ]);
    }
    ctx.setLineDash([]);
    if (y > 300) panel(ctx, x - 26, y + 20, 52, 66, TIMBER);
    cog(ctx, x, y, r, r > 60 ? 18 : 14, x < 400 ? turn : -turn);
  }
  pipe(
    ctx,
    [
      [88, 470],
      [88, 250],
      [178, 210],
    ],
    14
  );
  cog(ctx, 280, 372, 40, 12, -turn * 1.7, BRONZE_LO);
  cog(ctx, 522, 376, 34, 10, turn * 2, BRONZE_LO);
  mask(ctx, 400, 285, 60, s);
}

function guardian(ctx: Ctx, s: MachineState): void {
  // Trumpet ears first, behind the plate.
  for (const side of [-1, 1] as const) {
    pipe(
      ctx,
      [
        [400 + side * 140, 270],
        [400 + side * 192, 236],
        [400 + side * 192, 150],
      ],
      22
    );
  }
  dot(ctx, 400, 270, 158, TIMBER_LO);
  dot(ctx, 400, 270, 150, '#6a4c26');
  dot(ctx, 360, 222, 90, 'rgba(255, 222, 150, 0.1)');
  ringLine(ctx, 400, 270, 140, BRONZE, 6);
  rivets(ctx, 400, 270, 147, 28);
  eye(ctx, 342, 164, 24, -1, s);
  eye(ctx, 458, 164, 24, 1, s);
  mouth(ctx, 400, 388, 128, s);
  // Cheek gauges climb as it boils over.
  gauge(ctx, 292, 318, 20, 0.25 + s.damage * 0.75);
  gauge(ctx, 508, 318, 20, 0.25 + s.damage * 0.75);
}

const chimneyCap = (ctx: Ctx) => {
  panel(ctx, -24, -8, 48, 16, BRONZE, BRONZE_LO);
  poly(ctx, BRONZE_LO, [
    [-16, -8],
    [0, -24],
    [16, -8],
  ]);
};

const sign = (ctx: Ctx) => {
  panel(ctx, -30, -17, 60, 34, '#7a5c3c', TIMBER_LO);
  dot(ctx, 0, 0, 10, '#6e2a34');
  dot(ctx, 0, 0, 4, BRONZE_HI);
};

const elbow = (ctx: Ctx) => {
  pipe(
    ctx,
    [
      [-24, 12],
      [0, 12],
      [14, -22],
    ],
    13
  );
};

const plate = (ctx: Ctx) => {
  panel(ctx, -20, -20, 40, 40, '#725428', BRONZE_LO, 8);
  rivets(ctx, 0, 0, 14, 4, 0.8);
};

const horn = (ctx: Ctx) => {
  poly(ctx, BRONZE, [
    [-24, -20],
    [24, -20],
    [9, 16],
    [-9, 16],
  ]);
  fill(ctx, '#160a10', -18, -18, 36, 8);
};

const brow = (ctx: Ctx) => {
  panel(ctx, -34, -9, 68, 18, '#98743a', BRONZE_LO, 9);
};

const PARTS: readonly (readonly Part[])[] = [
  [
    ...PADDLES,
    { at: 0.5, place: still(573, 90), draw: chimneyCap },
    { at: 0.85, place: still(206, 188, -0.2), draw: sign },
  ],
  [
    { at: 0.12, place: still(573, 90), draw: chimneyCap },
    { at: 0.25, place: still(232, 205, -0.1), draw: sign },
    { at: 0.4, place: still(560, 232), draw: elbow },
    { at: 0.55, place: still(262, 278, 0.2), draw: plate },
    { at: 0.7, place: still(540, 292, -0.3), draw: plate },
    { at: 0.85, place: still(640, 200, 0.4), draw: elbow },
  ],
  [
    { at: 0.12, place: still(208, 150, -0.25), draw: horn },
    { at: 0.26, place: still(592, 150, 0.25), draw: horn },
    { at: 0.4, place: still(342, 108, 0.18), draw: brow },
    { at: 0.54, place: still(458, 108, -0.18), draw: brow },
    { at: 0.68, place: still(276, 214, 0.6), draw: plate },
    { at: 0.8, place: still(524, 214, -0.5), draw: plate },
    { at: 0.9, place: still(400, 116), draw: sign },
  ],
];

export const MILL: Machine = {
  draw(ctx, s) {
    house(ctx, s);
    water(ctx, s);
    if (s.phase === 0) wheel(ctx, s);
    else if (s.phase === 1) driveTrain(ctx, s);
    else guardian(ctx, s);
    const pump = 0.5 + 0.5 * Math.sin(s.t * (4 - s.ruin * 2));
    bellows(ctx, 694, 446, 54, 74, pump);
    pipe(
      ctx,
      [
        [694, 372],
        [694, 190],
        [590, 140],
      ],
      11
    );
  },
  parts: phase => PARTS[phase] ?? [],
  vents: phase =>
    phase === 2
      ? [
          [208, 140],
          [592, 140],
          [573, 86],
        ]
      : [
          [573, 86],
          [694, 186],
        ],
  shutter: (ctx, target, x, y, open, front) =>
    iris(ctx, x, y, target.r, open, front),
};
