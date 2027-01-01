// The last choices before the puck drops: difficulty and, for friendlies, how
// long to play.

import {
  DIFFICULTIES,
  DIFFICULTY_IDS,
  type DifficultyId,
} from '../../content/rules';
import { teamById } from '../../content/teams';
import { drawCrest } from '../../render/crests';
import { displayFont, INK, sansFont, text, type Ctx } from '../../render/kit';
import { payoutMultiplier } from '../../season/payout';
import { newSeason } from '../../season/season';
import type { App, Screen } from '../app';
import type { Button } from '../menu';
import { heading, MenuScreen } from './base';
import { HubScreen } from './hub';
import { PickerScreen } from './picker';
import { PlayScreen } from './play';
import { ShootoutScreen } from './shootout';

/** One of three choices in a row: its box on either shape of picture. */
const third = (i: number, y: number, h: number, tall: boolean) =>
  tall ? { x: 12 + i * 263, y, w: 250, h } : { x: 112 + i * 198, y, w: 180, h };

const difficultyButtons = (
  current: DifficultyId,
  y: number,
  tall: boolean,
  pick: (id: DifficultyId) => void
): Button[] =>
  DIFFICULTY_IDS.map((id, i) => ({
    id: `diff-${id}`,
    ...third(i, y, tall ? 116 : 52, tall),
    label: DIFFICULTIES[id].name.toUpperCase(),
    size: tall ? 38 : undefined,
    on: current === id,
    act: () => pick(id),
  }));

const startButton = (height: number, y: number) =>
  height > 600
    ? { x: 100, y: height - 140, w: 600, h: 124, size: 44 }
    : { x: 250, y, w: 300, h: 62 };

/** The league screen's rows, from the top of a tall picture. */
function leagueRows(height: number) {
  const diff = 140 + (height - 140) * 0.46;
  const crest = 140 + (height - 140) * 0.17;
  return { crest, name: crest + 140, diff, blurb: diff + 154 };
}

/** The matchup's rows, stacked up from the button at the foot. */
function matchupRows(height: number, exhibition: boolean) {
  const start = height - 140;
  const length = start - 124;
  const diff = exhibition ? length - 132 : start - 150;
  const pays = diff - 28;
  const name = pays - 84;
  const crest = (132 + name - 24) / 2;
  return { diff, length, pays, name, crest };
}

/** Pick a difficulty, then the season begins. */
export class LeagueScreen extends MenuScreen {
  constructor(
    app: App,
    private readonly team: string
  ) {
    super(app);
    this.menu.focusOn('start');
  }

  protected back(): Screen {
    return new PickerScreen(this.app, 'season');
  }

  protected build(): Button[] {
    const { settings } = this.app.profile;
    const { tall, height } = this.app;
    const y = tall ? leagueRows(height).diff : 312;
    return [
      ...difficultyButtons(settings.difficulty, y, tall, id => {
        settings.difficulty = id;
        this.app.save();
        this.refresh();
      }),
      {
        id: 'start',
        ...startButton(height, 456),
        label: 'START SEASON',
        primary: true,
        act: () => this.start(),
      },
    ];
  }

  private start(): void {
    const { profile } = this.app;
    profile.season = newSeason(
      profile.seasonSeed,
      this.team,
      profile.settings.difficulty
    );
    this.app.save();
    this.app.go(new HubScreen(this.app));
  }

  protected paint(ctx: Ctx): void {
    const team = teamById(this.team);
    const { tall, height } = this.app;
    const at = tall
      ? leagueRows(height)
      : { crest: 162, name: 248, diff: 312, blurb: 394 };
    heading(
      ctx,
      'CHOOSE YOUR LEAGUE',
      'Difficulty is set for the whole season',
      tall
    );
    drawCrest(ctx, team, 400, at.crest, tall ? 96 : 58);
    text(ctx, team.name, 400, at.name, {
      font: displayFont(tall ? 44 : 26, 800),
      halo: 5,
      max: 760,
    });
    const d = DIFFICULTIES[this.app.profile.settings.difficulty];
    const note = sansFont(tall ? 30 : 20, 700);
    text(ctx, d.blurb, 400, at.blurb, { font: note, halo: 4, max: 770 });
    text(
      ctx,
      `Pays ${Math.round(d.payout * 100)}% points`,
      400,
      at.blurb + (tall ? 40 : 28),
      { font: note, color: INK.creamDim, halo: 4 }
    );
  }
}

