/** Three rooms, each a three-song set. Clearing one books the next. */
import { DIFFICULTIES } from '../chart/types';
import { songById } from '../content/songs';
import { VENUES } from '../content/tour';
import {
  headline,
  PAPER_WHITE,
  sheet,
  star,
  tooth,
  type,
  W,
} from '../render/print';
import { tourKey, venueUnlocked } from '../state/progress';
import { MenuScreen, type App } from './app';
import { button, stepper, tile, type Control, type Ink } from './ui';

const PAPER = '#f1e8d6';
const OVER = '#1b1426';
const INK: Ink = { over: OVER, accent: '#c2255c' };
const COLUMN = 252;

export class TourScreen extends MenuScreen {
  readonly name = 'tour' as const;

  constructor(app: App) {
    super(app);
    let next = 0;
    while (next < VENUES.length - 1 && venueUnlocked(app.progress, next + 1)) {
      next++;
    }
    this.fallback = `set:${VENUES[next].id}`;
    this.refresh();
  }

  protected leave(): void {
    this.app.go({ name: 'title' });
  }

  private column(index: number): number {
    return 26 + index * (COLUMN + 6);
  }

  private open(venue: (typeof VENUES)[number]): void {
    this.app.go({
      name: 'play',
      spec: {
        kind: 'song',
        songId: venue.songs[0],
        difficulty: this.app.progress.difficulty,
        gig: { venueId: venue.id, index: 0, accuracies: [] },
      },
    });
  }

  private cycle(dir: -1 | 1): void {
    const { progress } = this.app;
    const at = DIFFICULTIES.indexOf(progress.difficulty);
    progress.difficulty = DIFFICULTIES[(at + dir + 3) % 3];
    this.app.saveProgress();
    this.refresh();
  }

  /** The upright page: three posters, one over the other. */
  private venueBox(index: number, height: number) {
    const h = Math.floor((height - 304) / 3);
    return { x: 16, y: 130 + index * (h + 14), w: 768, h };
  }

  private tallControls(height: number): Control[] {
    const { app } = this;
    const controls: Control[] = [];
    VENUES.forEach((venue, i) => {
      if (!venueUnlocked(app.progress, i)) return;
      const box = this.venueBox(i, height);
      controls.push(
        button({
          id: `set:${venue.id}`,
          x: box.x + 14,
          y: box.y + box.h - 122,
          w: box.w - 28,
          h: 112,
          label: 'PLAY THE SET',
          ink: INK,
          primary: true,
          size: 44,
          onPress: this.choose(() => this.open(venue)),
        })
      );
    });
    controls.push(
      button({
        id: 'back',
        x: 16,
        y: height - 130,
        w: 200,
        h: 114,
        label: 'BACK',
        ink: INK,
        size: 36,
        onPress: () => this.goBack(),
      }),
      tile({
        id: 'difficulty',
        x: 232,
        y: height - 130,
        w: 552,
        h: 114,
        label: 'DIFFICULTY',
        value: app.progress.difficulty.toUpperCase(),
        ink: INK,
        onAdjust: dir => this.cycle(dir),
      })
    );
    return controls;
  }

  private tallDraw(ctx: CanvasRenderingContext2D, height: number): void {
    const { progress, covers } = this.app;
    sheet(ctx, PAPER, height);
    headline(ctx, 'THE TOUR', 16, 70, {
      size: 64,
      color: OVER,
      ghost: '#c2255c',
    });
    type(ctx, 'Three songs a room. Finish a set to book the next.', 16, 112, {
      size: 28,
      color: OVER,
      max: 768,
    });
    VENUES.forEach((venue, i) => {
      const { x, y, w, h } = this.venueBox(i, height);
      const open = venueUnlocked(progress, i);
      const songs = venue.songs.map(songById);
      const lead = songs[0].palette;
      ctx.fillStyle = lead.inkB;
      ctx.fillRect(x + 6, y + 6, w, h);
      ctx.fillStyle = lead.paper;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = OVER;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.stroke();
      headline(ctx, `${i + 1}. ${venue.name.toUpperCase()}`, x + 14, y + 46, {
        size: 44,
        color: OVER,
        ghost: lead.inkA,
        max: 560,
      });
      const stars = progress.tour[tourKey(venue.id, progress.difficulty)] ?? 0;
      for (let s = 0; s < 3; s++) {
        star(ctx, x + w - 120 + s * 44, y + 32, 19, s < stars, OVER);
      }
      type(ctx, venue.blurb, x + 14, y + 82, {
        size: 28,
        color: OVER,
        max: w - 28,
      });
      // The set's three sleeves, each with its title beside or below it.
      const room = h - 96 - 130;
      const stacked = room >= 150;
      const art = stacked ? Math.min(150, room - 38) : Math.max(60, room);
      songs.forEach((song, k) => {
        const left = x + 14 + k * 250;
        const top = y + 94;
        covers.draw(ctx, song, left, top, art, 1.5);
        const words = song.title.toUpperCase();
        if (stacked) {
          type(ctx, words, left, top + art + 32, {
            size: 28,
            weight: 900,
            color: OVER,
            max: 238,
          });
          return;
        }
        words.split(' ').forEach((word, line) =>
          type(ctx, word, left + art + 10, top + 30 + line * 32, {
            size: 28,
            weight: 900,
            color: OVER,
            max: 232 - art,
          })
        );
      });
      if (!open) {
        ctx.fillStyle = OVER;
        ctx.globalAlpha = 0.82;
        ctx.fillRect(x, y + 92, w, h - 92);
        ctx.globalAlpha = 1;
        const mid = y + 92 + (h - 92) / 2;
        headline(ctx, 'NOT BOOKED', 400, mid, {
          size: 52,
          color: PAPER_WHITE,
          align: 'center',
        });
        type(ctx, `Finish ${VENUES[i - 1].name} first`, 400, mid + 46, {
          size: 30,
          color: PAPER_WHITE,
          align: 'center',
          max: 700,
        });
      }
    });
    tooth(ctx, height);
  }

