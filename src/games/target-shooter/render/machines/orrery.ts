// The Orrery: brass worlds on geared arms round a sun that does not care to be
// shot at.

import { dot, fill, line, poly } from '../places/shared';
import type { Ctx } from '../kit';
import {
  BRONZE,
  BRONZE_HI,
  BRONZE_LO,
  cog,
  eye,
  iris,
  mask,
  mouth,
  panel,
  pipe,
  ringLine,
  rivets,
  TIMBER,
  TIMBER_LO,
} from './kit';
import { still, type Machine, type MachineState, type Part } from './types';

/** A dark disc of sky behind it all, ruled like a star chart. */
function chart(ctx: Ctx): void {
  dot(ctx, 400, 270, 196, 'rgba(10, 8, 34, 0.78)');
  ringLine(ctx, 400, 270, 196, BRONZE_LO, 6);
  for (const r of [66, 126, 184]) {
    ringLine(ctx, 400, 270, r, 'rgba(190, 170, 120, 0.22)', 1);
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    line(ctx, 'rgba(190, 170, 120, 0.4)', i % 2 ? 1 : 3, [
      [400 + Math.cos(a) * 184, 270 + Math.sin(a) * 184],
      [400 + Math.cos(a) * 196, 270 + Math.sin(a) * 196],
    ]);
  }
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4;
    const r = 40 + ((i * 47) % 140);
    dot(
      ctx,
      400 + Math.cos(a) * r,
      270 + Math.sin(a) * r,
      i % 5 ? 1 : 2,
      '#cfc6a6'
    );
  }
}

function pedestal(ctx: Ctx, s: MachineState): void {
  const turn = s.t * (1 - s.ruin * 0.7);
  fill(ctx, TIMBER_LO, 388, 270, 24, 180);
  fill(ctx, BRONZE_LO, 392, 270, 16, 180);
  cog(ctx, 346, 430, 36, 12, turn);
  cog(ctx, 454, 430, 36, 12, -turn);
  cog(ctx, 400, 408, 22, 8, -turn * 1.6, BRONZE);
  panel(ctx, 292, 438, 216, 20, TIMBER, BRONZE_LO);
  // A crank at the side, turning the whole affair.
  cog(ctx, 540, 420, 24, 9, turn * 1.4);
  line(ctx, BRONZE, 6, [
    [540, 420],
    [540 + Math.cos(turn * 1.4) * 30, 420 + Math.sin(turn * 1.4) * 30],
  ]);
  dot(
    ctx,
    540 + Math.cos(turn * 1.4) * 30,
    420 + Math.sin(turn * 1.4) * 30,
    6,
    '#8c2c39'
  );
}

