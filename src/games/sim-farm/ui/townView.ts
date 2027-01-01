// The notice board: promises made, offers going and the valley's projects.

import { CHALLENGES } from '../content/modes';
import { GOAL_IDS, GOALS, VILLAGERS, type GoalId } from '../content/town';
import type { Ctx } from '../render/brush';
import { portrait } from '../render/creatures';
import { coinIcon, goodIcon, toolIcon } from '../render/icons';
import { card, meter, text, wrap } from '../render/kit';
import { GREEN, INK_SOFT, RED } from '../render/palette';
import { advise } from '../sim/advice';
import { held } from '../sim/barn';
import {
  goalsDone,
  openGoals,
  orderPay,
  progressOf,
  streakBonus,
  MAX_ORDERS,
} from '../sim/town';
import type { Command, Farm, Order } from '../sim/types';
import type { App, View, Widget } from './app';
import { many } from './nextStep';
import { art, button, closeButton, pager, paintPanel, tabs } from './widgets';

interface Body {
  widgets: Widget[];
  paint(ctx: Ctx): void;
}

export const send = (app: App, command: Command): void => {
  const result = app.run(command);
  if (!result.ok) app.say(result.why ?? 'Not now', 'bad');
};

const CARD_Y = 148;
const CARD_STEP = 136;

function orderCard(
  ctx: Ctx,
  farm: Farm,
  order: Order,
  y: number,
  accepted: boolean
): void {
  card(ctx, 42, y, 716, 128, accepted ? 'good' : 'slip');
  art(ctx, portrait(order.from), 52, y + 24, 80);
  text(ctx, VILLAGERS[order.from].name, 142, y + 28, {
    size: 23,
    weight: 800,
    max: 196,
  });
  const days = order.due - farm.day;
  const urgent = accepted && days <= 1;
  text(
    ctx,
    accepted
      ? days > 0
        ? `${days} day${days === 1 ? '' : 's'} left`
        : 'due today'
      : `${order.days} days to do it`,
    142,
    y + 62,
    { size: 21, color: urgent ? RED : INK_SOFT, weight: urgent ? 800 : 600 }
  );
  const bonus = Math.round(streakBonus(farm) * 100);
  if (bonus) {
    text(ctx, `+${bonus}% in a row`, 142, y + 96, {
      size: 20,
      color: GREEN,
      weight: 800,
    });
  }
  art(ctx, goodIcon(order.good), 344, y + 12, 68);
  text(ctx, `${order.qty} ${many(order.good)}`, 418, y + 34, {
    size: 23,
    weight: 800,
    max: 152,
  });
  text(ctx, `have ${held(farm, order.good)}`, 418, y + 66, {
    size: 20,
    color: held(farm, order.good) >= order.qty ? GREEN : INK_SOFT,
    weight: 700,
  });
  art(ctx, coinIcon(), 362, y + 86, 30);
  text(ctx, `${orderPay(farm, order)}`, 418, y + 102, {
    size: 27,
    weight: 800,
  });
}

function promised(app: App): Body {
  const farm = app.farm;
  const widgets: Widget[] = farm.orders.map((order, i) =>
    button(
      `deliver-${order.id}`,
      { x: 588, y: CARD_Y + i * CARD_STEP + 19, w: 164, h: 90 },
      {
        label: 'Deliver',
        size: 23,
        style: 'go',
        off: held(farm, order.good) < order.qty,
      },
      () => send(app, { c: 'deliver', id: order.id })
    )
  );
  return {
    widgets,
    paint: ctx => {
      farm.orders.forEach((order, i) =>
        orderCard(ctx, farm, order, CARD_Y + i * CARD_STEP, true)
      );
      if (!farm.orders.length) {
        text(ctx, 'No promises yet. Orders pay well.', 400, 290, {
          size: 22,
          align: 'center',
          color: INK_SOFT,
        });
      }
    },
  };
}

