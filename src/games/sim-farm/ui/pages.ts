// Title, challenge farms, help, the season's summary and the endings.

import { idleTime } from '@/games/shared/fx/comfort';
import { CHALLENGES, CHALLENGE_IDS, type ChallengeId } from '../content/modes';
import { brushLine, type Ctx } from '../render/brush';
import { portrait } from '../render/creatures';
import { coinIcon, goodIcon, toolIcon, weatherIcon } from '../render/icons';
import { card, text, textWidth, wrap } from '../render/kit';
import type { Rect } from '../render/layout';
import { INK, INK_SOFT } from '../render/palette';
import { goalsDone } from '../sim/town';
import { GOAL_IDS, GOALS } from '../content/town';
import { SEASON_NAMES, type Farm } from '../sim/types';
import { seasonOf, yearOf } from '../sim/rules';
import type { ModeId } from '../content/modes';
import type { App, View, Widget } from './app';
import { art, button, closeButton, paintButton, paintPanel } from './widgets';

/** The painted name of the game. */
export function logo(ctx: Ctx, x: number, y: number, time: number): void {
  card(ctx, x - 196, y - 58, 392, 122, 'wood');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 66px Georgia, "Times New Roman", serif';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#4a2c18';
  ctx.lineWidth = 10;
  ctx.strokeText('Sim Farm', x, y - 6);
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText('Sim Farm', x, y - 6);
  text(ctx, 'a year in the valley, then two more', x, y + 42, {
    size: 20,
    align: 'center',
    color: '#fff4d8',
    weight: 700,
  });
  // A sprig either side, nodding.
  const sway = Math.sin(idleTime(time) * 1.4) * 0.06;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(x + side * 186, y + 34);
    ctx.rotate(side * (0.35 + sway));
    brushLine(ctx, 0, 0, 0, -68, 3.5, '#5d7a34');
    for (let i = 0; i < 4; i++) {
      brushLine(ctx, 0, -18 - i * 14, side * 13, -30 - i * 14, 6, '#e7b84a', side * 3);
    }
    ctx.restore();
  }
}

export interface TitleHooks {
  time: number;
}

/** When a farm has got to. A finished story stops on its last day. */
export function dateOf(farm: Farm): string {
  const day = farm.mode === 'campaign' && farm.over ? farm.day - 1 : farm.day;
  return `${SEASON_NAMES[seasonOf(day)]}, year ${yearOf(day)}`;
}

const SLOT_NAMES: Record<ModeId, string> = {
  campaign: 'story farm',
  endless: 'Endless farm',
  challenge: 'challenge farm',
};

/** Ask before writing over a farm, saying which one and where it had got to. */
function askReplace(app: App, farm: Farm, title: string, yes: string, run: () => void): void {
  const name = farm.challenge ? CHALLENGES[farm.challenge].name : SLOT_NAMES[farm.mode];
  const what = farm.mode === 'campaign' && farm.over ? 'finished valley' : name;
  app.ask({
    title,
    lines: [`Your ${what} (${dateOf(farm)})`, 'will be replaced. A copy is kept.'],
    no: 'Keep it',
    yes,
    back: app.screen,
    run,
  });
}

/** Ask to swap a kept copy back in; null when none was kept. */
export function restoreAsk(app: App, mode: ModeId): (() => void) | null {
  const kept = app.spare(mode);
  if (!kept) return null;
  const current = app.save.farms[mode];
  return () =>
    app.ask({
      title: 'Bring a farm back?',
      lines: [
        `Old ${SLOT_NAMES[mode]} (${dateOf(kept)})`,
        current ? `swaps with ${dateOf(current)}.` : 'returns to its place.',
      ],
      no: 'Not now',
      yes: 'Bring back',
      safe: true,
      back: 'title',
      run: () => app.restore(mode),
    });
}

