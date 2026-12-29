// The Cuckoo Cabinet: a carved clock taller than the booth, with a face in its
// dial, weights on chains and works that show once it is forced open.

import { dot, fill, line, poly } from '../places/shared';
import type { Ctx } from '../kit';
import {
  archDoors,
  bellows,
  BRONZE,
  BRONZE_HI,
  BRONZE_LO,
  cog,
  eye,
  iris,
  mouth,
  panel,
  ringLine,
  TIMBER,
  TIMBER_HI,
  TIMBER_LO,
} from './kit';
import { still, type Machine, type MachineState, type Part } from './types';

function body(ctx: Ctx): void {
  panel(ctx, 150, 166, 500, 300, TIMBER, TIMBER_LO, 10);
  for (let x = 178; x < 630; x += 32) {
    line(ctx, 'rgba(14, 4, 4, 0.4)', 2, [
      [x, 170],
      [x + 3, 448],
    ]);
  }
  // Turned pillars.
  for (const x of [160, 640]) {
    fill(ctx, TIMBER_HI, x - 14, 176, 28, 272);
    fill(ctx, TIMBER_LO, x + 5, 176, 9, 272);
    for (let y = 188; y < 448; y += 46) dot(ctx, x, y, 16, TIMBER_HI);
  }
  // Steep roof with a scalloped eave.
  poly(ctx, '#3c1c18', [
    [112, 186],
    [400, 70],
    [688, 186],
  ]);
  line(ctx, TIMBER_HI, 15, [
    [112, 186],
    [400, 70],
    [688, 186],
  ]);
  line(ctx, BRONZE_LO, 3, [
    [118, 181],
    [400, 68],
    [682, 181],
  ]);
  for (let x = 134; x < 690; x += 30) {
    ctx.fillStyle = TIMBER_HI;
    ctx.beginPath();
    ctx.arc(x, 182, 12, 0, Math.PI);
    ctx.fill();
  }
}

/** The little dial in the gable is its face while the big one is shut. */
function gableFace(ctx: Ctx, s: MachineState): void {
  dot(ctx, 400, 134, 45, BRONZE);
  dot(ctx, 400, 134, 39, '#bfae88');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    dot(
      ctx,
      400 + Math.cos(a) * 33,
      134 + Math.sin(a) * 33,
      i % 3 ? 1.5 : 3,
      TIMBER_LO
    );
  }
  eye(ctx, 383, 126, 9, -1, s);
  eye(ctx, 417, 126, 9, 1, s);
  // The hands serve as a moustache, spinning once it is beaten.
  const droop = s.ruin >= 0.999 ? s.t * 9 : s.ruin * 0.9;
  for (const side of [-1, 1]) {
    line(ctx, TIMBER_LO, 4, [
      [400, 145],
      [400 + side * Math.cos(droop) * 24, 145 + Math.sin(droop) * 22 - 4],
    ]);
  }
  mouth(ctx, 400, 160, 34, s);
}

function works(ctx: Ctx, s: MachineState): void {
  panel(ctx, 186, 184, 428, 262, '#1c0d0c', BRONZE_LO, 8);
  const turn = s.t * (0.9 - s.ruin * 0.6);
  cog(ctx, 250, 262, 58, 16, turn);
  cog(ctx, 336, 226, 34, 10, -turn * 1.7);
  cog(ctx, 540, 368, 70, 20, -turn * 0.8);
  cog(ctx, 452, 408, 30, 9, turn * 2);
  cog(ctx, 262, 400, 40, 12, -turn);
  cog(ctx, 546, 236, 30, 9, turn * 1.6);
  // A great coiled spring, unwinding.
  ctx.strokeStyle = '#5c6274';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < 150; i++) {
    const a = i * 0.2 + turn;
    const r = 6 + i * (0.26 + s.damage * 0.12);
    const x = 400 + Math.cos(a) * r;
    const y = 318 + Math.sin(a) * r;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
}

function bigDial(ctx: Ctx, s: MachineState): void {
  dot(ctx, 400, 270, 158, TIMBER_LO);
  dot(ctx, 400, 270, 150, BRONZE);
  dot(ctx, 400, 270, 140, '#8f7f62');
  ringLine(ctx, 400, 270, 92, BRONZE_LO, 2);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    line(ctx, TIMBER_LO, i % 4 ? 2 : 5, [
      [
        400 + Math.cos(a) * (i % 4 ? 130 : 122),
        270 + Math.sin(a) * (i % 4 ? 130 : 122),
      ],
      [400 + Math.cos(a) * 138, 270 + Math.sin(a) * 138],
    ]);
  }
  eye(ctx, 368, 248, 16, -1, s);
  eye(ctx, 432, 248, 16, 1, s);
  mouth(ctx, 400, 306, 66, s);
  // The hand points at the bell that is due.
  const due = -Math.PI / 2 + (s.run.nextOrder * Math.PI) / 2;
  const a = s.ruin >= 0.999 ? s.t * 11 : due;
  line(ctx, TIMBER_LO, 9, [
    [400 + Math.cos(a) * 50, 270 + Math.sin(a) * 50],
    [400 + Math.cos(a) * 88, 270 + Math.sin(a) * 88],
  ]);
  poly(ctx, '#8c2c39', [
    [400 + Math.cos(a) * 104, 270 + Math.sin(a) * 104],
    [400 + Math.cos(a - 0.13) * 84, 270 + Math.sin(a - 0.13) * 84],
    [400 + Math.cos(a + 0.13) * 84, 270 + Math.sin(a + 0.13) * 84],
  ]);
}

