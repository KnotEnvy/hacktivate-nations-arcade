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
import { drawMenuBack, drawTallMenuBack } from './scenery';

const STATS: ReadonlyArray<[string, (r: RifleDef) => number]> = [
  ['Speed', r => Math.min(1, 0.17 / r.interval)],
  ['Steady', r => Math.min(1, 2.6 / r.sway)],
  ['Reach', r => Math.min(1, (r.velocity / r.drift) * 0.2 + 0.1)],
];

/** A small side view, so each rifle is known by its outline. */
export function outline(
  ctx: Ctx,
  rifle: RifleDef,
  x: number,
  y: number,
  scale = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  side(ctx, rifle, x, y);
  ctx.restore();
}

function side(ctx: Ctx, rifle: RifleDef, x: number, y: number): void {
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
  private builtFor: number;

  constructor(
    private readonly host: Host,
    private readonly back: () => void
  ) {
    this.menu.onMove = () => host.audio.play('menu');
    this.builtFor = host.height;
    this.menu.set(this.build(), `rifle-${host.save.equipped}`);
  }

  private sync(): void {
    if (this.builtFor === this.host.height) return;
    this.builtFor = this.host.height;
    this.menu.set(this.build());
  }

  private build(): Widget[] {
    const { host } = this;
    const H = host.height;
    const tall = H > 600;
    // Upright: rifles two by two, parts in two columns, the way out below.
    const gun = 280 + Math.min(50, Math.round((H - 1200) * 0.2));
    const row = 112 + Math.min(34, Math.round((H - 1200) * 0.09));
    const parts0 = 124 + 2 * gun + 28;
    const rifles: Widget[] = RIFLES.map((r, i) => ({
      id: `rifle-${r.id}`,
      ...(tall
        ? {
            x: 20 + (i % 2) * 384,
            y: 124 + Math.floor(i / 2) * (gun + 12),
            w: 376,
            h: gun,
          }
        : { x: 29 + i * 188, y: 138, w: 178, h: 194 }),
      press: () => {
        const { save } = host;
        const owned = save.rifles.includes(r.id);
        const done = owned ? equipRifle(save, r.id) : buyRifle(save, r.id);
        this.answer(done || (owned && save.equipped === r.id));
      },
    }));
    const parts: Widget[] = UPGRADES.map((u, i) => ({
      id: `part-${u.id}`,
      ...(tall
        ? {
            x: 20 + (i % 2) * 384,
            y: parts0 + Math.floor(i / 2) * (row + 10),
            w: 376,
            h: row,
          }
        : {
            x: 29 + (i % 3) * 250,
            y: 342 + Math.floor(i / 3) * 74,
            w: 240,
            h: 68,
          }),
      press: () => this.answer(buyUpgrade(host.save, u.id)),
    }));
    return [
      ...rifles,
      ...parts,
      {
        id: 'back',
        ...(tall
          ? { x: 20, y: H - 132, w: 376, h: 116 }
          : { x: 20, y: 508, w: 190, h: 72 }),
        press: () => this.leave(),
      },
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
    this.sync();
    if (this.menu.update(frame)) this.leave();
  }

  private renderTall(ctx: Ctx): void {
    const { host } = this;
    drawTallMenuBack(
      ctx,
      { booth: 0, time: host.time, still: host.still, excite: 0 },
      host.height
    );
    board(ctx, 20, 20, 460, 88);
    text(ctx, 'WORKBENCH', 250, 65, {
      size: 52,
      display: true,
      color: BRASS_HI,
      maxWidth: 430,
    });
    board(ctx, 500, 20, 280, 88);
    ticket(ctx, 558, 64, 66);
    text(ctx, `${host.save.tickets}`, 612, 66, {
      size: 46,
      display: true,
      align: 'left',
      color: '#ffcf4a',
      maxWidth: 156,
    });
    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      const rifle = RIFLES.find(r => `rifle-${r.id}` === widget.id);
      const part = UPGRADES.find(u => `part-${u.id}` === widget.id);
      if (rifle) this.tallRifle(ctx, widget, rifle, focused);
      else if (part) this.tallPart(ctx, widget, part, focused);
      else drawButton(ctx, widget, 'Back', focused, { size: 44 });
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
    text(ctx, 'Medals pay tickets', 590, host.height - 72, {
      size: 32,
      color: CREAM_DIM,
      outline: true,
      maxWidth: 370,
    });
  }

  private tallRifle(
    ctx: Ctx,
    widget: Widget,
    rifle: RifleDef,
    focused: boolean
  ): void {
    const { x, y, w, h } = widget;
    const { save } = this.host;
    const owned = save.rifles.includes(rifle.id);
    const equipped = save.equipped === rifle.id;
    this.plate(ctx, widget, focused, equipped, 14);
    text(ctx, rifle.name, x + w / 2, y + 34, {
      size: 36,
      display: true,
      maxWidth: w - 20,
    });
    outline(ctx, rifle, x + w / 2 + 8, y + 76, 1.5);
    text(ctx, rifle.pitch, x + w / 2, y + 122, {
      size: 28,
      color: CREAM_DIM,
      maxWidth: w - 16,
    });
    STATS.forEach(([label, value], i) => {
      const sy = y + 160 + i * 28;
      text(ctx, label, x + 28, sy, { size: 28, align: 'left' });
      const k = value(rifle);
      for (let n = 0; n < 5; n++) {
        ctx.fillStyle =
          n < Math.round(k * 5) ? BRASS_HI : 'rgba(246,231,200,0.18)';
        ctx.fillRect(x + 156 + n * 38, sy - 9, 30, 18);
      }
    });
    const foot = y + h - 26;
    if (equipped) {
      text(ctx, 'In hand', x + w / 2, foot, { size: 34, color: GOOD });
    } else if (owned) {
      text(ctx, 'Take it', x + w / 2, foot, { size: 34 });
    } else {
      const afford = save.tickets >= rifle.cost;
      ticket(ctx, x + w / 2 - 34, foot, 50);
      text(ctx, `${rifle.cost}`, x + w / 2 + 10, foot + 1, {
        size: 38,
        display: true,
        align: 'left',
        color: afford ? '#ffcf4a' : '#a593a3',
      });
    }
  }

  private tallPart(
    ctx: Ctx,
    widget: Widget,
    part: UpgradeDef,
    focused: boolean
  ): void {
    const { x, y, w, h } = widget;
    const { save } = this.host;
    const cost = upgradeCost(save, part.id);
    this.plate(ctx, widget, focused, cost === null, 12);
    text(ctx, part.name, x + 16, y + h * 0.3, {
      size: 32,
      align: 'left',
      maxWidth: w - 100,
    });
    text(ctx, part.effect, x + 16, y + h * 0.72, {
      size: 28,
      align: 'left',
      color: CREAM_DIM,
      maxWidth: w - 128,
    });
    part.costs.forEach((_, n) => {
      const px = x + w - 24 - (part.costs.length - 1 - n) * 26;
      ctx.fillStyle =
        n < save.upgrades[part.id] ? BRASS_HI : 'rgba(246,231,200,0.2)';
      ctx.beginPath();
      ctx.arc(px, y + h * 0.3, 9, 0, Math.PI * 2);
      ctx.fill();
    });
    if (cost === null) {
      text(ctx, 'Fitted', x + w - 16, y + h * 0.72, {
        size: 30,
        align: 'right',
        color: GOOD,
      });
    } else {
      ticket(ctx, x + w - 84, y + h * 0.72, 40);
      text(ctx, `${cost}`, x + w - 16, y + h * 0.72 + 1, {
        size: 32,
        display: true,
        align: 'right',
        color: save.tickets >= cost ? '#ffcf4a' : CREAM,
      });
    }
  }

  private plate(
    ctx: Ctx,
    widget: Widget,
    focused: boolean,
    held: boolean,
    radius: number
  ): void {
    board(ctx, widget.x, widget.y, widget.w, widget.h, {
      fill: focused ? 'rgba(78, 34, 66, 0.97)' : 'rgba(36, 16, 32, 0.96)',
      rim: held ? GOOD : focused ? BRASS_HI : BRASS,
      radius,
    });
  }

  render(ctx: Ctx): void {
    const { host } = this;
    this.sync();
    if (host.height > 600) {
      this.renderTall(ctx);
      return;
    }
    drawMenuBack(ctx, {
      booth: 0,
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
    this.plate(ctx, widget, focused, equipped, 14);
    text(ctx, rifle.name, x + w / 2, y + 22, {
      size: 21,
      display: true,
      maxWidth: w - 14,
    });
    outline(ctx, rifle, x + w / 2 + 4, y + 50);
    text(ctx, rifle.pitch, x + w / 2, y + 86, {
      size: 20,
      color: CREAM_DIM,
      maxWidth: w - 10,
    });
    STATS.forEach(([label, value], i) => {
      const sy = y + 108 + i * 21;
      text(ctx, label, x + 10, sy, { size: 20, align: 'left' });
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
    const { x, y, w } = widget;
    const { save } = this.host;
    const cost = upgradeCost(save, part.id);
    this.plate(ctx, widget, focused, cost === null, 10);
    text(ctx, part.name, x + 12, y + 20, {
      size: 21,
      align: 'left',
      maxWidth: 150,
    });
    text(ctx, part.effect, x + 12, y + 46, {
      size: 20,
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
        size: 20,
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
