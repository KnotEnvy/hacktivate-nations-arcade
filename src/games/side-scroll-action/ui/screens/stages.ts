import { VIEW_H, VIEW_W } from '../../core/constants';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { STAGE_ORDER, STAGES } from '../../content';
import { clock, PAR, stageOpen } from '../../meta/run';
import { MEDAL } from '../../meta/save';
import { BOSSES } from '../../sim/bosses';
import { ALLY, BONE, INK } from '../../render/palette';
import type { Item, Screen } from '../menu';
import type { UiModel } from '../model';
import { stageView } from '../portraits';
import { button, footer, frame, heading, lock, MUTED, wrap } from '../widgets';

type Ctx = CanvasRenderingContext2D;

const MEDALS: Array<[number, string]> = [
  [MEDAL.swift, 'T'],
  [MEDAL.unbroken, 'U'],
  [MEDAL.hoard, 'B'],
];

export function medal(ctx: Ctx, x: number, y: number, letter: string, won: boolean): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14);
  }
  ctx.closePath();
  ctx.fillStyle = won ? ALLY : INK;
  ctx.fill();
  ctx.strokeStyle = won ? BONE : '#8a5a4c';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = monoFont(13, 800);
  ctx.fillStyle = won ? INK : '#a98f84';
  ctx.fillText(letter, x, y + 4.5);
}

export function stagesScreen(m: UiModel): Screen {
  const score = m.mode === 'score';
  const items: Item[] = STAGE_ORDER.map((id, i) => {
    const stage = STAGES[id];
    const open = stageOpen(m.save, m.mode, id);
    const item: Item = {
      id: `stage:${id}`,
      x: 28 + i * 190,
      y: 100,
      w: 174,
      h: 384,
      disabled: !open,
      draw(ctx, focused) {
        frame(ctx, item, focused);
        const { x, y, w } = item;
        stageView(ctx, id, x + 8, y + 8, w - 16, 132, focused ? m.time : 0);
        ctx.textAlign = 'left';
        ctx.font = monoFont(13, 800);
        ctx.fillStyle = MUTED;
        ctx.fillText(`STAGE ${i + 1}`, x + 14, y + 164);
        ctx.font = displayFont(14);
        ctx.fillStyle = BONE;
        const at = wrap(ctx, stage.name.toUpperCase(), x + 14, y + 186, w - 26, 18);
        ctx.font = sansFont(13, 600);
        ctx.fillStyle = MUTED;
        wrap(ctx, stage.tagline, x + 14, at + 4, w - 26);
        if (!open) {
          ctx.fillStyle = 'rgba(12,7,8,0.66)';
          ctx.fillRect(x + 8, y + 8, w - 16, 132);
          lock(ctx, x + w / 2, y + 74, BONE);
          ctx.font = sansFont(13, 700);
          ctx.fillStyle = BONE;
          wrap(
            ctx,
            score ? 'Clear it in the campaign first' : `Clear stage ${i} to open`,
            x + 14,
            y + 300,
            w - 26
          );
          return;
        }
        ctx.fillStyle = MUTED;
        ctx.font = monoFont(13, 700);
        ctx.fillText('BOSS', x + 14, y + 288);
        ctx.fillStyle = BONE;
        ctx.font = sansFont(13, 700);
        ctx.fillText(BOSSES[stage.arenas[stage.arenas.length - 1].boss].name, x + 14, y + 306);
        const bits = m.save.medals[id] ?? 0;
        MEDALS.forEach(([bit, letter], n) => medal(ctx, x + 30 + n * 38, y + 338, letter, (bits & bit) !== 0));
        ctx.textAlign = 'left';
        ctx.font = monoFont(13, 700);
        ctx.fillStyle = MUTED;
        const best = m.save.bestScore[id];
        ctx.fillText(score && best ? `BEST ${best}` : `PAR ${clock(PAR[id])}`, x + 14, y + 372);
      },
    };
    return item;
  });
  items.push(button('back', 28, 512, 150, 46, 'BACK', { center: true }));
  const open = STAGE_ORDER.filter(id => stageOpen(m.save, m.mode, id));
  const fresh = open.find(id => !m.save.cleared.includes(id));
  return {
    items,
    first: `stage:${score ? (open[0] ?? 'yard') : (fresh ?? 'yard')}`,
    back: 'back',
    paint(ctx) {
      stageView(ctx, 'yard', 0, 0, VIEW_W, VIEW_H, 0);
      ctx.fillStyle = 'rgba(10,5,6,0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      heading(ctx, score ? 'SCORE ATTACK' : 'CHOOSE A STAGE', 52);
      ctx.textAlign = 'right';
      ctx.font = sansFont(13, 600);
      ctx.fillStyle = BONE;
      ctx.fillText('Medals:  T under par   U no lives lost   B every brass tag', VIEW_W - 28, 540);
      footer(ctx, m.touch ? 'Tap a stage' : 'Left and right to choose, SPACE to confirm, C to go back');
    },
  };
}