export interface TitleEntry {
  id: string;
  label: string;
  sub: string;
  press: () => void;
  /** The slot whose kept copy can be brought back from beside this. */
  slot?: ModeId;
}

export function titleEntries(app: App): TitleEntry[] {
  const { campaign, endless } = app.save.farms;
  const entries: Array<[string, string, string, () => void]> = [];
  if (campaign) {
    entries.push([
      'continue',
      campaign.over ? 'Your valley' : 'Continue',
      campaign.over ? 'the ending, or keep farming' : dateOf(campaign),
      () => app.resumeFarm('campaign'),
    ]);
  }
  entries.push([
    'new',
    'New farm',
    'three-year story',
    () =>
      campaign
        ? askReplace(app, campaign, 'Start a new farm?', 'Start over', () => app.start('campaign'))
        : app.start('campaign'),
  ]);
  entries.push([
    'endless',
    'Endless',
    endless ? dateOf(endless) : 'no deadline',
    () => (endless ? app.resumeFarm('endless') : app.start('endless')),
  ]);
  entries.push([
    'challenges',
    'Challenges',
    `${app.save.life.cleared.length}/${CHALLENGE_IDS.length} cleared`,
    () => app.go('challenges'),
  ]);
  const slotOf: Record<string, ModeId> = { new: 'campaign', endless: 'endless', challenges: 'challenge' };
  return entries.map(([id, label, sub, press]) => ({
    id,
    label,
    sub,
    press,
    slot: slotOf[id],
  }));
}

export function titleView(app: App, hooks: TitleHooks): View {
  const entries = titleEntries(app);
  const widgets: Widget[] = entries.map(({ id, label, sub, press }, i) =>
    button(
      id,
      { x: 240, y: 208 + i * 96, w: 320, h: 92 },
      { label, sub, size: 27, style: i === 0 ? 'go' : 'button' },
      press
    )
  );
  entries.forEach(({ slot }, i) => {
    const undo = slot && restoreAsk(app, slot);
    if (!undo) return;
    widgets.push(
      button(
        `restore-${slot}`,
        { x: 570, y: 208 + i * 96, w: 96, h: 92 },
        { label: 'Undo', size: 20 },
        undo
      )
    );
  });
  widgets.push(
    button(
      'help',
      { x: 672, y: 500, w: 120, h: 92 },
      { label: 'How', size: 22, icon: toolIcon('book') },
      () => app.go('help')
    )
  );
  return {
    widgets,
    focus: entries[0].id,
    paint: ctx => logo(ctx, 400, 126, hooks.time),
  };
}

export function confirmView(app: App): View {
  const question = app.question;
  if (!question) return { widgets: [] };
  return {
    widgets: [
      button(
        'keep',
        { x: 200, y: 340, w: 190, h: 92 },
        { label: question.no, style: 'go' },
        () => app.go(question.back)
      ),
      button(
        'wipe',
        { x: 410, y: 340, w: 190, h: 92 },
        { label: question.yes, style: question.safe ? 'button' : 'bad' },
        question.run
      ),
    ],
    focus: 'keep',
    paint: ctx => {
      paintPanel(ctx, question.title, { x: 140, y: 180, w: 520, h: 270 });
      question.lines.forEach((line, i) =>
        text(ctx, line, 400, 268 + i * 34, { size: 22, align: 'center', max: 480 })
      );
    },
  };
}