/** The spring bell's own house: a great arched door and the coil behind it. */
function springHouse(ctx: Ctx, s: MachineState): void {
  panel(ctx, 250, 150, 300, 200, TIMBER_HI, TIMBER_LO, 80);
  panel(ctx, 266, 166, 268, 172, '#2a1410', BRONZE_LO, 68);
  const bounce = Math.sin(s.t * 6) * 4 * (1 - s.ruin);
  for (const x of [292, 508]) {
    for (let i = 0; i < 9; i++) {
      ringLine(ctx, x, 196 + i * (14 + bounce * 0.3), 11, '#5c6274', 3.5);
    }
  }
  panel(ctx, 236, 338, 328, 16, TIMBER_HI);
  const pump = 0.5 + 0.5 * Math.sin(s.t * (5 - s.ruin * 3));
  bellows(ctx, 190, 446, 56, 76, pump);
  bellows(ctx, 610, 446, 56, 76, 1 - pump);
}

/** A doorway whose bird has been shot out: splinters and a sprung coil. */
function burst(ctx: Ctx, x: number, y: number, t: number): void {
  panel(ctx, x - 36, y - 40, 72, 74, '#140810', BRONZE_LO, 28);
  const nod = Math.sin(t * 7 + x) * 6;
  ctx.strokeStyle = '#7c8294';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(x + (nod * i) / 6, y + 22 - i * 8, 13, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  dot(ctx, x + nod, y - 24, 7, '#8c2c39');
  // What is left of the doors, hanging by a hinge each.
  for (const side of [-1, 1]) {
    poly(ctx, TIMBER_HI, [
      [x + side * 36, y - 26],
      [x + side * 58, y - 8],
      [x + side * 52, y + 16],
      [x + side * 45, y + 6],
      [x + side * 40, y + 26],
      [x + side * 36, y + 20],
    ]);
  }
}

function doorways(ctx: Ctx, s: MachineState): void {
  for (const y of [215, 385]) {
    for (const x of [230, 400, 570]) {
      panel(ctx, x - 56, y - 56, 112, 108, TIMBER_HI, TIMBER_LO, 30);
      panel(ctx, x - 62, y + 42, 124, 12, TIMBER_HI, TIMBER_LO, 3);
      dot(ctx, x, y - 52, 6, BRONZE);
      const home = s.run.targets.some(
        t =>
          !t.gone &&
          t.motion.type === 'fixed' &&
          t.motion.x === x &&
          t.motion.y === y
      );
      if (!home) burst(ctx, x, y, s.t);
    }
  }
}

function weights(ctx: Ctx, s: MachineState): void {
  for (const [x, lag] of [
    [96, 0],
    [704, 2],
  ]) {
    const y = 290 + s.ruin * 110 + Math.sin(s.t * 1.4 + lag) * 5;
    line(ctx, BRONZE, 2.5, [
      [x, 180],
      [x, y],
    ]);
    ctx.fillStyle = BRONZE_LO;
    ctx.beginPath();
    ctx.ellipse(x, y + 28, 17, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let row = 0; row < 4; row++) {
      for (let k = -1; k <= 1; k++) {
        dot(ctx, x + k * 9 + (row % 2) * 4, y + 9 + row * 12, 4, BRONZE);
      }
    }
  }
}

const finial = (ctx: Ctx) => {
  poly(ctx, BRONZE, [
    [-10, 10],
    [0, -18],
    [10, 10],
  ]);
  dot(ctx, 0, 12, 10, BRONZE_LO);
  dot(ctx, 0, -18, 4, BRONZE_HI);
};

const leaf = (ctx: Ctx) => {
  ctx.fillStyle = TIMBER_HI;
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  line(ctx, TIMBER_LO, 2.5, [
    [-26, 0],
    [26, 0],
  ]);
  for (let x = -16; x < 24; x += 12) {
    line(ctx, TIMBER_LO, 2, [
      [x, 0],
      [x + 9, -8],
    ]);
    line(ctx, TIMBER_LO, 2, [
      [x, 0],
      [x + 9, 8],
    ]);
  }
};

const corner = (ctx: Ctx) => {
  panel(ctx, -18, -13, 36, 26, TIMBER_HI, BRONZE_LO, 8);
  dot(ctx, 0, 0, 7, BRONZE);
};

const shutterBoard = (ctx: Ctx) => {
  panel(ctx, -13, -36, 26, 72, '#5a2a30', TIMBER_LO);
  for (let y = -26; y < 30; y += 11) fill(ctx, TIMBER_LO, -8, y, 16, 3);
};

const ORNAMENT: readonly Part[] = [
  { at: 0.12, place: still(128, 184, -0.3), draw: corner },
  { at: 0.24, place: still(672, 184, 0.3), draw: corner },
  { at: 0.38, place: still(264, 130, -0.38), draw: leaf },
  { at: 0.52, place: still(536, 130, 0.38), draw: leaf },
  { at: 0.64, place: still(160, 300), draw: shutterBoard },
  { at: 0.76, place: still(640, 300), draw: shutterBoard },
  { at: 0.88, place: still(400, 68), draw: finial },
];

export const CUCKOO: Machine = {
  draw(ctx, s) {
    body(ctx);
    if (s.phase === 0) doorways(ctx, s);
    else if (s.phase === 1) works(ctx, s);
    else if (s.phase === 2) bigDial(ctx, s);
    else springHouse(ctx, s);
    if (s.phase !== 2) gableFace(ctx, s);
    weights(ctx, s);
  },
  parts: () => ORNAMENT,
  vents: () => [
    [176, 180],
    [624, 180],
    [400, 92],
  ],
  shutter: (ctx, target, x, y, open, front) =>
    target.kind === 'hub'
      ? iris(ctx, x, y, target.r, open, front)
      : archDoors(ctx, x, y, target.r, open, front),
};
