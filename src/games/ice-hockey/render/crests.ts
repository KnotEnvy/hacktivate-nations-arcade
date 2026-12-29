// Club badges, drawn as paths in a -1..1 box so they stay sharp at any size.

import type { CrestId, Team } from '../content/teams';

type Ctx = CanvasRenderingContext2D;

const poly = (ctx: Ctx, points: ReadonlyArray<readonly [number, number]>) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
};

const dot = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const MOTIFS: Record<CrestId, (ctx: Ctx, ink: string, field: string) => void> =
  {
    heron: ctx => {
      ctx.lineWidth = 0.15;
      ctx.beginPath();
      ctx.moveTo(-0.05, 0.3);
      ctx.bezierCurveTo(-0.5, 0.05, 0.3, -0.15, 0, -0.45);
      ctx.stroke();
      dot(ctx, 0.04, -0.47, 0.16);
      poly(ctx, [
        [0.1, -0.56],
        [0.66, -0.36],
        [0.08, -0.38],
      ]);
      // Body and legs.
      poly(ctx, [
        [-0.55, 0.42],
        [-0.1, 0.14],
        [0.34, 0.28],
        [0.12, 0.46],
      ]);
      ctx.lineWidth = 0.08;
      ctx.beginPath();
      ctx.moveTo(0, 0.44);
      ctx.lineTo(-0.06, 0.66);
      ctx.moveTo(0.14, 0.42);
      ctx.lineTo(0.2, 0.66);
      ctx.stroke();
    },
    bull: (ctx, _ink, field) => {
      ctx.lineWidth = 0.17;
      ctx.beginPath();
      ctx.moveTo(-0.24, -0.16);
      ctx.quadraticCurveTo(-0.72, -0.14, -0.64, -0.62);
      ctx.moveTo(0.24, -0.16);
      ctx.quadraticCurveTo(0.72, -0.14, 0.64, -0.62);
      ctx.stroke();
      poly(ctx, [
        [-0.34, -0.24],
        [0.34, -0.24],
        [0.24, 0.34],
        [0.1, 0.6],
        [-0.1, 0.6],
        [-0.24, 0.34],
      ]);
      ctx.fillStyle = field;
      dot(ctx, -0.14, 0, 0.065);
      dot(ctx, 0.14, 0, 0.065);
      dot(ctx, -0.07, 0.44, 0.045);
      dot(ctx, 0.07, 0.44, 0.045);
    },
    fox: (ctx, _ink, field) => {
      poly(ctx, [
        [-0.66, -0.62],
        [-0.2, -0.3],
        [0.2, -0.3],
        [0.66, -0.62],
        [0.56, 0.06],
        [0, 0.66],
        [-0.56, 0.06],
      ]);
      ctx.fillStyle = field;
      poly(ctx, [
        [-0.52, 0.08],
        [-0.12, 0.2],
        [0, 0.5],
      ]);
      poly(ctx, [
        [0.52, 0.08],
        [0.12, 0.2],
        [0, 0.5],
      ]);
      dot(ctx, -0.22, -0.02, 0.075);
      dot(ctx, 0.22, -0.02, 0.075);
    },
    kraken: (ctx, _ink, field) => {
      ctx.beginPath();
      ctx.arc(0, -0.2, 0.36, Math.PI, 0);
      ctx.lineTo(0.3, 0.1);
      ctx.lineTo(-0.3, 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 0.13;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(side * 0.26, 0.02);
        ctx.bezierCurveTo(
          side * 0.8,
          0.08,
          side * 0.72,
          0.6,
          side * 0.44,
          0.48
        );
        ctx.moveTo(side * 0.09, 0.08);
        ctx.bezierCurveTo(
          side * 0.26,
          0.4,
          side * -0.04,
          0.46,
          side * 0.14,
          0.68
        );
      }
      ctx.stroke();
      ctx.fillStyle = field;
      dot(ctx, -0.14, -0.14, 0.08);
      dot(ctx, 0.14, -0.14, 0.08);
    },
    flame: (ctx, _ink, field) => {
      ctx.beginPath();
      ctx.moveTo(0.06, -0.72);
      ctx.bezierCurveTo(0.16, -0.3, 0.6, -0.16, 0.5, 0.24);
      ctx.bezierCurveTo(0.42, 0.72, -0.44, 0.74, -0.5, 0.22);
      ctx.bezierCurveTo(-0.54, -0.04, -0.36, -0.2, -0.32, -0.4);
      ctx.bezierCurveTo(-0.14, -0.22, -0.14, -0.14, -0.1, -0.04);
      ctx.bezierCurveTo(0.08, -0.22, 0.06, -0.48, 0.06, -0.72);
      ctx.fill();
      ctx.fillStyle = field;
      ctx.beginPath();
      ctx.moveTo(0.02, 0.02);
      ctx.bezierCurveTo(0.34, 0.3, 0.2, 0.52, 0, 0.52);
      ctx.bezierCurveTo(-0.22, 0.52, -0.28, 0.26, 0.02, 0.02);
      ctx.fill();
    },
    anvil: ctx => {
      poly(ctx, [
        [-0.72, -0.36],
        [-0.28, -0.42],
        [0.62, -0.42],
        [0.62, -0.16],
        [0.3, -0.1],
        [0.18, 0.02],
        [0.2, 0.26],
        [0.46, 0.34],
        [0.46, 0.52],
        [-0.4, 0.52],
        [-0.4, 0.34],
        [-0.14, 0.26],
        [-0.12, 0.02],
        [-0.28, -0.1],
        [-0.52, -0.16],
      ]);
    },
    gannet: (ctx, _ink, field) => {
      // A gannet folding into its dive.
      ctx.beginPath();
      ctx.moveTo(0, 0.7);
      ctx.lineTo(-0.14, 0.06);
      ctx.quadraticCurveTo(-0.5, -0.02, -0.72, -0.56);
      ctx.quadraticCurveTo(-0.28, -0.26, -0.08, -0.3);
      ctx.lineTo(0, -0.56);
      ctx.lineTo(0.08, -0.3);
      ctx.quadraticCurveTo(0.28, -0.26, 0.72, -0.56);
      ctx.quadraticCurveTo(0.5, -0.02, 0.14, 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = field;
      dot(ctx, 0, 0.24, 0.05);
    },
    comet: ctx => {
      const star: Array<[number, number]> = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 0.17 : 0.42;
        star.push([0.2 + Math.cos(a) * r, -0.14 + Math.sin(a) * r]);
      }
      poly(ctx, star);
      ctx.lineWidth = 0.11;
      ctx.beginPath();
      ctx.moveTo(-0.1, 0.02);
      ctx.lineTo(-0.66, 0.3);
      ctx.moveTo(0.02, 0.2);
      ctx.lineTo(-0.46, 0.54);
      ctx.moveTo(-0.16, -0.2);
      ctx.lineTo(-0.68, -0.04);
      ctx.stroke();
    },
  };

/** A round badge centred at (x, y). */
export function drawCrest(
  ctx: Ctx,
  team: Pick<Team, 'crest' | 'primary' | 'secondary'>,
  x: number,
  y: number,
  r: number,
  plate = true
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  // Pale motif on the club colour, whichever of the two is darker.
  const field = team.primary;
  const ink = team.secondary;
  if (plate) {
    ctx.fillStyle = ink;
    dot(ctx, 0, 0, 1);
    ctx.fillStyle = field;
    dot(ctx, 0, 0, 0.87);
  }
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  MOTIFS[team.crest](ctx, ink, plate ? field : 'rgba(255,255,255,0.6)');
  ctx.restore();
}
