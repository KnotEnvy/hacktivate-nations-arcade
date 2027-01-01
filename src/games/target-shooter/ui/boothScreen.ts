// One booth: its five drills and the contraption at the end of them.

import { BOOTHS } from '../content/booths';
import { marquee } from '../render/tall';
import type { DrillDef } from '../content/streams';
import {
  board,
  BRASS,
  BRASS_HI,
  CREAM,
  CREAM_DIM,
  formatScore,
  GOOD,
  medal,
  MEDAL_NAMES,
  rrect,
  starPath,
  text,
  type Ctx,
} from '../render/kit';
import { bossOpen, medalOf } from '../state/progress';
import type { Frame } from './controls';
import type { Host, Screen } from './host';
import { drawButton, focusRing, Menu, type Widget } from './menu';
import { drawMenuBack, drawTallMenuBack } from './scenery';

export class BoothScreen implements Screen {
  readonly name = 'booth' as const;
  readonly menu = new Menu();
  private builtFor: number;

  constructor(
    private readonly host: Host,
    readonly booth: number,
    focus?: string
  ) {
    this.menu.onMove = () => host.audio.play('menu');
    this.menu.onPress = locked => host.audio.play(locked ? 'deny' : 'pick');
    const drills = BOOTHS[booth].drills;
    const fresh = drills.find(d => !d.boss && medalOf(host.save, d.id) === 0);
    const boss = drills.find(d => d.boss);
    const next =
      fresh ?? (boss && medalOf(host.save, boss.id) === 0 ? boss : drills[0]);
    this.builtFor = host.height;
    this.menu.set(this.build(), focus ?? next.id);
  }

  private sync(): void {
    if (this.builtFor === this.host.height) return;
    this.builtFor = this.host.height;
    this.menu.set(this.build());
  }

  private build(): Widget[] {
    const { host, booth } = this;
    const H = host.height;
    const tall = H > 600;
    const high = Math.min(320, Math.floor((H - 180 - 176) / 3) - 14);
    const from = 180 + Math.max(0, (H - 180 - 176 - 3 * (high + 14)) / 2);
    const cards: Widget[] = BOOTHS[booth].drills.map((def, i) => ({
      id: def.id,
      ...(tall
        ? {
            x: 20 + (i % 2) * 384,
            y: from + Math.floor(i / 2) * (high + 14),
            w: 376,
            h: high,
          }
        : {
            x: 30 + (i % 3) * 250,
            y: 144 + Math.floor(i / 3) * 168,
            w: 240,
            h: 156,
          }),
      locked: Boolean(def.boss) && !bossOpen(host.save, booth),
      press: () => host.toIntro({ mode: 'drill', def }),
    }));
    return [
      ...cards,
      {
        id: 'back',
        ...(tall
          ? { x: 20, y: H - 150, w: 376, h: 130 }
          : { x: 20, y: 508, w: 190, h: 72 }),
        press: () => this.back(),
      },
      {
        id: 'bench',
        ...(tall
          ? { x: 404, y: H - 150, w: 376, h: 130 }
          : { x: 590, y: 508, w: 190, h: 72 }),
        press: () => host.toBench(() => host.toBooth(booth, 'bench')),
      },
    ];
  }

  private back(): void {
    this.host.toMap(`booth${this.booth}`);
  }

  update(_dt: number, frame: Frame): void {
    this.sync();
    if (this.menu.update(frame)) this.back();
  }

  private renderTall(ctx: Ctx): void {
    const { host, booth } = this;
    const scene = { booth, time: host.time, still: host.still, excite: 0 };
    drawTallMenuBack(ctx, scene, host.height);
    marquee(ctx, BOOTHS[booth].name, 16, 144, {
      time: host.time,
      still: host.still,
      line: BOOTHS[booth].knack,
      size: 54,
      w: 750,
    });
    const drills = BOOTHS[booth].drills;
    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      const def = drills.find(d => d.id === widget.id);
      if (def) this.tallCard(ctx, widget, def, focused);
      else if (!host.over) {
        drawButton(
          ctx,
          widget,
          widget.id === 'back' ? 'Midway' : 'Bench',
          focused,
          { size: 42 }
        );
      }
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
  }

