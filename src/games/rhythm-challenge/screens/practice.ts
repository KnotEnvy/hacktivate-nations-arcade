/** Choose which stretch of a song to loop, and how slowly. */
import { DIFFICULTIES } from '../chart/types';
import { songById } from '../content/songs';
import { stocked } from '../render/cover';
import { headline, sheet, tooth, type, W } from '../render/print';
import { MenuScreen, type App } from './app';
import { button, card, stepper, tile, type Control, type Ink } from './ui';

const SPEEDS = [0.5, 0.6, 0.7, 0.8, 0.9, 1];

export class PracticeScreen extends MenuScreen {
  readonly name = 'practice' as const;
  protected fallback = 'start';
  private from: number;
  private to: number;
  private speed = 3;

  constructor(
    app: App,
    private readonly songId: string
  ) {
    super(app);
    const chorus = this.song.arrangement.findIndex(
      s => s.kind === 'chorus' || s.kind === 'drop'
    );
    this.from = Math.max(0, chorus);
    this.to = this.from;
    this.refresh();
  }

  private get song() {
    return songById(this.songId);
  }

  protected leave(): void {
    this.app.go({ name: 'songs', mode: 'practice' });
  }

  private pickSection(index: number): void {
    // Below the range moves its start, anything else moves its end.
    if (index < this.from) this.from = index;
    else if (index > this.to) this.to = index;
    else this.from = this.to = index;
    this.refresh();
  }

  private slower(dir: -1 | 1): void {
    this.speed = Math.max(0, Math.min(SPEEDS.length - 1, this.speed + dir));
    this.refresh();
  }

  private chart(dir: -1 | 1): void {
    const { progress } = this.app;
    const at = DIFFICULTIES.indexOf(progress.difficulty);
    progress.difficulty = DIFFICULTIES[(at + dir + 3) % 3];
    this.app.saveProgress();
    this.refresh();
  }

  private loop(): void {
    this.app.go({
      name: 'play',
      spec: {
        kind: 'practice',
        songId: this.songId,
        difficulty: this.app.progress.difficulty,
        from: this.from,
        to: this.to,
        rate: SPEEDS[this.speed],
      },
    });
  }

  private section(
    i: number,
    label: string,
    c: { id: string; x: number; y: number; w: number; h: number },
    size: number
  ): Control {
    const { palette } = this.song;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    return {
      ...c,
      onPress: this.choose(() => this.pickSection(i)),
      draw: (ctx, state) => {
        const on = i >= this.from && i <= this.to;
        const at = card(ctx, c, state, ink, on ? palette.over : '#fbf8f0');
        type(
          ctx,
          label.toUpperCase(),
          at.x + 14,
          at.y + c.h / 2 + size * 0.36,
          {
            size,
            weight: 900,
            color: on ? '#fbf8f0' : palette.over,
            max: c.w - 28,
          }
        );
      },
    };
  }

  /** The upright page: sections in two columns, then speed and chart. */
  private tallControls(height: number): Control[] {
    const { app } = this;
    const { palette, arrangement } = this.song;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    const sections = arrangement.map((s, i) =>
      this.section(
        i,
        s.label,
        {
          id: `section:${i}`,
          x: 16 + (i % 2) * 390,
          y: 190 + Math.floor(i / 2) * 122,
          w: 378,
          h: 112,
        },
        34
      )
    );
    return [
      ...sections,
      tile({
        id: 'speed',
        x: 16,
        y: height - 396,
        w: 378,
        h: 112,
        label: 'SPEED',
        value: `${Math.round(SPEEDS[this.speed] * 100)}%`,
        ink,
        onAdjust: dir => this.slower(dir),
      }),
      tile({
        id: 'difficulty',
        x: 406,
        y: height - 396,
        w: 378,
        h: 112,
        label: 'CHART',
        value: app.progress.difficulty.toUpperCase(),
        ink,
        onAdjust: dir => this.chart(dir),
      }),
      button({
        id: 'start',
        x: 16,
        y: height - 272,
        w: 768,
        h: 130,
        label: 'LOOP IT',
        ink,
        primary: true,
        size: 58,
        onPress: this.choose(() => this.loop()),
      }),
      button({
        id: 'back',
        x: 16,
        y: height - 130,
        w: 240,
        h: 114,
        label: 'BACK',
        ink,
        size: 36,
        onPress: () => this.goBack(),
      }),
    ];
  }

