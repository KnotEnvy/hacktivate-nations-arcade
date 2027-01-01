/** The record crate: pick a song, hear its hook, set the rules. */
import { getPlayerSettings } from '@/lib/playerSettings';
import { DIFFICULTIES, type Difficulty } from '../chart/types';
import { compileSong } from '../content/compile';
import { SONGS, songById } from '../content/songs';
import type { SongDef } from '../content/types';
import {
  headline,
  PAPER_WHITE,
  sheet,
  star,
  tooth,
  type,
  W,
} from '../render/print';
import { CLEARS_TO_UNLOCK, recordKey, songUnlocked } from '../state/progress';
import { GRADES, scoreMultiplier } from '../systems/score';
import type { Timing } from '../systems/judge';
import { MenuScreen, type App } from './app';
import {
  button,
  card,
  stepper,
  tile,
  type Control,
  type ControlState,
  type Ink,
} from './ui';

const ROW_TOP = 62;
const ROW_STEP = 52;
const TIMINGS: Timing[] = ['relaxed', 'standard', 'strict'];

const lengths = new Map<string, string>();

export function songLength(song: SongDef): string {
  let text = lengths.get(song.id);
  if (!text) {
    const seconds = Math.round(compileSong(song).end);
    text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    lengths.set(song.id, text);
  }
  return text;
}

export class SongScreen extends MenuScreen {
  readonly name = 'songs' as const;
  private selected: string;

  constructor(
    app: App,
    private readonly mode: 'play' | 'practice'
  ) {
    super(app);
    const last = app.progress.lastSong;
    this.selected = songUnlocked(app.progress, last) ? last : SONGS[0].id;
    this.fallback = `song:${this.selected}`;
    this.refresh();
  }

  private get song(): SongDef {
    return songById(this.selected);
  }

  private start(): void {
    const { app, selected } = this;
    if (!songUnlocked(app.progress, selected)) return;
    app.progress.lastSong = selected;
    app.saveProgress();
    if (this.mode === 'practice') {
      app.go({ name: 'practice', songId: selected });
    } else {
      app.go({
        name: 'play',
        spec: {
          kind: 'song',
          songId: selected,
          difficulty: app.progress.difficulty,
        },
      });
    }
  }

  private pick(id: string): void {
    if (this.selected === id) return;
    this.selected = id;
    this.refresh();
  }

  private difficulty(d: Difficulty): void {
    this.app.progress.difficulty = d;
    this.app.saveProgress();
    this.refresh();
  }

  protected leave(): void {
    this.app.go({ name: 'title' });
  }

  private ink(): Ink {
    return { over: this.song.palette.over, accent: this.song.palette.inkA };
  }

  /** A record in the crate: how it is focused, picked and put on. */
  private record(song: SongDef, c: Omit<Control, 'draw'>) {
    const { app } = this;
    return {
      ...c,
      onFocus: () => this.pick(song.id),
      onPress: () => {
        // First touch picks it out, the second puts it on.
        if (this.selected === song.id) this.choose(() => this.start())();
        else {
          this.pick(song.id);
          app.rig.sfx({
            layers: [{ wave: 'triangle', freq: 660, decay: 0.04, gain: 0.14 }],
          });
        }
      },
    };
  }

