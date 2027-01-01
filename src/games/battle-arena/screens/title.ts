// The front poster: four ways in, over a brawl already under way. Lettered
// large enough to read on an upright phone.

import { idleTime } from '@/games/shared/fx/comfort';
import { KITS } from '../content/fighters';
import { TRIALS } from '../content/trials';
import { headline, MUTED, slab, TEAL, text } from '../render/ui';
import { CREAM, INK, upright } from '../render/view';
import type { Progress } from '../save/progress';
import { GAUNTLET_LENGTH, type ModeId } from '../sim/run';
import type { Hot } from './menu';
import { drawTitleTall, titleHotsTall } from './tall';

const CARDS: Array<{ id: ModeId; name: string; line: string }> = [
  { id: 'gauntlet', name: 'GAUNTLET', line: 'Your own road' },
  { id: 'tournament', name: 'TOURNAMENT', line: 'Single combat' },
  { id: 'survival', name: 'SURVIVAL', line: 'Waves without end' },
  { id: 'trials', name: 'TRIALS', line: 'Learn the craft' },
];

const cardBox = (i: number) => ({
  x: 24 + (i % 2) * 384,
  y: 286 + Math.floor(i / 2) * 104,
  w: 368,
  h: 92,
});

const RESUME = { x: 144, y: 190, w: 512, h: 66 };

export const titleHots = (p: Progress): Hot[] =>
  upright()
    ? titleHotsTall(
        p,
        CARDS.map(c => c.id)
      )
    : wideHots(p);

const wideHots = (p: Progress): Hot[] => [
  ...(p.checkpoint ? [{ id: 'continue', ...RESUME }] : []),
  ...CARDS.map((c, i) => ({ id: c.id, ...cardBox(i) })),
  { id: 'difficulty', x: 24, y: 508, w: 240, h: 48 },
  { id: 'lockOn', x: 280, y: 508, w: 240, h: 48 },
  { id: 'damageAssist', x: 536, y: 508, w: 240, h: 48 },
];

const DIFFICULTY_NAMES = {
  squire: 'Squire',
  gladiator: 'Gladiator',
  champion: 'Champion',
};
const DIFFICULTY_LINES = {
  squire: 'Gentle rivals, one at a time',
  gladiator: 'Rivals guard, punish and pair up',
  champion: 'Fast, three at once, no mercy',
};

function best(p: Progress, mode: ModeId): string {
  if (mode === 'gauntlet') {
    if (p.best.gauntletClears) return `Cleared x${p.best.gauntletClears}`;
    return p.best.gauntletRound
      ? `Best ${p.best.gauntletRound}/${GAUNTLET_LENGTH}`
      : 'Start here';
  }
  if (mode === 'tournament') {
    return p.best.tournamentWins ? `Crowns ${p.best.tournamentWins}` : '';
  }
  if (mode === 'survival') {
    return p.best.survivalKos ? `Best ${p.best.survivalKos}` : '';
  }
  return `${p.trials.length}/${TRIALS.length}`;
}

/** Where a saved run would pick up. */
const resumeWords = (p: Progress): string => {
  const cp = p.checkpoint;
  if (!cp) return '';
  const where =
    cp.mode === 'gauntlet'
      ? `Bout ${cp.round + 1} of ${GAUNTLET_LENGTH}`
      : `Wave ${cp.round + 1}`;
  return `CONTINUE: ${where}`;
};

const chipWords = (p: Progress): string[] => [
  DIFFICULTY_NAMES[p.difficulty],
  p.lockOn ? 'Lock-on: on' : 'Lock-on: off',
  p.damageAssist ? 'Harm: half' : 'Harm: full',
];

export function drawTitle(
  ctx: CanvasRenderingContext2D,
  p: Progress,
  focus: string,
  time: number
): void {
  if (upright()) {
    return drawTitleTall(ctx, p, focus, time, {
      cards: CARDS.map(c => ({ ...c, best: best(p, c.id) })),
      resume: resumeWords(p),
      chips: chipWords(p),
      difficulty: DIFFICULTY_LINES[p.difficulty],
    });
  }
  ctx.fillStyle = 'rgba(42, 18, 48, 0.3)';
  ctx.fillRect(0, 0, 800, 600);
  ctx.fillStyle = 'rgba(42, 18, 48, 0.55)';
  ctx.fillRect(0, 270, 800, 330);

  headline(ctx, 'BATTLE ARENA', 400, 104, 74);
  slab(ctx, 228, 126, 344, 38);
  text(ctx, 'LAST FIGHTER STANDING', 400, 153, 21, CREAM, 'center', 800);

  if (p.checkpoint) {
    const cp = p.checkpoint;
    const on = focus === 'continue';
    const { x, y, w, h } = RESUME;
    slab(ctx, x, y, w, h, on ? TEAL : '#7a2f5c', on);
    text(ctx, resumeWords(p), 400, y + 32, 28, on ? INK : CREAM, 'center', 900);
    text(
      ctx,
      KITS[cp.kind].name,
      400,
      y + 56,
      20,
      on ? INK : MUTED,
      'center',
      700
    );
  }

  CARDS.forEach((c, i) => {
    const box = cardBox(i);
    const on = focus === c.id;
    const y = box.y + (on ? Math.sin(idleTime(time) * 4) * 1.5 - 2 : 0);
    slab(ctx, box.x, y, box.w, box.h, on ? '#7a2f5c' : INK, on);
    text(ctx, c.name, box.x + 20, y + 40, 32, CREAM, 'left', 900);
    text(ctx, c.line, box.x + 20, y + 72, 22, MUTED, 'left', 600);
    text(
      ctx,
      best(p, c.id),
      box.x + box.w - 18,
      y + 72,
      20,
      '#8fe3d8',
      'right',
      800
    );
  });

  const chip = (id: string, x: number, label: string) => {
    const on = focus === id;
    slab(ctx, x, 508, 240, 48, on ? '#7a2f5c' : INK, on);
    text(ctx, label, x + 120, 540, 21, CREAM, 'center', 800);
  };
  const [level, lock, harm] = chipWords(p);
  chip('difficulty', 24, level);
  chip('lockOn', 280, lock);
  chip('damageAssist', 536, harm);
  text(ctx, DIFFICULTY_LINES[p.difficulty], 400, 586, 20, MUTED, 'center', 600);
}
