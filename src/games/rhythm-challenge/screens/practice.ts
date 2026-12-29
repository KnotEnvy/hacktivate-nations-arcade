/** Choose which stretch of a song to loop, and how slowly. */
import { DIFFICULTIES } from '../chart/types';
import { songById } from '../content/songs';
import { stocked } from '../render/cover';
import { headline, sheet, tooth, type, W } from '../render/print';
import { MenuScreen, type App } from './app';
import { button, card, stepper, type Control, type Ink } from './ui';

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

  protected controls(): Control[] {
    const { app } = this;
    const { palette, arrangement } = this.song;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    const step = Math.min(44, 420 / arrangement.length);
    const sections = arrangement.map((section, i) => {
      const c = {
        id: `section:${i}`,
        x: 34,
        y: 118 + i * step,
        w: 300,
        h: step - 8,
      };
      const control: Control = {
        ...c,
        onPress: this.choose(() => this.pickSection(i)),
        draw: (ctx, state) => {
          const on = i >= this.from && i <= this.to;
          const at = card(ctx, c, state, ink, on ? palette.over : '#fbf8f0');
          type(
            ctx,
            section.label.toUpperCase(),
            at.x + 14,
            at.y + c.h / 2 + 6,
            {
              size: 16,
              weight: 900,
              color: on ? '#fbf8f0' : palette.over,
            }
          );
        },
      };
      return control;
    });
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
        onAdjust: dir => {
          this.speed = Math.max(
            0,
            Math.min(SPEEDS.length - 1, this.speed + dir)
          );
          this.refresh();
        },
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
        onAdjust: dir => {
          const at = DIFFICULTIES.indexOf(difficulty);
          app.progress.difficulty = DIFFICULTIES[(at + dir + 3) % 3];
          app.saveProgress();
          this.refresh();
        },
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
        onPress: this.choose(() =>
          app.go({
            name: 'play',
            spec: {
              kind: 'practice',
              songId: this.songId,
              difficulty: app.progress.difficulty,
              from: this.from,
              to: this.to,
              rate: SPEEDS[this.speed],
            },
          })
        ),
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