/** What a challenge card shows, and what choosing it does. */
export function challengeState(app: App, id: ChallengeId) {
  const saved = app.save.farms.challenge;
  const running = saved?.challenge === id && !saved.over;
  const other = saved && !saved.over && saved.challenge !== id ? saved : null;
  const cleared = app.save.life.cleared.includes(id);
  const press = (): void => {
    const begin = () => app.start('challenge', id);
    if (running) app.resumeFarm('challenge');
    else if (other) askReplace(app, other, 'Give up that farm?', 'Give up', begin);
    else begin();
  };
  return { running, cleared, press };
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
      text(ctx, def.name, rect.x + 14, y + 24, { size: 23, weight: 800, max: rect.w - 62 });
      text(ctx, def.hook, rect.x + 14, y + 53, { size: 20, max: rect.w - 24, color: INK_SOFT });
      const soil = def.goal.soil ? `, soil ${def.goal.soil}` : '';
      text(ctx, `$${def.goal.money}${soil} in ${def.days} days`, rect.x + 14, y + 83, {
        size: 21,
        weight: 800,
        max: rect.w - 20,
      });
      if (cleared) art(ctx, toolIcon('check'), rect.x + rect.w - 46, y + 4, 40);
      else if (running) {
        text(ctx, 'resume', rect.x + rect.w - 12, y + 24, { size: 20, align: 'right' });
      }
    },
  };
}

export function challengesView(app: App): View {
  const widgets: Widget[] = [closeButton(app)];
  CHALLENGE_IDS.forEach((id, i) => {
    widgets.push(
      challengeCard(app, id, {
        x: 42 + (i % 2) * 362,
        y: 118 + Math.floor(i / 2) * 114,
        w: 354,
        h: 108,
      })
    );
  });
  return {
    widgets,
    focus: `challenge-${CHALLENGE_IDS[0]}`,
    paint: ctx => {
      paintPanel(ctx, 'Challenge farms');
    },
  };
}

export interface HelpRow {
  icon: () => ReturnType<typeof toolIcon>;
  title: string;
  body: string;
  night?: boolean;
}

export const HELP: readonly HelpRow[] = [
  { icon: () => toolIcon('hand'), title: 'Drag to work', body: 'The hand does whatever a bed needs.' },
  { icon: () => goodIcon('radish'), title: 'Rotate', body: 'Change family each time. Beans feed soil.' },
  { icon: () => weatherIcon('rain'), title: 'Watch the sky', body: 'Rain waters for free. Frost can kill.' },
  { icon: () => toolIcon('market'), title: 'Sell wisely', body: 'Big sales drop prices. Orders pay more.' },
  { icon: () => toolIcon('town'), title: 'Wake the valley', body: '9 projects. 3 is good, 6 saves the valley.' },
  { icon: () => toolIcon('moon'), title: 'Sleep', night: true, body: 'Crops grow overnight. Tap the card for help.' },
];

export function helpView(app: App): View {
  return {
    widgets: [closeButton(app)],
    focus: 'close',
    paint: ctx => {
      paintPanel(ctx, 'How to farm');
      HELP.forEach((row, i) => {
        const y = 112 + i * 71;
        card(ctx, 42, y, 716, 68, 'slip');
        if (row.night) {
          // A pale moon needs a patch of night behind it.
          ctx.fillStyle = '#3b4a75';
          ctx.beginPath();
          ctx.arc(77, y + 34, 27, 0, Math.PI * 2);
          ctx.fill();
        }
        art(ctx, row.icon(), 52, y + 9, 50);
        text(ctx, row.title, 116, y + 21, { size: 22, weight: 800 });
        text(ctx, row.body, 116, y + 49, { size: 21, max: 630 });
      });
      if (app.touch) return;
      text(ctx, 'Arrows move, Space acts, N sleeps, G does the card', 400, 558, {
        size: 20,
        align: 'center',
        color: INK_SOFT,
        max: 716,
      });
    },
  };
}

function statLine(
  ctx: Ctx,
  label: string,
  value: string,
  y: number,
  color = INK
): void {
  text(ctx, label, 224, y, { size: 22 });
  text(ctx, value, 576, y, { size: 24, weight: 800, align: 'right', color });
  const w = textWidth(ctx, label, 22);
  const vw = textWidth(ctx, value, 24, 800);
  ctx.fillStyle = 'rgba(61,42,34,0.3)';
  for (let x = 224 + w + 10; x < 576 - vw - 10; x += 10) {
    ctx.fillRect(x, y + 6, 3, 2);
  }
}

