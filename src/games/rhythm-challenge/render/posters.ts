/**
 * Cover art for each song, drawn in a 100 x 100 box as two overprinting ink
 * plates. Where the plates overlap, multiply makes the third colour.
 */
import { createRng } from '@/games/shared/fx/juice';
import type { Palette, PosterMotif } from '../content/types';
import { halftone, polygon } from './print';

type Ctx = CanvasRenderingContext2D;
/** Each motif draws plate A, then plate B; `ink` is already the fill style. */
type Plate = (ctx: Ctx, ink: string) => void;

const TAU = Math.PI * 2;

function disc(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function ring(ctx: Ctx, x: number, y: number, r: number, width: number): void {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

/** An ellipse built from two curves, so it also draws under the test stub. */
function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  const k = 0.5523;
  ctx.beginPath();
  ctx.moveTo(x - rx, y);
  ctx.bezierCurveTo(x - rx, y - ry * k, x - rx * k, y - ry, x, y - ry);
  ctx.bezierCurveTo(x + rx * k, y - ry, x + rx, y - ry * k, x + rx, y);
  ctx.bezierCurveTo(x + rx, y + ry * k, x + rx * k, y + ry, x, y + ry);
  ctx.bezierCurveTo(x - rx * k, y + ry, x - rx, y + ry * k, x - rx, y);
  ctx.closePath();
}

const MOTIFS: Record<PosterMotif, [Plate, Plate]> = {
  lantern: [
    ctx => {
      oval(ctx, 50, 52, 27, 32);
      ctx.fill();
      ctx.fillRect(37, 15, 26, 7);
      ctx.fillRect(40, 82, 20, 6);
      ctx.fillRect(49, 0, 2, 16);
      for (let i = 0; i < 5; i++) ctx.fillRect(44 + i * 3, 88, 1.4, 9);
    },
    (ctx, ink) => {
      for (let i = 0; i < 6; i++) {
        oval(ctx, 50, 26 + i * 10.5, 26 - Math.abs(i - 2.5) * 4.2, 1.2);
        ctx.fill();
      }
      halftone(ctx, 0, 0, 100, 100, ink, 4.2, (u, v) => {
        const d = Math.hypot(u - 0.5, v - 0.52);
        return d < 0.34 ? 0 : Math.max(0, 0.7 - (d - 0.34) * 2.2);
      });
      // Two moths.
      for (const [x, y, s] of [
        [16, 30, 4],
        [83, 68, 3],
      ]) {
        polygon(ctx, [
          [x, y],
          [x - s * 1.6, y - s],
          [x - s, y + s * 0.8],
        ]);
        ctx.fill();
        polygon(ctx, [
          [x, y],
          [x + s * 1.6, y - s],
          [x + s, y + s * 0.8],
        ]);
        ctx.fill();
      }
    },
  ],
  neon: [
    ctx => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 100, 64);
      ctx.clip();
      disc(ctx, 50, 50, 32);
      ctx.restore();
      for (let i = 0; i < 5; i++) {
        ctx.clearRect(14, 40 + i * 5.2, 72, 0.9 + i * 0.45);
      }
    },
    (ctx, ink) => {
      polygon(ctx, [
        [0, 64],
        [18, 44],
        [27, 55],
        [37, 40],
        [55, 64],
      ]);
      ctx.fill();
      polygon(ctx, [
        [50, 64],
        [70, 47],
        [78, 54],
        [90, 42],
        [100, 52],
        [100, 64],
      ]);
      ctx.fill();
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        ctx.moveTo(50 + (i - 5) * 3, 64);
        ctx.lineTo(50 + (i - 5) * 19, 100);
      }
      for (let i = 0; i < 7; i++) {
        const y = 64 + (i * i * 36) / 49 + i * 0.8;
        ctx.moveTo(0, y);
        ctx.lineTo(100, y);
      }
      ctx.stroke();
      halftone(ctx, 0, 0, 100, 30, ink, 3.6, (_u, v) => 0.6 * (1 - v));
    },
  ],
  kettle: [
    ctx => {
      polygon(ctx, [
        [28, 56],
        [34, 44],
        [66, 44],
        [72, 56],
        [76, 84],
        [24, 84],
      ]);
      ctx.fill();
      oval(ctx, 50, 45, 17, 6);
      ctx.fill();
      disc(ctx, 50, 37, 4);
      polygon(ctx, [
        [72, 62],
        [90, 46],
        [94, 51],
        [75, 76],
      ]);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(50, 45, 24, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillRect(20, 84, 60, 5);
    },
    (ctx, ink) => {
      for (const [x, y, r] of [
        [88, 36, 6],
        [80, 24, 9],
        [64, 17, 7],
        [50, 9, 5],
        [90, 13, 4],
      ]) {
        ring(ctx, x, y, r, 1.8);
      }
      // Swing sparks.
      for (const [x, y] of [
        [12, 20],
        [20, 34],
        [9, 46],
      ]) {
        polygon(ctx, [
          [x, y - 5],
          [x + 1.4, y - 1.4],
          [x + 5, y],
          [x + 1.4, y + 1.4],
          [x, y + 5],
          [x - 1.4, y + 1.4],
          [x - 5, y],
          [x - 1.4, y - 1.4],
        ]);
        ctx.fill();
      }
      halftone(ctx, 24, 56, 54, 28, ink, 3.2, u => u * 0.75);
      halftone(ctx, 0, 89, 100, 11, ink, 4, () => 0.45);
    },
  ],
  tide: [
    ctx => {
      for (let row = 0; row < 4; row += 2) wave(ctx, 56 + row * 11, row);
      disc(ctx, 68, 30, 17);
    },
    (ctx, ink) => {
      for (let row = 1; row < 5; row += 2) wave(ctx, 56 + row * 11, row);
      polygon(ctx, [
        [34, 18],
        [34, 55],
        [12, 55],
      ]);
      ctx.fill();
      polygon(ctx, [
        [37, 26],
        [37, 55],
        [54, 55],
      ]);
      ctx.fill();
      polygon(ctx, [
        [10, 58],
        [57, 58],
        [50, 65],
        [17, 65],
      ]);
      ctx.fill();
      halftone(ctx, 0, 0, 100, 40, ink, 3.8, (_u, v) => 0.45 * (1 - v));
    },
  ],
  bloom: [
    ctx => {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        const at = (d: number, off: number): [number, number] => [
          50 + Math.cos(a + off) * d,
          44 + Math.sin(a + off) * d,
        ];
        polygon(ctx, [
          at(9, 0),
          at(30, -0.3),
          at(25, 0),
          at(36, 0.14),
          at(27, 0.34),
        ]);
        ctx.fill();
      }
    },
    (ctx, ink) => {
      disc(ctx, 50, 44, 12);
      ctx.fillRect(48, 56, 4, 44);
      polygon(ctx, [
        [50, 80],
        [30, 68],
        [36, 82],
      ]);
      ctx.fill();
      polygon(ctx, [
        [50, 72],
        [72, 62],
        [63, 76],
      ]);
      ctx.fill();
      const rng = createRng(5);
      for (let i = 0; i < 130; i++) {
        ctx.fillRect(rng() * 100, rng() * 100, 0.6 + rng() * 3.5, 0.7);
      }
      halftone(ctx, 0, 0, 100, 100, ink, 4.4, (u, v) =>
        v > 0.82 ? (v - 0.82) * 4 : u < 0.16 ? (0.16 - u) * 4 : 0
      );
    },
  ],
  courier: [
    ctx => {
      disc(ctx, 72, 24, 18);
      // The parcel, in a hurry.
      polygon(ctx, [
        [46, 46],
        [70, 41],
        [75, 62],
        [51, 67],
      ]);
      ctx.fill();
      for (const [y, x, len] of [
        [47, 12, 28],
        [54, 4, 38],
        [61, 18, 27],
        [68, 30, 18],
      ]) {
        ctx.fillRect(x, y, len, 2.6);
      }
    },
    (ctx, ink) => {
      const rng = createRng(12);
      for (let x = 0; x < 100; x += 11) {
        const top = 66 + rng() * 22;
        ctx.fillRect(x, top, 10, 100 - top);
        for (let y = top + 3; y < 97; y += 5) {
          ctx.clearRect(x + 2 + (rng() < 0.5 ? 0 : 4), y, 2, 2.2);
        }
      }
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(58, 44);
      ctx.lineTo(63, 65);
      ctx.moveTo(48.5, 55.5);
      ctx.lineTo(72.5, 50.5);
      ctx.stroke();
      halftone(ctx, 0, 0, 100, 62, ink, 4, (_u, v) => 0.55 * (1 - v));
    },
  ],
  harvest: [
    (ctx, ink) => {
      disc(ctx, 50, 42, 30);
      halftone(ctx, 0, 72, 100, 28, ink, 3.6, (_u, v) => 0.2 + v * 0.6);
    },
    ctx => {
      for (let i = 0; i < 9; i++) {
        const x = 6 + i * 11;
        const lean = (i - 4) * 1.4;
        const top = 46 + Math.abs(i - 4) * 3 + (i % 2) * 5;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x, 100);
        ctx.quadraticCurveTo(x, 75, x + lean, top);
        ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const y = top + k * 4.5;
          const sx = x + lean * (1 - k * 0.12);
          for (const side of [-1, 1]) {
            polygon(ctx, [
              [sx, y + 3],
              [sx + side * 4.6, y - 1.5],
              [sx + side * 1.4, y - 2.5],
            ]);
            ctx.fill();
          }
        }
      }
    },
  ],
  parade: [
    ctx => {
      const figure = (x: number, y: number, s: number) => {
        for (const [px, py, pw, ph] of [
          [1, 0, 3, 3],
          [0, 3, 5, 4],
          [0, 7, 2, 4],
          [3, 7, 2, 3],
        ]) {
          ctx.fillRect(x + px * s, y + py * s, pw * s, ph * s);
        }
      };
      figure(12, 46, 4);
      figure(62, 46, 4);
      // Flag.
      ctx.fillRect(48, 8, 2.6, 46);
      ctx.fillRect(51, 8, 24, 6);
      ctx.fillRect(51, 14, 18, 6);
      ctx.fillRect(51, 20, 24, 6);
    },
    (ctx, ink) => {
      for (const [px, py, pw, ph] of [
        [1, 0, 3, 3],
        [0, 3, 5, 4],
        [0, 7, 2, 3],
        [3, 7, 2, 4],
      ]) {
        ctx.fillRect(36 + px * 5, 42 + py * 5, pw * 5, ph * 5);
      }
      const rng = createRng(3);
      for (let i = 0; i < 34; i++) {
        const y = rng() * 40;
        const x = rng() * 96;
        if (x > 44 && x < 78 && y < 30) continue;
        ctx.fillRect(x, y, 3, 3);
      }
      for (let x = 0; x < 100; x += 8) ctx.fillRect(x, 92, 4, 4);
      halftone(ctx, 0, 96, 100, 4, ink, 3, () => 0.8);
    },
  ],
  stairs: [
    ctx => {
      for (let i = 0; i < 7; i++) {
        ctx.fillRect(8 + i * 12, 84 - i * 11, 12, 16 + i * 11);
      }
    },
    (ctx, ink) => {
      for (let i = 0; i < 7; i++) {
        polygon(ctx, [
          [8 + i * 12, 84 - i * 11],
          [20 + i * 12, 84 - i * 11],
          [26 + i * 12, 80 - i * 11],
          [14 + i * 12, 80 - i * 11],
        ]);
        ctx.fill();
      }
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(30, 30, 9 + i * 7, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      halftone(ctx, 0, 0, 100, 100, ink, 4.2, (u, v) =>
        v < 1 - u * 0.9 - 0.2 ? 0 : (u + v - 0.9) * 0.55
      );
    },
  ],
};

function wave(ctx: Ctx, y: number, row: number): void {
  const shift = row * 7;
  ctx.beginPath();
  ctx.moveTo(0, 100);
  ctx.lineTo(0, y);
  for (let x = 0; x < 120; x += 20) {
    ctx.quadraticCurveTo(x - shift + 10, y - 8, x - shift + 20, y);
  }
  ctx.lineTo(100, 100);
  ctx.closePath();
  ctx.fill();
  // A gap of bare paper keeps the next wave of the same ink apart.
  ctx.clearRect(0, y + 8, 100, 4);
}

/**
 * Print one plate of a song's art onto a transparent layer of `size`. Keeping
 * the plates apart lets the caller nudge them out of register on the beat.
 */
export function paintPlate(
  ctx: Ctx,
  motif: PosterMotif,
  palette: Palette,
  plate: 0 | 1,
  size: number
): void {
  const ink = plate === 0 ? palette.inkA : palette.inkB;
  ctx.save();
  ctx.scale(size / 100, size / 100);
  ctx.beginPath();
  ctx.rect(0, 0, 100, 100);
  ctx.clip();
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  MOTIFS[motif][plate](ctx, ink);
  ctx.restore();
}
