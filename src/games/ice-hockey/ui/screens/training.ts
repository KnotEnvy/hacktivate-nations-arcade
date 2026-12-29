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

const rowY = (i: number) => 96 + i * 78;

export class TrainingScreen extends MenuScreen {
  constructor(app: App) {
    super(app);
    this.dim = 0.88;
  }

  protected back(): Screen {
    return new HubScreen(this.app);
  }

  protected build(): Button[] {
    const season = this.app.profile.season!;
    return TRAINING.map((track, i) => {
      const level = season.training[track.id];
      const full = level >= MAX_TRAINING_LEVEL;
      const cost = trainingCost(level + 1);
      const short = !full && season.points < cost;
      return {
        id: track.id,
        x: 600,
        y: rowY(i) + 6,
        w: 170,
        h: 56,
        label: full ? 'MASTERED' : 'TRAIN',
        sub: full ? undefined : `${cost} point${cost > 1 ? 's' : ''}`,
        size: 17,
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
    heading(
      ctx,
      'TRAINING',
      `${season.points} point${season.points === 1 ? '' : 's'} to spend. Wins earn three, other results one.`
    );
    TRAINING.forEach((track, i) => {
      const y = rowY(i);
      sign(ctx, 24, y, 752, 68, { r: 10 });
      text(ctx, track.name, 44, y + 23, {
        font: displayFont(19, 700),
        align: 'left',
        max: 340,
      });
      text(ctx, track.note, 44, y + 49, {
        font: sansFont(18, 700),
        color: INK.creamDim,
        align: 'left',
        max: 400,
      });
      pips(
        ctx,
        484,
        y + 34,
        season.training[track.id],
        MAX_TRAINING_LEVEL,
        11,
        INK.you
      );
    });
  }
}
