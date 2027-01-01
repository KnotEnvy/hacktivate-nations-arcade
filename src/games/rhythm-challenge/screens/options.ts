/** Keys, speed, sounds, and the print shop where fans buy new stock. */
import { getPlayerSettings } from '@/lib/playerSettings';
import { songById } from '../content/songs';
import { stocked } from '../render/cover';
import { keyLabel } from '../render/highway';
import { headline, PAPER_WHITE, sheet, tooth, type, W } from '../render/print';
import { SPRITE_H, SPRITE_W, Sprites } from '../render/sprites';
import { DEFAULT_KEYS, RESERVED_KEYS } from '../state/device';
import { NOTE_STYLES, STOCKS, type Cosmetic } from '../state/progress';
import { MenuScreen, type App } from './app';
import { button, card, stepper, tile, type Control, type Ink } from './ui';

export class OptionsScreen extends MenuScreen {
  readonly name = 'options' as const;
  protected fallback = 'speed';
  private readonly sprites = new Sprites();
  /** Lane waiting for its new key. */
  private binding: number | null = null;

  constructor(app: App) {
    super(app);
    this.refresh();
  }

  private get palette() {
    return stocked(
      songById(this.app.progress.lastSong).palette,
      this.app.progress.stock
    );
  }

  protected leave(): void {
    this.app.go({ name: 'title' });
  }

  exit(): void {
    this.app.setCapture(null);
  }

  private bind(lane: number): void {
    this.binding = lane;
    this.app.setCapture(code => {
      this.app.setCapture(null);
      this.binding = null;
      // Swallow the press that bound it, so it does nothing else.
      this.quiet = 0.2;
      if (!RESERVED_KEYS.includes(code)) {
        const keys = this.app.settings.keys;
        const other = keys.indexOf(code);
        if (other >= 0) keys[other] = keys[lane];
        keys[lane] = code;
        this.app.saveSettings();
      }
      this.refresh();
    });
    this.refresh();
  }

  private shop(
    id: 'stock' | 'notes',
    label: string,
    items: readonly Cosmetic[],
    y: number,
    ink: Ink,
    tall = false
  ): Control {
    const { progress } = this.app;
    const owned = items.filter(i => i.fans <= progress.fans);
    const current = items.find(i => i.id === progress[id]) ?? items[0];
    return (tall ? tile : stepper)({
      id,
      ...(tall ? { x: 16, y, w: 768, h: 112 } : { x: 420, y, w: 344, h: 46 }),
      label,
      value: current.name,
      ink,
      onAdjust: dir => {
        const at = owned.findIndex(i => i.id === current.id);
        progress[id] = owned[(at + dir + owned.length) % owned.length].id;
        this.app.saveProgress();
        this.refresh();
      },
    });
  }

  private set(apply: () => void): void {
    apply();
    this.app.saveSettings();
    this.refresh();
  }

  private faster(dir: -1 | 1): void {
    const { settings } = this.app;
    this.set(
      () => (settings.speed = Math.max(1, Math.min(10, settings.speed + dir)))
    );
  }

  private hitSounds(): void {
    const { settings } = this.app;
    this.set(() => (settings.hitSounds = !settings.hitSounds));
  }

  /** Where the upright page's rows start, spread over a taller phone. */
  private tallRows(height: number): number[] {
    const gap = 12 + Math.floor((height - 1200) / 14);
    const rows: number[] = [];
    let y = 108;
    for (let i = 0; i < 5; i++) {
      rows.push(y);
      y += 112 + gap;
    }
    return [...rows, y];
  }

