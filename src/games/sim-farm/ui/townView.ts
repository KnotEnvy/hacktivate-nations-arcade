// The notice board: orders from neighbours and the valley's projects.

import { GOODS } from '../content/goods';
import { GOALS, VILLAGERS, type GoalId } from '../content/town';
import { CHALLENGES } from '../content/modes';
import { portrait } from '../render/creatures';
import { coinIcon, goodIcon, toolIcon } from '../render/icons';
import { card, meter, text, wrap } from '../render/kit';
import { GREEN, INK_SOFT, RED } from '../render/palette';
import type { Ctx } from '../render/brush';
import { held } from '../sim/barn';
import { openGoals, progressOf, MAX_ORDERS } from '../sim/town';
import type { Command, Farm, Order } from '../sim/types';
import type { App, View, Widget } from './app';
import { art, button, closeButton, pager, paintPanel, tabs } from './widgets';

const send = (app: App, command: Command): void => {
  const result = app.run(command);
  if (!result.ok) app.say(result.why ?? 'Not now', 'bad');
};

function orderCard(
  ctx: Ctx,
  farm: Farm,
  order: Order,
  y: number,
  accepted: boolean
): void {
  card(ctx, 42, y, 716, 62, accepted ? 'good' : 'slip');
  art(ctx, portrait(order.from), 48, y + 5, 52);
  text(ctx, VILLAGERS[order.from].name, 106, y + 20, { size: 18, weight: 800, max: 170 });
  const days = order.due - farm.day;
  text(
    ctx,
    accepted ? `${days} day${days === 1 ? '' : 's'} left` : `${order.days} days to do it`,
    106,
    y + 44,
    { size: 15, color: accepted && days <= 1 ? RED : INK_SOFT, weight: accepted && days <= 1 ? 800 : 600 }
  );
  art(ctx, goodIcon(order.good), 280, y + 6, 50);
  text(ctx, `${order.qty} ${GOODS[order.good].name}`, 334, y + 22, {
    size: 19,
    weight: 800,
    max: 130,
  });
  text(ctx, `have ${held(farm, order.good)}`, 334, y + 45, {
    size: 15,
    color: held(farm, order.good) >= order.qty ? GREEN : INK_SOFT,
    weight: 700,
  });
  art(ctx, coinIcon(), 470, y + 19, 26);
  text(ctx, `${order.pay}`, 500, y + 33, { size: 22, weight: 800 });
}

