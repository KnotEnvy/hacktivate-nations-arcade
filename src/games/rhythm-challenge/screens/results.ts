/** The morning-after review: the grade stamped on the poster, then the sums. */
import { getPlayerSettings } from '@/lib/playerSettings';
import { Shake } from '@/games/shared/fx/juice';
import { STAMP } from '../audio/sfx';
import { SONGS, songById } from '../content/songs';
import { VENUES } from '../content/tour';
import type { Palette, SongDef } from '../content/types';
import { stocked } from '../render/cover';
import {
  H,
  headline,
  PAPER_WHITE,
  RED,
  sheet,
  star,
  tooth,
  type,
  W,
} from '../render/print';
import { starsFor, type Reward } from '../state/progress';
import { accuracy, gradeOf, isFullCombo, judged } from '../systems/score';
import { MenuScreen, type App, type Outcome } from './app';
import { button, type Control, type Ink } from './ui';

const STAMP_AT = 0.45;
const SPREAD = 0.135;
const BINS = 21;

export class ResultsScreen extends MenuScreen {
  readonly name = 'results' as const;
  protected fallback = 'next';
  private readonly shake = new Shake(12, 0.012, 2.6);
  private stamped = false;

  constructor(
    app: App,
    private readonly outcome: Outcome,
    private readonly reward: Reward | null
  ) {
    super(app);
    // A strike still coming in must not press a button.
    this.quiet = 0.9;
    this.refresh();
  }

  private get song(): SongDef {
    const { spec } = this.outcome;
    return spec.kind === 'endless'
      ? songById(this.app.progress.lastSong)
      : songById(spec.songId);
  }

  private get gig() {
    const { spec } = this.outcome;
    return spec.kind === 'song' ? spec.gig : undefined;
  }

  /** Average accuracy of the set, once its third song is done. */
  private get setAccuracy(): number | null {
    const gig = this.gig;
    if (!gig || gig.index < 2) return null;
    const all = [...gig.accuracies, accuracy(this.outcome.tally)];
    return all.reduce((a, b) => a + b, 0) / all.length;
  }

  protected controls(): Control[] {
    const { app } = this;
    const { spec } = this.outcome;
    const { palette } = this.song;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    const { tall } = app;
    const make = (
      id: string,
      x: number,
      label: string,
      primary: boolean,
      go: () => void
    ) => {
      // Upright: the way on across the page, the other two side by side.
      const box = !tall
        ? { x, y: 530, w: 238, h: 52 }
        : x === 18
          ? { x: 16, y: tall - 252, w: 768, h: 114 }
          : { x: x === 281 ? 16 : 406, y: tall - 128, w: 378, h: 114 };
      return button({
        id,
        ...box,
        label,
        ink,
        primary,
        size: tall ? (x === 18 ? 48 : 32) : 21,
        onPress: this.choose(go),
      });
    };

    const retry = () => app.go({ name: 'play', spec });
    const end = make('end', 544, 'CALL IT A NIGHT', false, () => app.endRun());

    if (spec.kind === 'endless') {
      return [
        make('next', 18, 'GO AGAIN', true, retry),
        make('songs', 281, 'FRONT DOOR', false, () =>
          app.go({ name: 'title' })
        ),
        end,
      ];
    }
    if (spec.kind === 'song' && spec.gig) {
      const gig = spec.gig;
      const venue = VENUES.find(v => v.id === gig.venueId) ?? VENUES[0];
      const last = gig.index >= 2;
      return [
        make('next', 18, last ? 'BACK ON TOUR' : 'NEXT SONG', true, () =>
          last
            ? app.go({ name: 'tour' })
            : app.go({
                name: 'play',
                spec: {
                  ...spec,
                  songId: venue.songs[gig.index + 1],
                  gig: {
                    venueId: gig.venueId,
                    index: gig.index + 1,
                    accuracies: [
                      ...gig.accuracies,
                      accuracy(this.outcome.tally),
                    ],
                  },
                },
              })
        ),
        make('retry', 281, 'PLAY IT AGAIN', false, retry),
        end,
      ];
    }
    return [
      make('next', 18, 'PICK ANOTHER', true, () =>
        app.go({ name: 'songs', mode: 'play' })
      ),
      make('retry', 281, 'PLAY IT AGAIN', false, retry),
      end,
    ];
  }

  update(dt: number): void {
    super.update(dt);
    this.shake.update(dt);
    this.app.jukebox.request(this.time > 1.4 ? this.song.id : null);
    if (!this.stamped && this.time >= STAMP_AT) {
      this.stamped = true;
      this.app.rig.sfx(STAMP, 1);
      this.shake.add(0.55);
    }
  }

