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
import { button, card, stepper, type Control, type Ink } from './ui';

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
    ink: Ink
  ): Control {
    const { progress } = this.app;
    const owned = items.filter(i => i.fans <= progress.fans);
    const current = items.find(i => i.id === progress[id]) ?? items[0];
    return stepper({
      id,
      x: 420,
      y,
      w: 344,
      h: 46,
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

  protected controls(): Control[] {
    const { app } = this;
    const { palette } = this;
    const ink: Ink = { over: palette.over, accent: palette.inkA };
    const set = (apply: () => void) => {
      apply();
      app.saveSettings();
      this.refresh();
    };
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
        onAdjust: dir =>
          set(() => {
            app.settings.speed = Math.max(
              1,
              Math.min(10, app.settings.speed + dir)
            );
          }),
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
        onAdjust: () =>
          set(() => (app.settings.hitSounds = !app.settings.hitSounds)),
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
          set(() => (app.settings.keys = [...DEFAULT_KEYS]))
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

    // What the chosen notes look like.
    ctx.fillStyle = PAPER_WHITE;
    ctx.fillRect(420, 250, 344, 90);
    for (let lane = 0; lane < 4; lane++) {
      const sprite = this.sprites.note(
        lane,
        palette,
        progress.notes,
        getPlayerSettings().highContrast
      );
      if (sprite) {
        ctx.drawImage(sprite.canvas, 424 + lane * 85, 258, SPRITE_W, SPRITE_H);
      }
    }

    // What fans will buy next.
    let y = 372;
    const coming = [
      ...STOCKS.map(s => ({ ...s, kind: 'Paper' })),
      ...NOTE_STYLES.map(s => ({ ...s, kind: 'Notes' })),
    ]
      .filter(i => i.fans > progress.fans)
      .sort((a, b) => a.fans - b.fans);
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
