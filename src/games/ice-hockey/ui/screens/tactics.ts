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

  /** Where each of the three questions starts, and how big its buttons are. */
  private layout() {
    const { tall, height } = this.app;
    if (!tall) return { top: 104, step: 150, drop: 22, h: 56 };
    const step = Math.min(300, (height - 140) / 3);
    const h = Math.min(124, step - 104);
    const top = 140 + (height - 140 - step * 3) / 2 + 24;
    return { top, step, drop: 28, h };
  }

  protected build(): Button[] {
    const tactics = this.app.profile.season!.tactics;
    const { tall } = this.app;
    const at = this.layout();
    return ROWS.flatMap((row, r) =>
      TACTIC_OPTIONS[row.key].map((option, i) => ({
        id: `${row.key}-${option.id}`,
        x: tall ? 12 + i * 263 : 112 + i * 198,
        y: at.top + at.drop + r * at.step,
        w: tall ? 250 : 180,
        h: at.h,
        label: option.name.toUpperCase(),
        size: tall ? 34 : 20,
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
    const { tall } = this.app;
    const at = this.layout();
    heading(ctx, 'TACTICS', undefined, tall);
    ROWS.forEach((row, r) => {
      const y = at.top + r * at.step;
      text(ctx, row.title, 400, y, {
        font: displayFont(tall ? 32 : 21, 700),
        color: '#8fd8ff',
        halo: 4,
      });
      const chosen = TACTIC_OPTIONS[row.key].find(
        o => o.id === tactics[row.key]
      )!;
      text(ctx, chosen.note, 400, y + at.drop + at.h + (tall ? 36 : 26), {
        font: sansFont(tall ? 30 : 22, 700),
        color: INK.cream,
        halo: 4,
        max: 770,
      });
    });
  }
}
