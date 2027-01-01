// Which upright page goes with which screen. The farm itself is farmView.

import type { Ctx } from '../../render/brush';
import { card, text } from '../../render/kit';
import type { Stage } from '../../render/stage';
import type { App, View } from '../app';
import { tallEstate } from './estate';
import {
  tallChallenges,
  tallConfirm,
  tallHelp,
  tallOver,
  tallReport,
  tallTitle,
} from './pages';
import { tallMarket, tallSeeds, tallSoil } from './shops';
import { tallTown } from './town';

export interface TallHooks {
  time: number;
  keepFarming(): void;
}

export function tallView(app: App, hooks: TallHooks): View {
  switch (app.screen) {
    case 'title':
      return tallTitle(app, hooks.time);
    case 'confirm':
      return tallConfirm(app);
    case 'challenges':
      return tallChallenges(app);
    case 'help':
      return tallHelp(app);
    case 'seeds':
      return tallSeeds(app);
    case 'soil':
      return tallSoil(app);
    case 'market':
      return tallMarket(app);
    case 'town':
      return tallTown(app);
    case 'estate':
      return tallEstate(app);
    case 'report':
      return tallReport(app);
    case 'over':
      return tallOver(app, hooks.keepFarming);
    case 'farm':
      return { widgets: [] };
  }
}

/** The run is over; the shell shows this small, so the words are large. */
export function tallEnded(ctx: Ctx, stage: Stage): void {
  const mid = stage.h / 2;
  ctx.fillStyle = 'rgba(40,24,48,0.42)';
  ctx.fillRect(0, 0, 800, stage.h);
  card(ctx, 40, mid - 130, 720, 260, 'paper');
  text(ctx, 'The farm will be waiting', 400, mid - 36, {
    size: 52,
    weight: 800,
    align: 'center',
    max: 690,
  });
  text(ctx, 'Saved. See you next season.', 400, mid + 52, {
    size: 44,
    align: 'center',
    max: 690,
  });
}