function offers(app: App): Body {
  const farm = app.farm;
  const list = farm.offers.slice(0, 3);
  const widgets: Widget[] = [];
  list.forEach((offer, i) => {
    const y = CARD_Y + i * CARD_STEP + 19;
    widgets.push(
      button(
        `accept-${offer.id}`,
        { x: 574, y, w: 96, h: 90 },
        { label: 'Accept', size: 22, off: farm.orders.length >= MAX_ORDERS },
        () => send(app, { c: 'accept', id: offer.id })
      ),
      button(
        `decline-${offer.id}`,
        { x: 674, y, w: 82, h: 90 },
        { icon: toolIcon('close'), iconSize: 30 },
        () => send(app, { c: 'decline', id: offer.id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      list.forEach((offer, i) =>
        orderCard(ctx, farm, offer, CARD_Y + i * CARD_STEP, false)
      );
      if (!list.length) {
        text(ctx, 'Nothing new today.', 400, 290, {
          size: 22,
          align: 'center',
        });
      }
    },
  };
}

// Two to a page, so Give and Pay are each big enough for a thumb.
const PER_PAGE = 2;
const PROJECT_Y = 146;
const PROJECT_STEP = 182;

/** The suggested project first, finished ones last. */
export function projectList(farm: Farm, suggested?: GoalId): GoalId[] {
  const rank = (id: GoalId): number =>
    farm.goals[id]?.done ? 2 : id === suggested ? 0 : 1;
  return openGoals(farm).sort((a, b) => rank(a) - rank(b));
}

function projects(app: App): Body {
  const farm = app.farm;
  const suggested = advise(farm)?.goal;
  const list = projectList(farm, suggested ?? undefined);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  app.page = Math.min(app.page, pages - 1);
  const shown = list.slice(app.page * PER_PAGE, (app.page + 1) * PER_PAGE);
  const widgets: Widget[] = [...pager(app, pages, 42, 510)];
  shown.forEach((id, i) => {
    const goal = GOALS[id];
    const progress = progressOf(farm, id);
    if (progress.done) return;
    const y = PROJECT_Y + i * PROJECT_STEP;
    const canGive = goal.asks.some(
      ([good, qty]) => held(farm, good) > 0 && (progress.given[good] ?? 0) < qty
    );
    widgets.push(
      button(
        `give-${id}`,
        { x: 606, y: y + 1, w: 148, h: 88 },
        { label: 'Give', size: 22, style: 'go', off: !canGive },
        () => send(app, { c: 'give', goal: id })
      )
    );
    if (goal.money > progress.paid) {
      widgets.push(
        button(
          `pay-${id}`,
          { x: 606, y: y + 89, w: 148, h: 88 },
          {
            label: `Pay $${goal.money - progress.paid}`,
            size: 21,
            off: farm.money < 1,
          },
          () => send(app, { c: 'pay', goal: id })
        )
      );
    }
  });
  return {
    widgets,
    paint: ctx => {
      shown.forEach((id, i) => {
        const goal = GOALS[id];
        const progress = progressOf(farm, id);
        const y = PROJECT_Y + i * PROJECT_STEP;
        const style = progress.done
          ? 'good'
          : id === suggested
            ? 'active'
            : 'slip';
        card(ctx, 42, y, 716, PROJECT_STEP - 4, style);
        text(ctx, goal.name, 58, y + 32, { size: 26, weight: 800, max: 370 });
        text(ctx, goal.perk, 58, y + 68, {
          size: 21,
          color: INK_SOFT,
          max: 370,
        });
        if (progress.done) {
          art(ctx, toolIcon('check'), 660, y + 50, 76);
          return;
        }
        let x = 56;
        for (const [good, need] of goal.asks) {
          const given = progress.given[good] ?? 0;
          art(ctx, goodIcon(good), x, y + 106, 52);
          text(ctx, `${given}/${need}`, x + 56, y + 124, {
            size: 21,
            weight: 800,
            color: given >= need ? GREEN : undefined,
            max: 74,
          });
          meter(ctx, x + 56, y + 142, 68, 10, given / need, '#6fa044');
          x += 132;
        }
        if (goal.money) {
          art(ctx, coinIcon(), 444, y + 26, 30);
          text(ctx, `${progress.paid}/${goal.money}`, 478, y + 42, {
            size: 21,
            weight: 800,
            max: 118,
          });
          meter(
            ctx,
            446,
            y + 68,
            146,
            10,
            progress.paid / goal.money,
            '#e0a020'
          );
        }
      });
    },
  };
}

function challengeBrief(app: App): Body {
  const farm = app.farm;
  return {
    widgets: [],
    paint: ctx => {
      if (!farm.challenge) return;
      const def = CHALLENGES[farm.challenge];
      card(ctx, 100, 180, 600, 260, 'slip');
      text(ctx, def.name, 400, 222, { size: 32, weight: 800, align: 'center' });
      wrap(ctx, def.hook, 540, 23).forEach((line, i) =>
        text(ctx, line, 400, 272 + i * 28, { size: 23, align: 'center' })
      );
      const soil = def.goal.soil ? ` and soil ${def.goal.soil}` : '';
      text(ctx, `Reach $${def.goal.money}${soil}`, 400, 348, {
        size: 29,
        weight: 800,
        align: 'center',
        max: 560,
      });
      text(ctx, `${def.days - (farm.day - farm.start)} days left`, 400, 398, {
        size: 23,
        align: 'center',
      });
    },
  };
}

export function townView(app: App): View {
  const farm = app.farm;
  const challenge = farm.mode === 'challenge';
  app.tab = Math.min(app.tab, 2);
  const count = (n: number): string => (n ? ` ${n}` : '');
  const labels = [
    `Orders${count(farm.orders.length)}`,
    `Offers${count(Math.min(3, farm.offers.length))}`,
    challenge ? 'Goal' : `Projects ${goalsDone(farm)}/${GOAL_IDS.length}`,
  ];
  const body =
    app.tab === 0
      ? promised(app)
      : app.tab === 1
        ? offers(app)
        : challenge
          ? challengeBrief(app)
          : projects(app);
  return {
    widgets: [
      closeButton(app),
      ...tabs(app, labels, 42, 72, 182),
      ...body.widgets,
    ],
    focus: 'tab0',
    paint: ctx => {
      paintPanel(ctx, 'Town');
      // Renown opens doors: helpers come once the valley knows you.
      text(ctx, 'Renown', 442, 56, { size: 21, weight: 800, align: 'right' });
      meter(ctx, 454, 46, 160, 19, farm.rep / 100, '#c9861e');
      text(ctx, `${Math.round(farm.rep)}`, 626, 56, { size: 21, weight: 800 });
      body.paint(ctx);
    },
  };
}
