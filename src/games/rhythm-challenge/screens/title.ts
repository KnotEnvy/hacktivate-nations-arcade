/** The front of the club: the poster, the turntable and the way in. */
import { getPlayerSettings } from '@/lib/playerSettings';
import { songById, SONGS } from '../content/songs';
import {
  H,
  headline,
  PAPER_WHITE,
  sheet,
  tooth,
  type,
  W,
} from '../render/print';
import { clearedSongs } from '../state/progress';
import { MenuScreen } from './app';
import { button, type Control, type Ink } from './ui';

export class TitleScreen extends MenuScreen {
  readonly name = 'title' as const;
  protected fallback = 'play';
  private spin = 0;

  constructor(app: ConstructorParameters<typeof MenuScreen>[0]) {
    super(app);
    this.refresh();
  }

  private get song() {
    return songById(this.app.progress.lastSong);
  }

  private get firstVisit(): boolean {
    return Object.keys(this.app.progress.records).length === 0;
  }

  /** The upright page's flyers, stacked under the turntable. */
  private tallControls(height: number): Control[] {
    const { app } = this;
    const { palette } = this.song;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    const top = height - 724;
    const wide = (
      id: string,
      row: number,
      label: string,
      note: string,
      go: () => void
    ) =>
      button({
        id,
        x: 40,
        y: top + 162 + row * 124,
        w: 720,
        h: 112,
        label,
        note,
        ink,
        size: 40,
        noteSize: 28,
        onPress: this.choose(go),
      });
    const half = (id: string, x: number, label: string, go: () => void) =>
      button({
        id,
        x,
        y: top + 534,
        w: 353,
        h: 112,
        label,
        ink,
        size: 36,
        onPress: this.choose(go),
      });
    return [
      button({
        id: 'play',
        x: 40,
        y: top,
        w: 720,
        h: 150,
        label: this.firstVisit ? 'PLAY YOUR FIRST SONG' : 'PLAY',
        note: this.firstVisit
          ? 'Paper Lantern, the gentle one'
          : `${SONGS.length} records, 3 difficulties`,
        ink,
        primary: true,
        size: this.firstVisit ? 46 : 62,
        noteSize: 28,
        onPress: this.choose(() => this.play()),
      }),
      wide('tour', 0, 'THE TOUR', 'Three venues, three-song sets', () =>
        app.go({ name: 'tour' })
      ),
      wide('endless', 1, 'ENDLESS REMIX', 'One mix that never stops', () =>
        this.endless()
      ),
      wide('practice', 2, 'PRACTICE', 'Loop a section, slow it down', () =>
        app.go({ name: 'songs', mode: 'practice' })
      ),
      half('calibrate', 40, 'CALIBRATE', () =>
        app.go({ name: 'calibrate', from: 'title' })
      ),
      half('options', 407, 'OPTIONS', () => app.go({ name: 'options' })),
    ];
  }

  private play(): void {
    if (this.firstVisit) {
      this.app.go({
        name: 'play',
        spec: { kind: 'song', songId: SONGS[0].id, difficulty: 'easy' },
      });
    } else {
      this.app.go({ name: 'songs', mode: 'play' });
    }
  }

  private endless(): void {
    this.app.go({
      name: 'play',
      spec: { kind: 'endless', difficulty: this.app.progress.difficulty },
    });
  }

  protected controls(): Control[] {
    const { app } = this;
    if (app.tall) return this.tallControls(app.tall);
    const { palette } = this.song;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    const x = 452;
    const w = 310;
    const half = (w - 14) / 2;
    const wide = (
      id: string,
      y: number,
      label: string,
      note: string,
      go: () => void
    ) =>
      button({
        id,
        x,
        y,
        w,
        h: 58,
        label,
        note,
        ink,
        size: 25,
        onPress: this.choose(go),
      });
    return [
      button({
        id: 'play',
        x,
        y: 188,
        w,
        h: 78,
        label: this.firstVisit ? 'PLAY YOUR FIRST SONG' : 'PLAY',
        note: this.firstVisit
          ? 'Paper Lantern, the gentle one'
          : `${SONGS.length} records, 3 difficulties`,
        ink,
        primary: true,
        size: this.firstVisit ? 25 : 34,
        onPress: this.choose(() => this.play()),
      }),
      wide('tour', 282, 'THE TOUR', 'Three venues, three-song sets', () =>
        app.go({ name: 'tour' })
      ),
      wide('endless', 354, 'ENDLESS REMIX', 'One mix that never stops', () =>
        this.endless()
      ),
      wide('practice', 426, 'PRACTICE', 'Loop a section, slow it down', () =>
        app.go({ name: 'songs', mode: 'practice' })
      ),
      button({
        id: 'calibrate',
        x,
        y: 500,
        w: half,
        h: 46,
        label: 'CALIBRATE',
        ink,
        size: 18,
        onPress: this.choose(() =>
          app.go({ name: 'calibrate', from: 'title' })
        ),
      }),
      button({
        id: 'options',
        x: x + half + 14,
        y: 500,
        w: half,
        h: 46,
        label: 'OPTIONS',
        ink,
        size: 18,
        onPress: this.choose(() => app.go({ name: 'options' })),
      }),
    ];
  }

  update(dt: number): void {
    super.update(dt);
    this.app.jukebox.request(this.song.id);
    if (!getPlayerSettings().reducedMotion) this.spin += dt * 1.6;
  }

