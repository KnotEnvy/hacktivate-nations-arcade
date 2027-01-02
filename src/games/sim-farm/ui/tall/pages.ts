// Title, confirm, challenges, help, the season's summary and the endings, laid
// out for an upright phone: words large, choices low where the thumbs are.

import { CHALLENGES, CHALLENGE_IDS, type ChallengeId } from '../../content/modes';
import { GOAL_IDS } from '../../content/town';
import { portrait } from '../../render/creatures';
import { coinIcon, toolIcon } from '../../render/icons';
import { card, text, wrap } from '../../render/kit';
import type { Rect } from '../../render/layout';
import { INK, INK_SOFT } from '../../render/palette';
import { goalsDone } from '../../sim/town';
import { SEASON_NAMES } from '../../sim/types';
import type { App, View, Widget } from '../app';
import {
  HELP,
  askKeepFarming,
  challengeState,
  endingText,
  endingTitle,
  logo,
  nextMark,
  projectRow,
  restoreAsk,
  titleEntries,
} from '../pages';
import { art, button, paintButton } from '../widgets';
import { closeButton, note, paintSheet, statLine, UNDER_TITLE } from './kit';

export function tallTitle(app: App, time: number): View {
  const { h } = app.stage;
  const entries = titleEntries(app);
  const row = 128;
  // The choices stack up from the foot; the farm shows above them.
  const top = h - 140 - entries.length * row;
  const widgets: Widget[] = [];
  entries.forEach(({ id, label, sub, press, slot }, i) => {
    const y = top + i * row;
    const undo = slot ? restoreAsk(app, slot) : null;
    widgets.push(
      button(
        id,
        { x: 100, y, w: undo ? 490 : 600, h: row - 6 },
        { label, sub, size: 40, subSize: 29, style: i === 0 ? 'go' : 'button' },
        press
      )
    );
    if (undo) {
      widgets.push(
        button(
          `restore-${slot}`,
          { x: 600, y, w: 130, h: row - 6 },
          { label: 'Undo', size: 30 },
          undo
        )
      );
    }
  });
  widgets.push(
    button(
      'help',
      { x: 250, y: h - 130, w: 300, h: 118 },
      { label: 'How to farm', size: 32, icon: toolIcon('book'), iconSize: 52 },
      () => app.go('help')
    )
  );
  return {
    widgets,
    focus: entries[0].id,
    paint: ctx => {
      ctx.save();
      ctx.translate(400, 190);
      ctx.scale(1.55, 1.55);
      logo(ctx, 0, 0, time);
      ctx.restore();
    },
  };
}

export function tallConfirm(app: App): View {
  const question = app.question;
  if (!question) return { widgets: [] };
  const { h } = app.stage;
  const top = Math.round(h / 2) - 280;
  return {
    widgets: [
      button(
        'keep',
        { x: 66, y: top + 360, w: 330, h: 140 },
        { label: question.no, size: 38, style: 'go' },
        () => app.go(question.back)
      ),
      button(
        'wipe',
        { x: 404, y: top + 360, w: 330, h: 140 },
        {
          label: question.yes,
          size: 38,
          style: question.safe ? 'button' : 'bad',
        },
        question.run
      ),
    ],
    focus: 'keep',
    paint: ctx => {
      ctx.fillStyle = 'rgba(30,20,30,0.55)';
      ctx.fillRect(0, 0, 800, h);
      card(ctx, 30, top, 740, 530, 'paper');
      text(ctx, question.title, 400, top + 74, {
        size: 44,
        weight: 800,
        align: 'center',
        max: 690,
      });
      let y = top + 170;
      for (const line of question.lines) {
        for (const part of wrap(ctx, line, 660, 34)) {
          text(ctx, part, 400, y, { size: 34, align: 'center' });
          y += 46;
        }
      }
    },
  };
}