  private count(
    ctx: CanvasRenderingContext2D,
    palette: Palette,
    y: number,
    label: string,
    value: number,
    total: number,
    color: string
  ): void {
    type(ctx, label, 34, y, { size: 16, weight: 900, color: palette.over });
    const width = 170;
    ctx.fillStyle = PAPER_WHITE;
    ctx.fillRect(136, y - 14, width, 17);
    ctx.fillStyle = color;
    const grow = Math.min(1, this.time / 0.6);
    ctx.fillRect(136, y - 14, (width * value * grow) / Math.max(1, total), 17);
    headline(ctx, String(value), 376, y + 2, {
      size: 24,
      color: palette.over,
      align: 'right',
    });
  }

  private histogram(
    ctx: CanvasRenderingContext2D,
    palette: Palette,
    x: number,
    y: number,
    width: number,
    size = 13
  ): void {
    const bins = new Array<number>(BINS).fill(0);
    for (const d of this.outcome.tally.deltas) {
      const k = Math.round(((d / SPREAD + 1) / 2) * (BINS - 1));
      bins[Math.max(0, Math.min(BINS - 1, k))]++;
    }
    const most = Math.max(1, ...bins);
    const bar = width / BINS;
    bins.forEach((n, i) => {
      const h = (n / most) * 58;
      ctx.fillStyle =
        Math.abs(i - (BINS - 1) / 2) <= 3 ? palette.inkA : palette.inkB;
      ctx.fillRect(x + i * bar, y - h, bar - 2, h);
    });
    ctx.fillStyle = palette.over;
    ctx.fillRect(x, y, width, 2);
    ctx.fillRect(x + width / 2 - 1.5, y - 66, 2, 72);
    const under = y + size + 7;
    type(ctx, `EARLY ${this.outcome.tally.early}`, x, under, {
      size,
      weight: 900,
      color: palette.over,
    });
    type(ctx, 'ON THE BEAT', x + width / 2, under, {
      size,
      color: palette.over,
      align: 'center',
    });
    type(ctx, `LATE ${this.outcome.tally.late}`, x + width, under, {
      size,
      weight: 900,
      color: palette.over,
      align: 'right',
    });
  }

