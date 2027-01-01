// The final card. It sits high so the shell's results can dock underneath.

import { DIFFICULTIES, type DifficultyId } from '../../content/rules';
import { drawCrest } from '../../render/crests';
import {
  displayFont,
  INK,
  sansFont,
  sign,
  text,
  wrap,
  type Ctx,
} from '../../render/kit';
import type { Scene } from '../../render/scene';
import type { Match } from '../../sim/types';
import type { App, Screen } from '../app';
import type { Intent } from '../input';
import { Menu, type Button } from '../menu';
import type { Summary } from './settle';

/** A player who walks away still gets the run closed. */
const AUTO_FINISH = 25;

/** The tall card: its height, and the buttons' under it. */
const CARD = 730;
const TALL_BUTTON = 120;

/** A win this wide says the difficulty is too low. */
const LOPSIDED = 4;
const NEXT_UP: Record<DifficultyId, DifficultyId | null> = {
  rookie: 'pro',
  pro: 'elite',
  elite: null,
};

/** The difficulty worth offering after this match, if any. */
export function stepUp(s: Summary): DifficultyId | null {
  return s.score[0] - s.score[1] >= LOPSIDED
    ? NEXT_UP[s.setup.difficulty]
    : null;
}

export class ResultScreen implements Screen {
  private readonly menu: Menu;
  private age = 0;
  private done = false;
  private readonly buttons: Button[];

  get won(): boolean {
    return this.summary.score[0] > this.summary.score[1];
  }

  constructor(
    private readonly app: App,
    private readonly summary: Summary,
    private readonly scene: Scene,
    private readonly match: Match
  ) {
    this.menu = new Menu(s =>
      app.sound.play(s === 'move' ? 'menuMove' : 'menuPick', 0.6)
    );
    this.buttons = [
      {
        id: 'continue',
        x: 280,
        y: 372,
        w: 240,
        h: 60,
        label: 'CONTINUE',
        primary: true,
        act: () => this.close(),
      },
    ];
    const next = stepUp(summary);
    if (next) this.offer(next);
    app.sound.play(
      summary.score[0] > summary.score[1] ? 'reward' : 'groan',
      0.9
    );
  }

  /** A second button: take the next difficulty from here on. */
  private offer(next: DifficultyId): void {
    const go = this.buttons[0];
    go.x = 416;
    const button: Button = {
      id: 'harder',
      x: 144,
      y: go.y,
      w: 240,
      h: go.h,
      label: `TRY ${DIFFICULTIES[next].name.toUpperCase()}`,
      sub: 'That was easy',
      act: () => {
        const { profile } = this.app;
        profile.settings.difficulty = next;
        if (profile.season && this.summary.setup.occasion !== 'exhibition') {
          profile.season.difficulty = next;
        }
        this.app.save();
        button.label = `${DIFFICULTIES[next].name.toUpperCase()} SET`;
        button.sub = 'From the next match';
        button.on = true;
      },
    };
    this.buttons.push(button);
  }

  /** The buttons sit under the card, whatever shape the picture is. */
  private place(): void {
    const { tall, height } = this.app;
    const [go, harder] = this.buttons;
    const y = tall ? cardTop(height) + CARD + 20 : 372;
    const h = tall ? TALL_BUTTON : 60;
    const size = tall ? 44 : undefined;
    const w = tall ? (harder ? 364 : 440) : 240;
    Object.assign(go, {
      x: harder ? 416 : 400 - w / 2,
      y,
      w,
      h,
      size,
    });
    if (harder) {
      Object.assign(harder, { x: tall ? 20 : 144, y, w, h, size });
    }
  }

  private close(): void {
    if (this.done) return;
    this.done = true;
    this.app.finishRun();
  }

  update(dt: number, intent: Intent): void {
    this.age += dt;
    this.scene.update(dt, this.match, this.app.framing);
    this.place();
    // A moment's grace, so a mashed shot does not skip the card.
    if (this.age < 0.9 || this.done) return;
    this.menu.update(intent, this.buttons);
    if (this.age > AUTO_FINISH) this.close();
  }

  render(ctx: Ctx): void {
    this.scene.draw(ctx, this.match, { marker: false });
    if (this.app.tall) drawTallSummary(ctx, this.summary, this.app.height);
    else drawSummary(ctx, this.summary);
    this.place();
    // Once the run is over the shell's buttons are the ones that work.
    if (!this.done && !this.app.over) this.menu.draw(ctx, this.buttons);
  }
}

/** How many names fit on the card before the rest become "others". */
const NAMED_SCORERS = 4;

const cardTop = (height: number): number =>
  Math.max(20, (height - CARD - TALL_BUTTON - 20) / 2);

/** "Scorers: Ames x2, Bell", busiest first. */
function scorerLine(s: Summary): string {
  const goals = new Map<string, number>();
  for (const g of s.goals) {
    if (g.side !== 0) continue;
    const name = g.scorerName.split(' ').slice(-1)[0];
    goals.set(name, (goals.get(name) ?? 0) + 1);
  }
  const named = [...goals]
    .sort((a, b) => b[1] - a[1])
    .slice(0, NAMED_SCORERS)
    // A no-break space keeps a name and its tally on one line.
    .map(([name, n]) => (n > 1 ? `${name}\u00a0x${n}` : name));
  const more = goals.size > NAMED_SCORERS ? ' and others' : '';
  return named.length
    ? `Scorers: ${named.join(', ')}${more}`
    : 'No scorers tonight';
}

