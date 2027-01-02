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

  /** Where the eight cards and the panel under them go. */
  private layout() {
    const { tall, height } = this.app;
    if (!tall) {
      return {
        panel: 462,
        card: (i: number): Box => ({
          x: 16 + (i % 4) * 194,
          y: 90 + Math.floor(i / 4) * 184,
          w: 186,
          h: 172,
        }),
      };
    }
    const panelH = height >= 1100 ? 260 : 206;
    const panel = height - panelH - 10;
    const h = Math.min(250, (panel - 136 - 12 - 3 * 10) / 4);
    const top = 136 + (panel - 12 - 136 - 4 * h - 30) / 2;
    return {
      panel,
      card: (i: number): Box => ({
        x: 12 + (i % 2) * 392,
        y: top + Math.floor(i / 2) * (h + 10),
        w: 384,
        h,
      }),
    };
  }

  protected build(): Button[] {
    const at = this.layout();
    return TEAMS.map((team, i) => {
      const box = at.card(i);
      return {
        id: `club-${team.id}`,
        ...box,
        disabled: team.id === this.ours,
        paint: (ctx: Ctx, focused: boolean) =>
          (this.app.tall ? tallCard : card)(
            ctx,
            team,
            box,
            focused,
            team.id === this.ours
          ),
        act: () => this.choose(team.id),
      };
    });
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
    const { tall } = this.app;
    const press = this.app.touch ? 'Tap a club' : 'Choose a club';
    heading(
      ctx,
      this.ours ? 'NOW PICK A RIVAL' : 'PICK YOUR CLUB',
      this.ours
        ? `You are the ${teamById(this.ours).name}`
        : `${press} to take them on`,
      tall
    );
    // Details for whichever card is in focus.
    const id = this.menu.focused.replace('club-', '');
    const team = TEAMS.find(t => t.id === id);
    if (!team) return;
    const star = starOf(team);
    if (tall) {
      this.tallPanel(ctx, team, this.layout().panel);
      return;
    }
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

  private tallPanel(ctx: Ctx, team: Team, y: number): void {
    const star = starOf(team);
    const big = this.app.height >= 1100;
    const h = this.app.height - y - 8;
    sign(ctx, 12, y, 776, h, { r: 16 });
    drawCrest(ctx, team, 66, y + 56, 40);
    text(ctx, team.name, 124, y + 38, {
      font: displayFont(36, 700),
      align: 'left',
      max: 648,
    });
    text(ctx, team.blurb, 124, y + 80, {
      font: sansFont(28, 700),
      color: INK.creamDim,
      align: 'left',
      max: 648,
    });
    text(ctx, `Star: #${star.number} ${star.name}`, 34, y + (big ? 142 : 124), {
      font: sansFont(30, 800),
      align: 'left',
      max: 740,
    });
    const { spd, sht, pas, str } = star.ratings;
    const row = y + (big ? 200 : 170);
    [
      ['SPD', spd],
      ['SHT', sht],
      ['PAS', pas],
      ['STR', str],
    ].forEach(([label, v], i) => {
      const x = 34 + i * 190;
      text(ctx, String(label), x, row, {
        font: sansFont(28, 800),
        color: INK.creamDim,
        align: 'left',
      });
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x + 66, row - 7, 100, 14);
      ctx.fillStyle = INK.you;
      ctx.fillRect(x + 66, row - 7, (Number(v) / 5) * 100, 14);
    });
  }
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const name = (team: Team): [string, string] => {
  const words = team.name.split(' ');
  const last = words.pop()!;
  return [words.join(' '), last.toUpperCase()];
};

/** A card two to a row, the badge beside the name. */
function tallCard(
  ctx: Ctx,
  team: Team,
  { x, y, w, h }: Box,
  focused: boolean,
  taken: boolean
): void {
  ctx.globalAlpha = taken ? 0.35 : 1;
  sign(ctx, x, y, w, h, {
    r: 14,
    fill: focused ? 'rgba(33, 58, 104, 0.98)' : 'rgba(10, 21, 45, 0.95)',
  });
  ctx.fillStyle = team.primary;
  ctx.fillRect(x + 14, y + 8, w - 28, 7);
  const [first, last] = name(team);
  const cx = x + 250;
  const base = y + h / 2 - 22;
  drawCrest(ctx, team, x + 62, y + h / 2 + 4, Math.min(52, h * 0.34));
  text(ctx, first, cx, base, {
    font: sansFont(28, 800),
    color: INK.creamDim,
    max: 250,
  });
  text(ctx, last, cx, base + 36, { font: displayFont(34, 800), max: 250 });
  pips(ctx, cx - 40, base + 72, ratingPips(team), 5, 7);
  ctx.globalAlpha = 1;
  if (taken) {
    sign(ctx, x + w / 2 - 120, y + h / 2 - 28, 240, 56, {
      r: 10,
      fill: '#f3ead7',
      rule: 'rgba(11, 23, 48, 0.45)',
    });
    text(ctx, 'YOUR CLUB', x + w / 2, y + h / 2 + 1, {
      font: displayFont(30, 800),
      color: INK.navy,
      max: 220,
    });
  }
}

function card(
  ctx: Ctx,
  team: Team,
  { x, y }: Box,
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
