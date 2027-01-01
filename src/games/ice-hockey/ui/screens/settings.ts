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

  protected build(): Button[] {
    return this.rows().flatMap((row, r) =>
      row.options.map((option, i) => ({
        id: `${r}-${i}`,
        x: 412 + i * 124,
        y: 90 + r * 84,
        w: 112,
        h: 52,
        label: option.name,
        size: 20,
        on: option.on,
        act: () => {
          option.pick();
          this.app.save();
          this.refresh();
        },
      }))
    );
  }

  protected paint(ctx: Ctx): void {
    heading(ctx, 'SETTINGS');
    this.rows().forEach((row, r) => {
      const y = 90 + r * 84;
      text(ctx, row.title, 26, y + 16, {
        font: displayFont(22, 700),
        align: 'left',
        halo: 4,
      });
      text(ctx, row.note, 26, y + 42, {
        font: sansFont(20, 700),
        color: INK.creamDim,
        align: 'left',
        max: 370,
        halo: 4,
      });
    });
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