  private row(song: SongDef, index: number): Control {
    const { app } = this;
    const c = {
      id: `song:${song.id}`,
      x: 18,
      y: ROW_TOP + index * ROW_STEP,
      w: 352,
      h: 46,
    };
    const open = songUnlocked(app.progress, song.id);
    return {
      ...this.record(song, c),
      draw: (ctx: CanvasRenderingContext2D, state: ControlState) => {
        const chosen = this.selected === song.id;
        const { palette } = song;
        const at = card(
          ctx,
          c,
          { ...state, focused: state.focused || chosen },
          this.ink(),
          chosen ? palette.paper : PAPER_WHITE,
          state.focused
        );
        this.app.covers.draw(ctx, song, at.x + 3, at.y + 3, 40, 1);
        type(ctx, song.title.toUpperCase(), at.x + 52, at.y + 21, {
          size: 17,
          weight: 900,
          color: palette.over,
          max: 222,
        });
        const sub = open
          ? `${song.style}  /  ${song.bpm} BPM`
          : `Clear ${CLEARS_TO_UNLOCK} songs to unlock`;
        type(ctx, sub, at.x + 52, at.y + 38, {
          size: 13,
          color: palette.over,
          max: 222,
        });
        const record =
          app.progress.records[recordKey(song.id, app.progress.difficulty)];
        if (!open) {
          this.lock(ctx, at.x + c.w - 30, at.y + 23, palette.over);
        } else if (record) {
          headline(ctx, GRADES[record.grade], at.x + c.w - 30, at.y + 34, {
            size: 30,
            color: palette.over,
            ghost: palette.inkA,
            align: 'center',
          });
          if (record.fullCombo) {
            star(ctx, at.x + c.w - 62, at.y + 23, 8, true, palette.inkA);
          }
        }
      },
    };
  }