  private gradeStamp(
    ctx: CanvasRenderingContext2D,
    palette: Palette,
    grade: string,
    cx = 590,
    cy = 188,
    /** The upright page prints the stamp's two small lines larger. */
    tall = false
  ): void {
    if (this.time < STAMP_AT - 0.14) return;
    const settle = Math.max(0, STAMP_AT - this.time) / 0.14;
    const scale = getPlayerSettings().reducedMotion ? 1 : 1 + settle * 1.6;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.12);
    const grow = tall ? scale * 1.3 : scale;
    ctx.scale(grow, grow);
    ctx.globalAlpha = 1 - settle * 0.6;
    ctx.strokeStyle = palette.over;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 112, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 99, 0, Math.PI * 2);
    ctx.stroke();
    headline(ctx, grade, 0, 40, {
      size: grade.length > 1 ? 122 : 138,
      color: palette.over,
      ghost: palette.inkA,
      off: 7,
      align: 'center',
    });
    type(ctx, 'GRADE', 0, tall ? -58 : -62, {
      size: tall ? 22 : 16,
      weight: 900,
      color: palette.over,
      align: 'center',
    });
    type(
      ctx,
      isFullCombo(this.outcome.tally) ? 'FULL COMBO' : 'HOUSE VERDICT',
      0,
      tall ? 72 : 76,
      {
        size: tall ? 22 : 15,
        weight: 900,
        color: palette.over,
        align: 'center',
        max: 170,
      }
    );
    ctx.restore();
  }

  /** The upright review: sums down the page, the news above the buttons. */
  private tallDraw(ctx: CanvasRenderingContext2D, height: number): void {
    const { outcome, app } = this;
    const { spec, tally } = outcome;
    const song = this.song;
    const palette = stocked(song.palette, app.progress.stock);
    const total = judged(tally);
    const ink = palette.over;
    // A taller phone opens the gaps between the blocks.
    const gap = Math.floor((height - 1200) / 4);
    sheet(ctx, palette.paper, height);
    ctx.save();
    ctx.beginPath();
    ctx.arc(640, 300, 236, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.14;
    app.covers.draw(ctx, song, 400, 60, 480, 8, null);
    ctx.restore();
    ctx.save();
    this.shake.apply(ctx);

    const endless = spec.kind === 'endless';
    headline(
      ctx,
      endless ? 'THE MIX STOPPED' : song.title.toUpperCase(),
      24,
      76,
      { size: 62, color: ink, ghost: palette.inkA, max: 750 }
    );
    const sub = endless
      ? `${spec.difficulty.toUpperCase()}  /  reached remix ${outcome.blocks}`
      : `${song.artist}  /  ${spec.difficulty.toUpperCase()}`;
    type(ctx, sub, 24, 118, { size: 30, weight: 800, color: ink, max: 750 });

    const label = (text: string, y: number) =>
      type(ctx, text, 24, y, { size: 28, weight: 800, color: ink });
    label('ACCURACY', 168);
    headline(ctx, `${accuracy(tally).toFixed(1)}%`, 24, 250, {
      size: 92,
      color: ink,
      ghost: palette.inkB,
      max: 400,
    });
    label('SCORE', 292);
    headline(ctx, Math.round(tally.score).toLocaleString('en-US'), 24, 356, {
      size: 70,
      color: ink,
      max: 380,
    });
    if (this.reward?.newBest && !endless) {
      ctx.fillStyle = ink;
      ctx.fillRect(24, 366, 190, 42);
      type(ctx, 'NEW BEST', 119, 398, {
        size: 30,
        weight: 900,
        color: PAPER_WHITE,
        align: 'center',
      });
    }
    this.gradeStamp(ctx, palette, gradeOf(tally), 614, 268, true);

    const grow = Math.min(1, this.time / 0.6);
    const counts = [
      ['PERFECT', tally.perfect, ink],
      ['GREAT', tally.great, palette.inkA],
      ['GOOD', tally.good, palette.inkB],
      ['MISS', tally.miss, RED],
    ] as const;
    counts.forEach(([name, value, color], i) => {
      const y = 452 + gap + i * 46;
      type(ctx, name, 24, y, { size: 30, weight: 900, color: ink });
      ctx.fillStyle = PAPER_WHITE;
      ctx.fillRect(188, y - 27, 480, 32);
      ctx.fillStyle = color;
      ctx.fillRect(188, y - 27, (480 * value * grow) / Math.max(1, total), 32);
      headline(ctx, String(value), 776, y + 3, {
        size: 40,
        color: ink,
        align: 'right',
        max: 96,
      });
    });
    const combo = 636 + gap;
    type(ctx, `BEST COMBO ${tally.maxCombo}`, 24, combo, {
      size: 30,
      weight: 900,
      color: ink,
    });
    type(ctx, `STRAY STRIKES ${tally.strays}`, 776, combo, {
      size: 30,
      weight: 900,
      color: ink,
      align: 'right',
    });
    this.histogram(ctx, palette, 24, 722 + gap * 2, 752, 28);
    ctx.restore();

    // What was earned and what comes next, in the room above the buttons.
    const lines: string[] = [];
    if (this.reward) {
      lines.push(`+${this.reward.fans} fans`, ...this.reward.unlocked);
    }
    const set = this.setAccuracy;
    const gig = this.gig;
    const top = 774 + gap * 3;
    const bottom = height - 268;
    ctx.fillStyle = PAPER_WHITE;
    ctx.fillRect(16, top, 768, bottom - top);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(16, top, 768, bottom - top);
    ctx.stroke();
    let y = top + 40;
    const line = (text: string, weight = 700) => {
      type(ctx, text, 36, y, { size: 30, weight, color: ink, max: 728 });
      y += 37;
    };
    if (set !== null && gig) {
      const venue = VENUES.find(v => v.id === gig.venueId) ?? VENUES[0];
      for (let i = 0; i < 3; i++) {
        star(ctx, 652 + i * 46, y - 11, 19, i < starsFor(set), ink);
      }
      type(ctx, `${venue.name.toUpperCase()}: ${set.toFixed(1)}%`, 36, y, {
        size: 30,
        weight: 900,
        color: ink,
        max: 580,
      });
      y += 37;
    }
    const fit = Math.max(1, Math.floor((bottom - y - 30) / 37) + 1);
    for (const text of lines.slice(0, Math.max(0, fit - 1))) line(text);
    line(this.next(), 800);
    tooth(ctx, height);
  }

  protected draw(ctx: CanvasRenderingContext2D): void {
    if (this.app.tall) {
      this.tallDraw(ctx, this.app.tall);
      return;
    }
    const { outcome, app } = this;
    const { spec, tally } = outcome;
    const song = this.song;
    const palette = stocked(song.palette, app.progress.stock);
    const total = judged(tally);
    sheet(ctx, palette.paper);
    ctx.save();
    ctx.beginPath();
    ctx.arc(640, 260, 236, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.14;
    app.covers.draw(ctx, song, 400, 20, 480, 8, null);
    ctx.restore();
    ctx.save();
    this.shake.apply(ctx);

    const endless = spec.kind === 'endless';
    headline(
      ctx,
      endless ? 'THE MIX STOPPED' : song.title.toUpperCase(),
      34,
      62,
      { size: 46, color: palette.over, ghost: palette.inkA, max: 420 }
    );
    const sub = endless
      ? `${spec.difficulty.toUpperCase()}  /  reached remix ${outcome.blocks}`
      : `${song.artist}  /  ${spec.difficulty.toUpperCase()}`;
    type(ctx, sub, 34, 88, { size: 15, weight: 800, color: palette.over });

    type(ctx, 'ACCURACY', 34, 128, {
      size: 13,
      weight: 800,
      color: palette.over,
    });
    headline(ctx, `${accuracy(tally).toFixed(1)}%`, 34, 180, {
      size: 58,
      color: palette.over,
      ghost: palette.inkB,
    });
    type(ctx, 'SCORE', 246, 128, {
      size: 13,
      weight: 800,
      color: palette.over,
    });
    headline(ctx, Math.round(tally.score).toLocaleString('en-US'), 246, 172, {
      size: 42,
      color: palette.over,
      max: 140,
    });
    if (this.reward?.newBest && !endless) {
      ctx.fillStyle = palette.over;
      ctx.fillRect(246, 180, 96, 21);
      type(ctx, 'NEW BEST', 294, 196, {
        size: 13,
        weight: 900,
        color: PAPER_WHITE,
        align: 'center',
      });
    }

    this.count(
      ctx,
      palette,
      230,
      'PERFECT',
      tally.perfect,
      total,
      palette.over
    );
    this.count(ctx, palette, 256, 'GREAT', tally.great, total, palette.inkA);
    this.count(ctx, palette, 282, 'GOOD', tally.good, total, palette.inkB);
    this.count(ctx, palette, 308, 'MISS', tally.miss, total, RED);
    type(ctx, `BEST COMBO ${tally.maxCombo}`, 34, 336, {
      size: 15,
      weight: 900,
      color: palette.over,
    });
    type(ctx, `STRAY STRIKES ${tally.strays}`, 376, 336, {
      size: 15,
      weight: 900,
      color: palette.over,
      align: 'right',
    });

    this.histogram(ctx, palette, 34, 428, 342);
    this.gradeStamp(ctx, palette, gradeOf(tally));
    ctx.restore();
    this.news(ctx, palette);
    tooth(ctx);
  }

  /** What was earned and what comes next. */
  private news(ctx: CanvasRenderingContext2D, palette: Palette): void {
    const lines: string[] = [];
    if (this.reward) {
      lines.push(`+${this.reward.fans} fans`, ...this.reward.unlocked);
    }
    const set = this.setAccuracy;
    const gig = this.gig;
    // The card is only as tall as its news; a finished set needs a taller head.
    const done = set !== null;
    const shown = lines.slice(0, done ? 3 : 4);
    const height = 60 + (done ? 62 : 30) + shown.length * 22;
    const top = 512 - height;
    ctx.fillStyle = PAPER_WHITE;
    ctx.fillRect(424, top, 340, height);
    ctx.strokeStyle = palette.over;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.rect(424, top, 340, height);
    ctx.stroke();
    let y = top + 26;
    if (set !== null && gig) {
      const venue = VENUES.find(v => v.id === gig.venueId) ?? VENUES[0];
      type(ctx, `${venue.name.toUpperCase()}: SET DONE`, 440, y, {
        size: 16,
        weight: 900,
        color: palette.over,
        max: 310,
      });
      for (let i = 0; i < 3; i++) {
        star(ctx, 456 + i * 36, y + 26, 15, i < starsFor(set), palette.over);
      }
      type(ctx, `${set.toFixed(1)}% across the set`, 572, y + 32, {
        size: 14,
        color: palette.over,
        max: 180,
      });
      y += 62;
    } else {
      type(
        ctx,
        gig ? `SET: SONG ${gig.index + 1} OF 3` : 'WHAT YOU EARNED',
        440,
        y,
        { size: 16, weight: 900, color: palette.over }
      );
      y += 30;
    }
    for (const line of shown) {
      type(ctx, line, 440, y, { size: 15, color: palette.over, max: 312 });
      y += 22;
    }
    type(ctx, this.next(), 440, 500, {
      size: 14,
      weight: 800,
      color: palette.over,
      max: 312,
    });
    ctx.fillStyle = palette.inkA;
    ctx.fillRect(0, H - 6, W, 6);
  }

  private next(): string {
    const { tally, spec } = this.outcome;
    const a = accuracy(tally);
    if (spec.kind === 'endless') {
      return `Best mix: remix ${this.app.progress.endlessBlocks}. Go further.`;
    }
    if (a >= 95 && spec.difficulty !== 'hard') {
      return `Too comfortable: try ${spec.difficulty === 'easy' ? 'NORMAL' : 'HARD'}.`;
    }
    if (a < 70) return 'PRACTICE lets you loop the hard part slowly.';
    const left = SONGS.filter(
      s => !this.app.progress.records[`${s.id}:${spec.difficulty}`]
    ).length;
    if (left) return `${left} records still unplayed on ${spec.difficulty}.`;
    return tally.miss ? 'Next: a full combo.' : 'Next: every strike PERFECT.';
  }
}
