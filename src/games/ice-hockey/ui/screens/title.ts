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

  /** Where the name board and the buttons go on this picture. */
  private layout() {
    const { tall, height } = this.app;
    if (!tall) {
      return { board: 92, boardH: 122, x: 220, y: 238, w: 360, h: 60, gap: 12 };
    }
    const h = Math.max(112, Math.min(150, (height - 420) / 4));
    const gap = 18;
    const all = 220 + 30 + 4 * h + 3 * gap + 90;
    const board = Math.max(12, (height - all) / 2);
    return { board, boardH: 220, x: 70, y: board + 250, w: 660, h, gap };
  }

  protected build(): Button[] {
    const { app } = this;
    const season = app.profile.season;
    const running = season && season.stage !== 'done';
    const at = this.layout();
    const make = (
      id: string,
      i: number,
      label: string,
      sub: string,
      act: () => void,
      primary = false
    ): Button => ({
      id,
      x: at.x,
      y: at.y + i * (at.h + at.gap),
      w: at.w,
      h: at.h,
      size: app.tall ? 44 : undefined,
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
    const { tall } = this.app;
    const at = this.layout();
    // The name on a dockside board.
    ctx.fillStyle = 'rgba(5, 11, 26, 0.96)';
    ctx.fillRect(0, at.board, 800, at.boardH);
    ctx.fillStyle = INK.you;
    ctx.fillRect(0, at.board, 800, 3);
    ctx.fillRect(0, at.board + at.boardH - 3, 800, 3);
    text(ctx, 'ICE HOCKEY', 400, at.board + (tall ? 92 : 49), {
      font: displayFont(tall ? 96 : 68, 800),
      color: INK.cream,
      max: 770,
    });
    text(ctx, 'QUAYSIDE WINTER LEAGUE', 400, at.board + (tall ? 174 : 96), {
      font: displayFont(tall ? 32 : 20, 700),
      color: '#8fd8ff',
      max: 760,
    });
    const { career } = this.app.profile;
    const record = career.wins + career.losses + career.ties;
    const foot = tall ? at.y + 4 * at.h + 3 * at.gap + 24 : 534;
    ctx.fillStyle = 'rgba(5, 11, 26, 0.92)';
    ctx.fillRect(0, foot, 800, tall ? 60 : 44);
    text(
      ctx,
      record
        ? `Career ${career.wins}-${career.losses}-${career.ties}   Cups ${career.titles}`
        : this.app.touch
          ? 'Tap to choose'
          : 'Arrows and Enter, or click',
      400,
      foot + (tall ? 31 : 22),
      { font: sansFont(tall ? 30 : 20, 700), halo: 5 }
    );
  }
}
