// What every menu shares: the rink behind, a heading, buttons and a way back.

import { displayFont, INK, sansFont, text, type Ctx } from '../../render/kit';
import type { App, Screen } from '../app';
import type { Intent } from '../input';
import { Menu, type Button } from '../menu';

export abstract class MenuScreen implements Screen {
  protected readonly menu: Menu;
  private buttons: Button[] | null = null;
  /** The picture the buttons were laid out for. */
  private laidOut = 0;
  protected dim = 0.8;

  constructor(protected readonly app: App) {
    this.menu = new Menu(sound =>
      app.sound.play(
        sound === 'move'
          ? 'menuMove'
          : sound === 'back'
            ? 'menuBack'
            : 'menuPick',
        0.6
      )
    );
  }

  /** The screen's buttons; rebuilt after anything changes, or a turn. */
  protected abstract build(): Button[];
  protected abstract paint(ctx: Ctx): void;

  /** Where Back leads, or null on the title. */
  protected back(): Screen | null {
    return null;
  }

  protected refresh(): void {
    this.buttons = null;
  }

  private list(): Button[] {
    const { height, tall } = this.app;
    if (!this.buttons || this.laidOut !== height) {
      this.laidOut = height;
      this.buttons = this.build();
      const previous = this.back();
      if (previous) {
        this.buttons.push({
          id: 'back',
          x: tall ? 12 : 14,
          y: tall ? 12 : 14,
          w: tall ? 170 : 108,
          h: tall ? 112 : 40,
          label: 'BACK',
          size: tall ? 34 : 20,
          act: () => this.app.go(this.back()!),
        });
      }
    }
    return this.buttons;
  }

  update(dt: number, intent: Intent): void {
    this.app.backdrop.update(dt);
    if (intent.back && this.back()) {
      this.app.sound.play('menuBack', 0.6);
      this.app.go(this.back()!);
      return;
    }
    this.menu.update(intent, this.list());
  }

  render(ctx: Ctx): void {
    this.app.backdrop.draw(ctx, this.dim, this.app.height);
    this.paint(ctx);
    this.menu.draw(ctx, this.list());
    // Upright, the pad sits right under the picture and says it itself.
    if (this.app.touch && !this.app.tall) padKey(ctx, this.back() !== null);
  }
}

/** What the pad's buttons do off the ice. */
function padKey(ctx: Ctx, canGoBack: boolean): void {
  const style = {
    font: sansFont(18, 800),
    color: INK.creamDim,
    align: 'right' as const,
    halo: 4,
  };
  text(ctx, 'SHOOT: CONFIRM', 788, canGoBack ? 24 : 34, style);
  if (canGoBack) text(ctx, 'PASS: BACK', 788, 46, style);
}

/** Room for an upright heading, between the BACK button and a margin. */
const HEAD_W = 520;

export function heading(
  ctx: Ctx,
  title: string,
  sub?: string,
  /** Upright: bigger, and clear of the BACK button in the corner. */
  tall = false
): void {
  const x = tall ? 480 : 400;
  let size = tall ? 44 : 30;
  if (tall) {
    // A long title steps down a size rather than being squeezed flat.
    ctx.font = displayFont(size, 800);
    const wide = ctx.measureText(title).width;
    if (wide > HEAD_W) size = Math.floor((size * HEAD_W) / wide);
  }
  text(ctx, title, x, tall ? 52 : 36, {
    font: displayFont(size, 800),
    halo: 6,
    max: tall ? HEAD_W : undefined,
  });
  if (sub) {
    text(ctx, sub, x, tall ? 100 : 66, {
      font: sansFont(tall ? 28 : 20, 700),
      color: INK.creamDim,
      halo: 4,
      max: tall ? HEAD_W : undefined,
    });
  }
}

/** Five pips, filled for strength. */
export function pips(
  ctx: Ctx,
  x: number,
  y: number,
  value: number,
  max = 5,
  r = 5,
  color: string = INK.cream
): void {
  for (let i = 0; i < max; i++) {
    ctx.beginPath();
    ctx.arc(x + i * (r * 2 + 4), y, r, 0, Math.PI * 2);
    if (i < value) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(243, 234, 215, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}
