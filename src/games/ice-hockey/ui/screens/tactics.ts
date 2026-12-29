// Line tactics for the season.

import { TACTIC_OPTIONS, type Tactics } from '../../content/rules';
import { displayFont, INK, sansFont, text, type Ctx } from '../../render/kit';
import type { App, Screen } from '../app';
import type { Button } from '../menu';
import { heading, MenuScreen } from './base';
import { HubScreen } from './hub';

const ROWS: ReadonlyArray<{ key: keyof Tactics; title: string }> = [
  { key: 'forecheck', title: 'WITHOUT THE PUCK' },
  { key: 'attack', title: 'WITH THE PUCK' },
  { key: 'rotation', title: 'LINE CHANGES' },
];

export class TacticsScreen extends MenuScreen {
  constructor(app: App) {
    super(app);
    this.dim = 0.88;
  }

  protected back(): Screen {
    return new HubScreen(this.app);
  }

  protected build(): Button[] {
    const tactics = this.app.profile.season!.tactics;
    return ROWS.flatMap((row, r) =>
      TACTIC_OPTIONS[row.key].map((option, i) => ({
        id: `${row.key}-${option.id}`,
        x: 112 + i * 198,
        y: 126 + r * 150,
        w: 180,
        h: 56,
        label: option.name.toUpperCase(),
        size: 17,
        on: tactics[row.key] === option.id,
        act: () => {
          Object.assign(tactics, { [row.key]: option.id });
          this.app.save();
          this.refresh();
        },
      }))
    );
  }

  protected paint(ctx: Ctx): void {
    const tactics = this.app.profile.season!.tactics;
    heading(ctx, 'TACTICS');
    ROWS.forEach((row, r) => {
      text(ctx, row.title, 400, 104 + r * 150, {
        font: displayFont(18, 700),
        color: '#8fd8ff',
        halo: 4,
      });
      const chosen = TACTIC_OPTIONS[row.key].find(
        o => o.id === tactics[row.key]
      )!;
      text(ctx, chosen.note, 400, 208 + r * 150, {
        font: sansFont(19, 700),
        color: INK.cream,
        halo: 4,
      });
    });
  }
}
