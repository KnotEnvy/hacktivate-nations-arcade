// After a stage: the tally, what it banked, and where to go next.

import { VIEW_H, VIEW_W } from '../../core/constants';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { STAGE_ORDER, STAGES } from '../../content';
import { RUSH } from '../../meta/run';
import { MEDAL } from '../../meta/save';
import { BOSSES } from '../../sim/bosses';
import { ALLY, AMBER, BONE, FOE, SODIUM } from '../../render/palette';
import type { Item, Screen } from '../menu';
import type { UiModel } from '../model';
import { stageView } from '../portraits';
import { button, footer, heading, MUTED, panel, scrapCount, wrap } from '../widgets';
import { medal } from './stages';

/** The line after the title that says what comes next. */
export function whatNext(m: UiModel): string {
  const run = m.run!;
  const tally = m.tally!;
  if (run.mode === 'rush') {
    if (!tally.cleared) return tally.advice;
    const next = RUSH[run.rushIndex + 1];
    if (!next) return 'Every boss on the line, beaten in one ride.';
    return `Next: ${BOSSES[STAGES[next.stage].arenas[next.arena].boss].name}. +2 plates.`;
  }
  if (!tally.cleared) return `${tally.advice} Scrap is banked.`;
  if (run.mode === 'score') return 'Go faster. Keep the chain alive.';
  const next = STAGE_ORDER[STAGE_ORDER.indexOf(run.stage) + 1];
  if (!next) return 'The line is clear. Boss Rush and Score Attack are waiting.';
  return `Next: ${STAGES[next].name}.`;
}

export function hasNext(m: UiModel): boolean {
  const run = m.run;
  if (!run || !m.tally?.cleared) return false;
  if (run.mode === 'rush') return run.rushIndex < RUSH.length - 1;
  return run.mode === 'campaign' && STAGE_ORDER.indexOf(run.stage) < STAGE_ORDER.length - 1;
}

export function resultsScreen(m: UiModel): Screen {
  const run = m.run!;
  const tally = m.tally!;
  const next = hasNext(m);
  const retry = !tally.cleared && run.mode === 'campaign';
  const row: Array<{ id: string; label: string; w: number; size?: number }> = [];
  if (next) row.push({ id: 'next', label: run.mode === 'rush' ? 'NEXT BOSS' : 'NEXT STAGE', w: 230 });
  if (retry) row.push({ id: 'retry', label: 'RETRY STAGE', w: 230 });
  const primary = row.length > 0;
  if (run.mode !== 'rush') row.push({ id: 'shop', label: 'WORKSHOP', w: 190, size: 19 });
  row.push({ id: 'end', label: primary ? 'END RUN' : 'FINISH', w: 190, size: 19 });
  let left = (VIEW_W - row.reduce((sum, b) => sum + b.w, 0) - (row.length - 1) * 22) / 2;
  const items: Item[] = row.map(b => {
    const item = button(b.id, left, 494, b.w, 58, b.label, { center: true, size: b.size });
    left += b.w + 22;
    return item;
  });

  return {
    items,
    first: primary ? items[0].id : 'end',
    paint(ctx) {
      stageView(ctx, run.stage, 0, 0, VIEW_W, VIEW_H, 0);
      ctx.fillStyle = 'rgba(10,5,6,0.66)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const calm = getPlayerSettings().reducedMotion;
      const swell = calm ? 1 : 1 + Math.max(0, 1 - m.age / 0.22) * 0.5;
      ctx.save();
      ctx.translate(VIEW_W / 2, 54);
      ctx.scale(swell, swell);
      ctx.translate(-VIEW_W / 2, -54);
      heading(ctx, tally.title, 54);
      ctx.restore();
      panel(ctx, 110, 88, 580, 388);

      let y = 124;
      tally.lines.forEach((line, i) => {
        if (m.age < 0.15 + i * 0.12) return;
        ctx.textAlign = 'left';
        ctx.font = sansFont(21, 700);
        ctx.fillStyle = MUTED;
        ctx.fillText(line.label, 138, y);
        ctx.textAlign = 'right';
        ctx.font = monoFont(22, 800);
        ctx.fillStyle = BONE;
        ctx.fillText(line.value, 500, y);
        if (line.points) {
          ctx.fillStyle = ALLY;
          ctx.fillText(`+${line.points}`, 662, y);
        }
        y += 31;
      });

      ctx.fillStyle = SODIUM;
      ctx.fillRect(138, y - 16, 524, 1.5);
      y += 18;
      ctx.textAlign = 'left';
      ctx.font = displayFont(21);
      ctx.fillStyle = tally.cleared ? BONE : FOE;
      ctx.fillText('RUN SCORE', 138, y);
      ctx.textAlign = 'right';
      ctx.font = displayFont(28);
      ctx.fillStyle = BONE;
      ctx.fillText(String(Math.round(run.score * Math.min(1, m.age / 0.9))), 662, y + 3);
      y += 36;
      ctx.textAlign = 'left';
      ctx.font = sansFont(21, 700);
      ctx.fillStyle = AMBER;
      ctx.fillText('Scrap', 138, y);
      scrapCount(ctx, 662, y, tally.scrap);

      if (run.mode !== 'rush' && tally.cleared) {
        y += 40;
        const medals: Array<[number, string, string]> = [
          [MEDAL.swift, 'T', 'Under par'],
          [MEDAL.unbroken, 'U', 'Unbroken'],
          [MEDAL.hoard, 'B', 'All tags'],
        ];
        medals.forEach(([bit, letter, label], i) => {
          const at = 156 + i * 178;
          const won = (tally.medals & bit) !== 0;
          // Each medal lands in its turn.
          const landed = m.age - 0.9 - i * 0.18;
          if (landed < 0) return;
          const drop = calm ? 1 : 1 + Math.max(0, 0.2 - landed) * 3;
          ctx.save();
          ctx.translate(at, y);
          ctx.scale(drop, drop);
          medal(ctx, 0, 0, letter, won);
          ctx.restore();
          ctx.textAlign = 'left';
          ctx.font = sansFont(20, 700);
          ctx.fillStyle = won ? BONE : '#a98f84';
          ctx.fillText(label, at + 24, y + 7);
        });
      }

      ctx.textAlign = 'left';
      ctx.font = sansFont(20, 600);
      ctx.fillStyle = MUTED;
      wrap(ctx, whatNext(m), 138, 438, 530, 26);
      footer(ctx, m.touch ? 'Tap to carry on' : 'Arrows choose, SPACE confirms');
    },
  };
}
