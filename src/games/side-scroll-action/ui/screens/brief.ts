// Last stop before a run: who goes, how hard, and which assists.

import { VIEW_H, VIEW_W } from '../../core/constants';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { STAGES } from '../../content';
import { DIFFICULTIES, RUNNERS } from '../../meta/runners';
import { ALLY, BONE, INK, SODIUM } from '../../render/palette';
import type { DifficultyId, RunnerId } from '../../sim/types';
import { WEAPONS } from '../../sim/weapons';
import type { Item, Screen } from '../menu';
import type { UiModel } from '../model';
import { portrait, stageView } from '../portraits';
import { button, footer, frame, heading, MUTED, panel, wrap } from '../widgets';

function runnerCard(m: UiModel, id: RunnerId, x: number): Item {
  const def = RUNNERS[id];
  const chosen = m.save.runner === id;
  const item: Item = {
    id: `runner:${id}`,
    x,
    y: 92,
    w: 240,
    h: 316,
    draw(ctx, focused) {
      frame(ctx, item, focused);
      const { y, w, h } = item;
      // Lamp pool behind the runner.
      ctx.fillStyle = chosen ? '#5a2a18' : '#2b1614';
      ctx.fillRect(x + 8, y + 8, w - 16, 156);
      ctx.fillStyle = SODIUM;
      ctx.fillRect(x + 8, y + 160, w - 16, 2);
      portrait(ctx, id, x + w / 2 - 8, y + 160, 2.5, chosen ? m.time : 0, {
        weapon: m.save.secondary ?? 'rivet',
        running: chosen,
      });
      ctx.textAlign = 'left';
      ctx.font = displayFont(16);
      ctx.fillStyle = BONE;
      ctx.fillText(def.name.toUpperCase(), x + 14, y + 188);
      ctx.font = sansFont(13, 600);
      ctx.fillStyle = MUTED;
      let at = wrap(ctx, def.pitch, x + 14, y + 208, w - 24);
      ctx.fillStyle = BONE;
      for (const perk of def.perks) {
        ctx.fillRect(x + 16, at - 1, 5, 5);
        ctx.fillText(perk, x + 28, at + 6);
        at += 18;
      }
      if (chosen) {
        ctx.fillStyle = ALLY;
        ctx.fillRect(x + 8, y + h - 30, w - 16, 22);
        ctx.textAlign = 'center';
        ctx.font = monoFont(13, 800);
        ctx.fillStyle = INK;
        ctx.fillText('RIDING', x + w / 2, y + h - 14);
      }
    },
  };
  return item;
}

export function briefScreen(m: UiModel): Screen {
  const rush = m.mode === 'rush';
  const stage = STAGES[m.stage];
  const items: Item[] = [runnerCard(m, 'juno', 30), runnerCard(m, 'holt', 284)];
  (Object.keys(DIFFICULTIES) as DifficultyId[]).forEach((id, i) => {
    const chosen = m.save.difficulty === id;
    items.push(
      button(`diff:${id}`, 548, 92 + i * 52, 222, 44, DIFFICULTIES[id].name.toUpperCase(), {
        checked: chosen,
        size: 14,
      })
    );
  });
  items.push(
    button('assist:auto', 548, 312, 222, 44, 'Auto-fire', { checked: m.autoFire, size: 14 }),
    button('assist:plates', 548, 364, 222, 44, 'Extra plates', { checked: m.save.extraHealth, size: 14 }),
    button('go', 284, 476, 240, 64, rush ? 'START THE RUSH' : 'ROLL OUT', { center: true, size: 20 }),
    button('workshop', 548, 486, 222, 46, 'WORKSHOP', { center: true, size: 14 }),
    button('back', 30, 486, 150, 46, 'BACK', { center: true, size: 14 })
  );
  return {
    items,
    first: 'go',
    back: 'back',
    paint(ctx) {
      stageView(ctx, m.stage, 0, 0, VIEW_W, VIEW_H, 0);
      ctx.fillStyle = 'rgba(10,5,6,0.62)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      heading(ctx, rush ? 'BOSS RUSH' : stage.name.toUpperCase(), 48);
      panel(ctx, 30, 422, 740, 40);
      ctx.textAlign = 'left';
      ctx.font = sansFont(13, 700);
      ctx.fillStyle = BONE;
      const carry = m.save.secondary ? ` + ${WEAPONS[m.save.secondary].name}` : '';
      ctx.fillText(`Carrying: Rivet Rifle${carry}`, 44, 447);
      ctx.textAlign = 'right';
      ctx.fillStyle = MUTED;
      ctx.fillText(DIFFICULTIES[m.save.difficulty].blurb, 756, 447);
      footer(
        ctx,
        m.touch
          ? 'Stick moves and aims. Buttons: jump, fire, dash, hit, swap'
          : 'Move A D   Aim W S   Jump SPACE   Fire J   Dash L   Hit K   Swap Q   Lock aim F'
      );
    },
  };
}
