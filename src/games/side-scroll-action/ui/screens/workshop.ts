import { VIEW_H, VIEW_W } from '../../core/constants';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { UPGRADES } from '../../meta/save';
import { nextCost } from '../../meta/workshop';
import { ALLY, AMBER, BONE, INK } from '../../render/palette';
import { drawGun } from '../../render/runner';
import { gear } from '../../render/shots';
import { WEAPON_IDS, WEAPONS } from '../../sim/weapons';
import type { Item, Screen } from '../menu';
import type { UiModel } from '../model';
import { stageView } from '../portraits';
import { button, footer, frame, heading, lock, MUTED, panel, scrapCount } from '../widgets';

type Ctx = CanvasRenderingContext2D;

function price(ctx: Ctx, x: number, y: number, cost: number, affordable: boolean): void {
  ctx.textAlign = 'right';
  ctx.font = monoFont(14, 800);
  ctx.fillStyle = affordable ? AMBER : '#a98f84';
  const text = String(cost);
  ctx.fillText(text, x, y);
  gear(ctx, x - ctx.measureText(text).width - 11, y - 5, 6, 0, affordable ? AMBER : '#a98f84');
}

function upgradeRows(m: UiModel): Item[] {
  return UPGRADES.map((u, i) => {
    const level = m.save.upgrades[u.id];
    const cost = nextCost(m.save, u.id);
    const item: Item = {
      id: `up:${u.id}`,
      x: 30,
      y: 98 + i * 68,
      w: 344,
      h: 60,
      disabled: cost === null || cost > m.save.scrap,
      draw(ctx, focused) {
        frame(ctx, item, focused);
        const { x, y } = item;
        ctx.textAlign = 'left';
        ctx.font = displayFont(14);
        ctx.fillStyle = BONE;
        ctx.fillText(u.name.toUpperCase(), x + 14, y + 23);
        ctx.font = sansFont(13, 600);
        ctx.fillStyle = MUTED;
        ctx.fillText(u.blurb, x + 14, y + 46);
        u.costs.forEach((_, n) => {
          const px = x + 330 - (u.costs.length - n) * 16;
          ctx.fillStyle = n < level ? ALLY : INK;
          ctx.fillRect(px, y + 12, 11, 11);
          ctx.strokeStyle = n < level ? BONE : '#8a5a4c';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px, y + 12, 11, 11);
        });
        if (cost === null) {
          ctx.textAlign = 'right';
          ctx.font = monoFont(13, 800);
          ctx.fillStyle = ALLY;
          ctx.fillText('FITTED', x + 330, y + 46);
        } else {
          price(ctx, x + 330, y + 46, cost, cost <= m.save.scrap);
        }
      },
    };
    return item;
  });
}

function weaponRows(m: UiModel): { items: Item[]; paint: (ctx: Ctx) => void } {
  const items: Item[] = [];
  const rowY = (i: number) => 98 + i * 82;
  WEAPON_IDS.forEach((id, i) => {
    if (!m.save.weapons.includes(id)) return;
    const def = WEAPONS[id];
    if (id !== 'rivet') {
      items.push(
        button(`carry:${id}`, 660, rowY(i) + 4, 106, 30, m.save.secondary === id ? 'CARRIED' : 'CARRY', {
          size: 13,
          center: true,
        })
      );
    }
    def.mods.forEach((mod, n) => {
      const owned = m.save.mods.includes(mod.id);
      const fitted = m.save.equipped[id] === mod.id;
      const item: Item = {
        id: `mod:${id}:${mod.id}`,
        x: 408 + n * 182,
        y: rowY(i) + 40,
        w: 176,
        h: 34,
        disabled: !owned && m.save.scrap < mod.cost,
        draw(ctx, focused) {
          frame(ctx, item, focused);
          const { x, y } = item;
          ctx.textAlign = 'left';
          ctx.font = sansFont(13, 700);
          ctx.fillStyle = owned ? BONE : MUTED;
          ctx.fillText(mod.name, x + 9, y + 22);
          if (fitted) {
            ctx.fillStyle = ALLY;
            ctx.fillRect(x + 140, y + 7, 30, 20);
            ctx.textAlign = 'center';
            ctx.font = monoFont(13, 800);
            ctx.fillStyle = INK;
            ctx.fillText('ON', x + 155, y + 22);
          } else if (!owned) {
            price(ctx, x + 170, y + 22, mod.cost, m.save.scrap >= mod.cost);
          }
        },
      };
      items.push(item);
    });
  });
  const paint = (ctx: Ctx) => {
    WEAPON_IDS.forEach((id, i) => {
      const found = m.save.weapons.includes(id);
      const y = rowY(i);
      panel(ctx, 402, y, 372, 78);
      ctx.textAlign = 'left';
      ctx.font = displayFont(13);
      ctx.fillStyle = found ? BONE : '#a98f84';
      ctx.fillText(WEAPONS[id].name.toUpperCase(), 470, y + 25);
      ctx.save();
      ctx.translate(424, y + 20);
      ctx.scale(1.1, 1.1);
      drawGun(ctx, id, found ? ALLY : '#8a5a4c', found ? ALLY : '#8a5a4c', 0);
      ctx.restore();
      if (!found) {
        lock(ctx, 432, y + 56);
        ctx.font = sansFont(13, 600);
        ctx.fillStyle = MUTED;
        ctx.fillText('Pick one up on the line to unlock it', 452, y + 60);
      }
    });
  };
  return { items, paint };
}

/** What the focused row does, spelled out. */
function describe(id: string | undefined): string {
  if (!id) return '';
  const [kind, a, b] = id.split(':');
  if (kind === 'mod') return WEAPONS[a as keyof typeof WEAPONS].mods.find(m => m.id === b)?.blurb ?? '';
  if (kind === 'carry') return WEAPONS[a as keyof typeof WEAPONS].blurb;
  if (kind === 'up') return UPGRADES.find(u => u.id === a)?.blurb ?? '';
  return 'Leave the workshop.';
}

export function workshopScreen(m: UiModel): Screen {
  const weapons = weaponRows(m);
  return {
    items: [...upgradeRows(m), ...weapons.items, button('back', 30, 522, 140, 42, 'BACK', { center: true, size: 14 })],
    first: 'up:plating',
    back: 'back',
    paint(ctx) {
      stageView(ctx, 'foundry', 0, 0, VIEW_W, VIEW_H, 0);
      ctx.fillStyle = 'rgba(10,5,6,0.66)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      heading(ctx, 'WORKSHOP', 48);
      scrapCount(ctx, VIEW_W - 30, 54, m.save.scrap);
      weapons.paint(ctx);
    },
  };
}

export function workshopCaption(ctx: Ctx, focusId: string | undefined, touch: boolean): void {
  panel(ctx, 184, 522, 590, 42);
  ctx.textAlign = 'left';
  ctx.font = sansFont(13, 700);
  ctx.fillStyle = BONE;
  ctx.fillText(describe(focusId), 200, 548);
  footer(ctx, touch ? 'Tap to buy or fit' : 'Arrows to choose, SPACE to buy or fit, C to go back');
}
