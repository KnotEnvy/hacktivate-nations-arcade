// One booth: its five drills and the contraption at the end of them.

import { BOOTHS } from '../content/booths';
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
import { drawMenuBack } from './scenery';

export class BoothScreen implements Screen {
  readonly name = 'booth' as const;
  readonly menu = new Menu();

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
    this.menu.set(this.build(), focus ?? next.id);
  }

  private build(): Widget[] {
    const { host, booth } = this;
    const cards: Widget[] = BOOTHS[booth].drills.map((def, i) => ({
      id: def.id,
      x: 30 + (i % 3) * 250,
      y: 144 + Math.floor(i / 3) * 168,
      w: 240,
      h: 156,
      locked: Boolean(def.boss) && !bossOpen(host.save, booth),
      press: () => host.toIntro({ mode: 'drill', def }),
    }));
    return [
      ...cards,
      {
        id: 'back',
        x: 20,
        y: 508,
        w: 190,
        h: 72,
        press: () => this.back(),
      },
      {
        id: 'bench',
        x: 590,
        y: 508,
        w: 190,
        h: 72,
        press: () => host.toBench(() => host.toBooth(booth, 'bench')),
      },
    ];
  }

  private back(): void {
    this.host.toMap(`booth${this.booth}`);
  }

  update(_dt: number, frame: Frame): void {
    if (this.menu.update(frame)) this.back();
  }

  render(ctx: Ctx): void {
    const { host, booth } = this;
    drawMenuBack(ctx, {
      booth,
      night: host.night,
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
    const { x, y, w, h, locked } = widget;
    const record = this.host.save.drills[def.id];
    const tier = record?.medal ?? 0;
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