  /**
   * The upright page has no keys to bind: lane keys are set with the phone
   * turned, or on a computer.
   */
  private tallControls(height: number): Control[] {
    const { app } = this;
    const { palette } = this;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    const rows = this.tallRows(height);
    return [
      tile({
        id: 'speed',
        x: 16,
        y: rows[0],
        w: 768,
        h: 112,
        label: 'NOTE SPEED',
        value: String(app.settings.speed),
        ink,
        onAdjust: dir => this.faster(dir),
      }),
      tile({
        id: 'hits',
        x: 16,
        y: rows[1],
        w: 768,
        h: 112,
        label: 'HIT SOUNDS',
        value: app.settings.hitSounds ? 'ON' : 'OFF',
        ink,
        onAdjust: () => this.hitSounds(),
      }),
      button({
        id: 'calibrate',
        x: 16,
        y: rows[2],
        w: 768,
        h: 112,
        label: 'CALIBRATE LATENCY',
        ink,
        size: 40,
        onPress: this.choose(() =>
          app.go({ name: 'calibrate', from: 'options' })
        ),
      }),
      this.shop('stock', 'PAPER', STOCKS, rows[3], ink, true),
      this.shop('notes', 'NOTES', NOTE_STYLES, rows[4], ink, true),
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
    const { palette } = this;
    const { progress } = this.app;
    sheet(ctx, palette.paper, height);
    ctx.fillStyle = palette.inkB;
    ctx.fillRect(0, 0, W, 10);
    headline(ctx, 'OPTIONS', 16, 78, {
      size: 64,
      color: palette.over,
      ghost: palette.inkA,
    });
    type(ctx, `${progress.fans.toLocaleString('en-US')} fans`, 784, 76, {
      size: 32,
      weight: 800,
      color: palette.over,
      align: 'right',
    });
    let y = this.tallRows(height)[5];
    this.noteSamples(
      ctx,
      { x: 16, y, w: 768, h: 100 },
      { x: 66, y: y + 12, step: 192 }
    );
    y += 140;
    const coming = this.coming();
    type(
      ctx,
      coming.length ? 'STILL ON THE SHELF' : 'You own the whole shop.',
      16,
      y,
      { size: 28, weight: 800, color: palette.over }
    );
    const lines = Math.floor((height - 140 - y) / 36);
    for (const item of coming.slice(0, Math.max(0, lines))) {
      y += 36;
      type(ctx, `${item.kind}: ${item.name}`, 16, y, {
        size: 28,
        color: palette.over,
        max: 540,
      });
      type(ctx, `${item.fans.toLocaleString('en-US')} fans`, 784, y, {
        size: 28,
        weight: 800,
        color: palette.over,
        align: 'right',
      });
    }
    tooth(ctx, height);
  }

  /** What the chosen notes look like, on a slip of paper. */
  private noteSamples(
    ctx: CanvasRenderingContext2D,
    slip: { x: number; y: number; w: number; h: number },
    at: { x: number; y: number; step: number }
  ): void {
    ctx.fillStyle = PAPER_WHITE;
    ctx.fillRect(slip.x, slip.y, slip.w, slip.h);
    for (let lane = 0; lane < 4; lane++) {
      const sprite = this.sprites.note(
        lane,
        this.palette,
        this.app.progress.notes,
        getPlayerSettings().highContrast
      );
      if (sprite) {
        ctx.drawImage(
          sprite.canvas,
          at.x + lane * at.step,
          at.y,
          SPRITE_W,
          SPRITE_H
        );
      }
    }
  }

  /** What fans will buy next, cheapest first. */
  private coming() {
    const { fans } = this.app.progress;
    return [
      ...STOCKS.map(s => ({ ...s, kind: 'Paper' })),
      ...NOTE_STYLES.map(s => ({ ...s, kind: 'Notes' })),
    ]
      .filter(i => i.fans > fans)
      .sort((a, b) => a.fans - b.fans);
  }

  protected controls(): Control[] {
    const { app } = this;
    if (app.tall) return this.tallControls(app.tall);
    const { palette } = this;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    const keys = app.settings.keys.map((code, lane) => {
      const c = { id: `key:${lane}`, x: 34 + lane * 86, y: 260, w: 76, h: 62 };
      const control: Control = {
        ...c,
        onPress: this.choose(() => this.bind(lane)),
        draw: (ctx, state) => {
          const waiting = this.binding === lane;
          const at = card(
            ctx,
            c,
            state,
            ink,
            waiting ? palette.over : PAPER_WHITE
          );
          headline(
            ctx,
            waiting ? '...' : keyLabel(code),
            at.x + 38,
            at.y + 44,
            {
              size: 30,
              color: waiting ? PAPER_WHITE : palette.over,
              align: 'center',
              max: 62,
            }
          );
        },
      };
      return control;
    });
    return [
      stepper({
        id: 'speed',
        x: 34,
        y: 130,
        w: 344,
        h: 46,
        label: 'NOTE SPEED',
        value: String(app.settings.speed),
        ink,
        onAdjust: dir => this.faster(dir),
      }),
      stepper({
        id: 'hits',
        x: 34,
        y: 188,
        w: 344,
        h: 46,
        label: 'HIT SOUNDS',
        value: app.settings.hitSounds ? 'ON' : 'OFF',
        ink,
        onAdjust: () => this.hitSounds(),
      }),
      ...keys,
      button({
        id: 'defaults',
        x: 34,
        y: 338,
        w: 344,
        h: 38,
        label: 'BACK TO D F J K',
        ink,
        size: 15,
        onPress: this.choose(() =>
          this.set(() => (app.settings.keys = [...DEFAULT_KEYS]))
        ),
      }),
      button({
        id: 'calibrate',
        x: 34,
        y: 392,
        w: 344,
        h: 52,
        label: 'CALIBRATE LATENCY',
        ink,
        size: 20,
        onPress: this.choose(() =>
          app.go({ name: 'calibrate', from: 'options' })
        ),
      }),
      this.shop('stock', 'PAPER', STOCKS, 130, ink),
      this.shop('notes', 'NOTES', NOTE_STYLES, 188, ink),
      button({
        id: 'back',
        x: 34,
        y: 534,
        w: 130,
        h: 44,
        label: 'BACK',
        ink,
        size: 18,
        onPress: () => this.goBack(),
      }),
    ];
  }

  update(dt: number): void {
    super.update(dt);
    this.app.jukebox.request(this.app.progress.lastSong);
  }

  protected draw(ctx: CanvasRenderingContext2D): void {
    if (this.app.tall) {
      this.tallDraw(ctx, this.app.tall);
      return;
    }
    const { palette } = this;
    const { progress } = this.app;
    sheet(ctx, palette.paper);
    ctx.fillStyle = palette.inkB;
    ctx.fillRect(0, 0, W, 10);
    headline(ctx, 'OPTIONS', 34, 78, {
      size: 48,
      color: palette.over,
      ghost: palette.inkA,
    });
    headline(ctx, 'PRINT SHOP', 420, 78, {
      size: 48,
      color: palette.over,
      ghost: palette.inkB,
    });
    type(ctx, 'PLAYING', 34, 112, {
      size: 13,
      weight: 800,
      color: palette.over,
    });
    type(
      ctx,
      `You have ${progress.fans.toLocaleString('en-US')} fans`,
      420,
      112,
      {
        size: 13,
        weight: 800,
        color: palette.over,
      }
    );
    type(ctx, 'LANE KEYS (pick one, then press its new key)', 34, 252, {
      size: 13,
      weight: 800,
      color: palette.over,
    });
    type(ctx, 'Arrow keys and gamepads always work too.', 34, 466, {
      size: 13,
      color: palette.over,
    });

    this.noteSamples(
      ctx,
      { x: 420, y: 250, w: 344, h: 90 },
      { x: 424, y: 258, step: 85 }
    );

    let y = 372;
    const coming = this.coming();
    type(
      ctx,
      coming.length ? 'STILL ON THE SHELF' : 'You own the whole shop.',
      420,
      y,
      {
        size: 13,
        weight: 800,
        color: palette.over,
      }
    );
    for (const item of coming.slice(0, 5)) {
      y += 24;
      type(ctx, `${item.kind}: ${item.name}`, 420, y, {
        size: 15,
        color: palette.over,
      });
      type(ctx, `${item.fans.toLocaleString('en-US')} fans`, 764, y, {
        size: 15,
        weight: 800,
        color: palette.over,
        align: 'right',
      });
    }
    tooth(ctx);
  }
}
