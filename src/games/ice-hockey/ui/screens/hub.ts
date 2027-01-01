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

  /**
   * Upright the table sits over the fixture, and the buttons at the foot: one
   * row of them when the picture is short.
   */
  private layout() {
    const { height } = this.app;
    const short = height < 900;
    const play = height - (short ? 122 : 248);
    const fixtureH = Math.max(170, Math.min(320, 180 + (height - 940) * 0.3));
    const fixtureY = play - 12 - fixtureH;
    const rowH = Math.min(66, (fixtureY - 12 - 134 - 56) / 8);
    return { short, play, fixtureY, fixtureH, rowH };
  }

  protected build(): Button[] {
    const { app } = this;
    const season = this.season;
    const fixture = nextFixture(season);
    const tall = app.tall;
    const at = this.layout();
    if (!fixture) {
      return [
        {
          id: 'play',
          x: 448,
          y: 432,
          w: 336,
          h: 68,
          ...(tall ? { x: 100, y: at.play, w: 600, h: 112, size: 44 } : null),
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
        ...(tall
          ? {
              x: 12,
              y: at.play,
              w: at.short ? 372 : 776,
              h: 112,
              size: at.short ? 34 : 46,
            }
          : null),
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
        size: 20,
        ...(tall
          ? at.short
            ? { x: 394, y: at.play, w: 192, h: 112, size: 28 }
            : { x: 12, y: at.play + 124, w: 383, h: 112, size: 36 }
          : null),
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
        size: 20,
        ...(tall
          ? at.short
            ? { x: 596, y: at.play, w: 192, h: 112, size: 28 }
            : { x: 405, y: at.play + 124, w: 383, h: 112, size: 36 }
          : null),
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
    if (this.app.tall) {
      heading(ctx, 'QUAYSIDE LEAGUE', 'Top four go through', true);
      this.tallTable(ctx, season);
      this.tallFixture(ctx, season);
      return;
    }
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
        font: sansFont(20, 700),
        color: INK.creamDim,
      });
    }
    drawCrest(ctx, them, 616, 186, 52);
    text(ctx, them.name, 616, 262, { font: displayFont(22, 800), max: 326 });
    text(ctx, them.styleLabel, 616, 292, {
      font: sansFont(21, 800),
      color: '#8fd8ff',
    });
    text(ctx, them.tell, 616, 320, {
      font: sansFont(20, 700),
      max: 328,
    });
    const star = starOf(them);
    text(ctx, `Watch #${star.number} ${star.name}`, 616, 352, {
      font: sansFont(20, 800),
      max: 326,
    });
    text(ctx, `${DIFFICULTIES[season.difficulty].name} league`, 616, 384, {
      font: sansFont(20, 700),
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
        font: sansFont(20, 800),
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
      text(ctx, String(i + 1), 36, y, { font: sansFont(20, 800) });
      drawCrest(ctx, team, 74, y, 19);
      text(ctx, team.name.split(' ').slice(-1)[0], 102, y, {
        font: sansFont(21, 800),
        align: 'left',
        max: 112,
      });
      [row.played, row.wins, row.ties, row.losses].forEach((v, k) => {
        text(ctx, String(v), columns[k][1], y, {
          font: sansFont(21, 700),
        });
      });
      text(ctx, String(row.points), 390, y, {
        font: sansFont(22, 800),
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
    text(ctx, 'Top four go through', 219, 546, {
      font: sansFont(20, 700),
      color: INK.creamDim,
    });
  }

  private tallTable(ctx: Ctx, season: Season): void {
    const { rowH } = this.layout();
    const top = 134;
    sign(ctx, 12, top, 776, 56 + rowH * 8, { r: 14 });
    const columns: Array<[string, number]> = [
      ['P', 432],
      ['W', 500],
      ['T', 568],
      ['L', 636],
      ['PTS', 728],
    ];
    const head = { font: sansFont(28, 800), color: INK.creamDim };
    for (const [label, x] of columns) text(ctx, label, x, top + 28, head);
    standings(season).forEach((row, i) => {
      const team = teamById(row.team);
      const y = top + 48 + rowH * (i + 0.5);
      if (row.team === season.team) {
        ctx.fillStyle = 'rgba(180, 255, 57, 0.18)';
        ctx.fillRect(20, y - rowH / 2 + 1, 760, rowH - 2);
        ctx.fillStyle = INK.you;
        ctx.fillRect(20, y - rowH / 2 + 1, 7, rowH - 2);
      }
      const font = sansFont(30, 800);
      text(ctx, String(i + 1), 52, y, { font });
      drawCrest(ctx, team, 104, y, Math.min(23, rowH / 2 - 2));
      text(ctx, team.name.split(' ').slice(-1)[0], 140, y, {
        font,
        align: 'left',
        max: 260,
      });
      [row.played, row.wins, row.ties, row.losses].forEach((v, k) => {
        text(ctx, String(v), columns[k][1], y, { font: sansFont(30, 700) });
      });
      text(ctx, String(row.points), 728, y, {
        font: sansFont(32, 800),
        color: INK.you,
      });
    });
    // The playoff line.
    const cut = top + 48 + rowH * 4;
    ctx.strokeStyle = INK.cream;
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, cut);
    ctx.lineTo(778, cut);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private tallFixture(ctx: Ctx, season: Season): void {
    const { fixtureY: y, fixtureH: h } = this.layout();
    sign(ctx, 12, y, 776, h, { r: 14 });
    const fixture = nextFixture(season);
    // Four lines, spread through whatever height the panel has.
    const line = (i: number) => y + (h / 4) * (i + 0.5) + (i ? 0 : 2);
    const badge = Math.min(74, h / 2 - 24);
    if (!fixture) {
      const champion = season.champion ? teamById(season.champion) : null;
      const won = season.champion === season.team;
      text(ctx, won ? 'CHAMPIONS!' : 'SEASON OVER', 490, line(0), {
        font: displayFont(40, 800),
        color: won ? INK.you : INK.cream,
      });
      if (!champion) return;
      drawCrest(ctx, champion, 110, y + h / 2, badge);
      text(ctx, champion.name, 490, line(1), {
        font: displayFont(34, 800),
        max: 560,
      });
      text(ctx, 'lift the Harbour Cup', 490, line(2), {
        font: sansFont(30, 700),
        color: INK.creamDim,
      });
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
          : `CUP FINAL ${season.round + 1}, SERIES ${mine}-${a + b - mine}`;
    const league = DIFFICULTIES[season.difficulty].name;
    drawCrest(ctx, them, 100, y + h / 2, badge);
    text(ctx, `${title}  -  ${league}`, 486, line(0), {
      font: displayFont(28, 800),
      color: INK.creamDim,
      max: 580,
    });
    text(ctx, them.name, 486, line(1), {
      font: displayFont(36, 800),
      max: 580,
    });
    text(ctx, `${them.styleLabel}: ${them.tell}`, 486, line(2), {
      font: sansFont(28, 700),
      color: '#8fd8ff',
      max: 580,
    });
    const star = starOf(them);
    text(ctx, `Watch #${star.number} ${star.name}`, 486, line(3), {
      font: sansFont(30, 800),
      max: 580,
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
        font: displayFont(22, 800),
        max: 326,
      });
      text(ctx, 'lift the Harbour Cup', 616, 370, {
        font: sansFont(21, 700),
        color: INK.creamDim,
      });
    }
  }
}
