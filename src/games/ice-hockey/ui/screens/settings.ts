// Assists, match length and camera.

import { displayFont, INK, sansFont, text, type Ctx } from '../../render/kit';
import type { App, Screen } from '../app';
import type { Button } from '../menu';
import { heading, MenuScreen } from './base';
import { TitleScreen } from './title';

interface Row {
  title: string;
  note: string;
  options: Array<{ name: string; on: boolean; pick: () => void }>;
}

export class SettingsScreen extends MenuScreen {
  constructor(app: App) {
    super(app);
    this.dim = 0.9;
  }

  protected back(): Screen {
    return new TitleScreen(this.app);
  }

  private rows(): Row[] {
    const { settings } = this.app.profile;
    const toggle = (key: 'passAim' | 'shotAim' | 'slowPuck') => [
      {
        name: 'ON',
        on: settings.assists[key],
        pick: () => void (settings.assists[key] = true),
      },
      {
        name: 'OFF',
        on: !settings.assists[key],
        pick: () => void (settings.assists[key] = false),
      },
    ];
    return [
      {
        title: 'Pass assist',
        note: 'Aims your passes',
        options: toggle('passAim'),
      },
      {
        title: 'Shot assist',
        note: 'Finds the open side',
        options: toggle('shotAim'),
      },
      {
        title: 'Slower puck',
        note: 'More time. Pays less',
        options: toggle('slowPuck'),
      },
      {
        title: 'Period length',
        note: 'Every match',
        options: (['short', 'normal', 'long'] as const).map(length => ({
          name: length.toUpperCase(),
          on: settings.length === length,
          pick: () => void (settings.length = length),
        })),
      },
      {
        title: 'Camera',
        note: 'Follow the puck, or see it all',
        options: (['auto', 'rink', 'close'] as const).map(camera => ({
          name:
            camera === 'rink' ? 'FULL' : camera === 'auto' ? 'FOLLOW' : 'CLOSE',
          on: settings.camera === camera,
          pick: () => void (settings.camera = camera),
        })),
      },
    ];
  }

  /** Upright each row's choices go under its name, thumb-wide. */
  private layout() {
    const { tall, height } = this.app;
    if (!tall) return { top: 90, step: 84, h: 52, drop: 0 };
    const step = Math.min(220, (height - 140) / 5);
    const top = 134 + (height - 140 - step * 5) / 2;
    return { top, step, h: Math.min(130, step - 52), drop: 44 };
  }

  protected build(): Button[] {
    const { tall } = this.app;
    const at = this.layout();
    return this.rows().flatMap((row, r) => {
      const wide = (776 - (row.options.length - 1) * 14) / row.options.length;
      return row.options.map((option, i) => ({
        id: `${r}-${i}`,
        x: tall ? 12 + i * (wide + 14) : 412 + i * 124,
        y: at.top + at.drop + r * at.step,
        w: tall ? wide : 112,
        h: at.h,
        label: option.name,
        size: tall ? 34 : 20,
        on: option.on,
        act: () => {
          option.pick();
          this.app.save();
          this.refresh();
        },
      }));
    });
  }

  protected paint(ctx: Ctx): void {
    const { tall } = this.app;
    const at = this.layout();
    heading(ctx, 'SETTINGS', undefined, tall);
    this.rows().forEach((row, r) => {
      const y = at.top + r * at.step;
      text(ctx, row.title, tall ? 16 : 26, y + (tall ? 20 : 16), {
        font: displayFont(tall ? 34 : 22, 700),
        align: 'left',
        halo: 4,
        max: tall ? 340 : undefined,
      });
      text(ctx, row.note, tall ? 784 : 26, y + (tall ? 22 : 42), {
        font: sansFont(tall ? 28 : 20, 700),
        color: INK.creamDim,
        align: tall ? 'right' : 'left',
        max: tall ? 410 : 370,
        halo: 4,
      });
    });
    // Upright, the pad under the picture names its own buttons.
    if (tall) return;
    text(
      ctx,
      this.app.touch
        ? 'Stick to skate. Buttons to pass, poke, shoot.'
        : 'Arrows skate. X pass. Space shoot. Z poke. C sprint.',
      400,
      548,
      { font: sansFont(20, 700), halo: 4, max: 760 }
    );
  }
}