export class MatchupScreen extends MenuScreen {
  constructor(
    app: App,
    private readonly mode: 'exhibition' | 'shootout',
    private readonly us: string,
    private readonly them: string
  ) {
    super(app);
    this.menu.focusOn('start');
  }

  protected back(): Screen {
    return new PickerScreen(this.app, this.mode, this.us);
  }

  private key(): string {
    const { difficulty } = this.app.profile.settings;
    return `${this.mode === 'shootout' ? 'so' : 'ex'}:${difficulty}:${this.them}`;
  }

  private multiplier(): number {
    const { settings, paid } = this.app.profile;
    return payoutMultiplier({
      occasion: this.mode,
      difficulty: settings.difficulty,
      team: this.us,
      opponent: this.them,
      length: settings.length,
      assists: settings.assists,
      repeats: paid[this.key()] ?? 0,
    });
  }

  protected build(): Button[] {
    const { settings } = this.app.profile;
    const { tall, height } = this.app;
    const at = tall
      ? matchupRows(height, this.mode === 'exhibition')
      : { diff: 302, length: 378 };
    const list: Button[] = [
      ...difficultyButtons(settings.difficulty, at.diff, tall, id => {
        settings.difficulty = id;
        this.app.save();
        this.refresh();
      }),
      {
        id: 'start',
        ...startButton(height, 470),
        label: this.mode === 'shootout' ? 'TAKE THE ICE' : 'DROP THE PUCK',
        primary: true,
        act: () => this.start(),
      },
    ];
    if (this.mode === 'exhibition') {
      (['short', 'normal', 'long'] as const).forEach((length, i) => {
        list.push({
          id: `len-${length}`,
          ...third(i, at.length, tall ? 110 : 44, tall),
          label: length.toUpperCase(),
          size: tall ? 34 : 20,
          on: settings.length === length,
          act: () => {
            settings.length = length;
            this.app.save();
            this.refresh();
          },
        });
      });
    }
    return list;
  }

  private start(): void {
    const { app } = this;
    const { profile } = app;
    const key = this.key();
    const multiplier = this.multiplier();
    // Counted at the start, so walking out of a friendly still uses it up.
    profile.paid[key] = (profile.paid[key] ?? 0) + 1;
    app.save();
    if (this.mode === 'shootout') {
      app.go(
        new ShootoutScreen(app, {
          home: teamById(this.us),
          away: teamById(this.them),
          difficulty: profile.settings.difficulty,
          multiplier,
        })
      );
      return;
    }
    app.go(
      new PlayScreen(app, {
        occasion: 'exhibition',
        home: teamById(this.us),
        away: teamById(this.them),
        difficulty: profile.settings.difficulty,
        length: profile.settings.length,
        paidKey: key,
        multiplier,
        resume: null,
      })
    );
  }

  protected paint(ctx: Ctx): void {
    const us = teamById(this.us);
    const them = teamById(this.them);
    const { tall, height } = this.app;
    const title = this.mode === 'shootout' ? 'SHOOT-OUT' : 'EXHIBITION';
    heading(ctx, title, undefined, tall);
    const at = tall
      ? matchupRows(height, this.mode === 'exhibition')
      : { crest: 140, name: 222, pays: 448 };
    const crest = tall ? Math.min(100, (at.name - 150) / 2) : 58;
    for (const [team, x] of [
      [us, 200],
      [them, 600],
    ] as const) {
      drawCrest(ctx, team, x, at.crest, crest);
      text(ctx, team.name, x, at.name, {
        font: displayFont(tall ? 34 : 22, 800),
        max: tall ? 360 : 340,
        halo: 5,
      });
      text(ctx, team.styleLabel, x, at.name + (tall ? 42 : 28), {
        font: sansFont(tall ? 28 : 20, 700),
        color: INK.creamDim,
        halo: 4,
      });
    }
    text(ctx, 'v', 400, at.crest + 2, {
      font: displayFont(tall ? 56 : 36, 800),
      halo: 5,
    });
    const value = Math.round(this.multiplier() * 100);
    text(ctx, `Pays ${value}% of a league match`, 400, at.pays, {
      font: sansFont(tall ? 28 : 20, 700),
      color: INK.creamDim,
      halo: 4,
    });
  }
}
