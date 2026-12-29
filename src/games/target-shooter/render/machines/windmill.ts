// The Windmill: canvas sails on a tower that glares out of its windows, then
// its insides, then the millstones.

import { dot, fill, line, masonry, poly } from '../places/shared';
import type { Ctx } from '../kit';
import {
  BRONZE,
  BRONZE_HI,
  BRONZE_LO,
  cog,
  eye,
  iris,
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

const towerPath = (ctx: Ctx) => {
  ctx.beginPath();
  ctx.moveTo(322, 232);
  ctx.lineTo(478, 232);
  ctx.lineTo(554, 486);
  ctx.lineTo(246, 486);
  ctx.closePath();
};

function tower(ctx: Ctx, s: MachineState): void {
  ctx.save();
  towerPath(ctx);
  ctx.clip();
  masonry(
    ctx,
    240,
    232,
    320,
    254,
    34,
    19,
    ['#5a4448', '#664e50', '#4e3a40'],
    '#2a1c24',
    9
  );
  fill(ctx, 'rgba(10, 4, 20, 0.3)', 440, 232, 130, 254);
  ctx.restore();
  towerPath(ctx);
  ctx.strokeStyle = TIMBER_LO;
  ctx.lineWidth = 5;
  ctx.stroke();
  // Domed cap.
  ctx.fillStyle = '#5a2430';
  ctx.beginPath();
  ctx.moveTo(314, 236);
  ctx.quadraticCurveTo(318, 152, 400, 140);
  ctx.quadraticCurveTo(482, 152, 486, 236);
  ctx.closePath();
  ctx.fill();
  for (const dx of [-54, -20, 20, 54]) {
    line(ctx, 'rgba(20, 4, 12, 0.45)', 3, [
      [400 + dx, 232],
      [400 + dx * 0.35, 152],
    ]);
  }
  panel(ctx, 306, 228, 188, 14, TIMBER_HI);
  const lit = 1 - s.ruin * 0.6;
  dot(ctx, 400, 184, 15, `rgba(255, 190, 100, ${0.75 * lit})`);
}

/** Its face is in the tower: two round windows and the door. */
function face(ctx: Ctx, s: MachineState, y: number): void {
  eye(ctx, 358, y, 21, -1, s);
  eye(ctx, 442, y, 21, 1, s);
  mouth(ctx, 400, y + 62, 76, s);
}

function sail(ctx: Ctx, length: number, torn: number): void {
  fill(ctx, TIMBER_LO, 20, -5, length - 20, 10);
  poly(ctx, '#8d8272', [
    [58, 6],
    [length, 6],
    [length, 46],
    [70, 34],
  ]);
  // Rents in the canvas open as it takes hits.
  for (let i = 0; i < torn; i++) {
    const x = 80 + i * 24;
    poly(ctx, 'rgba(24, 12, 30, 0.85)', [
      [x, 12],
      [x + 16, 20],
      [x + 5, 24],
      [x + 14, 38],
      [x - 4, 26],
    ]);
  }
  for (let x = 58; x <= length; x += 22) {
    fill(ctx, TIMBER, x - 2, -4, 4, 44);
  }
  fill(ctx, TIMBER, 58, 34, length - 58, 4);
}

function sails(ctx: Ctx, s: MachineState): void {
  for (const t of s.run.targets) {
    if (t.gone || !t.key || t.motion.type !== 'orbit') continue;
    const spinner = s.run.movers.spinners[t.motion.spinner];
    ctx.save();
    ctx.translate(400, 275);
    ctx.rotate(spinner.angle + t.motion.a0);
    sail(ctx, t.motion.r + 40, t.maxHp - t.hp);
    ctx.restore();
  }
  cog(ctx, 400, 275, 34, 10, s.run.movers.spinners[0]?.angle ?? 0, BRONZE);
  dot(ctx, 400, 275, 14, BRONZE_HI);
}

const DRIVEN = [
  [190, 225, 40],
  [610, 225, 40],
  [230, 385, 48],
  [570, 385, 48],
] as const;

function insides(ctx: Ctx, s: MachineState): void {
  panel(ctx, 342, 244, 116, 210, '#1c0e12', BRONZE_LO, 40);
  const turn = s.t * (1.3 - s.ruin);
  fill(ctx, BRONZE_LO, 394, 150, 12, 300);
  cog(ctx, 400, 300, 40, 12, turn);
  cog(ctx, 400, 408, 30, 10, -turn);
  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -turn * 40;
  for (const [x, y] of DRIVEN) {
    line(ctx, '#565b6c', 5, [
      [400, y < 300 ? 250 : 408],
      [x, y],
    ]);
  }
  ctx.setLineDash([]);
  DRIVEN.forEach(([x, y, r], i) => {
    if (y > 300) panel(ctx, x - 12, y, 24, 80, TIMBER);
    cog(ctx, x, y, r, 12, i % 2 ? turn : -turn);
  });
  panel(ctx, 362, 184, 76, 10, TIMBER_HI);
  eye(ctx, 372, 350, 15, -1, s);
  eye(ctx, 428, 350, 15, 1, s);
}

function stones(ctx: Ctx, s: MachineState): void {
  const turn = s.t * 0.5 * (1 - s.ruin * 0.8);
  for (const [x, dir] of [
    [318, 1],
    [482, -1],
  ]) {
    dot(ctx, x, 262, 98, '#3c3844');
    dot(ctx, x, 262, 90, '#5a5660');
    for (let i = 0; i < 12; i++) {
      const a = turn * dir + (i / 12) * Math.PI * 2;
      line(ctx, '#46424c', 6, [
        [x + Math.cos(a) * 20, 262 + Math.sin(a) * 20],
        [x + Math.cos(a + 0.35) * 86, 262 + Math.sin(a + 0.35) * 86],
      ]);
    }
    ringLine(ctx, x, 262, 96, BRONZE_LO, 4);
  }
  ringLine(ctx, 400, 250, 80, BRONZE, 8);
  rivets(ctx, 400, 250, 80, 14, turn);
  // Flour and grit where they grind.
  for (let i = 0; i < 9; i++) {
    const k = (s.t * 0.8 + i / 9) % 1;
    dot(
      ctx,
      400 + Math.sin(i * 4) * 50 * k,
      350 + k * 60,
      3 + k * 6,
      `rgba(226, 214, 190, ${0.25 * (1 - k)})`
    );
  }
  // The hopper that feeds them, rattling as it goes.
  const shake = Math.sin(s.t * 23) * (1 - s.ruin) * 1.5;
  poly(ctx, TIMBER_HI, [
    [352 + shake, 96],
    [448 + shake, 96],
    [418 + shake, 162],
    [382 + shake, 162],
  ]);
  fill(ctx, BRONZE_LO, 352 + shake, 96, 96, 9);
  fill(ctx, BRONZE_LO, 366 + shake, 126, 68, 6);
  dot(ctx, 400 + shake, 114, 6, BRONZE_HI);
}

const cockerel = (ctx: Ctx) => {
  // A weather arrow: no live bird.
  line(ctx, BRONZE, 4, [
    [0, 16],
    [0, -6],
  ]);
  line(ctx, BRONZE_HI, 5, [
    [-26, -8],
    [22, -8],
  ]);
  poly(ctx, BRONZE_HI, [
    [30, -8],
    [16, -18],
    [16, 2],
  ]);
  poly(ctx, '#8c2c39', [
    [-26, -8],
    [-36, -20],
    [-18, -8],
    [-36, 4],
  ]);
};

const slats = (ctx: Ctx) => {
  panel(ctx, -15, -20, 30, 40, '#3f6a5c', TIMBER_LO, 4);
  for (let y = -12; y < 16; y += 9) fill(ctx, TIMBER_LO, -10, y, 20, 3);
};

const rail = (ctx: Ctx) => {
  fill(ctx, TIMBER_HI, -36, -8, 72, 6);
  for (let x = -32; x <= 28; x += 15) fill(ctx, TIMBER_HI, x, -4, 6, 18);
};

const barrelTop = (ctx: Ctx) => {
  dot(ctx, 0, 0, 20, TIMBER_HI);
  ringLine(ctx, 0, 0, 15, BRONZE_LO, 3);
};

const PARTS: readonly (readonly Part[])[] = [
  [
    { at: 0.15, place: still(400, 128), draw: cockerel },
    { at: 0.4, place: still(292, 420, -0.1), draw: slats },
    { at: 0.65, place: still(508, 420, 0.1), draw: slats },
    { at: 0.85, place: still(400, 232), draw: rail },
  ],
  [
    { at: 0.2, place: still(400, 128), draw: cockerel },
    { at: 0.4, place: still(316, 232), draw: rail },
    { at: 0.6, place: still(484, 232), draw: rail },
    { at: 0.8, place: still(400, 446), draw: barrelTop },
  ],
  [
    { at: 0.15, place: still(400, 92), draw: cockerel },
    { at: 0.3, place: still(232, 262, 1.4), draw: rail },
    { at: 0.5, place: still(568, 262, -1.4), draw: rail },
    { at: 0.7, place: still(322, 166), draw: barrelTop },
    { at: 0.85, place: still(478, 166), draw: barrelTop },
  ],
];

export const WINDMILL: Machine = {
  draw(ctx, s) {
    tower(ctx, s);
    if (s.phase === 0) {
      face(ctx, s, 372);
      sails(ctx, s);
    } else if (s.phase === 1) {
      insides(ctx, s);
    } else {
      stones(ctx, s);
      face(ctx, s, 370);
    }
    pipe(
      ctx,
      [
        [462, 180],
        [508, 160],
        [508, 118],
      ],
      11,
      '#565b6c'
    );
  },
  parts: phase => PARTS[phase] ?? [],
  vents: () => [
    [508, 112],
    [318, 236],
    [482, 236],
  ],
  shutter: (ctx, target, x, y, open, front) =>
    iris(ctx, x, y, target.r, open, front),
  shed: (target, phase) =>
    phase === 0 && target.kind === 'disc'
      ? ctx => {
          ctx.translate(-90, -16);
          sail(ctx, 170, target.maxHp);
        }
      : null,
};
