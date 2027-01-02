// Spend what matches earn on the squad.

import {
  MAX_TRAINING_LEVEL,
  TRAINING,
  trainingCost,
} from '../../content/rules';
import {
  displayFont,
  INK,
  sansFont,
  sign,
  text,
  type Ctx,
} from '../../render/kit';
import type { App, Screen } from '../app';
import type { Button } from '../menu';
import { heading, MenuScreen, pips } from './base';
import { HubScreen } from './hub';

export class TrainingScreen extends MenuScreen {
  constructor(app: App) {
    super(app);
    this.dim = 0.88;
  }

  protected back(): Screen {
    return new HubScreen(this.app);
  }

  /** One row per thing to train, sharing whatever height there is. */
  private rows() {
    const { tall, height } = this.app;
    if (!tall) return { top: 96, step: 78, h: 68 };
    const step = Math.min(190, (height - 140) / TRAINING.length);
    const top = 136 + (height - 140 - step * TRAINING.length) / 2;
    return { top, step, h: step - 8 };
  }

  protected build(): Button[] {
    const season = this.app.profile.season!;
    const { tall } = this.app;
    const at = this.rows();
    return TRAINING.map((track, i) => {
      const level = season.training[track.id];
      const full = level >= MAX_TRAINING_LEVEL;
      const cost = trainingCost(level + 1);
      const short = !full && season.points < cost;
      const y = at.top + i * at.step;
      return {
        id: track.id,
        ...(tall
          ? { x: 556, y: y + 6, w: 222, h: at.h - 12, size: 34 }
          : { x: 600, y: y + 6, w: 170, h: 56, size: 20 }),
        label: full ? 'MASTERED' : 'TRAIN',
        sub: full ? undefined : `${cost} point${cost > 1 ? 's' : ''}`,
        primary: !full && !short,
        disabled: full || short,
        act: () => {
          season.points -= cost;
          season.training[track.id]++;
          this.app.sound.play('reward', 0.7);
          this.app.save();
          this.refresh();
        },
      };
    });
  }

  protected paint(ctx: Ctx): void {
    const season = this.app.profile.season!;
    const { tall } = this.app;
    const at = this.rows();
    heading(
      ctx,
      'TRAINING',
      `${season.points} point${season.points === 1 ? '' : 's'} to spend`,
      tall
    );
    TRAINING.forEach((track, i) => {
      const y = at.top + i * at.step;
      sign(ctx, tall ? 12 : 24, y, tall ? 776 : 752, at.h, { r: 10 });
      // Upright the three lines share the row; on a desktop the pips go right.
      const line = (k: number) =>
        tall ? y + (at.h / 3) * (k + 0.5) : y + (k ? 50 : 23);
      text(ctx, track.name, tall ? 28 : 44, line(0), {
        font: displayFont(tall ? 34 : 22, 700),
        align: 'left',
        max: tall ? 510 : 340,
      });
      text(ctx, track.note, tall ? 28 : 44, line(1), {
        font: sansFont(tall ? 28 : 21, 700),
        color: INK.creamDim,
        align: 'left',
        max: tall ? 510 : 400,
      });
      pips(
        ctx,
        tall ? 44 : 484,
        tall ? line(2) : y + 34,
        season.training[track.id],
        MAX_TRAINING_LEVEL,
        tall ? 13 : 11,
        INK.you
      );
    });
  }
}