  private lock(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string
  ): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x, y - 4, 7, Math.PI, Math.PI * 2);
    ctx.lineTo(x + 7, y + 2);
    ctx.moveTo(x - 7, y - 4);
    ctx.lineTo(x - 7, y + 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(x - 11, y, 22, 15);
  }

  /** The crate as three by three sleeves. */
  private sleeve(song: SongDef, index: number, h: number): Control {
    const { app } = this;
    const c = {
      id: `song:${song.id}`,
      x: 16 + (index % 3) * 260,
      y: 90 + Math.floor(index / 3) * (h + 10),
      w: 248,
      h,
    };
    const open = songUnlocked(app.progress, song.id);
    return {
      ...this.record(song, c),
      draw: (ctx, state) => {
        const chosen = this.selected === song.id;
        const { palette } = song;
        const at = card(
          ctx,
          c,
          { ...state, focused: state.focused || chosen },
          this.ink(),
          chosen ? palette.paper : PAPER_WHITE,
          state.focused
        );
        const art = h - 56;
        const left = at.x + (c.w - art) / 2;
        this.app.covers.draw(ctx, song, left, at.y + 8, art, 2);
        type(ctx, song.title.toUpperCase(), at.x + c.w / 2, at.y + h - 14, {
          size: 30,
          weight: 900,
          color: palette.over,
          align: 'center',
          max: c.w - 16,
        });
        const record =
          app.progress.records[recordKey(song.id, app.progress.difficulty)];
        const corner = { x: at.x + c.w - 36, y: at.y + 36 };
        if (!open || record) {
          ctx.fillStyle = PAPER_WHITE;
          ctx.fillRect(corner.x - 30, corner.y - 30, 60, 60);
        }
        if (!open) {
          this.lock(ctx, corner.x, corner.y - 2, palette.over);
        } else if (record) {
          headline(ctx, GRADES[record.grade], corner.x, corner.y + 16, {
            size: 46,
            color: palette.over,
            ghost: palette.inkA,
            align: 'center',
            max: 56,
          });
          if (record.fullCombo) {
            star(ctx, at.x + 32, at.y + 36, 20, true, palette.inkA);
          }
        }
      },
    };
  }

  private level(d: Difficulty, c: Omit<Control, 'draw'>, tall: boolean) {
    const { app } = this;
    const { palette } = this.song;
    const ink = this.ink();
    const on = app.progress.difficulty === d;
    return {
      ...c,
      onPress: this.choose(() => this.difficulty(d)),
      draw: (ctx: CanvasRenderingContext2D, state: ControlState) => {
        const at = card(ctx, c, state, ink, on ? palette.over : PAPER_WHITE);
        const color = on ? PAPER_WHITE : palette.over;
        type(ctx, d.toUpperCase(), at.x + c.w / 2, at.y + (tall ? 52 : 21), {
          size: tall ? 40 : 17,
          weight: 900,
          color,
          align: 'center',
        });
        const level = this.song.level[d];
        const step = tall ? 20 : 9.5;
        for (let k = 0; k < 10; k++) {
          ctx.fillStyle = color;
          ctx.globalAlpha = k < level ? 1 : 0.22;
          ctx.fillRect(
            at.x + (tall ? (c.w - step * 10) / 2 : 14) + k * step,
            at.y + (tall ? 72 : 28),
            tall ? 15 : 7,
            tall ? 20 : 8
          );
        }
        ctx.globalAlpha = 1;
      },
    };
  }

  /** Sleeve height: the crate gives way to the rows below it. */
  private sleeveHeight(height: number): number {
    return Math.min(260, Math.floor((height - 636) / 3));
  }

  private change(apply: () => void): void {
    apply();
    this.app.saveSettings();
    this.app.rig.sfx({
      layers: [{ wave: 'triangle', freq: 784, decay: 0.04, gain: 0.14 }],
    });
    this.refresh();
  }

  private tallControls(height: number): Control[] {
    const { app } = this;
    const ink = this.ink();
    const mods = app.settings.mods;
    const h = this.sleeveHeight(height);
    const controls = SONGS.map((s, i) => this.sleeve(s, i, h));
    DIFFICULTIES.forEach((d, i) => {
      const c = {
        id: `diff:${d}`,
        x: 16 + i * 260,
        y: height - 394,
        w: 248,
        h: 112,
      };
      controls.push(this.level(d, c, true));
    });
    if (this.mode === 'play') {
      const rule = (
        id: string,
        i: number,
        label: string,
        value: string,
        onAdjust: (dir: -1 | 1) => void
      ) =>
        tile({
          id,
          x: 16 + i * 194,
          y: height - 270,
          w: 186,
          h: 112,
          label,
          value,
          ink,
          arrows: false,
          onAdjust,
        });
      const flag = (id: 'mirror' | 'fade' | 'noFail', i: number, l: string) =>
        rule(id, i, l, mods[id] ? 'ON' : 'OFF', () =>
          this.change(() => (mods[id] = !mods[id]))
        );
      controls.push(
        rule('timing', 0, 'TIMING', mods.timing.toUpperCase(), dir =>
          this.change(() => this.timing(dir))
        ),
        flag('noFail', 1, 'NO-FAIL'),
        flag('mirror', 2, 'MIRROR'),
        flag('fade', 3, 'FADE')
      );
    }
    controls.push(
      button({
        id: 'back',
        x: 16,
        y: height - 146,
        w: 150,
        h: 130,
        label: 'BACK',
        ink,
        size: 36,
        onPress: () => this.goBack(),
      }),
      tile({
        id: 'speed',
        x: 178,
        y: height - 146,
        w: 290,
        h: 130,
        label: 'NOTE SPEED',
        value: String(app.settings.speed),
        ink,
        onAdjust: dir => this.change(() => this.faster(dir)),
      })
    );
    if (songUnlocked(app.progress, this.selected)) {
      controls.push(
        button({
          id: 'start',
          x: 480,
          y: height - 146,
          w: 304,
          h: 130,
          label: this.mode === 'practice' ? 'SECTIONS' : 'PLAY',
          ink,
          primary: true,
          size: this.mode === 'practice' ? 46 : 58,
          onPress: this.choose(() => this.start()),
        })
      );
    }
    return controls;
  }

  private timing(dir: -1 | 1): void {
    const mods = this.app.settings.mods;
    const at = TIMINGS.indexOf(mods.timing);
    mods.timing = TIMINGS[(at + dir + 3) % 3];
  }

  private faster(dir: -1 | 1): void {
    const { settings } = this.app;
    settings.speed = Math.max(1, Math.min(10, settings.speed + dir));
  }

  private tallDraw(ctx: CanvasRenderingContext2D, height: number): void {
    const song = this.song;
    const { palette } = song;
    const pulse = getPlayerSettings().reducedMotion
      ? 0
      : this.app.jukebox.pulse;
    sheet(ctx, palette.paper, height);
    ctx.fillStyle = palette.inkA;
    ctx.fillRect(0, 0, W, 10);
    headline(
      ctx,
      this.mode === 'practice' ? 'PRACTICE WHAT?' : 'PICK A RECORD',
      16,
      68,
      { size: 56, color: palette.over, ghost: palette.inkA, max: 768 }
    );

    // The chosen record's notes, between the crate and the rules.
    const top = 90 + 3 * (this.sleeveHeight(height) + 10);
    const room = height - 394 - top;
    const sleeve = room >= 200 ? Math.min(230, room - 20) : 0;
    const x = sleeve ? sleeve + 40 : 16;
    const max = 784 - x;
    let y = top + (room - 124) / 2 + 36;
    if (sleeve) {
      const art = top + (room - sleeve) / 2;
      this.app.covers.draw(ctx, song, 16, art, sleeve, 2 + pulse * 5);
    }
    const difficulty = this.app.progress.difficulty;
    const record = this.app.progress.records[recordKey(song.id, difficulty)];
    const open = songUnlocked(this.app.progress, song.id);
    headline(ctx, song.title.toUpperCase(), x, y, {
      size: 46,
      color: palette.over,
      ghost: palette.inkA,
      max,
    });
    type(
      ctx,
      `${song.style} / ${song.bpm} BPM / ${songLength(song)} / Key of ${song.key} ${song.mode}`,
      x,
      (y += 42),
      { size: 28, color: palette.over, max }
    );
    const best = record
      ? `BEST ${record.score.toLocaleString('en-US')}  /  ${record.accuracy.toFixed(1)}%  /  ${GRADES[record.grade]}${record.fullCombo ? ' FC' : ''}`
      : open
        ? 'Not played yet on this difficulty.'
        : `Clear ${CLEARS_TO_UNLOCK} songs to unlock`;
    type(ctx, best, x, (y += 40), {
      size: 30,
      weight: 800,
      color: palette.over,
      max,
    });

    if (this.mode === 'practice') {
      type(ctx, 'Practice never fails and keeps no score.', 400, height - 204, {
        size: 30,
        color: palette.over,
        align: 'center',
        max: 760,
      });
    } else {
      const times = scoreMultiplier(this.app.settings.mods);
      if (times !== 1) {
        type(ctx, `Score x${times.toFixed(2)}`, 784, 58, {
          size: 30,
          weight: 800,
          color: palette.over,
          align: 'right',
        });
      }
    }
    tooth(ctx, height);
  }

  protected controls(): Control[] {
    const { app } = this;
    if (app.tall) return this.tallControls(app.tall);
    const ink = this.ink();
    const mods = app.settings.mods;
    const controls = SONGS.map((s, i) => this.row(s, i));

    DIFFICULTIES.forEach((d, i) => {
      const c = { id: `diff:${d}`, x: 392 + i * 130, y: 352, w: 122, h: 44 };
      controls.push(this.level(d, c, false));
    });

    const flag = (
      id: 'mirror' | 'fade' | 'noFail',
      label: string,
      x: number,
      y: number
    ) =>
      stepper({
        id,
        x,
        y,
        w: 188,
        h: 32,
        label,
        value: mods[id] ? 'ON' : 'OFF',
        ink,
        onAdjust: () => this.change(() => (mods[id] = !mods[id])),
      });

    if (this.mode === 'play') {
      controls.push(
        stepper({
          id: 'timing',
          x: 392,
          y: 430,
          w: 188,
          h: 32,
          label: 'TIMING',
          value: mods.timing.toUpperCase(),
          ink,
          onAdjust: dir => this.change(() => this.timing(dir)),
        }),
        flag('noFail', 'NO-FAIL', 590, 430),
        flag('mirror', 'MIRROR', 392, 470),
        flag('fade', 'FADE', 590, 470)
      );
    }

    controls.push(
      button({
        id: 'back',
        x: 18,
        y: 544,
        w: 120,
        h: 40,
        label: 'BACK',
        ink,
        size: 18,
        onPress: () => this.goBack(),
      }),
      stepper({
        id: 'speed',
        x: 150,
        y: 544,
        w: 220,
        h: 40,
        label: 'NOTE SPEED',
        value: String(app.settings.speed),
        ink,
        onAdjust: dir => this.change(() => this.faster(dir)),
      })
    );

    if (songUnlocked(app.progress, this.selected)) {
      controls.push(
        button({
          id: 'start',
          x: 392,
          y: 520,
          w: 386,
          h: 62,
          label: this.mode === 'practice' ? 'CHOOSE SECTION' : 'PLAY',
          ink,
          primary: true,
          size: 30,
          onPress: this.choose(() => this.start()),
        })
      );
    }
    return controls;
  }

  update(dt: number): void {
    super.update(dt);
    this.app.jukebox.request(this.selected);
  }

  protected draw(ctx: CanvasRenderingContext2D): void {
    if (this.app.tall) {
      this.tallDraw(ctx, this.app.tall);
      return;
    }
    const song = this.song;
    const { palette } = song;
    const pulse = getPlayerSettings().reducedMotion
      ? 0
      : this.app.jukebox.pulse;
    sheet(ctx, palette.paper);
    ctx.fillStyle = palette.inkA;
    ctx.fillRect(0, 0, W, 8);

    headline(
      ctx,
      this.mode === 'practice' ? 'PRACTICE WHAT?' : 'PICK A RECORD',
      18,
      46,
      { size: 34, color: palette.over, ghost: palette.inkA }
    );

    // The sleeve.
    ctx.fillStyle = palette.inkB;
    ctx.fillRect(400, 28, 214, 214);
    this.app.covers.draw(ctx, song, 392, 20, 214, 2 + pulse * 5);
    ctx.strokeStyle = palette.over;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.rect(392, 20, 214, 214);
    ctx.stroke();

    // Sleeve notes beside it.
    let y = 46;
    for (const word of song.title.toUpperCase().split(' ')) {
      headline(ctx, word, 626, y, {
        size: 34,
        color: palette.over,
        ghost: palette.inkA,
        max: 154,
      });
      y += 32;
    }
    y += 4;
    for (const line of [
      song.artist,
      song.style,
      `${song.bpm} BPM`,
      songLength(song),
      `Key of ${song.key} ${song.mode}`,
    ]) {
      type(ctx, line, 626, y, { size: 14, color: palette.over, max: 154 });
      y += 20;
    }

    const difficulty = this.app.progress.difficulty;
    const record = this.app.progress.records[recordKey(song.id, difficulty)];
    ctx.fillStyle = palette.over;
    ctx.fillRect(392, 254, 386, 2);
    if (record) {
      this.stat(ctx, 392, 'BEST SCORE', record.score.toLocaleString('en-US'));
      this.stat(ctx, 548, 'ACCURACY', `${record.accuracy.toFixed(1)}%`);
      this.stat(
        ctx,
        674,
        'GRADE',
        `${GRADES[record.grade]}${record.fullCombo ? ' FC' : ''}`
      );
    } else {
      type(ctx, 'Not played yet on this difficulty.', 392, 290, {
        size: 16,
        color: palette.over,
      });
    }
    type(ctx, 'DIFFICULTY', 392, 342, {
      size: 13,
      weight: 800,
      color: palette.over,
    });

    if (this.mode === 'play') {
      const times = scoreMultiplier(this.app.settings.mods);
      type(ctx, 'HOUSE RULES', 392, 421, {
        size: 13,
        weight: 800,
        color: palette.over,
      });
      if (times !== 1) {
        type(ctx, `Score x${times.toFixed(2)}`, 778, 421, {
          size: 13,
          weight: 800,
          color: palette.over,
          align: 'right',
        });
      }
    } else {
      type(ctx, 'Practice never fails and keeps no score.', 392, 440, {
        size: 16,
        color: palette.over,
      });
    }
    tooth(ctx);
  }

  private stat(
    ctx: CanvasRenderingContext2D,
    x: number,
    label: string,
    value: string
  ): void {
    const { palette } = this.song;
    type(ctx, label, x, 278, { size: 13, weight: 800, color: palette.over });
    headline(ctx, value, x, 312, {
      size: 32,
      color: palette.over,
      max: 140,
    });
  }
}
