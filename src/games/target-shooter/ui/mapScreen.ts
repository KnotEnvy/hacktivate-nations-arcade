// The midway: five booths along the pier, and the bench, the shows and the
// way out along the counter.

import { BOOTHS } from '../content/booths';
import { marquee } from '../render/tall';
import { lookOf } from '../render/booth';
import {
  board,
  BRASS,
  BRASS_HI,
  BRASS_LO,
  CREAM,
  CREAM_DIM,
  GOOD,
  INK,
  medal,
  rrect,
  starPath,
  text,
  ticket,
  formatScore,
  type Ctx,
} from '../render/kit';
import {
  boothOpen,
  dailyOpen,
  DAILY_UNLOCK_MEDALS,
  endlessOpen,
  medalCount,
  medalOf,
} from '../state/progress';
import type { Frame } from './controls';
import type { Host, Screen } from './host';
import { drawButton, focusRing, Menu, type Widget } from './menu';
import { drawMenuBack, drawTallMenuBack } from './scenery';

const TENT = { y: 160, w: 142, h: 300, gap: 8, x: 29 };

export class MapScreen implements Screen {
  readonly name = 'map' as const;
  readonly menu = new Menu();
  private builtFor: number;

  constructor(
    private readonly host: Host,
    focus?: string
  ) {
    this.menu.onMove = () => host.audio.play('menu');
    this.menu.onPress = locked => host.audio.play(locked ? 'deny' : 'pick');
    this.builtFor = host.height;
    const widgets = this.build();
    // Start on the newest booth that is open.
    const latest = BOOTHS.reduce(
      (best, _, i) => (boothOpen(host.save, i) ? i : best),
      0
    );
    this.menu.set(widgets, focus ?? `booth${latest}`);
  }

  /** The canvas changed shape: lay the same things out again. */
  private sync(): void {
    if (this.builtFor === this.host.height) return;
    this.builtFor = this.host.height;
    this.menu.set(this.build());
  }

  /** Upright: the booths as rows down the screen, the counter below. */
  private tallRows(): Array<{ x: number; y: number; w: number; h: number }> {
    const top = 250;
    const room = this.host.height - top - 300;
    const h = Math.min(176, Math.floor(room / BOOTHS.length) - 10);
    const y = top + Math.max(0, (room - BOOTHS.length * (h + 10)) / 2);
    return BOOTHS.map((_, i) => ({ x: 20, y: y + i * (h + 10), w: 760, h }));
  }

  private build(): Widget[] {
    const { host } = this;
    const tall = host.height > 600;
    const rows = tall ? this.tallRows() : [];
    const tents: Widget[] = BOOTHS.map((_, i) => ({
      id: `booth${i}`,
      ...(tall
        ? rows[i]
        : {
            x: TENT.x + i * (TENT.w + TENT.gap),
            y: TENT.y,
            w: TENT.w,
            h: TENT.h,
          }),
      locked: !boothOpen(host.save, i),
      press: () => host.toBooth(i),
    }));
    const bottom: Array<Omit<Widget, 'x' | 'y' | 'w' | 'h'>> = [
      {
        id: 'daily',
        locked: !dailyOpen(host.save),
        press: () => host.toIntro({ mode: 'daily' }),
      },
      {
        id: 'endless',
        locked: !endlessOpen(host.save),
        press: () => host.toIntro({ mode: 'endless' }),
      },
      { id: 'bench', press: () => host.toBench(() => host.toMap('bench')) },
      { id: 'options', press: () => host.toOptions() },
      { id: 'close', press: () => host.closeUp() },
    ];
    // Upright, the two shows take a row of their own above the rest.
    const H = host.height;
    const place = (i: number) =>
      !tall
        ? { x: 14 + i * 156, y: 506, w: 148, h: 78 }
        : i < 2
          ? { x: 20 + i * 384, y: H - 284, w: 376, h: 126 }
          : { x: 20 + (i - 2) * 256, y: H - 144, w: 248, h: 126 };
    return [...tents, ...bottom.map((b, i) => ({ ...b, ...place(i) }))];
  }

  update(_dt: number, frame: Frame): void {
    this.sync();
    this.menu.update(frame);
  }