/** Wrapped so the type is never squeezed. */
function drawScorers(ctx: Ctx, s: Summary): void {
  ctx.font = sansFont(20, 700);
  const lines = wrap(ctx, scorerLine(s), 370);
  const top = lines.length > 1 ? 146 : 156;
  lines.forEach((line, i) =>
    text(ctx, line, 400, top + i * 23, {
      font: sansFont(20, 700),
      color: INK.creamDim,
    })
  );
}

const rowsOf = (s: Summary): Array<[string, number, number]> => [
  ['Shots', s.stats[0].shots, s.stats[1].shots],
  ['Saves', s.stats[0].saves, s.stats[1].saves],
  ['Hits', s.stats[0].hits, s.stats[1].hits],
  ['Face-offs', s.stats[0].faceoffWins, s.stats[1].faceoffWins],
];

/**
 * The card on an upright phone. The shell shrinks this picture when the run
 * ends, so nothing on it is under 42 units.
 */
function drawTallSummary(ctx: Ctx, s: Summary, height: number): void {
  ctx.fillStyle = 'rgba(5, 10, 22, 0.72)';
  ctx.fillRect(0, 0, 800, height);
  const top = cardTop(height);
  sign(ctx, 12, top, 776, CARD, { r: 24 });

  const { home, away } = s.setup;
  const won = s.score[0] > s.score[1];
  text(ctx, s.headline, 400, top + 56, {
    font: displayFont(58, 800),
    color: s.champion ? INK.you : INK.cream,
    max: 730,
  });
  for (const [team, x] of [
    [home, 136],
    [away, 664],
  ] as const) {
    drawCrest(ctx, team, x, top + 158, 58);
    text(ctx, team.short, x, top + 248, { font: displayFont(46, 800) });
  }
  text(ctx, `${s.score[0]} - ${s.score[1]}`, 400, top + 174, {
    font: displayFont(120, 800),
    max: 360,
  });
  if (s.score[0] !== s.score[1]) {
    ctx.fillStyle = INK.you;
    ctx.fillRect(won ? 86 : 614, top + 276, 100, 8);
  }

  ctx.font = sansFont(42, 700);
  const scorers = wrap(ctx, scorerLine(s), 740).slice(0, 1);
  text(ctx, scorers[0], 400, top + 318, {
    font: sansFont(42, 700),
    color: INK.creamDim,
    max: 744,
  });

  rowsOf(s).forEach(([label, a, b], i) => {
    const y = top + 378 + i * 52;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    if (i % 2 === 0) ctx.fillRect(90, y - 26, 620, 52);
    text(ctx, String(a), 150, y, { font: displayFont(44, 700) });
    text(ctx, label, 400, y, { font: sansFont(42, 700), color: INK.creamDim });
    text(ctx, String(b), 650, y, { font: displayFont(44, 700) });
  });

  ctx.font = sansFont(42, 800);
  const note = wrap(ctx, s.note, 740).slice(0, 2);
  const first = top + 602 - (note.length - 1) * 2;
  note.forEach((line, i) =>
    text(ctx, line, 400, first + i * 44, {
      font: sansFont(42, 800),
      max: 744,
    })
  );
  const extra = s.trainingEarned ? `  +${s.trainingEarned} training` : '';
  text(ctx, `${s.points.toLocaleString()} points${extra}`, 400, top + 694, {
    font: displayFont(48, 800),
    color: INK.you,
    max: 744,
  });
}

export function drawSummary(ctx: Ctx, s: Summary): void {
  ctx.fillStyle = 'rgba(5, 10, 22, 0.68)';
  ctx.fillRect(0, 0, 800, 600);
  sign(ctx, 90, 14, 620, 346, { r: 18 });

  const { home, away } = s.setup;
  const won = s.score[0] > s.score[1];
  text(ctx, s.headline, 400, 46, {
    font: displayFont(32, 800),
    color: s.champion ? INK.you : INK.cream,
  });
  drawCrest(ctx, home, 178, 112, 44);
  drawCrest(ctx, away, 622, 112, 44);
  text(ctx, home.short, 178, 172, { font: displayFont(20, 700) });
  text(ctx, away.short, 622, 172, { font: displayFont(20, 700) });
  text(ctx, `${s.score[0]}  -  ${s.score[1]}`, 400, 108, {
    font: displayFont(62, 800),
  });
  // Underline the winner, so it is not told by order alone.
  if (s.score[0] !== s.score[1]) {
    ctx.fillStyle = INK.you;
    ctx.fillRect(won ? 150 : 594, 186, 56, 4);
  }
  drawScorers(ctx, s);

  rowsOf(s).forEach(([label, a, b], i) => {
    const y = 206 + i * 25;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    if (i % 2 === 0) ctx.fillRect(220, y - 12, 360, 24);
    text(ctx, String(a), 250, y, { font: displayFont(21, 700) });
    text(ctx, label, 400, y, { font: sansFont(20, 700), color: INK.creamDim });
    text(ctx, String(b), 550, y, { font: displayFont(21, 700) });
  });

  text(ctx, s.note, 400, 311, { font: sansFont(21, 800), max: 580 });
  const extra = s.trainingEarned
    ? `   +${s.trainingEarned} training point${s.trainingEarned > 1 ? 's' : ''}`
    : '';
  text(ctx, `${s.points.toLocaleString()} points${extra}`, 400, 339, {
    font: displayFont(21, 700),
    color: INK.you,
    max: 580,
  });
}
