// The Paper Stall: charms for one, brushes that change how everyone traces.

import { BRUSHES, CHARMS } from '../content/gear';
import { buy } from '../progress/campaign';
import { drawFigure, paperLantern } from '../render/heroes';
import { darkness, glow, INK, paper, paragraph, tag, text, type Ctx } from '../render/paint';
import { Screen, type Button } from './common';
import { TownScreen } from './town';

const WARES = Object.values(CHARMS).filter(c => c.price);

export class ShopScreen extends Screen {
  private items(): Array<Button & { title: string; note: string; price: string }> {
    const { save } = this.host;
    const charms = WARES.map((c, i) => {
      const owned = save.charms.includes(c.id);
      return {
        id: `charm:${c.id}`,
        x: 28,
        y: 104 + i * 62,
        w: 350,
        h: 54,
        bare: true,
        title: c.name,
        note: c.text,
        price: owned ? 'owned' : `${c.price}`,
        disabled: owned || save.oil < c.price,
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
      return {
        id: `brush:${b.id}`,
        x: 420,
        y: 104 + i * 62,
        w: 350,
        h: 54,
        bare: true,
        title: b.name,
        note: b.text,
        price: save.brush === b.id ? 'in hand' : owned ? 'take up' : `${b.price}`,
        disabled: save.brush === b.id || (!owned && save.oil < b.price),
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
      { id: 'back', x: 660, y: 552, w: 120, h: 34, label: 'Back', run: () => this.host.go(new TownScreen(this.host)) },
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
    ctx.drawImage(paper('shop', '#1d1618', 63), 0, 0, 800, 600);
    darkness(ctx, 0, 0, 800, 600, 0.3, [
      { x: 200, y: 260, r: 380 },
      { x: 600, y: 260, r: 380 },
    ]);
    glow(ctx, 400, 40, 120, INK.lamp, 0.5);
    paperLantern(ctx, 400, 40, 16);
    text(ctx, 'Charms', 40, 82, { size: 20 });
    text(ctx, 'Brushes', 432, 82, { size: 20 });
    tag(ctx, 650, 16, 128, 34, 'dark');
    text(ctx, `${save.oil}`, 668, 39, { size: 17, mono: true, color: INK.coin });
    text(ctx, 'oil', 764, 38, { size: 13, weight: 500, align: 'right', color: INK.paperDim });

    for (const item of this.items()) {
      const hot = this.isHot(item);
      if (hot) glow(ctx, item.x + item.w / 2, item.y + item.h / 2, 190, INK.lamp, 0.22);
      const held = item.price === 'in hand';
      ctx.save();
      if (item.disabled && !held && item.price !== 'owned') ctx.globalAlpha = 0.55;
      tag(ctx, item.x, item.y, item.w, item.h, held || hot ? 'lit' : 'dark');
      text(ctx, item.title, item.x + 14, item.y + 23, { size: 15 });
      paragraph(ctx, item.note, item.x + 14, item.y + 43, item.w - 20, { size: 13, weight: 500, color: INK.paperDim });
      const cost = /^\d+$/.test(item.price);
      text(ctx, cost ? `${item.price} oil` : item.price, item.x + item.w - 12, item.y + 22, {
        size: 14,
        mono: cost,
        align: 'right',
        color: cost ? INK.coin : INK.good,
      });
      ctx.restore();
    }
    drawFigure(ctx, 'mei', 596, 592, 0.72, 'glad');
    this.drawButtons(ctx);
  }
}