  private renderTall(ctx: Ctx): void {
    const { host } = this;
    const { save } = host;
    const scene = {
      booth: 0,
      time: host.time,
      still: host.still,
      excite: 0,
    };
    drawTallMenuBack(ctx, scene, host.height, 0.35);
    marquee(ctx, 'LANTERN ROW', 16, 124, {
      time: host.time,
      still: host.still,
      size: 58,
      w: 750,
    });
    board(ctx, 20, 154, 376, 80);
    medal(ctx, 66, 194, 28, 3);
    text(ctx, `${medalCount(save)} of 90`, 108, 196, {
      size: 40,
      display: true,
      align: 'left',
      maxWidth: 270,
    });
    board(ctx, 404, 154, 376, 80);
    ticket(ctx, 456, 194, 58);
    text(ctx, formatScore(save.tickets), 504, 196, {
      size: 40,
      display: true,
      align: 'left',
      color: '#ffcf4a',
      maxWidth: 260,
    });

    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      if (widget.id.startsWith('booth')) {
        this.drawRow(ctx, widget, Number(widget.id.slice(5)), focused);
      } else if (!host.over) {
        this.drawCounterButton(ctx, widget, focused, true);
      }
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
  }

  /** One booth as a row: its awning, its name, its six medals. */
  private drawRow(
    ctx: Ctx,
    widget: Widget,
    booth: number,
    focused: boolean
  ): void {
    const { save } = this.host;
    const { x, y, w, h, locked } = widget;
    const look = lookOf(booth);
    board(ctx, x, y, w, h, {
      fill: locked
        ? 'rgba(36, 24, 36, 0.96)'
        : focused
          ? 'rgba(78, 34, 66, 0.97)'
          : 'rgba(36, 16, 32, 0.96)',
      rim: focused ? BRASS_HI : locked ? BRASS_LO : BRASS,
    });
    // A strip of its awning down the left.
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = locked
        ? i % 2
          ? '#3b2c3b'
          : '#31233a'
        : i % 2
          ? CREAM
          : look.stripe;
      ctx.fillRect(x + 12 + i * 15, y + 10, 15, h - 32);
      ctx.beginPath();
      ctx.arc(x + 19.5 + i * 15, y + h - 22, 7.5, 0, Math.PI);
      ctx.fill();
    }
    text(ctx, BOOTHS[booth].name, x + 88, y + h / 2 - 22, {
      size: 40,
      display: true,
      align: 'left',
      color: locked ? '#9a889a' : CREAM,
      maxWidth: 380,
    });
    text(
      ctx,
      locked ? 'Beat the last boss' : BOOTHS[booth].knack,
      x + 88,
      y + h / 2 + 26,
      { size: 30, align: 'left', color: CREAM_DIM, maxWidth: 380 }
    );
    if (locked) {
      const cx = x + w - 90;
      const cy = y + h / 2;
      ctx.strokeStyle = '#b9a6b9';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cx, cy - 12, 17, Math.PI, 0);
      ctx.lineTo(cx + 17, cy);
      ctx.moveTo(cx - 17, cy - 12);
      ctx.lineTo(cx - 17, cy);
      ctx.stroke();
      ctx.fillStyle = '#b9a6b9';
      rrect(ctx, cx - 27, cy - 2, 54, 40, 8);
      ctx.fill();
      return;
    }
    const drills = BOOTHS[booth].drills;
    drills.forEach((d, i) => {
      medal(
        ctx,
        x + w - 250 + i * 44,
        y + h / 2 - 20,
        d.boss ? 22 : 19,
        medalOf(save, d.id)
      );
    });
    const done = drills.filter(d => medalOf(save, d.id) > 0).length;
    const all = done === drills.length;
    text(
      ctx,
      all ? 'Cleared' : `${done} of ${drills.length}`,
      x + w - 140,
      y + h / 2 + 30,
      { size: 32, color: all ? GOOD : BRASS_HI }
    );
    if (all) {
      ctx.fillStyle = GOOD;
      starPath(ctx, x + w - 232, y + h / 2 + 30, 14);
      ctx.fill();
    }
  }

  render(ctx: Ctx): void {
    const { host } = this;
    const { save } = host;
    this.sync();
    if (host.height > 600) {
      this.renderTall(ctx);
      return;
    }
    drawMenuBack(
      ctx,
      {
        booth: 0,
        time: host.time,
        still: host.still,
        excite: 0,
      },
      0.3
    );

    board(ctx, 250, 84, 300, 56);
    text(ctx, 'LANTERN ROW', 400, 113, {
      size: 30,
      display: true,
      color: BRASS_HI,
    });

    board(ctx, 578, 88, 188, 48);
    ticket(ctx, 612, 112, 36);
    text(ctx, `${save.tickets}`, 640, 113, {
      size: 26,
      display: true,
      align: 'left',
      color: '#ffcf4a',
      maxWidth: 110,
    });
    board(ctx, 34, 88, 188, 48);
    medal(ctx, 66, 112, 17, 3);
    text(ctx, `${medalCount(save)} of 90`, 92, 113, {
      size: 23,
      display: true,
      align: 'left',
      maxWidth: 120,
    });

    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      if (widget.id.startsWith('booth')) {
        this.drawTent(ctx, widget, Number(widget.id.slice(5)), focused);
      } else if (!host.over) {
        this.drawCounterButton(ctx, widget, focused);
      }
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
  }

  private drawCounterButton(
    ctx: Ctx,
    widget: Widget,
    focused: boolean,
    tall = false
  ): void {
    const { save } = this.host;
    const info: Record<string, [string, string]> = {
      daily: [
        'Daily',
        widget.locked
          ? `${DAILY_UNLOCK_MEDALS} medals`
          : save.daily.date === this.host.today() && save.daily.cleared
            ? 'done today'
            : 'new today',
      ],
      endless: [
        'Midnight',
        widget.locked
          ? 'beat a boss'
          : save.endless.wave
            ? `best ${save.endless.wave}`
            : 'endless',
      ],
      bench: ['Bench', 'rifles'],
      options: ['Options', 'aim'],
      close: ['Close up', 'end night'],
    };
    const [label, note] = info[widget.id];
    drawButton(ctx, widget, label, focused, {
      size: tall ? 38 : 23,
      note,
      noteSize: tall ? 30 : 20,
    });
  }

  private drawTent(
    ctx: Ctx,
    widget: Widget,
    booth: number,
    focused: boolean
  ): void {
    const { save } = this.host;
    const { x, y, w, h, locked } = widget;
    const look = lookOf(booth);
    const lift = focused ? -6 : 0;
    const top = y + lift;

    // The stall: a dark front under a striped, scalloped roof.
    ctx.fillStyle = 'rgba(8, 3, 10, 0.5)';
    rrect(ctx, x + 4, top + 50, w, h - 44, 8);
    ctx.fill();
    ctx.fillStyle = locked ? '#241824' : look.board;
    rrect(ctx, x, top + 46, w, h - 46, 8);
    ctx.fill();
    ctx.strokeStyle = focused ? BRASS_HI : BRASS;
    ctx.lineWidth = focused ? 4 : 2;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - 4, top + 62);
    ctx.lineTo(x + w / 2, top);
    ctx.lineTo(x + w + 4, top + 62);
    ctx.closePath();
    ctx.clip();
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = locked
        ? i % 2
          ? '#3b2c3b'
          : '#31233a'
        : i % 2
          ? CREAM
          : look.stripe;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, top);
      ctx.lineTo(x - 4 + (i * (w + 8)) / 8, top + 66);
      ctx.lineTo(x - 4 + ((i + 1) * (w + 8)) / 8, top + 66);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = locked ? '#31233a' : look.stripe;
      ctx.beginPath();
      ctx.arc(x + ((i + 0.5) * w) / 6, top + 62, w / 12, 0, Math.PI);
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 4, top + 62);
    ctx.lineTo(x + w / 2, top);
    ctx.lineTo(x + w + 4, top + 62);
    ctx.stroke();

    const words = BOOTHS[booth].name.split(' ');
    words.forEach((word, i) => {
      text(ctx, word, x + w / 2, top + 102 + i * 28, {
        size: 23,
        display: true,
        color: locked ? '#9a889a' : CREAM,
        outline: true,
        maxWidth: w - 12,
      });
    });

    if (locked) {
      // A padlock and what opens it.
      const cx = x + w / 2;
      ctx.strokeStyle = '#b9a6b9';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, top + 190, 13, Math.PI, 0);
      ctx.lineTo(cx + 13, top + 200);
      ctx.moveTo(cx - 13, top + 190);
      ctx.lineTo(cx - 13, top + 200);
      ctx.stroke();
      ctx.fillStyle = '#b9a6b9';
      rrect(ctx, cx - 20, top + 198, 40, 30, 6);
      ctx.fill();
      text(ctx, 'Beat the', cx, top + 250, { size: 21, color: CREAM_DIM });
      text(ctx, 'last boss', cx, top + 274, { size: 21, color: CREAM_DIM });
      return;
    }

    text(ctx, BOOTHS[booth].knack, x + w / 2, top + 168, {
      size: 20,
      color: CREAM_DIM,
      maxWidth: w - 6,
    });
    const drills = BOOTHS[booth].drills;
    drills.forEach((d, i) => {
      const cx = x + 30 + (i % 3) * 41;
      const cy = top + 206 + Math.floor(i / 3) * 40;
      medal(ctx, cx, cy, d.boss ? 18 : 15, medalOf(save, d.id));
    });
    const done = drills.filter(d => medalOf(save, d.id) > 0).length;
    text(
      ctx,
      done === drills.length ? 'Cleared' : `${done} of ${drills.length}`,
      x + w / 2,
      top + 280,
      {
        size: 22,
        color: done === drills.length ? GOOD : BRASS_HI,
      }
    );
  }
}
