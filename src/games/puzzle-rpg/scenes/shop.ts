// The Paper Stall: charms for one, brushes that change how everyone traces.

import { getPlayerSettings } from '@/lib/playerSettings';
import { BRUSHES, CHARMS } from '../content/gear';
import { buy, regionOpen } from '../progress/campaign';
import { drawFigure, paperLantern } from '../render/heroes';
import { darkness, INK, paper, paragraph, tag, text, still, type Ctx } from '../render/paint';
import { Screen, type Button } from './common';
import { TownScreen } from './town';

const WARES = Object.values(CHARMS).filter(c => c.price);

export class ShopScreen extends Screen {
  private items(): Array<Button & { title: string; note: string; price: string }> {
    const { save, tall } = this.host;
    // Upright, the two shelves run the height of the page.
    const step = tall ? Math.min(170, Math.floor((tall - 232) / 8)) : 0;
    const shelf = (column: number, i: number, x: number, y: number, h: number) =>
      tall ? { x: column ? 404 : 8, y: 92 + i * step, w: 388, h: step - 8 } : { x, y, w: 380, h };
    const charms = WARES.map((c, i) => {
      const owned = save.charms.includes(c.id);
      const here = regionOpen(save, c.from);
      return {
        id: `charm:${c.id}`,
        ...shelf(0, i, 14, 68 + i * 63, 59),
        bare: true,
        title: c.name,
        note: c.text,
        price: owned ? 'owned' : here ? `${c.price}` : `beacon ${c.from}`,
        disabled: owned || !here || save.oil < c.price,
        run: () => {
          if (buy(save, 'charm', c.id)) {
            this.host.sounds.play('bell', 0.6, 1.5);
            this.host.persist();
          }
        },
      };
    });
    const brushes = Object.values(BRUSHES).map((b, i) => {
      const owned = save.brushes.includes(b.id);
      const here = owned || regionOpen(save, b.from);
      return {
        id: `brush:${b.id}`,
        ...shelf(1, i, 406, 70 + i * 72, 66),
        bare: true,
        title: b.name,
        note: b.text,
        price: save.brush === b.id ? 'in hand' : owned ? 'take up' : here ? `${b.price}` : `beacon ${b.from}`,
        disabled: save.brush === b.id || !here || (!owned && save.oil < b.price),
        run: () => {
          if (owned || buy(save, 'brush', b.id)) {
            save.brush = b.id;
            this.host.sounds.play('brush');
            this.host.persist();
          }
        },
      };
    });
    return [...charms, ...brushes];
  }

  buttons(): Button[] {
    return [
      ...this.items(),
      {
        id: 'back',
        ...(this.host.tall ? { x: 200, y: this.host.tall - 130, w: 400, h: 122 } : { x: 658, y: 548, w: 128, h: 42 }),
        label: 'Back',
        run: () => this.host.go(new TownScreen(this.host)),
      },
    ];
  }

  update(dt: number): void {
    this.age += dt;
    if (this.host.input.back()) {
      this.host.go(new TownScreen(this.host));
      return;
    }
    this.handleButtons();
  }

  draw(ctx: Ctx): void {
    const { save, tall } = this.host;
    const height = tall ?? 600;
    still(ctx, 'shop', g => {
      g.drawImage(paper('shop', '#1d1618', 63, height), 0, 0, 800, height);
      darkness(g, 0, 0, 800, height, 0.3, [
        { x: 200, y: tall ? tall * 0.43 : 260, r: tall ? tall * 0.55 : 380 },
        { x: 600, y: tall ? tall * 0.43 : 260, r: tall ? tall * 0.55 : 380 },
      ]);
    }, height);
    text(ctx, 'Charms', tall ? 20 : 24, tall ? 62 : 48, { size: tall ? 42 : 26 });
    text(ctx, 'Brushes', 416, tall ? 62 : 48, { size: tall ? 42 : 26 });
    if (tall) tag(ctx, 600, 10, 192, 66, 'dark');
    else tag(ctx, 610, 16, 176, 40, 'dark');
    paperLantern(ctx, tall ? 628 : 634, tall ? 43 : 34, tall ? 10 : 7);
    text(ctx, `${save.oil} oil`, tall ? 778 : 772, tall ? 54 : 44, { size: tall ? 30 : 22, mono: true, align: 'right', color: INK.coin, maxWidth: tall ? 124 : undefined });

    for (const item of this.items()) {
      const hot = this.isHot(item);
      const held = item.price === 'in hand';
      ctx.save();
      if (item.disabled && !held && item.price !== 'owned') ctx.globalAlpha = getPlayerSettings().highContrast ? 0.85 : 0.55;
      tag(ctx, item.x, item.y, item.w, item.h, held || hot ? 'lit' : 'dark');
      const cost = /^\d+$/.test(item.price);
      const title = { color: hot ? INK.lampHot : INK.paper };
      const price = { mono: cost, align: 'right' as const, color: cost ? INK.coin : INK.good };
      const asked = cost ? `${item.price} oil` : item.price;
      if (tall) {
        text(ctx, item.title, item.x + 14, item.y + 38, { ...title, size: 30, maxWidth: 220 });
        text(ctx, asked, item.x + item.w - 12, item.y + 38, { ...price, size: 28 });
        paragraph(ctx, item.note, item.x + 14, item.y + 74, item.w - 24, { size: 28, leading: 32, weight: 500, color: INK.paperDim });
      } else {
        text(ctx, item.title, item.x + 14, item.y + 25, { ...title, size: 22 });
        text(ctx, item.note, item.x + 14, item.y + 50, { size: 20, weight: 500, color: INK.paperDim });
        text(ctx, asked, item.x + item.w - 12, item.y + 25, { ...price, size: 20 });
      }
      ctx.restore();
    }
    if (!tall) drawFigure(ctx, 'mei', 588, 596, 0.62, 'glad', { breath: Math.sin(this.host.clock * 2) });
    this.drawButtons(ctx);
  }
}