/** The nine projects in a row: a picture for each one finished. */
export function projectRow(ctx: Ctx, farm: Farm, y: number): void {
  GOAL_IDS.forEach((id, i) => {
    const x = 400 - GOAL_IDS.length * 23 + i * 46;
    const done = farm.goals[id]?.done === true;
    ctx.beginPath();
    ctx.arc(x + 22, y + 22, 21, 0, Math.PI * 2);
    ctx.fillStyle = done ? '#d3e6b0' : 'rgba(61,42,34,0.12)';
    ctx.fill();
    ctx.strokeStyle = done ? '#56813a' : 'rgba(61,42,34,0.45)';
    ctx.lineWidth = done ? 2.5 : 1.5;
    ctx.stroke();
    if (done) art(ctx, goodIcon(GOALS[id].asks[0][0]), x + 4, y + 4, 36);
  });
}

/** What the next ending up asks for. */
export const nextMark = (goals: number): string =>
  goals < 3
    ? '3 makes you a neighbour'
    : goals < 6
      ? '6 saves the valley'
      : goals < GOAL_IDS.length
        ? '9 lights every lantern'
        : 'every one done';

export function reportView(app: App): View {
  const farm = app.farm;
  const report = farm.report;
  const finished = farm.over !== null;
  const widgets: Widget[] = finished
    ? [
        button(
          'onward',
          { x: 270, y: 484, w: 260, h: 92 },
          { label: 'See the ending', style: 'go' },
          () => {
            app.run({ c: 'closeReport' });
            app.go('over');
          }
        ),
      ]
    : [
        button(
          'rest',
          { x: 158, y: 484, w: 236, h: 92 },
          { label: 'Rest here', sub: 'bank score' },
          () => app.rest()
        ),
        button(
          'onward',
          { x: 406, y: 484, w: 236, h: 92 },
          { label: 'Next season', style: 'go' },
          () => {
            app.run({ c: 'closeReport' });
            app.go('farm');
          }
        ),
      ];
  return {
    widgets,
    focus: 'onward',
    paint: ctx => {
      paintPanel(
        ctx,
        report
          ? `${SEASON_NAMES[report.season]}, year ${report.year}`
          : 'Season done',
        { x: 150, y: 30, w: 500, h: 548 }
      );
      if (!report) return;
      art(ctx, portrait('hazel'), 578, 40, 62);
      statLine(ctx, 'Takings', `$${report.income}`, 112, '#2f6b36');
      statLine(ctx, 'Spent', `$${Math.round(report.spent)}`, 146);
      statLine(ctx, 'Harvests', String(report.harvests), 180);
      statLine(ctx, 'Orders filled', String(report.orders), 214);
      statLine(ctx, 'Soil health', `${report.soil}/100`, 248);
      if (report.lost) statLine(ctx, 'Spoiled', String(report.lost), 282);
      const story = farm.mode === 'campaign';
      if (story) projectRow(ctx, farm, 304);
      const done = goalsDone(farm);
      const line = story
        ? `${done} of ${GOAL_IDS.length} projects · ${nextMark(done)}`
        : `Money in the tin: $${Math.floor(farm.money)}`;
      text(ctx, line, 400, 372, {
        size: 21,
        weight: 800,
        align: 'center',
        max: 470,
      });
      if (report.festival !== null) {
        card(ctx, 182, 392, 436, 86, 'good');
        text(ctx, 'Harvest festival!', 400, 418, { size: 25, weight: 800, align: 'center' });
        const note = report.festival
          ? `${report.festival} finished this year: a $${report.festival * 40} gift`
          : finished ? 'A quiet one this year.' : 'A quiet one. There is next year.';
        text(ctx, note, 400, 454, { size: 21, align: 'center', max: 420 });
      } else {
        const next = SEASON_NAMES[(report.season + 1) % 4];
        text(ctx, `${next} is here. New seeds!`, 400, 430, {
          size: 22,
          align: 'center',
        });
      }
    },
  };
}