function orders(app: App): { widgets: Widget[]; paint(ctx: Ctx): void } {
  const farm = app.farm;
  const widgets: Widget[] = [];
  farm.orders.forEach((order, i) => {
    widgets.push(
      button(
        `deliver-${order.id}`,
        { x: 590, y: 140 + i * 68, w: 160, h: 58 },
        { label: 'Deliver', style: 'go', off: held(farm, order.good) < order.qty },
        () => send(app, { c: 'deliver', id: order.id })
      )
    );
  });
  const top = 168 + Math.max(1, farm.orders.length) * 68;
  farm.offers.slice(0, 3).forEach((offer, i) => {
    const y = top + i * 68;
    widgets.push(
      button(
        `accept-${offer.id}`,
        { x: 590, y: y + 2, w: 102, h: 58 },
        { label: 'Accept', size: 18, off: farm.orders.length >= MAX_ORDERS },
        () => send(app, { c: 'accept', id: offer.id })
      ),
      button(
        `decline-${offer.id}`,
        { x: 698, y: y + 2, w: 54, h: 58 },
        { icon: toolIcon('close'), iconSize: 24 },
        () => send(app, { c: 'decline', id: offer.id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      farm.orders.forEach((order, i) => orderCard(ctx, farm, order, 138 + i * 68, true));
      if (!farm.orders.length) {
        text(ctx, 'No promises yet. Accept one below: orders pay well.', 400, 170, {
          size: 18,
          align: 'center',
          color: INK_SOFT,
        });
      }
      text(ctx, 'On the board', 46, top - 14, { size: 20, weight: 800 });
      farm.offers.slice(0, 3).forEach((offer, i) => {
        orderCard(ctx, farm, offer, top + i * 68, false);
      });
      if (!farm.offers.length) {
        text(ctx, 'Nothing new today.', 400, top + 30, { size: 18, align: 'center' });
      }
    },
  };
}

const PER_PAGE = 3;

function projectList(farm: Farm): GoalId[] {
  return openGoals(farm).sort(
    (a, b) =>
      Number(farm.goals[a]?.done ?? false) - Number(farm.goals[b]?.done ?? false)
  );
}

function projects(app: App): { widgets: Widget[]; paint(ctx: Ctx): void } {
  const farm = app.farm;
  const list = projectList(farm);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  app.page = Math.min(app.page, pages - 1);
  const shown = list.slice(app.page * PER_PAGE, (app.page + 1) * PER_PAGE);
  const widgets: Widget[] = [...pager(app, pages, 42, 516)];
  shown.forEach((id, i) => {
    const goal = GOALS[id];
    const progress = progressOf(farm, id);
    if (progress.done) return;
    const y = 138 + i * 124;
    const canGive = goal.asks.some(
      ([good, qty]) => held(farm, good) > 0 && (progress.given[good] ?? 0) < qty
    );
    widgets.push(
      button(
        `give-${id}`,
        { x: 610, y: y + 8, w: 140, h: 52 },
        { label: 'Give', style: 'go', off: !canGive },
        () => send(app, { c: 'give', goal: id })
      )
    );
    if (goal.money > progress.paid) {
      widgets.push(
        button(
          `pay-${id}`,
          { x: 610, y: y + 62, w: 140, h: 52 },
          { label: `Pay $${goal.money - progress.paid}`, size: 18, off: farm.money < 1 },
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
        const y = 138 + i * 124;
        card(ctx, 42, y, 716, 120, progress.done ? 'good' : 'slip');
        text(ctx, goal.name, 58, y + 24, { size: 22, weight: 800 });
        text(ctx, goal.perk, 58, y + 50, { size: 17, color: INK_SOFT, max: 390 });
        if (progress.done) {
          art(ctx, toolIcon('check'), 680, y + 30, 60);
        }
        let x = 58;
        for (const [good, need] of progress.done ? [] : goal.asks) {
          const given = progress.given[good] ?? 0;
          art(ctx, goodIcon(good), x, y + 66, 46);
          text(ctx, `${given}/${need}`, x + 48, y + 82, {
            size: 18,
            weight: 800,
            color: given >= need ? GREEN : undefined,
          });
          meter(ctx, x + 48, y + 96, 62, 9, given / need, '#6fa044');
          x += 130;
        }
        if (goal.money && !progress.done) {
          art(ctx, coinIcon(), 470, y + 28, 30);
          text(ctx, `${progress.paid}/${goal.money}`, 504, y + 43, {
            size: 18,
            weight: 800,
          });
          meter(ctx, 470, y + 62, 120, 9, progress.paid / goal.money, '#e0a020');
        }
      });
    },
  };
}

function challengeBrief(app: App): { widgets: Widget[]; paint(ctx: Ctx): void } {
  const farm = app.farm;
  return {
    widgets: [],
    paint: ctx => {
      if (!farm.challenge) return;
      const def = CHALLENGES[farm.challenge];
      card(ctx, 100, 170, 600, 230, 'slip');
      text(ctx, def.name, 400, 205, { size: 28, weight: 800, align: 'center' });
      wrap(ctx, def.hook, 540, 20).forEach((line, i) =>
        text(ctx, line, 400, 248 + i * 26, { size: 20, align: 'center' })
      );
      const soil = def.goal.soil ? ` and soil ${def.goal.soil}` : '';
      text(ctx, `Reach $${def.goal.money}${soil}`, 400, 320, {
        size: 26,
        weight: 800,
        align: 'center',
      });
      text(ctx, `${def.days - (farm.day - farm.start)} days left`, 400, 362, {
        size: 20,
        align: 'center',
      });
    },
  };
}

export function townView(app: App): View {
  const farm = app.farm;
  const challenge = farm.mode === 'challenge';
  const labels = ['Orders', challenge ? 'Goal' : 'Projects'];
  const body =
    app.tab === 0 ? orders(app) : challenge ? challengeBrief(app) : projects(app);
  return {
    widgets: [closeButton(app), ...tabs(app, labels, 42, 80), ...body.widgets],
    focus: 'tab0',
    paint: ctx => {
      paintPanel(ctx, 'Town');
      // Renown opens doors: helpers come once the valley knows you.
      text(ctx, 'Renown', 500, 104, { size: 18, weight: 800, align: 'right' });
      meter(ctx, 512, 95, 190, 18, farm.rep / 100, '#c9861e');
      text(ctx, `${Math.round(farm.rep)}`, 716, 105, { size: 19, weight: 800 });
      body.paint(ctx);
    },
  };
}