  private tallCard(
    ctx: Ctx,
    widget: Widget,
    def: DrillDef,
    focused: boolean
  ): void {
    const { x, y, w, h, locked } = widget;
    const record = this.host.save.drills[def.id];
    const tier = record?.medal ?? 0;
    this.plate(ctx, widget, def, focused);
    const cx = x + w / 2;
    if (def.boss) {
      text(ctx, 'BOSS', x + 22, y + 34, {
        size: 30,
        align: 'left',
        color: '#ff9aa0',
        display: true,
      });
      ctx.fillStyle = '#ff9aa0';
      starPath(ctx, x + w - 34, y + 34, 16);
      ctx.fill();
    }
    text(ctx, def.name, cx, y + h * 0.28, {
      size: 38,
      display: true,
      color: locked ? '#9a889a' : CREAM,
      maxWidth: w - 24,
    });
    const low = y + h * 0.66;
    if (locked) {
      ctx.fillStyle = '#9a889a';
      rrect(ctx, cx - 24, low - 20, 48, 36, 7);
      ctx.fill();
      ctx.strokeStyle = '#9a889a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, low - 20, 14, Math.PI, 0);
      ctx.stroke();
      text(ctx, 'Clear all five first', cx, y + h * 0.88, {
        size: 30,
        color: CREAM_DIM,
        maxWidth: w - 24,
      });
      return;
    }
    medal(ctx, x + 78, low, 50, tier);
    if (!record?.best) {
      text(ctx, record?.plays ? 'Not cleared' : 'New', x + 246, low, {
        size: 38,
        color: record?.plays ? CREAM_DIM : GOOD,
        maxWidth: 220,
      });
      return;
    }
    text(ctx, MEDAL_NAMES[tier], x + 146, low - 26, {
      size: 32,
      align: 'left',
      color: CREAM_DIM,
    });
    text(ctx, formatScore(record.best), x + 146, low + 22, {
      size: 46,
      display: true,
      align: 'left',
      maxWidth: w - 166,
    });
  }

  private plate(
    ctx: Ctx,
    widget: Widget,
    def: DrillDef,
    focused: boolean
  ): void {
    const { x, y, w, h, locked } = widget;
    board(ctx, x, y, w, h, {
      fill: locked
        ? 'rgba(30, 20, 32, 0.95)'
        : def.boss
          ? focused
            ? 'rgba(112, 34, 52, 0.97)'
            : 'rgba(78, 22, 40, 0.97)'
          : focused
            ? 'rgba(78, 34, 66, 0.97)'
            : 'rgba(36, 16, 32, 0.95)',
      rim: focused ? BRASS_HI : BRASS,
    });
  }

  render(ctx: Ctx): void {
    const { host, booth } = this;
    this.sync();
    if (host.height > 600) {
      this.renderTall(ctx);
      return;
    }
    drawMenuBack(ctx, {
      booth,
      time: host.time,
      still: host.still,
      excite: 0,
    });
    board(ctx, 190, 82, 420, 54);
    text(ctx, BOOTHS[booth].name, 400, 110, {
      size: 31,
      display: true,
      color: BRASS_HI,
      maxWidth: 390,
    });

    const drills = BOOTHS[booth].drills;
    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      const def = drills.find(d => d.id === widget.id);
      if (def) this.card(ctx, widget, def, focused);
      else {
        drawButton(
          ctx,
          widget,
          widget.id === 'back' ? 'Midway' : 'Bench',
          focused
        );
      }
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
    text(ctx, BOOTHS[booth].knack, 400, 546, { size: 23, color: CREAM_DIM });
  }

  private card(
    ctx: Ctx,
    widget: Widget,
    def: DrillDef,
    focused: boolean
  ): void {
    const { x, y, w, locked } = widget;
    const record = this.host.save.drills[def.id];
    const tier = record?.medal ?? 0;
    this.plate(ctx, widget, def, focused);
    if (def.boss) {
      text(ctx, 'BOSS', x + 16, y + 24, {
        size: 20,
        align: 'left',
        color: '#ff9aa0',
        display: true,
      });
      ctx.fillStyle = '#ff9aa0';
      starPath(ctx, x + w - 24, y + 24, 11);
      ctx.fill();
    }
    text(ctx, def.name, x + w / 2, y + (def.boss ? 56 : 40), {
      size: 24,
      display: true,
      color: locked ? '#9a889a' : CREAM,
      maxWidth: w - 24,
    });
    if (locked) {
      ctx.fillStyle = '#9a889a';
      rrect(ctx, x + w / 2 - 15, y + 90, 30, 22, 5);
      ctx.fill();
      ctx.strokeStyle = '#9a889a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + 90, 9, Math.PI, 0);
      ctx.stroke();
      text(ctx, 'Clear all five first', x + w / 2, y + 134, {
        size: 21,
        color: CREAM_DIM,
      });
      return;
    }
    medal(ctx, x + 44, y + 106, 27, tier);
    if (!record?.best) {
      text(ctx, record?.plays ? 'Not cleared' : 'New', x + 152, y + 106, {
        size: 23,
        color: record?.plays ? CREAM_DIM : GOOD,
      });
      return;
    }
    text(ctx, MEDAL_NAMES[tier], x + 84, y + 92, {
      size: 21,
      align: 'left',
      color: CREAM_DIM,
    });
    text(ctx, formatScore(record.best), x + 84, y + 122, {
      size: 27,
      display: true,
      align: 'left',
      maxWidth: w - 100,
    });
  }
}
