// The front poster: three ways in, over a brawl already under way.

import type { Progress } from '../save/progress';
import { headline, MUTED, paragraph, slab, text } from '../render/ui';
import { CREAM, INK } from '../render/view';
import { DIFFICULTY } from '../sim/tuning';
import type { ModeId } from '../sim/run';
import type { Hot } from './menu';

const CARDS: Array<{ id: ModeId; name: string; line: string }> = [
  {
    id: 'gauntlet',
    name: 'GAUNTLET',
    line: 'Eight bouts, three champions, one build.',
  },
  {
    id: 'tournament',
    name: 'TOURNAMENT',
    line: 'Eight fighters, one bracket, single combat.',
  },
  {
    id: 'survival',
    name: 'SURVIVAL',
    line: 'Waves without end. How long can you stand?',
  },
];

export const titleHots = (): Hot[] => [
  ...CARDS.map((c, i) => ({
    id: c.id,
    x: 34 + i * 249,
    y: 382,
    w: 234,
    h: 132,
  })),
  { id: 'difficulty', x: 34, y: 528, w: 234, h: 34 },
  { id: 'lockOn', x: 283, y: 528, w: 234, h: 34 },
  { id: 'damageAssist', x: 532, y: 528, w: 234, h: 34 },
];

function emblem(
  ctx: CanvasRenderingContext2D,
  mode: ModeId,
  x: number,
  y: number
): void {
  ctx.strokeStyle = CREAM;
  ctx.fillStyle = CREAM;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (mode === 'gauntlet') {
    for (let i = 0; i < 4; i++) {
      ctx.rect(x - 22 + i * 12, y + 8 - i * 6, 8, 8 + i * 6);
    }
    ctx.fill();
  } else if (mode === 'tournament') {
    for (const s of [-1, 1]) {
      ctx.moveTo(x + s * 24, y - 10);
      ctx.lineTo(x + s * 12, y - 10);
      ctx.lineTo(x + s * 12, y + 10);
      ctx.lineTo(x + s * 24, y + 10);
      ctx.moveTo(x + s * 12, y);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.arc(x - 10, y, 9, 0.7, Math.PI * 2 - 0.7);
    ctx.arc(x + 10, y, 9, Math.PI + 0.7, Math.PI + Math.PI * 2 - 0.7);
    ctx.stroke();
  }
}

export function drawTitle(
  ctx: CanvasRenderingContext2D,
  p: Progress,
  focus: string,
  time: number
): void {
  ctx.fillStyle = 'rgba(42, 18, 48, 0.28)';
  ctx.fillRect(0, 0, 800, 600);
  ctx.fillStyle = 'rgba(42, 18, 48, 0.72)';
  ctx.fillRect(0, 362, 800, 238);

  headline(ctx, 'BATTLE ARENA', 400, 92, 70);
  slab(ctx, 262, 108, 276, 28);
  text(ctx, 'LAST FIGHTER STANDING', 400, 127, 15, CREAM, 'center', 800);

  const best: Record<ModeId, string> = {
    gauntlet: p.best.gauntletClears
      ? `Cleared ${p.best.gauntletClears} times`
      : p.best.gauntletRound
        ? `Best: bout ${p.best.gauntletRound} of 8`
        : 'Start here',
    tournament: p.best.tournamentWins
      ? `Crowns won: ${p.best.tournamentWins}`
      : 'No crown yet',
    survival: p.best.survivalKos
      ? `Best: ${p.best.survivalKos} felled`
      : 'Untested',
  };
  CARDS.forEach((c, i) => {
    const x = 34 + i * 249;
    const on = focus === c.id;
    const y = on ? 379 + Math.sin(time * 4) * 1.5 : 382;
    slab(ctx, x, y, 234, 132, on ? '#7a2f5c' : INK, on);
    emblem(ctx, c.id, x + 117, y + 24);
    text(ctx, c.name, x + 117, y + 60, 21, CREAM, 'center', 900);
    paragraph(ctx, c.line, x + 117, y + 79, 212, 13, MUTED);
    text(ctx, best[c.id], x + 117, y + 123, 13, '#8fe3d8', 'center', 800);
  });

  const chip = (id: string, x: number, label: string, value: string) => {
    const on = focus === id;
    slab(ctx, x, 528, 234, 34, on ? '#7a2f5c' : INK, on);
    text(ctx, label, x + 14, 550, 14, MUTED, 'left', 700);
    text(ctx, value, x + 220, 550, 14, CREAM, 'right', 900);
  };
  chip(
    'difficulty',
    34,
    'Difficulty',
    { squire: 'Squire', gladiator: 'Gladiator', champion: 'Champion' }[
      p.difficulty
    ]
  );
  chip('lockOn', 283, 'Lock-on assist', p.lockOn ? 'On' : 'Off');
  chip(
    'damageAssist',
    532,
    'Damage assist',
    p.damageAssist ? 'Half harm' : 'Off'
  );
  const tokens = DIFFICULTY[p.difficulty].tokens;
  text(
    ctx,
    `${tokens} rival${tokens > 1 ? 's' : ''} may press you at once${
      p.damageAssist ? ', and you take half damage' : ''
    }`,
    400,
    586,
    13,
    p.damageAssist ? '#ffd0d4' : MUTED
  );
}
