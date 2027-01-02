/** The two margins of the poster: what is playing and how it is going. */
import { sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { LANES } from '../chart/types';
import type { Palette, SongDef } from '../content/types';
import { Crowd, type CrowdMood } from './crowd';
import { TALL_TOP, type LaneLayout } from './highway';
import {
  H,
  GOLD,
  headline,
  PAPER_WHITE,
  polygon,
  RED,
  stack,
  W,
  type,
} from './print';

export interface HudView {
  layout: LaneLayout;
  palette: Palette;
  song: SongDef;
  tag: string;
  score: number;
  /** What the first readout is: points, or the loop number in practice. */
  scoreLabel: string;
  accuracy: number;
  combo: number;
  crowd: number;
  /** Recent timing errors in seconds, newest last. */
  deltas: number[];
  /** Half width of the timing bar in seconds. */
  window: number;
  sections: { label: string; state: 'done' | 'now' | 'next' }[];
  /** 0..1 through the song. */
  progress: number;
  beat: number;
  still: boolean;
  noFail: boolean;
  clock: number;
  mood: CrowdMood;
  /** A first-run hint, printed clear of the lanes. */
  hint: string | null;
  /** A run of hits just reached, shouted beside the lanes, never on them. */
  milestone: { count: number; age: number } | null;
}

const SECTION_ROWS = 8;

/** The low-crowd warning blinks unless motion or flashes are turned down. */
const blinking = (view: HudView): boolean =>
  !view.still &&
  getPlayerSettings().flashes &&
  Math.floor(view.clock * 4) % 2 === 0;

export class Hud {
  private readonly crowd = new Crowd();

  /** The upright page's room, along the foot of its thumb pads. */
  crowdFront(ctx: CanvasRenderingContext2D, view: HudView): void {
    this.crowd.render(
      ctx,
      0,
      W,
      view.palette,
      view.crowd,
      view.beat,
      view.still,
      view.mood,
      { floor: view.layout.height, scale: 1.4 }
    );
  }

  /** The upright page's readouts, all above the lanes. */
  private tall(ctx: CanvasRenderingContext2D, view: HudView): void {
    const { palette, song } = view;
    const ink = palette.over;
    ctx.fillStyle = palette.paper;
    ctx.fillRect(0, 0, W, TALL_TOP);
    ctx.fillStyle = ink;
    ctx.fillRect(0, TALL_TOP - 4, W, 4);
    ctx.fillStyle = PAPER_WHITE;
    ctx.fillRect(0, 0, W, 12);
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, W * view.progress, 12);

    headline(ctx, song.title.toUpperCase(), 16, 68, {
      size: 48,
      color: ink,
      ghost: palette.inkA,
      max: 590,
    });
    const now = view.sections.find(s => s.state === 'now');
    const line = [view.tag, now?.label.toUpperCase(), view.noFail && 'NO-FAIL']
      .filter(Boolean)
      .join('  /  ');
    const shout = view.milestone
      ? `${view.milestone.count} IN A ROW!`
      : view.hint;
    if (shout) {
      ctx.fillStyle = ink;
      ctx.fillRect(10, 82, 600, 42);
      type(ctx, shout, view.milestone ? 310 : 22, 113, {
        size: view.milestone ? 34 : 29,
        weight: 900,
        color: view.milestone ? GOLD : PAPER_WHITE,
        align: view.milestone ? 'center' : 'left',
        max: 576,
      });
    } else {
      type(ctx, line, 16, 112, { size: 28, weight: 800, color: ink, max: 590 });
    }

    const stat = (label: string, value: string, x: number, max: number) => {
      type(ctx, label, x, 154, { size: 28, weight: 800, color: ink, max });
      headline(ctx, value, x, 192, { size: 40, color: ink, max });
    };
    stat(
      view.scoreLabel,
      Math.round(view.score).toLocaleString('en-US'),
      16,
      190
    );
    stat('ACCURACY', `${view.accuracy.toFixed(1)}%`, 226, 170);
    stat(view.combo >= 50 ? 'ON FIRE' : 'COMBO', String(view.combo), 420, 140);

    const x = 584;
    const low = view.crowd < 28 && !view.noFail;
    const blink = low && blinking(view);
    type(ctx, low ? 'LEAVING!' : 'CROWD', x, 154, {
      size: 28,
      weight: 900,
      color: low && !blink ? RED : ink,
      max: 200,
    });
    for (let i = 0; i < 10; i++) {
      const lit = view.crowd > i * 10 + 0.5;
      const height = 12 + i * 2.2;
      ctx.fillStyle = lit ? (low ? RED : ink) : PAPER_WHITE;
      ctx.fillRect(x + i * 20, 192 - height, 16, height);
    }
  }

  render(ctx: CanvasRenderingContext2D, view: HudView): void {
    const { layout, palette } = view;
    if (layout.height > H) {
      this.tall(ctx, view);
      return;
    }
    const leftEnd = layout.x - 14;
    const rightStart = layout.x + layout.w * LANES + 14;
    this.crowd.render(
      ctx,
      0,
      leftEnd,
      palette,
      view.crowd,
      view.beat,
      view.still,
      view.mood
    );
    this.crowd.render(
      ctx,
      rightStart,
      W - rightStart,
      palette,
      view.crowd,
      view.beat + 0.5,
      view.still,
      view.mood
    );
    this.progressBar(ctx, view);
    this.left(ctx, view, leftEnd);
    this.right(ctx, view, rightStart);
  }

  private progressBar(ctx: CanvasRenderingContext2D, view: HudView): void {
    const { layout, palette } = view;
    const width = layout.w * LANES;
    ctx.fillStyle = PAPER_WHITE;
    ctx.fillRect(layout.x, 0, width, 9);
    ctx.fillStyle = palette.over;
    ctx.fillRect(layout.x, 0, width * view.progress, 7);
    ctx.fillRect(layout.x, 7, width, 2);
  }

  private label(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    palette: Palette
  ): void {
    type(ctx, text, x, y, { size: 16, weight: 800, color: palette.over });
  }

  private left(
    ctx: CanvasRenderingContext2D,
    view: HudView,
    width: number
  ): void {
    const { palette, song } = view;
    const x = 14;
    const room = width - x - 4;
    const size = room > 150 ? 38 : 27;
    let y = 24 + size * 0.7;
    for (const line of stack(song.title)) {
      headline(ctx, line, x, y, {
        size,
        color: palette.over,
        ghost: palette.inkA,
        max: room,
      });
      y += size * 0.95;
    }
    type(ctx, song.artist, x, y - size * 0.25, {
      size: 15,
      weight: 800,
      color: palette.over,
      max: room,
    });

    y += 14;
    ctx.fillStyle = palette.over;
    ctx.fillRect(x, y - 14, Math.min(room, 128), 22);
    type(ctx, view.tag, x + 7, y + 2, {
      size: 15,
      weight: 800,
      color: PAPER_WHITE,
      max: Math.min(room, 128) - 14,
    });

    this.label(ctx, view.scoreLabel, x, 214, palette);
    headline(ctx, Math.round(view.score).toLocaleString('en-US'), x, 248, {
      size: 36,
      color: palette.over,
      max: room,
    });
    this.label(ctx, 'ACCURACY', x, 278, palette);
    headline(ctx, `${view.accuracy.toFixed(1)}%`, x, 308, {
      size: 30,
      color: palette.over,
      max: room,
    });
    this.timing(ctx, view, x, 360, Math.min(room, 160));
    if (view.hint) this.hintCard(ctx, view.palette, view.hint, x, room);
  }

  /** Beside the keys and above the crowd, wrapped to the margin. */
  private hintCard(
    ctx: CanvasRenderingContext2D,
    palette: Palette,
    text: string,
    x: number,
    room: number
  ): void {
    const size = room > 150 ? 18 : 15;
    ctx.save();
    ctx.font = sansFont(size, 900);
    const lines: string[] = [];
    for (const word of text.split(' ')) {
      const last = lines[lines.length - 1];
      const joined = `${last} ${word}`;
      if (last && ctx.measureText(joined).width <= room - 16) {
        lines[lines.length - 1] = joined;
      } else lines.push(word);
    }
    ctx.restore();
    const step = size + 5;
    ctx.fillStyle = palette.over;
    ctx.fillRect(x, 408, room, lines.length * step + 14);
    lines.forEach((line, i) => {
      type(ctx, line, x + 8, 414 + size + i * step, {
        size,
        weight: 900,
        color: PAPER_WHITE,
        max: room - 16,
      });
    });
  }

  private timing(
    ctx: CanvasRenderingContext2D,
    view: HudView,
    x: number,
    y: number,
    width: number
  ): void {
    const { palette } = view;
    const mid = x + width / 2;
    ctx.fillStyle = PAPER_WHITE;
    ctx.fillRect(x, y - 13, width, 26);
    ctx.fillStyle = palette.inkB;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(mid - width / 6, y - 13, width / 3, 26);
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.over;
    ctx.fillRect(x, y - 1, width, 2);
    ctx.fillRect(mid - 1.5, y - 15, 3, 30);
    const shown = view.deltas.slice(-14);
    shown.forEach((delta, i) => {
      const k = Math.max(-1, Math.min(1, delta / view.window));
      ctx.globalAlpha = 0.2 + (0.8 * (i + 1)) / shown.length;
      ctx.fillStyle = palette.inkA;
      ctx.fillRect(mid + (k * width) / 2 - 1.5, y - 10, 3, 20);
    });
    ctx.globalAlpha = 1;
    type(ctx, 'EARLY', x, y + 31, {
      size: 15,
      weight: 800,
      color: palette.over,
    });
    type(ctx, 'LATE', x + width, y + 31, {
      size: 15,
      weight: 800,
      color: palette.over,
      align: 'right',
    });
  }

  private right(
    ctx: CanvasRenderingContext2D,
    view: HudView,
    start: number
  ): void {
    const { palette } = view;
    const width = W - start - 12;
    const cx = start + width / 2;

    if (view.combo >= 4) {
      const mark = view.milestone;
      if (mark) {
        // A gold label slapped behind the count.
        ctx.fillStyle = GOLD;
        polygon(ctx, [
          [start, 42],
          [start + width, 38],
          [start + width - 4, 143],
          [start + 4, 147],
        ]);
        ctx.fill();
      }
      const grow =
        mark && !view.still ? 1 + Math.max(0, 0.25 - mark.age) * 0.8 : 1;
      const size = (width > 150 ? 84 : 56) * grow;
      headline(ctx, String(view.combo), cx, 112, {
        size,
        color: palette.over,
        ghost: view.combo >= 25 ? palette.inkA : palette.inkB,
        off: view.combo >= 100 ? 6 : 3.5,
        align: 'center',
        max: width,
      });
      type(ctx, view.combo >= 50 ? 'ON FIRE' : 'IN A ROW', cx, 136, {
        size: 16,
        weight: 900,
        color: palette.over,
        align: 'center',
      });
    }

    // The set, section by section.
    const now = view.sections.findIndex(s => s.state === 'now');
    const from = Math.max(
      0,
      Math.min(view.sections.length - SECTION_ROWS, now - 3)
    );
    view.sections.slice(from, from + SECTION_ROWS).forEach((section, i) => {
      const y = 170 + i * 22;
      const active = section.state === 'now';
      if (active) {
        ctx.fillStyle = palette.over;
        ctx.fillRect(start, y - 15, width, 21);
        ctx.fillStyle = palette.inkA;
        polygon(ctx, [
          [start - 9, y - 11],
          [start - 1, y - 4.5],
          [start - 9, y + 2],
        ]);
        ctx.fill();
      }
      type(ctx, section.label.toUpperCase(), start + 8, y, {
        size: 15,
        weight: active ? 900 : 800,
        color: active ? PAPER_WHITE : palette.over,
        max: width - 14,
      });
      if (section.state === 'done') {
        ctx.fillStyle = palette.over;
        ctx.fillRect(start + 8, y - 6, 14, 2);
      }
    });

    // Crowd meter.
    const y = 366;
    const low = view.crowd < 28 && !view.noFail;
    const blink = low && blinking(view);
    this.label(ctx, 'CROWD', start, y, palette);
    const cells = 10;
    const cell = width / cells;
    for (let i = 0; i < cells; i++) {
      const lit = view.crowd > i * 10 + 0.5;
      const height = 14 + i * 2.2;
      const cx0 = start + i * cell;
      ctx.fillStyle = lit ? (low ? RED : palette.over) : PAPER_WHITE;
      ctx.fillRect(cx0, y + 42 - height, cell - 3, height);
      if (lit && i >= 7) {
        ctx.fillStyle = palette.inkA;
        ctx.fillRect(cx0, y + 42 - height, cell - 3, 5);
      }
    }
    if (view.noFail) {
      // Under the meter: the panel is too narrow to share the heading line.
      type(ctx, 'NO-FAIL ON', start, y + 63, {
        size: 15,
        weight: 800,
        color: palette.over,
      });
    } else if (low) {
      type(ctx, 'THEY ARE LEAVING', start, y + 63, {
        size: 15,
        weight: 900,
        color: blink ? palette.over : RED,
        max: width,
      });
    }
  }
}
