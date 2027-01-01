// Last stop before a run: who goes, how hard, and which assists.

import { VIEW_H, VIEW_W } from '../../core/constants';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { STAGES } from '../../content';
import { DIFFICULTIES, RUNNERS } from '../../meta/runners';
import { ALLY, AMBER, BONE, INK, SODIUM } from '../../render/palette';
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
    y: 84,
    w: 240,
    h: 324,
    draw(ctx, focused) {
      frame(ctx, item, focused);
      const { y, w, h } = item;
      // Lamp pool behind the runner.
      ctx.fillStyle = chosen ? '#5a2a18' : '#2b1614';
      ctx.fillRect(x + 8, y + 8, w - 16, 154);
      ctx.fillStyle = SODIUM;
      ctx.fillRect(x + 8, y + 158, w - 16, 2);
      // Holt and the pack on Holt's back stand taller than Juno.
      portrait(ctx, id, x + w / 2 - 8, y + 158, id === 'holt' ? 2.15 : 2.35, chosen ? m.time : 0, {
        weapon: m.save.secondary ?? 'rivet',
        running: chosen,
      });
      ctx.textAlign = 'left';
      ctx.font = displayFont(19);
      ctx.fillStyle = BONE;
      ctx.fillText(def.name.toUpperCase(), x + 14, y + 184);
      ctx.font = sansFont(20, 600);
      ctx.fillStyle = BONE;
      def.perks.forEach((perk, n) => {
        const at = y + 214 + n * 26;
        ctx.fillRect(x + 16, at - 10, 6, 6);
        ctx.fillText(perk, x + 30, at);
      });
      if (chosen) {
        ctx.fillStyle = ALLY;
        ctx.fillRect(x + 8, y + h - 36, w - 16, 28);
        ctx.textAlign = 'center';
        ctx.font = monoFont(20, 800);
        ctx.fillStyle = INK;
        ctx.fillText('RIDING', x + w / 2, y + h - 15);
      }
    },
  };
  return item;
}

export function briefScreen(m: UiModel): Screen {
  const rush = m.mode === 'rush';
  const stage = STAGES[m.stage];
  const items: Item[] = [runnerCard(m, 'juno', 22), runnerCard(m, 'holt', 272)];
  (Object.keys(DIFFICULTIES) as DifficultyId[]).forEach((id, i) => {
    const chosen = m.save.difficulty === id;
    items.push(
      button(`diff:${id}`, 522, 84 + i * 52, 256, 46, DIFFICULTIES[id].name.toUpperCase(), {
        checked: chosen,
        size: 20,
      })
    );
  });
  items.push(
    button('assist:auto', 522, 306, 256, 46, 'Auto-fire', { checked: m.autoFire, size: 20 }),
    button('assist:plates', 522, 360, 256, 46, 'Extra plates', { checked: m.save.extraHealth, size: 20 }),
    button('go', 272, 476, 240, 66, rush ? 'START' : 'ROLL OUT', { center: true, size: 24 }),
    button('workshop', 522, 484, 256, 52, 'WORKSHOP', { center: true, size: 20 }),
    button('back', 22, 484, 150, 52, 'BACK', { center: true, size: 20 })
  );
  return {
    items,
    first: 'go',
    back: 'back',
    paint(ctx) {
      stageView(ctx, m.stage, 0, 0, VIEW_W, VIEW_H, 0);
      ctx.fillStyle = 'rgba(10,5,6,0.62)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      heading(ctx, rush ? 'BOSS RUSH' : stage.name.toUpperCase(), 46);
      ctx.textAlign = 'left';
      ctx.font = sansFont(20, 700);
      ctx.fillStyle = MUTED;
      wrap(ctx, DIFFICULTIES[m.save.difficulty].blurb, 526, 262, 252, 24);
      panel(ctx, 22, 412, 756, 60);
      ctx.font = sansFont(20, 700);
      ctx.fillStyle = BONE;
      const carry = m.save.secondary ? ` + ${WEAPONS[m.save.secondary].name}` : '';
      ctx.textAlign = 'center';
      ctx.fillText(`Weapons: Rivet Rifle${carry}`, VIEW_W / 2, 437);
      ctx.fillStyle = AMBER;
      ctx.fillText('Scrap banks at checkpoints. Closing the page loses what you carry.', VIEW_W / 2, 463);
      footer(
        ctx,
        m.touch ? 'Stick moves and aims. Buttons do the rest.' : 'A D move   SPACE jump   J fire   L dash   K hit'
      );
    },
  };
}