function challengeCard(app: App, id: ChallengeId, rect: Rect): Widget {
  const def = CHALLENGES[id];
  const { running, cleared, press } = challengeState(app, id);
  return {
    ...rect,
    id: `challenge-${id}`,
    press,
    draw: (ctx, state) => {
      paintButton(
        ctx,
        rect,
        { style: cleared ? 'good' : running ? 'active' : 'button' },
        state.held
      );
      const y = rect.y + (state.held ? 3 : 0);
      text(ctx, def.name, rect.x + 20, y + 34, {
        size: 38,
        weight: 800,
        max: rect.w - 140,
      });
      text(ctx, def.hook, rect.x + 20, y + 80, {
        size: 29,
        color: INK_SOFT,
        max: rect.w - 40,
      });
      const soil = def.goal.soil ? `, soil ${def.goal.soil}` : '';
      text(
        ctx,
        `$${def.goal.money}${soil} in ${def.days} days`,
        rect.x + 20,
        y + 124,
        { size: 31, weight: 800, max: rect.w - 40 }
      );
      if (cleared) art(ctx, toolIcon('check'), rect.x + rect.w - 78, y + 8, 60);
      else if (running) {
        text(ctx, 'resume', rect.x + rect.w - 20, y + 34, {
          size: 30,
          align: 'right',
        });
      }
    },
  };
}

export function tallChallenges(app: App): View {
  const { h } = app.stage;
  const step = Math.min(
    178,
    Math.floor((h - UNDER_TITLE - 24) / CHALLENGE_IDS.length)
  );
  return {
    widgets: [
      closeButton(app),
      ...CHALLENGE_IDS.map((id, i) =>
        challengeCard(app, id, {
          x: 18,
          y: UNDER_TITLE + i * step,
          w: 764,
          h: step - 8,
        })
      ),
    ],
    focus: `challenge-${CHALLENGE_IDS[0]}`,
    paint: ctx => paintSheet(ctx, h, 'Challenge farms'),
  };
}

export function tallHelp(app: App): View {
  const { h } = app.stage;
  const step = Math.min(182, Math.floor((h - UNDER_TITLE - 24) / HELP.length));
  return {
    widgets: [closeButton(app)],
    focus: 'close',
    paint: ctx => {
      paintSheet(ctx, h, 'How to farm');
      HELP.forEach((row, i) => {
        const y = UNDER_TITLE + i * step;
        card(ctx, 18, y, 764, step - 8, 'slip');
        if (row.night) {
          // A pale moon needs a patch of night behind it.
          ctx.fillStyle = '#3b4a75';
          ctx.beginPath();
          ctx.arc(78, y + step / 2 - 4, 44, 0, Math.PI * 2);
          ctx.fill();
        }
        art(ctx, row.icon(), 38, y + step / 2 - 44, 80);
        text(ctx, row.title, 140, y + 42, { size: 38, weight: 800 });
        note(ctx, row.body, 140, y + 92, 620, 31, INK);
      });
    },
  };
}

export function tallReport(app: App): View {
  const farm = app.farm;
  const report = farm.report;
  const finished = farm.over !== null;
  const { h } = app.stage;
  const y = h - 160;
  const onward = (screen: 'over' | 'farm') => () => {
    app.run({ c: 'closeReport' });
    app.go(screen);
  };
  const widgets: Widget[] = finished
    ? [
        button(
          'onward',
          { x: 140, y, w: 520, h: 140 },
          { label: 'See the ending', size: 40, style: 'go' },
          onward('over')
        ),
      ]
    : [
        button(
          'rest',
          { x: 24, y, w: 370, h: 140 },
          { label: 'Rest here', sub: 'bank score', size: 40, subSize: 30 },
          () => app.rest()
        ),
        button(
          'onward',
          { x: 406, y, w: 370, h: 140 },
          { label: 'Next season', size: 38, style: 'go' },
          onward('farm')
        ),
      ];
  return {
    widgets,
    focus: 'onward',
    paint: ctx => {
      paintSheet(
        ctx,
        h,
        report
          ? `${SEASON_NAMES[report.season]}, year ${report.year}`
          : 'Season done'
      );
      if (!report) return;
      art(ctx, portrait('hazel'), 644, 20, 120);
      // A longer screen gives the figures more air.
      const step = Math.max(76, Math.min(104, Math.floor((h - 700) / 7)));
      let at = 190;
      const line = (label: string, value: string, colour?: string) => {
        statLine(ctx, label, value, at, colour);
        at += step;
      };
      line('Takings', `$${report.income}`, '#2f6b36');
      line('Spent', `$${Math.round(report.spent)}`);
      line('Harvests', String(report.harvests));
      line('Orders filled', String(report.orders));
      line('Soil health', `${report.soil}/100`);
      if (report.lost) line('Spoiled', String(report.lost));
      const story = farm.mode === 'campaign';
      if (story) {
        projectScaled(ctx, app, at + 4);
        at += 92;
      }
      const done = goalsDone(farm);
      text(
        ctx,
        story
          ? `${done} of ${GOAL_IDS.length} projects · ${nextMark(done)}`
          : `Money in the tin: $${Math.floor(farm.money)}`,
        400,
        at + 30,
        { size: 32, weight: 800, align: 'center', max: 730 }
      );
      at += 76;
      if (report.festival !== null) {
        card(ctx, 30, at, 740, 170, 'good');
        text(ctx, 'Harvest festival!', 400, at + 52, {
          size: 44,
          weight: 800,
          align: 'center',
        });
        const words = report.festival
          ? `${report.festival} finished this year: a $${report.festival * 40} gift`
          : finished
            ? 'A quiet one this year.'
            : 'A quiet one. There is next year.';
        text(ctx, words, 400, at + 118, {
          size: 31,
          align: 'center',
          max: 700,
        });
      } else {
        const next = SEASON_NAMES[(report.season + 1) % 4];
        text(ctx, `${next} is here. New seeds!`, 400, at + 40, {
          size: 36,
          align: 'center',
        });
      }
    },
  };
}

