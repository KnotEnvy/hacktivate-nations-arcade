// The Paper Stall: charms for one, brushes that change how everyone traces.

import { BRUSHES, CHARMS } from '../content/gear';
import { buy, regionOpen } from '../progress/campaign';
import { drawFigure, paperLantern } from '../render/heroes';
import { darkness, INK, paper, tag, text, still, type Ctx } from '../render/paint';
import { Screen, type Button } from './common';
import { TownScreen } from './town';

const WARES = Object.values(CHARMS).filter(c => c.price);

export class ShopScreen extends Screen {
  private items(): Array<Button & { title: string; note: string; price: string }> {
    const { save } = this.host;
    const charms = WARES.map((c, i) => {
      const owned = save.charms.includes(c.id);
      const here = regionOpen(save, c.from);
      return {
        id: `charm:${c.id}`,
        x: 14,
        y: 68 + i * 63,
        w: 380,
        h: 59,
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
        x: 406,
        y: 70 + i * 72,
        w: 380,
        h: 66,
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
      { id: 'back', x: 658, y: 548, w: 128, h: 42, label: 'Back', run: () => this.host.go(new TownScreen(this.host)) },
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
    const { save } = this.host;
    still(ctx, 'shop', g => {
      g.drawImage(paper('shop', '#1d1618', 63), 0, 0, 800, 600);
      darkness(g, 0, 0, 800, 600, 0.3, [
        { x: 200, y: 260, r: 380 },
        { x: 600, y: 260, r: 380 },
      ]);
    });
    text(ctx, 'Charms', 24, 48, { size: 26 });
    text(ctx, 'Brushes', 416, 48, { size: 26 });
    tag(ctx, 610, 16, 176, 40, 'dark');
    paperLantern(ctx, 634, 34, 7);
    text(ctx, `${save.oil} oil`, 772, 44, { size: 22, mono: true, align: 'right', color: INK.coin });

    for (const item of this.items()) {
      const hot = this.isHot(item);
      const held = item.price === 'in hand';
      ctx.save();
      if (item.disabled && !held && item.price !== 'owned') ctx.globalAlpha = 0.55;
      tag(ctx, item.x, item.y, item.w, item.h, held || hot ? 'lit' : 'dark');
      text(ctx, item.title, item.x + 14, item.y + 25, { size: 22, color: hot ? INK.lampHot : INK.paper });
      text(ctx, item.note, item.x + 14, item.y + 50, { size: 20, weight: 500, color: INK.paperDim });
      const cost = /^\d+$/.test(item.price);
      text(ctx, cost ? `${item.price} oil` : item.price, item.x + item.w - 12, item.y + 25, {
        size: 20,
        mono: cost,
        align: 'right',
        color: cost ? INK.coin : INK.good,
      });
      ctx.restore();
    }
    drawFigure(ctx, 'mei', 588, 596, 0.62, 'glad', { breath: Math.sin(this.host.clock * 2) });
    this.drawButtons(ctx);
  }
}