/** Tilted rings precessing: the armillary part of it. */
function armillary(ctx: Ctx, s: MachineState, radius: number): void {
  for (const [lean, speed, squash] of [
    [0.5, 0.12, 0.3],
    [-0.7, -0.09, 0.42],
  ]) {
    ctx.strokeStyle = BRONZE_LO;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(
      400,
      270,
      radius,
      radius * squash,
      lean + s.t * speed + s.damage * lean,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.strokeStyle = BRONZE_HI;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function arms(ctx: Ctx, s: MachineState): void {
  ringLine(ctx, 400, 270, 95, BRONZE, 4);
  ringLine(ctx, 400, 270, 160, BRONZE, 5);
  for (const t of s.run.targets) {
    if (t.gone || t.motion.type !== 'orbit') continue;
    const spinner = s.run.movers.spinners[t.motion.spinner];
    const a = spinner.angle + t.motion.a0;
    line(ctx, BRONZE_LO, 6, [
      [400, 270],
      [400 + Math.cos(a) * t.motion.r, 270 + Math.sin(a) * t.motion.r],
    ]);
  }
}

/** The small sun at the middle while the worlds still turn. */
function sunFace(ctx: Ctx, s: MachineState, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(s.t * 0.2);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    poly(ctx, i % 2 ? BRONZE : '#98743a', [
      [44, -7],
      [i % 2 ? 58 : 66, 0],
      [44, 7],
    ]);
  }
  ctx.restore();
  mask(ctx, x, y, 46, s);
}

function moonFace(ctx: Ctx, s: MachineState): void {
  dot(ctx, 400, 128, 40, '#8a8c98');
  dot(ctx, 388, 114, 9, '#74767f');
  dot(ctx, 418, 142, 7, '#74767f');
  eye(ctx, 384, 122, 10, -1, s);
  eye(ctx, 416, 122, 10, 1, s);
  mouth(ctx, 400, 150, 36, s);
}

function sunHousing(ctx: Ctx, s: MachineState): void {
  armillary(ctx, s, 184);
  ringLine(ctx, 400, 270, 62, BRONZE_LO, 3);
  dot(ctx, 400, 270, 58, BRONZE_LO);
  rivets(ctx, 400, 270, 53, 16, s.t * 0.3);
  moonFace(ctx, s);
}

const ray = (long: boolean) => (ctx: Ctx) => {
  const tip = long ? 36 : 24;
  poly(ctx, long ? '#b08a3c' : BRONZE, [
    [-tip, -12],
    [tip, 0],
    [-tip, 12],
  ]);
  line(ctx, BRONZE_HI, 1.5, [
    [-tip + 3, -8],
    [tip - 4, 0],
  ]);
};

const RAYS: readonly Part[] = Array.from({ length: 14 }, (_, i) => {
  const slot = (i * 5) % 14;
  const long = slot % 2 === 0;
  return {
    at: (i + 1) / 15,
    place: (s: MachineState) => {
      const a = (slot / 14) * Math.PI * 2 + s.t * 0.14;
      const r = long ? 96 : 84;
      return [400 + Math.cos(a) * r, 270 + Math.sin(a) * r, a] as const;
    },
    draw: ray(long),
  };
});

const world = (color: string, r: number) => (ctx: Ctx) => {
  dot(ctx, 0, 0, r, color);
  dot(ctx, -r * 0.3, -r * 0.3, r * 0.4, 'rgba(255, 236, 200, 0.3)');
  ringLine(ctx, 0, 0, r + 5, BRONZE_LO, 2.5);
};

const lantern = (ctx: Ctx) => {
  panel(ctx, -11, -15, 22, 30, '#98743a', BRONZE_LO, 5);
  fill(ctx, '#ffd98a', -6, -9, 12, 18);
};

const knob = (ctx: Ctx) => {
  dot(ctx, 0, 0, 15, BRONZE);
  dot(ctx, -4, -4, 6, BRONZE_HI);
};

const corners = [
  [214, 146],
  [586, 146],
  [214, 394],
  [586, 394],
] as const;

const WORLDS: readonly Part[] = [
  { at: 0.2, place: still(214, 146), draw: world('#4a6a7a', 20) },
  { at: 0.4, place: still(586, 146), draw: world('#7a4a3a', 15) },
  { at: 0.6, place: still(214, 394), draw: world('#5c6a44', 17) },
  { at: 0.8, place: still(586, 394), draw: world('#6a4a74', 22) },
  { at: 0.5, place: still(400, 74), draw: knob },
];

const PARTS: readonly (readonly Part[])[] = [
  WORLDS,
  [
    ...corners.map(([x, y], i) => ({
      at: (i + 1) / 5,
      place: still(x, y),
      draw: lantern,
    })),
    { at: 0.9, place: still(400, 446), draw: knob },
  ],
  RAYS,
];

export const ORRERY: Machine = {
  draw(ctx, s) {
    chart(ctx);
    pedestal(ctx, s);
    if (s.phase === 0) {
      armillary(ctx, s, 178);
      arms(ctx, s);
      sunFace(ctx, s, 400, 270);
    } else if (s.phase === 1) {
      for (const [x, y] of [
        [190, 95],
        [610, 95],
        [400, 90],
      ]) {
        pipe(
          ctx,
          [
            [400, 285],
            [x, y],
          ],
          8,
          BRONZE_LO
        );
      }
      armillary(ctx, s, 150);
      sunFace(ctx, s, 400, 285);
    } else {
      sunHousing(ctx, s);
    }
  },
  parts: phase => PARTS[phase] ?? [],
  vents: () => [
    [346, 408],
    [454, 408],
    [540, 408],
  ],
  shutter: (ctx, target, x, y, open, front) =>
    iris(ctx, x, y, target.r, open, front),
};