/** The nine projects, drawn nearly twice the size of the 4:3 row. */
function projectScaled(ctx: CanvasRenderingContext2D, app: App, y: number): void {
  ctx.save();
  ctx.translate(400, y);
  ctx.scale(1.75, 1.75);
  ctx.translate(-400, 0);
  projectRow(ctx, app.farm, 0);
  ctx.restore();
}

export function tallOver(app: App, keepFarming: () => void): View {
  const farm = app.farm;
  const { h } = app.stage;
  const y = h - 170;
  const again = { x: 24, y, w: 370, h: 140 };
  const widgets: Widget[] = [
    button(
      'done',
      { x: 406, y, w: 370, h: 140 },
      {
        label: 'Finish',
        sub: 'bank score',
        size: 40,
        subSize: 30,
        style: 'go',
      },
      () => app.rest()
    ),
    farm.challenge
      ? button(
          'again',
          again,
          { label: farm.over?.won ? 'More farms' : 'Try again', size: 38 },
          () => {
            if (farm.over?.won || !farm.challenge) app.go('challenges');
            else app.start('challenge', farm.challenge);
          }
        )
      : button(
          'again',
          again,
          { label: 'Keep farming', sub: 'endless valley', size: 38, subSize: 30 },
          () => askKeepFarming(app, keepFarming)
        ),
  ];
  return {
    widgets,
    focus: 'done',
    paint: ctx => {
      paintSheet(ctx, h, '');
      const over = farm.over;
      if (!over) return;
      const head = farm.challenge
        ? over.won
          ? `${CHALLENGES[farm.challenge].name} cleared!`
          : 'Out of days'
        : endingTitle(over.goals);
      text(ctx, head, 400, 120, {
        size: 56,
        weight: 800,
        align: 'center',
        max: 740,
      });
      let at = 200;
      const words = farm.challenge
        ? over.won
          ? `Done in ${farm.day - farm.start} of ${CHALLENGES[farm.challenge].days} days.`
          : `The goal was $${CHALLENGES[farm.challenge].goal.money}. You had $${Math.floor(farm.money)}.`
        : endingText(over.goals);
      for (const line of wrap(ctx, words, 680, 34)) {
        text(ctx, line, 400, at, { size: 34, align: 'center' });
        at += 46;
      }
      at += 60;
      const step = h > 1450 ? 108 : 82;
      const line = (label: string, value: string) => {
        statLine(ctx, label, value, at);
        at += step;
      };
      line('Harvests', String(farm.totals.harvests));
      line('Takings', `$${farm.totals.sales}`);
      line('Orders filled', String(farm.totals.orders));
      if (!farm.challenge) {
        line('Projects', `${over.goals} of ${GOAL_IDS.length}`);
        projectScaled(ctx, app, at);
        at += 110;
      }
      art(ctx, coinIcon(), 168, at + 4, 52);
      text(
        ctx,
        `${farm.score.toLocaleString('en-US')} farm score`,
        234,
        at + 32,
        { size: 42, weight: 800, max: 460 }
      );
    },
  };
}
