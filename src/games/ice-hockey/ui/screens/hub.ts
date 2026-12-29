// The league office: the table, the next fixture and your bench.

import { DIFFICULTIES } from '../../content/rules';
import { starOf, teamById } from '../../content/teams';
import { drawCrest } from '../../render/crests';
import {
  clockText,
  displayFont,
  INK,
  sansFont,
  sign,
  text,
  type Ctx,
} from '../../render/kit';
import { periodName } from '../../render/hud';
import { payoutMultiplier } from '../../season/payout';
import {
  nextFixture,
  ROUNDS,
  seriesScore,
  standings,
  finalists,
  type Fixture,
  type Season,
} from '../../season/season';
import type { App, Screen } from '../app';
import type { Button } from '../menu';
import { heading, MenuScreen } from './base';
import { PlayScreen } from './play';
import { PickerScreen } from './picker';
import { TacticsScreen } from './tactics';
import { TitleScreen } from './title';
import { TrainingScreen } from './training';

export class HubScreen extends MenuScreen {
  constructor(app: App) {
    super(app);
    this.dim = 0.86;
    this.menu.focusOn('play');
  }

  private get season(): Season {
    return this.app.profile.season!;
  }

  protected back(): Screen {
    return new TitleScreen(this.app);
  }

  protected build(): Button[] {
    const { app } = this;
    const season = this.season;
    const fixture = nextFixture(season);
    if (!fixture) {
      return [
        {
          id: 'play',
          x: 448,
          y: 432,
          w: 336,
          h: 68,
          label: 'NEW SEASON',
          primary: true,
          act: () => {
            app.profile.season = null;
            app.save();
            app.go(new PickerScreen(app, 'season'));
          },
        },
      ];
    }
    const paused = season.suspended;
    return [
      {
        id: 'play',
        x: 448,
        y: 410,
        w: 336,
        h: 68,
        label: paused ? 'RESUME MATCH' : 'PLAY MATCH',
        sub: paused
          ? `${periodName(paused.period)} ${clockText(paused.clock)}, ${paused.score[0]}-${paused.score[1]}`
          : undefined,
        primary: true,
        act: () => this.play(fixture),
      },
      {
        id: 'tactics',
        x: 448,
        y: 492,
        w: 162,
        h: 56,
        label: 'TACTICS',
        size: 17,
        disabled: !!paused,
        act: () => app.go(new TacticsScreen(app)),
      },
      {
        id: 'training',
        x: 622,
        y: 492,
        w: 162,
        h: 56,
        label: 'TRAINING',
        sub: `${season.points} point${season.points === 1 ? '' : 's'}`,
        size: 17,
        disabled: !!paused,
        act: () => app.go(new TrainingScreen(app)),
      },
    ];
  }

  private play(fixture: Fixture): void {
    const { app } = this;
    const season = this.season;
    const { settings, paid } = app.profile;
    const key = `${season.seed}:${fixture.stage}:${fixture.round}`;
    const multiplier = payoutMultiplier({
      occasion: fixture.stage,
      difficulty: season.difficulty,
      team: season.team,
      opponent: fixture.opponent,
      length: settings.length,
      assists: settings.assists,
      // A resumed match is the same payment, not a second one.
      repeats: season.suspended
        ? Math.max(0, (paid[key] ?? 1) - 1)
        : (paid[key] ?? 0),
    });
    if (!season.suspended) paid[key] = (paid[key] ?? 0) + 1;
    app.save();
    app.go(
      new PlayScreen(app, {
        occasion: fixture.stage,
        home: teamById(season.team),
        away: teamById(fixture.opponent),
        difficulty: season.difficulty,
        length: settings.length,
        paidKey: key,
        multiplier,
        resume: season.suspended,
      })
    );
  }