  private tallDraw(ctx: CanvasRenderingContext2D, height: number): void {
    const song = this.song;
    const palette = stocked(song.palette, this.app.progress.stock);
    sheet(ctx, palette.paper, height);
    ctx.fillStyle = palette.inkA;
    ctx.fillRect(0, 0, W, 10);
    this.app.covers.draw(ctx, song, 624, 24, 150, 3);
    headline(ctx, song.title.toUpperCase(), 16, 76, {
      size: 58,
      color: palette.over,
      ghost: palette.inkA,
      max: 590,
    });
    const say = (text: string, y: number) =>
      type(ctx, text, 16, y, { size: 28, color: palette.over, max: 590 });
    say('Pick the sections to loop.', 122);
    say(
      `Never fails, keeps no score.  ${Math.round(song.bpm * SPEEDS[this.speed])} BPM`,
      160
    );
    tooth(ctx, height);
  }

  protected controls(): Control[] {
    const { app } = this;
    if (app.tall) return this.tallControls(app.tall);
    const { palette, arrangement } = this.song;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    const step = Math.min(44, 420 / arrangement.length);
    const sections = arrangement.map((section, i) =>
      this.section(
        i,
        section.label,
        {
          id: `section:${i}`,
          x: 34,
          y: 118 + i * step,
          w: 300,
          h: step - 8,
        },
        16
      )
    );
    const difficulty = app.progress.difficulty;
    return [
      ...sections,
      stepper({
        id: 'speed',
        x: 400,
        y: 300,
        w: 360,
        h: 50,
        label: 'SPEED',
        value: `${Math.round(SPEEDS[this.speed] * 100)}%`,
        ink,
        onAdjust: dir => this.slower(dir),
      }),
      stepper({
        id: 'difficulty',
        x: 400,
        y: 366,
        w: 360,
        h: 50,
        label: 'CHART',
        value: difficulty.toUpperCase(),
        ink,
        onAdjust: dir => this.chart(dir),
      }),
      button({
        id: 'start',
        x: 400,
        y: 446,
        w: 360,
        h: 66,
        label: 'LOOP IT',
        ink,
        primary: true,
        size: 30,
        onPress: this.choose(() => this.loop()),
      }),
      button({
        id: 'back',
        x: 34,
        y: 544,
        w: 120,
        h: 40,
        label: 'BACK',
        ink,
        size: 18,
        onPress: () => this.goBack(),
      }),
    ];
  }

  update(dt: number): void {
    super.update(dt);
    this.app.jukebox.request(null);
  }

  protected draw(ctx: CanvasRenderingContext2D): void {
    if (this.app.tall) {
      this.tallDraw(ctx, this.app.tall);
      return;
    }
    const song = this.song;
    const palette = stocked(song.palette, this.app.progress.stock);
    sheet(ctx, palette.paper);
    ctx.fillStyle = palette.inkA;
    ctx.fillRect(0, 0, W, 8);
    this.app.covers.draw(ctx, song, 480, 30, 200, 3);
    headline(ctx, song.title.toUpperCase(), 34, 62, {
      size: 42,
      color: palette.over,
      ghost: palette.inkA,
      max: 420,
    });
    type(
      ctx,
      'Pick the sections to loop. Never fails, keeps no score.',
      34,
      92,
      {
        size: 15,
        color: palette.over,
        max: 420,
      }
    );
    type(ctx, `${Math.round(song.bpm * SPEEDS[this.speed])} BPM`, 580, 268, {
      size: 18,
      weight: 900,
      color: palette.over,
      align: 'center',
    });
    tooth(ctx);
  }
}
