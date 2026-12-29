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
    curlew: ctx => {
      // Long bill curving down is what makes it a curlew.
      ctx.lineWidth = 0.09;
      ctx.beginPath();
      ctx.moveTo(0.16, -0.44);
      ctx.bezierCurveTo(0.5, -0.5, 0.7, -0.26, 0.7, 0.08);
      ctx.stroke();
      dot(ctx, 0.06, -0.4, 0.18);
      ctx.lineWidth = 0.17;
      ctx.beginPath();
      ctx.moveTo(0, -0.34);
      ctx.quadraticCurveTo(-0.14, -0.04, -0.06, 0.18);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-0.14, 0.26, 0.4, 0.22, -0.3, 0, Math.PI * 2);
      ctx.fill();
      poly(ctx, [
        [-0.42, 0.26],
        [-0.76, 0.52],
        [-0.3, 0.44],
      ]);
      ctx.lineWidth = 0.08;
      ctx.beginPath();
      ctx.moveTo(-0.16, 0.44);
      ctx.lineTo(-0.2, 0.7);
      ctx.moveTo(0.04, 0.42);
      ctx.lineTo(0.12, 0.7);
      ctx.stroke();
    },
    walrus: (ctx, ink, field) => {
      // A domed head, two long tusks and a great bristling muzzle.
      ctx.beginPath();
      ctx.ellipse(0, -0.26, 0.42, 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * 0.1, 0.22);
        ctx.quadraticCurveTo(side * 0.16, 0.6, side * 0.3, 0.78);
        ctx.quadraticCurveTo(side * 0.36, 0.5, side * 0.3, 0.2);
        ctx.fill();
      }
      ctx.strokeStyle = field;
      ctx.lineWidth = 0.07;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * 0.27, 0.08, 0.29, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = field;
      ctx.beginPath();
      ctx.ellipse(0, -0.14, 0.15, 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const side of [-1, 1]) {
        dot(ctx, side * 0.19, -0.42, 0.055);
        for (const [x, y] of [
          [0.18, 0.04],
          [0.34, 0.0],
          [0.24, 0.18],
          [0.4, 0.14],
        ]) {
          dot(ctx, side * x, y, 0.028);
        }
      }
      ctx.fillStyle = ink;
    },
    stoat: (ctx, ink, field) => {
      // Sat up on its hind legs, the black-tipped tail swept round.
      ctx.lineWidth = 0.13;
      ctx.beginPath();
      ctx.moveTo(-0.08, 0.52);
      ctx.bezierCurveTo(-0.5, 0.66, -0.72, 0.34, -0.6, 0.02);
      ctx.stroke();
      ctx.lineWidth = 0.32;
      ctx.beginPath();
      ctx.moveTo(0.02, -0.3);
      ctx.bezierCurveTo(0.2, -0.04, -0.16, 0.16, -0.02, 0.46);
      ctx.stroke();
      // Head and pointed muzzle, one small round ear.
      ctx.beginPath();
      ctx.ellipse(0.06, -0.4, 0.22, 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      poly(ctx, [
        [0.12, -0.56],
        [0.6, -0.34],
        [0.12, -0.24],
      ]);
      dot(ctx, -0.08, -0.6, 0.11);
      ctx.lineWidth = 0.11;
      ctx.beginPath();
      ctx.moveTo(0.1, -0.04);
      ctx.lineTo(0.34, 0.06);
      ctx.moveTo(-0.02, 0.6);
      ctx.lineTo(0.3, 0.62);
      ctx.stroke();
      // The tail tip.
      ctx.fillStyle = '#160c2a';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.ellipse(-0.6, -0.08, 0.1, 0.16, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = field;
      dot(ctx, 0.16, -0.43, 0.055);
      dot(ctx, -0.08, -0.6, 0.045);
      dot(ctx, 0.55, -0.34, 0.035);
      ctx.fillStyle = ink;
    },
    angler: (ctx, _ink, field) => {
      ctx.beginPath();
      ctx.ellipse(-0.02, 0.14, 0.52, 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      poly(ctx, [
        [-0.42, 0.14],
        [-0.76, -0.12],
        [-0.76, 0.42],
      ]);
      // The lure on its stalk.
      ctx.lineWidth = 0.08;
      ctx.beginPath();
      ctx.moveTo(-0.02, -0.24);
      ctx.quadraticCurveTo(0.14, -0.76, 0.54, -0.52);
      ctx.stroke();
      dot(ctx, 0.56, -0.46, 0.13);
      ctx.fillStyle = field;
      // A wide jaw full of teeth.
      poly(ctx, [
        [0.54, 0.02],
        [0.06, 0.22],
        [0.5, 0.42],
      ]);
      dot(ctx, 0.08, -0.04, 0.1);
      ctx.fillStyle = ctx.strokeStyle;
      for (const [x, y, dir] of [
        [0.24, 0.14, 1],
        [0.4, 0.08, 1],
        [0.24, 0.3, -1],
        [0.4, 0.36, -1],
      ]) {
        poly(ctx, [
          [x - 0.06, y],
          [x + 0.06, y - dir * 0.03],
          [x + 0.02, y + dir * 0.11],
        ]);
      }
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
    pennant: (ctx, _ink, field) => {
      ctx.lineWidth = 0.11;
      ctx.beginPath();
      ctx.moveTo(-0.42, -0.6);
      ctx.lineTo(-0.42, 0.66);
      ctx.stroke();
      dot(ctx, -0.42, -0.62, 0.09);
      poly(ctx, [
        [-0.38, -0.5],
        [0.72, -0.2],
        [-0.38, 0.16],
      ]);
      ctx.fillStyle = field;
      const star: Array<[number, number]> = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 0.08 : 0.19;
        star.push([-0.1 + Math.cos(a) * r, -0.17 + Math.sin(a) * r]);
      }
      poly(ctx, star);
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
  MOTIFS[team.crest](ctx, ink, field);
  ctx.restore();
}