  protected paint(ctx: Ctx): void {
    const season = this.season;
    heading(ctx, 'QUAYSIDE LEAGUE');
    this.table(ctx, season);
    sign(ctx, 440, 70, 352, 494, { r: 14 });
    const fixture = nextFixture(season);
    if (!fixture) {
      this.ending(ctx, season);
      return;
    }
    const them = teamById(fixture.opponent);
    const [a, b] = seriesScore(season);
    const pair = finalists(season);
    const mine = pair?.[0] === season.team ? a : b;
    const title =
      fixture.stage === 'regular'
        ? `ROUND ${season.round + 1} OF ${ROUNDS}`
        : fixture.stage === 'semi'
          ? 'SEMI-FINAL'
          : `CUP FINAL, GAME ${season.round + 1}`;
    text(ctx, title, 616, 100, { font: displayFont(22, 800), max: 320 });
    if (fixture.stage === 'final') {
      text(ctx, `Series ${mine}-${a + b - mine}, first to two`, 616, 126, {
        font: sansFont(18, 700),
        color: INK.creamDim,
      });
    }
    drawCrest(ctx, them, 616, 186, 52);
    text(ctx, them.name, 616, 262, { font: displayFont(19, 800), max: 326 });
    text(ctx, them.styleLabel, 616, 290, {
      font: sansFont(18, 800),
      color: '#8fd8ff',
    });
    text(ctx, them.blurb, 616, 318, {
      font: sansFont(18, 700),
      color: INK.creamDim,
      max: 328,
    });
    const star = starOf(them);
    text(ctx, `Watch #${star.number} ${star.name}`, 616, 348, {
      font: sansFont(17, 800),
      max: 320,
    });
    text(ctx, `${DIFFICULTIES[season.difficulty].name} league`, 616, 382, {
      font: sansFont(18, 700),
      color: INK.creamDim,
    });
  }

  private table(ctx: Ctx, season: Season): void {
    sign(ctx, 8, 70, 422, 494, { r: 14 });
    const columns: Array<[string, number]> = [
      ['P', 232],
      ['W', 266],
      ['T', 300],
      ['L', 334],
      ['PTS', 390],
    ];
    for (const [label, x] of columns) {
      text(ctx, label, x, 100, {
        font: sansFont(18, 800),
        color: INK.creamDim,
      });
    }
    standings(season).forEach((row, i) => {
      const team = teamById(row.team);
      const y = 142 + i * 50 + (i >= 4 ? 8 : 0);
      if (row.team === season.team) {
        ctx.fillStyle = 'rgba(180, 255, 57, 0.16)';
        ctx.fillRect(16, y - 23, 406, 46);
        ctx.fillStyle = INK.you;
        ctx.fillRect(16, y - 23, 5, 46);
      }
      text(ctx, String(i + 1), 36, y, { font: sansFont(17, 800) });
      drawCrest(ctx, team, 74, y, 19);
      text(ctx, team.name.split(' ').slice(-1)[0], 102, y, {
        font: sansFont(19, 800),
        align: 'left',
        max: 110,
      });
      [row.played, row.wins, row.ties, row.losses].forEach((v, k) => {
        text(ctx, String(v), columns[k][1], y, {
          font: sansFont(18, 700),
        });
      });
      text(ctx, String(row.points), 390, y, {
        font: sansFont(20, 800),
        color: INK.you,
      });
    });
    // The playoff line.
    ctx.strokeStyle = INK.cream;
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(22, 321);
    ctx.lineTo(416, 321);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'Top four make the playoffs', 219, 546, {
      font: sansFont(17, 700),
      color: INK.creamDim,
    });
  }

  private ending(ctx: Ctx, season: Season): void {
    const champion = season.champion ? teamById(season.champion) : null;
    const won = season.champion === season.team;
    text(ctx, won ? 'CHAMPIONS!' : 'SEASON OVER', 616, 112, {
      font: displayFont(28, 800),
      color: won ? INK.you : INK.cream,
    });
    if (champion) {
      drawCrest(ctx, champion, 616, 236, 74);
      text(ctx, champion.name, 616, 340, {
        font: displayFont(19, 800),
        max: 326,
      });
      text(ctx, 'lift the Harbour Cup', 616, 368, {
        font: sansFont(18, 700),
        color: INK.creamDim,
      });
    }
  }
}