export function endingTitle(goals: number): string {
  if (goals >= GOAL_IDS.length) return 'The Valley in Bloom';
  if (goals >= 6) return 'Heart of the Valley';
  if (goals >= 3) return 'A Good Neighbour';
  return 'A Quiet Farm';
}

export const endingText = (goals: number): string => {
  if (goals >= GOAL_IDS.length) {
    return 'Every lantern is lit. They will tell of your farm for a hundred harvests.';
  }
  if (goals >= 6) return 'The valley is alive again, and it knows who to thank.';
  if (goals >= 3) return 'Windows are lit again, and there is a seat for you at every table.';
  return 'The fields fed you well. The town is still waiting.';
};

function overBody(ctx: Ctx, farm: Farm): void {
  const over = farm.over;
  if (!over) return;
  if (farm.challenge) {
    const def = CHALLENGES[farm.challenge];
    text(ctx, over.won ? `${def.name} cleared!` : 'Out of days', 400, 130, {
      size: 36,
      weight: 800,
      align: 'center',
    });
    text(
      ctx,
      over.won
        ? `Done in ${farm.day - farm.start} of ${def.days} days.`
        : `The goal was $${def.goal.money}. You had $${Math.floor(farm.money)}.`,
      400,
      180,
      { size: 23, align: 'center' }
    );
  } else {
    text(ctx, endingTitle(over.goals), 400, 116, { size: 36, weight: 800, align: 'center' });
    wrap(ctx, endingText(over.goals), 460, 22).forEach((line, i) =>
      text(ctx, line, 400, 158 + i * 28, { size: 22, align: 'center' })
    );
  }
  const story = !farm.challenge;
  statLine(ctx, 'Harvests', String(farm.totals.harvests), 232);
  statLine(ctx, 'Takings', `$${farm.totals.sales}`, 266);
  statLine(ctx, 'Orders filled', String(farm.totals.orders), 300);
  if (story) {
    statLine(ctx, 'Projects', `${over.goals} of ${GOAL_IDS.length}`, 334);
    projectRow(ctx, farm, 354);
  }
  art(ctx, coinIcon(), 250, 410, 30);
  text(ctx, `${farm.score.toLocaleString('en-US')} farm score`, 290, 426, {
    size: 25,
    weight: 800,
  });
}

/** Carry a finished story farm on, asking first if that writes over one. */
export function askKeepFarming(app: App, keepFarming: () => void): void {
  const endless = app.save.farms.endless;
  if (!endless) return keepFarming();
  askReplace(app, endless, 'Replace Endless farm?', 'Replace', keepFarming);
}

export function overView(app: App, keepFarming: () => void): View {
  const farm = app.farm;
  const carryOn = (): void => askKeepFarming(app, keepFarming);
  const widgets: Widget[] = [
    button(
      'done',
      { x: 410, y: 462, w: 228, h: 92 },
      { label: 'Finish', sub: 'bank score', style: 'go' },
      () => app.rest()
    ),
    farm.challenge
      ? button(
          'again',
          { x: 164, y: 462, w: 228, h: 92 },
          { label: farm.over?.won ? 'More farms' : 'Try again' },
          () => {
            if (farm.over?.won || !farm.challenge) app.go('challenges');
            else app.start('challenge', farm.challenge);
          }
        )
      : button(
          'again',
          { x: 164, y: 462, w: 228, h: 92 },
          { label: 'Keep farming', sub: 'endless valley' },
          carryOn
        ),
  ];
  return {
    widgets,
    focus: 'done',
    paint: ctx => {
      paintPanel(ctx, '', { x: 140, y: 60, w: 520, h: 506 });
      overBody(ctx, farm);
    },
  };
}
