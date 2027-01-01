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

export const MEDALS: Array<[number, string]> = [
  [MEDAL.swift, 'T'],
  [MEDAL.unbroken, 'U'],
  [MEDAL.hoard, 'B'],
];

export function medal(ctx: Ctx, x: number, y: number, letter: string, won: boolean): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18);
  }
  ctx.closePath();
  ctx.fillStyle = won ? ALLY : INK;
  ctx.fill();
  ctx.strokeStyle = won ? BONE : '#8a5a4c';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = monoFont(20, 800);
  ctx.fillStyle = won ? INK : '#a98f84';
  ctx.fillText(letter, x, y + 7);
}

export function stagesScreen(m: UiModel): Screen {
  const score = m.mode === 'score';
  const items: Item[] = STAGE_ORDER.map((id, i) => {
    const stage = STAGES[id];
    const open = stageOpen(m.save, m.mode, id);
    const item: Item = {
      id: `stage:${id}`,
      x: 22 + (i % 2) * 382,
      y: 82 + Math.floor(i / 2) * 206,
      w: 374,
      h: 196,
      disabled: !open,
      draw(ctx, focused) {
        frame(ctx, item, focused);
        const { x, y } = item;
        stageView(ctx, id, x + 8, y + 8, 132, 180, focused ? m.time : 0);
        const tx = x + 152;
        ctx.textAlign = 'left';
        ctx.font = monoFont(20, 800);
        ctx.fillStyle = MUTED;
        ctx.fillText(`STAGE ${i + 1}`, tx, y + 32);
        ctx.font = displayFont(21);
        ctx.fillStyle = BONE;
        wrap(ctx, stage.name.toUpperCase(), tx, y + 62, 212, 26);
        if (!open) {
          ctx.fillStyle = 'rgba(12,7,8,0.66)';
          ctx.fillRect(x + 8, y + 8, 132, 180);
          lock(ctx, x + 74, y + 98, BONE);
          ctx.font = sansFont(20, 700);
          ctx.fillStyle = BONE;
          wrap(ctx, score ? 'Clear it in the campaign' : `Clear stage ${i} first`, tx, y + 140, 212);
          return;
        }
        ctx.fillStyle = MUTED;
        ctx.font = sansFont(20, 700);
        ctx.fillText(BOSSES[stage.arenas[stage.arenas.length - 1].boss].name, tx, y + 118);
        const bits = m.save.medals[id] ?? 0;
        MEDALS.forEach(([bit, letter], n) => medal(ctx, tx + 18 + n * 44, y + 146, letter, (bits & bit) !== 0));
        ctx.textAlign = 'left';
        ctx.font = monoFont(20, 700);
        ctx.fillStyle = MUTED;
        const best = m.save.bestScore[id];
        ctx.fillText(score && best ? `BEST ${best}` : `PAR ${clock(PAR[id])}`, tx, y + 186);
      },
    };
    return item;
  });
  items.push(button('back', 22, 502, 150, 52, 'BACK', { center: true }));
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
      heading(ctx, score ? 'SCORE ATTACK' : 'CHOOSE A STAGE', 48);
      ctx.textAlign = 'right';
      ctx.font = sansFont(20, 600);
      ctx.fillStyle = BONE;
      ctx.fillText('T fast   U no deaths   B all tags', VIEW_W - 24, 536);
      footer(ctx, m.touch ? 'Tap a stage' : 'Arrows choose, SPACE confirms, C goes back');
    },
  };
}
