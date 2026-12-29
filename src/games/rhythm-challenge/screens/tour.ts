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
import { button, stepper, type Control, type Ink } from './ui';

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

  protected controls(): Control[] {
    const { app } = this;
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
          onPress: this.choose(() => {
            app.go({
              name: 'play',
              spec: {
                kind: 'song',
                songId: venue.songs[0],
                difficulty,
                gig: { venueId: venue.id, index: 0, accuracies: [] },
              },
            });
          }),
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
        onAdjust: dir => {
          const at = DIFFICULTIES.indexOf(difficulty);
          app.progress.difficulty = DIFFICULTIES[(at + dir + 3) % 3];
          app.saveProgress();
          this.refresh();
        },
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
