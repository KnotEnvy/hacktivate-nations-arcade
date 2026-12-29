// The workbench: four rifles that each give something up, and five parts to
// fit. Tickets are the only money here.

import {
  RIFLES,
  UPGRADES,
  type RifleDef,
  type UpgradeDef,
} from '../content/rifles';
import {
  bar,
  board,
  BRASS,
  BRASS_HI,
  BRASS_STOPS,
  CREAM,
  CREAM_DIM,
  GOOD,
  text,
  ticket,
  WOOD,
  WOOD_HI,
  WOOD_LO,
  type Ctx,
} from '../render/kit';
import {
  buyRifle,
  buyUpgrade,
  equipRifle,
  upgradeCost,
} from '../state/progress';
import type { Frame } from './controls';
import type { Host, Screen } from './host';
import { drawButton, focusRing, Menu, type Widget } from './menu';
import { drawMenuBack } from './scenery';

const STATS: ReadonlyArray<[string, (r: RifleDef) => number]> = [
  ['Speed', r => Math.min(1, 0.17 / r.interval)],
  ['Steady', r => Math.min(1, 2.6 / r.sway)],
  ['Reach', r => Math.min(1, (r.velocity / r.drift) * 0.2 + 0.1)],
];

/** A small side view, so each rifle is known by its outline. */
function outline(ctx: Ctx, rifle: RifleDef, x: number, y: number): void {
  const long = rifle.id === 'longcase' ? 92 : rifle.id === 'salt' ? 66 : 80;
  const steel = ['#d3d9e4', '#737b8c', '#2f3440'] as const;
  const nickel = ['#f4f6fa', '#b6bfcd', '#6a7282'] as const;
  bar(ctx, x - 12, y - 4, long, 7, rifle.id === 'repeater' ? nickel : steel, 2);
  if (rifle.id === 'salt') bar(ctx, x - 12, y + 3, long, 7, steel, 2);
  if (rifle.id === 'repeater') bar(ctx, x - 12, y + 4, long - 18, 5, nickel, 2);
  if (rifle.id === 'longcase') {
    bar(ctx, x - 4, y - 15, 44, 8, BRASS_STOPS, 3);
  }
  bar(ctx, x - 24, y - 6, 24, 15, BRASS_STOPS, 4);
  ctx.fillStyle = WOOD;
  ctx.beginPath();
  ctx.moveTo(x - 22, y - 6);
  ctx.lineTo(x - 64, y + 2);
  ctx.lineTo(x - 66, y + 22);
  ctx.lineTo(x - 44, y + 18);
  ctx.lineTo(x - 22, y + 9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = WOOD_LO;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = WOOD_HI;
  ctx.beginPath();
  ctx.moveTo(x - 56, y + 6);
  ctx.lineTo(x - 28, y + 1);
  ctx.stroke();
}

export class BenchScreen implements Screen {
  readonly name = 'bench' as const;
  readonly menu = new Menu();

  constructor(
    private readonly host: Host,
    private readonly back: () => void
  ) {
    this.menu.onMove = () => host.audio.play('menu');
    this.menu.set(this.build(), `rifle-${host.save.equipped}`);
  }

  private build(): Widget[] {
    const { host } = this;
    const rifles: Widget[] = RIFLES.map((r, i) => ({
      id: `rifle-${r.id}`,
      x: 29 + i * 188,
      y: 138,
      w: 178,
      h: 194,
      press: () => {
        const { save } = host;
        const owned = save.rifles.includes(r.id);
        const done = owned ? equipRifle(save, r.id) : buyRifle(save, r.id);
        this.answer(done || (owned && save.equipped === r.id));
      },
    }));
    const parts: Widget[] = UPGRADES.map((u, i) => ({
      id: `part-${u.id}`,
      x: 29 + (i % 3) * 250,
      y: 342 + Math.floor(i / 3) * 74,
      w: 240,
      h: 68,
      press: () => this.answer(buyUpgrade(host.save, u.id)),
    }));
    return [
      ...rifles,
      ...parts,
      { id: 'back', x: 20, y: 508, w: 190, h: 72, press: () => this.leave() },
    ];
  }

  private answer(done: boolean): void {
    this.host.audio.play(done ? 'pick' : 'deny');
    if (done) this.host.persist();
  }

  private leave(): void {
    this.host.audio.play('menu');
    this.back();
  }

  update(_dt: number, frame: Frame): void {
    if (this.menu.update(frame)) this.leave();
  }

  render(ctx: Ctx): void {
    const { host } = this;
    drawMenuBack(ctx, {
      booth: 0,
      night: host.night,
      time: host.time,
      still: host.still,
      excite: 0,
    });
    board(ctx, 250, 82, 300, 48);
    text(ctx, 'WORKBENCH', 400, 107, {
      size: 29,
      display: true,
      color: BRASS_HI,
    });
    board(ctx, 578, 82, 188, 48);
    ticket(ctx, 612, 106, 36);
    text(ctx, `${host.save.tickets}`, 640, 107, {
      size: 26,
      display: true,
      align: 'left',
      color: '#ffcf4a',
      maxWidth: 110,
    });

    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      const rifle = RIFLES.find(r => `rifle-${r.id}` === widget.id);
      const part = UPGRADES.find(u => `part-${u.id}` === widget.id);
      if (rifle) this.rifleCard(ctx, widget, rifle, focused);
      else if (part) this.partCard(ctx, widget, part, focused);
      else drawButton(ctx, widget, 'Back', focused);
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
    text(ctx, 'Medals pay tickets', 500, 546, {
      size: 21,
      color: CREAM_DIM,
    });
  }

  private rifleCard(
    ctx: Ctx,
    widget: Widget,
    rifle: RifleDef,
    focused: boolean
  ): void {
    const { x, y, w, h } = widget;
    const { save } = this.host;
    const owned = save.rifles.includes(rifle.id);
    const equipped = save.equipped === rifle.id;
    board(ctx, x, y, w, h, {
      fill: focused ? 'rgba(78, 34, 66, 0.97)' : 'rgba(36, 16, 32, 0.96)',
      rim: equipped ? GOOD : focused ? BRASS_HI : BRASS,
    });
    text(ctx, rifle.name, x + w / 2, y + 22, {
      size: 21,
      display: true,
      maxWidth: w - 14,
    });
    outline(ctx, rifle, x + w / 2 + 4, y + 50);
    text(ctx, rifle.pitch, x + w / 2, y + 86, {
      size: 19,
      color: CREAM_DIM,
      maxWidth: w - 10,
    });
    STATS.forEach(([label, value], i) => {
      const sy = y + 108 + i * 21;
      text(ctx, label, x + 10, sy, { size: 19, align: 'left' });
      const k = value(rifle);
      for (let n = 0; n < 5; n++) {
        ctx.fillStyle =
          n < Math.round(k * 5) ? BRASS_HI : 'rgba(246,231,200,0.18)';
        ctx.fillRect(x + 84 + n * 17, sy - 6, 13, 11);
      }
    });
    const foot = y + h - 20;
    if (equipped) {
      text(ctx, 'In hand', x + w / 2, foot, { size: 21, color: GOOD });
    } else if (owned) {
      text(ctx, 'Take it', x + w / 2, foot, { size: 21 });
    } else {
      const afford = save.tickets >= rifle.cost;
      ticket(ctx, x + w / 2 - 24, foot, 32);
      text(ctx, `${rifle.cost}`, x + w / 2 + 6, foot, {
        size: 23,
        display: true,
        align: 'left',
        color: afford ? '#ffcf4a' : '#8f7f8d',
      });
    }
  }

  private partCard(
    ctx: Ctx,
    widget: Widget,
    part: UpgradeDef,
    focused: boolean
  ): void {
    const { x, y, w, h } = widget;
    const { save } = this.host;
    const cost = upgradeCost(save, part.id);
    board(ctx, x, y, w, h, {
      fill: focused ? 'rgba(78, 34, 66, 0.97)' : 'rgba(36, 16, 32, 0.96)',
      rim: cost === null ? GOOD : focused ? BRASS_HI : BRASS,
      radius: 10,
    });
    text(ctx, part.name, x + 12, y + 20, {
      size: 21,
      align: 'left',
      maxWidth: 150,
    });
    text(ctx, part.effect, x + 12, y + 46, {
      size: 19,
      align: 'left',
      color: CREAM_DIM,
      maxWidth: 150,
    });
    part.costs.forEach((_, n) => {
      const px = x + w - 20 - (part.costs.length - 1 - n) * 18;
      ctx.fillStyle =
        n < save.upgrades[part.id] ? BRASS_HI : 'rgba(246,231,200,0.2)';
      ctx.beginPath();
      ctx.arc(px, y + 20, 6, 0, Math.PI * 2);
      ctx.fill();
    });
    if (cost === null) {
      text(ctx, 'Fitted', x + w - 14, y + 47, {
        size: 19,
        align: 'right',
        color: GOOD,
      });
    } else {
      ticket(ctx, x + w - 62, y + 47, 26);
      text(ctx, `${cost}`, x + w - 14, y + 47, {
        size: 20,
        display: true,
        align: 'right',
        color: save.tickets >= cost ? '#ffcf4a' : CREAM,
      });
    }
  }
}
