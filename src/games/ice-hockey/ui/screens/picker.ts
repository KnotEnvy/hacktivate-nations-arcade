// Choosing a club: yours, then for a friendly or a shoot-out, theirs.

import {
  ratingPips,
  starOf,
  teamById,
  TEAMS,
  type Team,
} from '../../content/teams';
import { drawCrest } from '../../render/crests';
import {
  displayFont,
  INK,
  sansFont,
  sign,
  text,
  type Ctx,
} from '../../render/kit';
import type { App, Screen } from '../app';
import { tickBadge, type Button } from '../menu';
import { heading, MenuScreen, pips } from './base';
import { LeagueScreen, MatchupScreen } from './matchup';
import { TitleScreen } from './title';

export type Mode = 'season' | 'exhibition' | 'shootout';

export class PickerScreen extends MenuScreen {
  private readonly ours: string | null;

  constructor(
    app: App,
    private readonly mode: Mode,
    ours: string | null = null
  ) {
    super(app);
    this.ours = ours;
    this.dim = 0.86;
    const preferred = app.profile.settings.team;
    this.menu.focusOn(
      `club-${ours ? TEAMS.find(t => t.id !== ours)!.id : preferred}`
    );
  }

  protected back(): Screen {
    return this.ours
      ? new PickerScreen(this.app, this.mode)
      : new TitleScreen(this.app);
  }

  protected build(): Button[] {
    return TEAMS.map((team, i) => ({
      id: `club-${team.id}`,
      x: 16 + (i % 4) * 194,
      y: 90 + Math.floor(i / 4) * 184,
      w: 186,
      h: 172,
      disabled: team.id === this.ours,
      paint: (ctx: Ctx, focused: boolean) =>
        card(
          ctx,
          team,
          16 + (i % 4) * 194,
          90 + Math.floor(i / 4) * 184,
          focused,
          team.id === this.ours
        ),
      act: () => this.choose(team.id),
    }));
  }

  private choose(id: string): void {
    const { app, mode } = this;
    if (!this.ours) {
      app.profile.settings.team = id;
      app.save();
      app.go(
        mode === 'season'
          ? new LeagueScreen(app, id)
          : new PickerScreen(app, mode, id)
      );
      return;
    }
    if (mode !== 'season') app.go(new MatchupScreen(app, mode, this.ours, id));
  }

  protected paint(ctx: Ctx): void {
    const press = this.app.touch ? 'Tap a club' : 'Choose a club';
    heading(
      ctx,
      this.ours ? 'NOW PICK A RIVAL' : 'PICK YOUR CLUB',
      this.ours
        ? `You are the ${teamById(this.ours).name}`
        : `${press} to take them on`
    );
    // Details for whichever card is in focus.
    const id = this.menu.focused.replace('club-', '');
    const team = TEAMS.find(t => t.id === id);
    if (!team) return;
    const star = starOf(team);
    sign(ctx, 16, 462, 768, 122, { r: 14 });
    drawCrest(ctx, team, 76, 523, 42);
    text(ctx, team.name, 134, 490, {
      font: displayFont(23, 700),
      align: 'left',
      max: 380,
    });
    text(ctx, team.blurb, 134, 520, {
      font: sansFont(21, 700),
      color: INK.creamDim,
      align: 'left',
      max: 630,
    });
    const { spd, sht, pas, str } = star.ratings;
    text(ctx, `Star: #${star.number} ${star.name}`, 134, 556, {
      font: sansFont(20, 800),
      align: 'left',
      max: 306,
    });
    [
      ['SPD', spd],
      ['SHT', sht],
      ['PAS', pas],
      ['STR', str],
    ].forEach(([label, v], i) => {
      const x = 446 + i * 84;
      text(ctx, String(label), x, 547, {
        font: sansFont(20, 800),
        color: INK.creamDim,
        align: 'left',
      });
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x, 560, 66, 8);
      ctx.fillStyle = INK.you;
      ctx.fillRect(x, 560, (Number(v) / 5) * 66, 8);
    });
  }
}

function card(
  ctx: Ctx,
  team: Team,
  x: number,
  y: number,
  focused: boolean,
  taken: boolean
): void {
  ctx.globalAlpha = taken ? 0.35 : 1;
  sign(ctx, x, y, 186, 172, {
    r: 12,
    fill: focused ? 'rgba(33, 58, 104, 0.98)' : 'rgba(10, 21, 45, 0.95)',
  });
  ctx.fillStyle = team.primary;
  ctx.fillRect(x + 14, y + 8, 158, 6);
  drawCrest(ctx, team, x + 93, y + 58, 38);
  const [first, ...rest] = team.name.split(' ');
  const last = rest.pop()!;
  text(ctx, [first, ...rest].join(' '), x + 93, y + 112, {
    font: sansFont(20, 800),
    color: INK.creamDim,
    max: 174,
  });
  text(ctx, last.toUpperCase(), x + 93, y + 132, {
    font: displayFont(22, 800),
    max: 174,
  });
  pips(ctx, x + 65, y + 155, ratingPips(team), 5, 5);
  ctx.globalAlpha = 1;
  // Says at a glance that the first choice went in
  if (taken) {
    sign(ctx, x + 28, y + 62, 130, 34, {
      r: 8,
      fill: '#f3ead7',
      rule: 'rgba(11, 23, 48, 0.45)',
    });
    text(ctx, 'YOUR CLUB', x + 80, y + 80, {
      font: displayFont(18, 800),
      color: INK.navy,
      max: 88,
    });
    tickBadge(ctx, x + 141, y + 79);
  }
}
