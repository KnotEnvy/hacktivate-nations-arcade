// What every menu shares: the rink behind, a heading, buttons and a way back.

import { displayFont, INK, sansFont, text, type Ctx } from '../../render/kit';
import type { App, Screen } from '../app';
import type { Intent } from '../input';
import { Menu, type Button } from '../menu';

export abstract class MenuScreen implements Screen {
  protected readonly menu: Menu;
  private buttons: Button[] | null = null;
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

  /** The screen's buttons; rebuilt after anything changes. */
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
    if (!this.buttons) {
      this.buttons = this.build();
      const previous = this.back();
      if (previous) {
        this.buttons.push({
          id: 'back',
          x: 14,
          y: 14,
          w: 108,
          h: 40,
          label: 'BACK',
          size: 20,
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
    this.app.backdrop.draw(ctx, this.dim);
    this.paint(ctx);
    this.menu.draw(ctx, this.list());
    if (this.app.touch) padKey(ctx, this.back() !== null);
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

export function heading(ctx: Ctx, title: string, sub?: string): void {
  text(ctx, title, 400, 36, { font: displayFont(30, 800), halo: 6 });
  if (sub) {
    text(ctx, sub, 400, 66, {
      font: sansFont(20, 700),
      color: INK.creamDim,
      halo: 4,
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
