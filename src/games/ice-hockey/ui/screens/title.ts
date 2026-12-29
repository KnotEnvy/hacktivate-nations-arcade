// The front door.

import { displayFont, INK, sansFont, text, type Ctx } from '../../render/kit';
import { teamById } from '../../content/teams';
import type { App } from '../app';
import type { Button } from '../menu';
import { MenuScreen } from './base';
import { HubScreen } from './hub';
import { PickerScreen } from './picker';
import { SettingsScreen } from './settings';

export class TitleScreen extends MenuScreen {
  constructor(app: App) {
    super(app);
    this.dim = 0.38;
  }

  protected build(): Button[] {
    const { app } = this;
    const season = app.profile.season;
    const running = season && season.stage !== 'done';
    const make = (
      id: string,
      i: number,
      label: string,
      sub: string,
      act: () => void,
      primary = false
    ): Button => ({
      id,
      x: 220,
      y: 238 + i * 72,
      w: 360,
      h: 60,
      label,
      sub,
      primary,
      act,
    });
    return [
      make(
        'season',
        0,
        running ? 'CONTINUE SEASON' : season ? 'THE LEAGUE' : 'NEW SEASON',
        running
          ? `${teamById(season.team).name}, ${season.suspended ? 'match in progress' : season.stage === 'regular' ? `round ${season.round + 1}` : 'playoffs'}`
          : 'Seven rounds, playoffs, the Harbour Cup',
        () =>
          app.go(season ? new HubScreen(app) : new PickerScreen(app, 'season')),
        true
      ),
      make('exhibition', 1, 'EXHIBITION', 'One match, any two clubs', () =>
        app.go(new PickerScreen(app, 'exhibition'))
      ),
      make('shootout', 2, 'SHOOT-OUT', 'You shoot, then you keep goal', () =>
        app.go(new PickerScreen(app, 'shootout'))
      ),
      make('settings', 3, 'SETTINGS', 'Assists, length and camera', () =>
        app.go(new SettingsScreen(app))
      ),
    ];
  }

  protected paint(ctx: Ctx): void {
    // The name on a dockside board.
    ctx.fillStyle = 'rgba(5, 11, 26, 0.96)';
    ctx.fillRect(0, 92, 800, 122);
    ctx.fillStyle = INK.you;
    ctx.fillRect(0, 92, 800, 3);
    ctx.fillRect(0, 211, 800, 3);
    text(ctx, 'ICE HOCKEY', 400, 141, {
      font: displayFont(68, 800),
      color: INK.cream,
    });
    text(ctx, 'QUAYSIDE WINTER LEAGUE', 400, 188, {
      font: displayFont(20, 700),
      color: '#8fd8ff',
    });
    const { career } = this.app.profile;
    const record = career.wins + career.losses + career.ties;
    ctx.fillStyle = 'rgba(5, 11, 26, 0.92)';
    ctx.fillRect(0, 534, 800, 44);
    text(
      ctx,
      record
        ? `Career ${career.wins}-${career.losses}-${career.ties}   Cups ${career.titles}`
        : this.app.touch
          ? 'Tap to choose'
          : 'Arrows and Enter, or click',
      400,
      556,
      { font: sansFont(17, 700), halo: 5 }
    );
  }
}
