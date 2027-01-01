// The twelve drills, two to a row, a row to each fighter.

import { KIND_IDS, KITS } from '../content/fighters';
import { TRIALS } from '../content/trials';
import { playerPalette } from '../render/palettes';
import { headline, MUTED, slab, TEAL, text } from '../render/ui';
import { CREAM, INK, upright } from '../render/view';
import type { Progress } from '../save/progress';
import type { Hot } from './menu';
import { portrait } from './portrait';
import { drawTrialsTall, trialHotsTall } from './tall';

const box = (i: number) => ({
  x: 104 + (i % 2) * 342,
  y: 82 + Math.floor(i / 2) * 72,
  w: 330,
  h: 60,
});

export const trialHots = (): Hot[] =>
  upright() ? trialHotsTall() : wideHots();

const wideHots = (): Hot[] => [
  ...TRIALS.map((t, i) => ({ id: t.id, ...box(i) })),
  { id: 'back', x: 300, y: 530, w: 200, h: 52 },
];

export function drawTrials(
  ctx: CanvasRenderingContext2D,
  p: Progress,
  focus: string,
  time: number
): void {
  if (upright()) return drawTrialsTall(ctx, p, focus, time);
  ctx.fillStyle = 'rgba(42, 18, 48, 0.84)';
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, `TRIALS ${p.trials.length}/${TRIALS.length}`, 400, 52, 38);

  KIND_IDS.forEach((id, row) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(22, 82 + row * 72, 70, 60);
    ctx.clip();
    portrait(
      ctx,
      id,
      playerPalette(id, p.colours[id] ?? 0),
      57,
      82 + row * 72 + 80,
      0.95,
      Math.PI * 0.35,
      time,
      false
    );
    ctx.restore();
  });

  TRIALS.forEach((trial, i) => {
    const b = box(i);
    const on = focus === trial.id;
    const done = p.trials.includes(trial.id);
    slab(ctx, b.x, b.y, b.w, b.h, on ? '#7a2f5c' : INK, on);
    text(ctx, trial.name, b.x + 14, b.y + 27, 22, CREAM, 'left', 900);
    text(
      ctx,
      KITS[trial.fighter].name.split(' ')[0],
      b.x + 14,
      b.y + 51,
      20,
      MUTED,
      'left',
      600
    );
    // A drawn tick, plus the word, so it never rests on colour.
    if (done) {
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x + b.w - 40, b.y + 30);
      ctx.lineTo(b.x + b.w - 30, b.y + 42);
      ctx.lineTo(b.x + b.w - 14, b.y + 18);
      ctx.stroke();
      text(
        ctx,
        'PASSED',
        b.x + b.w - 50,
        b.y + 51,
        20,
        '#8fe3d8',
        'right',
        800
      );
    }
  });

  const on = focus === 'back';
  slab(ctx, 300, 530, 200, 52, on ? TEAL : INK, on);
  text(ctx, 'BACK', 400, 565, 24, on ? INK : CREAM, 'center', 900);
}
