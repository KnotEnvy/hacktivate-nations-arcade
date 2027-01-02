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
  ctx.font = monoFont(20, 800);
  ctx.fillStyle = affordable ? AMBER : '#a98f84';
  const text = String(cost);
  ctx.fillText(text, x, y);
  gear(ctx, x - ctx.measureText(text).width - 13, y - 7, 8, 0, affordable ? AMBER : '#a98f84');
}

function upgradeRows(m: UiModel): Item[] {
  return UPGRADES.map((u, i) => {
    const level = m.save.upgrades[u.id];
    const cost = nextCost(m.save, u.id);
    const item: Item = {
      id: `up:${u.id}`,
      x: 22,
      y: 86 + i * 71,
      w: 350,
      h: 64,
      disabled: cost === null || cost > m.save.scrap,
      draw(ctx, focused) {
        frame(ctx, item, focused);
        const { x, y } = item;
        ctx.textAlign = 'left';
        ctx.font = displayFont(19);
        ctx.fillStyle = BONE;
        ctx.fillText(u.name.toUpperCase(), x + 14, y + 29);
        // One square per level, filled as they are fitted.
        u.costs.forEach((_, n) => {
          const px = x + 14 + n * 22;
          ctx.fillStyle = n < level ? ALLY : INK;
          ctx.fillRect(px, y + 40, 15, 15);
          ctx.strokeStyle = n < level ? BONE : '#8a5a4c';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px, y + 40, 15, 15);
        });
        if (cost === null) {
          ctx.textAlign = 'right';
          ctx.font = monoFont(20, 800);
          ctx.fillStyle = ALLY;
          ctx.fillText('FITTED', x + 336, y + 55);
        } else {
          price(ctx, x + 336, y + 55, cost, cost <= m.save.scrap);
        }
      },
    };
    return item;
  });
}

function weaponRows(m: UiModel): { items: Item[]; paint: (ctx: Ctx) => void } {
  const items: Item[] = [];
  const rowY = (i: number) => 86 + i * 86;
  WEAPON_IDS.forEach((id, i) => {
    if (!m.save.weapons.includes(id)) return;
    const def = WEAPONS[id];
    if (id !== 'rivet') {
      items.push(
        button(`carry:${id}`, 646, rowY(i) + 4, 134, 34, m.save.secondary === id ? 'CARRIED' : 'CARRY', {
          size: 17,
          center: true,
        })
      );
    }
    def.mods.forEach((mod, n) => {
      const owned = m.save.mods.includes(mod.id);
      const fitted = m.save.equipped[id] === mod.id;
      const item: Item = {
        id: `mod:${id}:${mod.id}`,
        x: 392 + n * 196,
        y: rowY(i) + 42,
        w: 190,
        h: 36,
        disabled: !owned && m.save.scrap < mod.cost,
        draw(ctx, focused) {
          frame(ctx, item, focused);
          const { x, y } = item;
          ctx.textAlign = 'left';
          ctx.font = sansFont(20, 700);
          ctx.fillStyle = owned ? BONE : MUTED;
          ctx.fillText(mod.name, x + 9, y + 25);
          if (fitted) {
            ctx.fillStyle = ALLY;
            ctx.fillRect(x + 146, y + 6, 38, 24);
            ctx.textAlign = 'center';
            ctx.font = monoFont(20, 800);
            ctx.fillStyle = INK;
            ctx.fillText('ON', x + 165, y + 25);
          } else if (!owned) {
            price(ctx, x + 183, y + 25, mod.cost, m.save.scrap >= mod.cost);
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
      panel(ctx, 386, y, 400, 82);
      ctx.textAlign = 'left';
      ctx.font = displayFont(19);
      ctx.fillStyle = found ? BONE : '#a98f84';
      ctx.fillText(WEAPONS[id].short, 460, y + 29);
      ctx.save();
      ctx.translate(406, y + 22);
      ctx.scale(1.2, 1.2);
      drawGun(ctx, id, found ? ALLY : '#8a5a4c', found ? ALLY : '#8a5a4c', 0);
      ctx.restore();
      if (!found) {
        lock(ctx, 416, y + 58);
        ctx.font = sansFont(20, 600);
        ctx.fillStyle = MUTED;
        ctx.fillText('Find one on the line', 460, y + 64);
      }
    });
  };
  return { items, paint };
}

/** What the focused row does, spelled out. */
export function describe(id: string | undefined): string {
  if (!id) return '';
  const [kind, a, b] = id.split(':');
  if (kind === 'mod') return WEAPONS[a as keyof typeof WEAPONS].mods.find(m => m.id === b)?.blurb ?? '';
  if (kind === 'carry') return WEAPONS[a as keyof typeof WEAPONS].blurb;
  if (kind === 'up') return UPGRADES.find(u => u.id === a)?.blurb ?? '';
  return '';
}

export function workshopScreen(m: UiModel): Screen {
  const weapons = weaponRows(m);
  return {
    items: [...upgradeRows(m), ...weapons.items, button('back', 22, 516, 140, 46, 'BACK', { center: true, size: 20 })],
    first: 'up:plating',
    back: 'back',
    paint(ctx) {
      stageView(ctx, 'foundry', 0, 0, VIEW_W, VIEW_H, 0);
      ctx.fillStyle = 'rgba(10,5,6,0.66)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      heading(ctx, 'WORKSHOP', 46);
      scrapCount(ctx, VIEW_W - 22, 56, m.save.scrap);
      weapons.paint(ctx);
    },
  };
}

export function workshopCaption(ctx: Ctx, focusId: string | undefined, touch: boolean): void {
  panel(ctx, 176, 516, 610, 46);
  ctx.textAlign = 'left';
  ctx.font = sansFont(20, 700);
  ctx.fillStyle = BONE;
  ctx.fillText(describe(focusId), 192, 546);
  footer(ctx, touch ? 'Tap to buy or fit' : 'Arrows choose, SPACE buys, C goes back');
}
