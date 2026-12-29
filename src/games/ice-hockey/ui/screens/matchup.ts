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

const difficultyButtons = (
  current: DifficultyId,
  y: number,
  pick: (id: DifficultyId) => void
): Button[] =>
  DIFFICULTY_IDS.map((id, i) => ({
    id: `diff-${id}`,
    x: 112 + i * 198,
    y,
    w: 180,
    h: 52,
    label: DIFFICULTIES[id].name.toUpperCase(),
    on: current === id,
    act: () => pick(id),
  }));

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
    return [
      ...difficultyButtons(settings.difficulty, 312, id => {
        settings.difficulty = id;
        this.app.save();
        this.refresh();
      }),
      {
        id: 'start',
        x: 250,
        y: 456,
        w: 300,
        h: 62,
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
    heading(
      ctx,
      'CHOOSE YOUR LEAGUE',
      'Difficulty is set for the whole season'
    );
    drawCrest(ctx, team, 400, 162, 58);
    text(ctx, team.name, 400, 248, { font: displayFont(26, 800), halo: 5 });
    const d = DIFFICULTIES[this.app.profile.settings.difficulty];
    text(ctx, d.blurb, 400, 394, { font: sansFont(20, 700), halo: 4 });
    text(ctx, `Pays ${Math.round(d.payout * 100)}% points`, 400, 422, {
      font: sansFont(16, 700),
      color: INK.creamDim,
      halo: 4,
    });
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
    const list: Button[] = [
      ...difficultyButtons(settings.difficulty, 302, id => {
        settings.difficulty = id;
        this.app.save();
        this.refresh();
      }),
      {
        id: 'start',
        x: 250,
        y: 470,
        w: 300,
        h: 62,
        label: this.mode === 'shootout' ? 'TAKE THE ICE' : 'DROP THE PUCK',
        primary: true,
        act: () => this.start(),
      },
    ];
    if (this.mode === 'exhibition') {
      (['short', 'normal', 'long'] as const).forEach((length, i) => {
        list.push({
          id: `len-${length}`,
          x: 112 + i * 198,
          y: 378,
          w: 180,
          h: 44,
          label: length.toUpperCase(),
          size: 17,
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
    heading(ctx, this.mode === 'shootout' ? 'SHOOT-OUT' : 'EXHIBITION');
    for (const [team, x] of [
      [us, 200],
      [them, 600],
    ] as const) {
      drawCrest(ctx, team, x, 140, 58);
      text(ctx, team.name, x, 222, {
        font: displayFont(19, 800),
        max: 330,
        halo: 5,
      });
      text(ctx, team.styleLabel, x, 250, {
        font: sansFont(17, 700),
        color: INK.creamDim,
        halo: 4,
      });
    }
    text(ctx, 'v', 400, 142, { font: displayFont(36, 800), halo: 5 });
    const value = Math.round(this.multiplier() * 100);
    text(ctx, `Pays ${value}% of a league match`, 400, 448, {
      font: sansFont(17, 700),
      color: INK.creamDim,
      halo: 4,
    });
  }
}