  private record(
    ctx: CanvasRenderingContext2D,
    kick: number,
    cx = 214,
    cy = 394,
    radius = 150
  ): void {
    const { palette } = this.song;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(radius / 150, radius / 150);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = palette.inkB;
    ctx.beginPath();
    ctx.arc(cx + 8, cy + 8, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.over;
    ctx.beginPath();
    ctx.arc(cx, cy, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,250,240,0.16)';
    ctx.lineWidth = 1.2;
    for (let r = 74; r < 146; r += 7) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // The sleeve art as the label, turning.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.spin);
    ctx.beginPath();
    ctx.arc(0, 0, 70, 0, Math.PI * 2);
    ctx.clip();
    this.app.covers.draw(ctx, this.song, -70, -70, 140, kick);
    ctx.restore();
    ctx.fillStyle = PAPER_WHITE;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** The upright poster: name, what is spinning, then the flyers. */
  private tallDraw(
    ctx: CanvasRenderingContext2D,
    height: number,
    kick: number
  ): void {
    const { palette } = this.song;
    sheet(ctx, palette.paper, height);
    ctx.fillStyle = palette.inkA;
    ctx.fillRect(0, 0, W, 14);
    ctx.fillRect(0, height - 70, W, 70);
    headline(ctx, 'RHYTHM', 400, 160, {
      size: 160,
      color: palette.over,
      ghost: palette.inkA,
      off: kick + 3,
      align: 'center',
      max: 720,
    });
    headline(ctx, 'CHALLENGE', 400, 270, {
      size: 118,
      color: palette.over,
      ghost: palette.inkB,
      off: kick + 3,
      align: 'center',
      max: 720,
    });
    ctx.fillStyle = palette.over;
    ctx.fillRect(100, 290, 600, 46);
    type(ctx, 'HIT EVERY BEAT ON TIME', 400, 324, {
      size: 32,
      weight: 900,
      color: PAPER_WHITE,
      align: 'center',
      max: 570,
    });

    type(ctx, 'NOW SPINNING', 400, 374, {
      size: 28,
      weight: 800,
      color: palette.over,
      align: 'center',
    });
    headline(ctx, this.song.title.toUpperCase(), 400, 420, {
      size: 48,
      color: palette.over,
      ghost: palette.inkA,
      align: 'center',
      max: 720,
    });
    type(ctx, `${this.song.artist}  /  ${this.song.style}`, 400, 456, {
      size: 28,
      color: palette.over,
      align: 'center',
      max: 720,
    });
    // The turntable takes whatever the taller phones leave over.
    const gap = height - 724 - 466;
    const radius = Math.min(190, gap / 2 - 12);
    if (radius >= 80) this.record(ctx, kick, 400, 466 + gap / 2, radius);

    const cleared = clearedSongs(this.app.progress).size;
    type(
      ctx,
      `FANS ${this.app.progress.fans.toLocaleString('en-US')}`,
      24,
      height - 26,
      { size: 30, weight: 900, color: PAPER_WHITE, max: 300 }
    );
    type(ctx, `RECORDS CLEARED ${cleared}/${SONGS.length}`, 776, height - 26, {
      size: 30,
      weight: 900,
      color: PAPER_WHITE,
      align: 'right',
      max: 440,
    });
    tooth(ctx, height);
  }

  protected draw(ctx: CanvasRenderingContext2D): void {
    const { palette } = this.song;
    const pulse = getPlayerSettings().reducedMotion
      ? 0
      : this.app.jukebox.pulse;
    const kick = 2 + pulse * 3;
    if (this.app.tall) {
      this.tallDraw(ctx, this.app.tall, kick);
      return;
    }
    sheet(ctx, palette.paper);
    ctx.fillStyle = palette.inkA;
    ctx.fillRect(0, 0, W, 14);
    ctx.fillRect(0, H - 34, W, 34);

    this.record(ctx, kick);

    headline(ctx, 'RHYTHM', 34, 104, {
      size: 104,
      color: palette.over,
      ghost: palette.inkA,
      off: kick + 2,
      max: 404,
    });
    headline(ctx, 'CHALLENGE', 34, 180, {
      size: 82,
      color: palette.over,
      ghost: palette.inkB,
      off: kick + 2,
      max: 404,
    });
    ctx.fillStyle = palette.over;
    ctx.fillRect(34, 194, 372, 28);
    type(ctx, 'HIT EVERY BEAT ON TIME', 220, 214, {
      size: 17,
      weight: 900,
      color: PAPER_WHITE,
      align: 'center',
      max: 350,
    });

    // Tonight's bill, top right.
    type(ctx, 'NOW SPINNING', 762, 60, {
      size: 13,
      weight: 800,
      color: palette.over,
      align: 'right',
    });
    headline(ctx, this.song.title.toUpperCase(), 762, 96, {
      size: 32,
      color: palette.over,
      ghost: palette.inkA,
      align: 'right',
      max: 300,
    });
    type(ctx, `${this.song.artist}  /  ${this.song.style}`, 762, 120, {
      size: 14,
      color: palette.over,
      align: 'right',
      max: 300,
    });

    const cleared = clearedSongs(this.app.progress).size;
    type(
      ctx,
      `FANS ${this.app.progress.fans.toLocaleString('en-US')}`,
      34,
      H - 12,
      { size: 15, weight: 900, color: PAPER_WHITE }
    );
    type(ctx, `RECORDS CLEARED ${cleared}/${SONGS.length}`, 180, H - 12, {
      size: 15,
      weight: 900,
      color: PAPER_WHITE,
    });
    type(
      ctx,
      this.app.touch ? 'Tap a flyer to go' : 'Arrows to pick, Enter to go',
      762,
      H - 12,
      { size: 14, color: PAPER_WHITE, align: 'right' }
    );
    tooth(ctx);
  }
}