  protected controls(): Control[] {
    const { app } = this;
    if (app.tall) return this.tallControls(app.tall);
    const difficulty = app.progress.difficulty;
    const controls: Control[] = [];
    VENUES.forEach((venue, i) => {
      if (!venueUnlocked(app.progress, i)) return;
      controls.push(
        button({
          id: `set:${venue.id}`,
          x: this.column(i) + 12,
          y: 452,
          w: COLUMN - 34,
          h: 56,
          label: 'PLAY THE SET',
          ink: INK,
          primary: true,
          size: 20,
          onPress: this.choose(() => this.open(venue)),
        })
      );
    });
    controls.push(
      button({
        id: 'back',
        x: 26,
        y: 540,
        w: 130,
        h: 42,
        label: 'BACK',
        ink: INK,
        size: 18,
        onPress: () => this.goBack(),
      }),
      stepper({
        id: 'difficulty',
        x: 474,
        y: 540,
        w: 296,
        h: 42,
        label: 'DIFFICULTY',
        value: difficulty.toUpperCase(),
        ink: INK,
        onAdjust: dir => this.cycle(dir),
      })
    );
    return controls;
  }

  private get focusedVenue(): number {
    const id = this.menu.focus.replace('set:', '');
    return Math.max(
      0,
      VENUES.findIndex(v => v.id === id)
    );
  }

  update(dt: number): void {
    super.update(dt);
    this.app.jukebox.request(VENUES[this.focusedVenue].songs[0]);
  }

  protected draw(ctx: CanvasRenderingContext2D): void {
    if (this.app.tall) {
      this.tallDraw(ctx, this.app.tall);
      return;
    }
    const { progress, covers } = this.app;
    sheet(ctx, PAPER);
    headline(ctx, 'THE TOUR', 26, 62, {
      size: 48,
      color: OVER,
      ghost: '#c2255c',
    });
    type(ctx, 'Three songs a room. Finish a set to book the next.', 280, 56, {
      size: 15,
      color: OVER,
      max: W - 300,
    });
    VENUES.forEach((venue, i) => {
      const x = this.column(i);
      const open = venueUnlocked(progress, i);
      const songs = venue.songs.map(songById);
      const lead = songs[0].palette;
      ctx.fillStyle = lead.inkB;
      ctx.fillRect(x + 5, 85, COLUMN - 10, 440);
      ctx.fillStyle = lead.paper;
      ctx.fillRect(x, 80, COLUMN - 10, 440);
      ctx.strokeStyle = OVER;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.rect(x, 80, COLUMN - 10, 440);
      ctx.stroke();
      type(ctx, `NIGHT ${i + 1}`, x + 14, 104, {
        size: 13,
        weight: 900,
        color: OVER,
      });
      headline(ctx, venue.name.toUpperCase(), x + 14, 136, {
        size: 30,
        color: OVER,
        ghost: lead.inkA,
        max: COLUMN - 40,
      });
      type(ctx, venue.blurb, x + 14, 156, {
        size: 13,
        color: OVER,
        max: COLUMN - 36,
      });
      songs.forEach((song, k) => {
        const y = 172 + k * 78;
        covers.draw(ctx, song, x + 14, y, 66, 1.5);
        type(ctx, song.title.toUpperCase(), x + 90, y + 24, {
          size: 15,
          weight: 900,
          color: OVER,
          max: COLUMN - 108,
        });
        type(ctx, song.style, x + 90, y + 43, {
          size: 13,
          color: OVER,
          max: COLUMN - 108,
        });
        type(ctx, `${song.bpm} BPM`, x + 90, y + 60, {
          size: 13,
          color: OVER,
        });
      });
      const stars = progress.tour[tourKey(venue.id, progress.difficulty)] ?? 0;
      for (let s = 0; s < 3; s++) {
        star(ctx, x + 84 + s * 38, 424, 15, s < stars, OVER);
      }
      if (!open) {
        ctx.fillStyle = OVER;
        ctx.globalAlpha = 0.8;
        ctx.fillRect(x, 80, COLUMN - 10, 440);
        ctx.globalAlpha = 1;
        ctx.fillStyle = PAPER_WHITE;
        ctx.fillRect(x + 14, 268, COLUMN - 38, 86);
        headline(ctx, 'NOT BOOKED', x + (COLUMN - 10) / 2, 302, {
          size: 30,
          color: OVER,
          align: 'center',
          max: COLUMN - 50,
        });
        type(
          ctx,
          `Finish ${VENUES[i - 1].name} first`,
          x + (COLUMN - 10) / 2,
          336,
          { size: 14, color: OVER, align: 'center', max: COLUMN - 50 }
        );
      }
    });
    tooth(ctx);
  }
}
