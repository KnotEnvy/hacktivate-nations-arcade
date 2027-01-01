// The notice board for an upright phone: promises, offers and projects as big
// cards with their buttons along the foot of each.

import { CHALLENGES } from '../../content/modes';
import { GOAL_IDS, GOALS, VILLAGERS, type GoalId } from '../../content/town';
import type { Ctx } from '../../render/brush';
import { portrait } from '../../render/creatures';
import { coinIcon, goodIcon, toolIcon } from '../../render/icons';
import { card, meter, text } from '../../render/kit';
import { GREEN, INK_SOFT, RED } from '../../render/palette';
import { advise } from '../../sim/advice';
import { held } from '../../sim/barn';
import {
  goalsDone,
  orderPay,
  progressOf,
  streakBonus,
  MAX_ORDERS,
} from '../../sim/town';
import type { Farm, Order } from '../../sim/types';
import type { App, View, Widget } from '../app';
import { many } from '../nextStep';
import { projectList, send } from '../townView';
import { art, button } from '../widgets';
import {
  closeButton,
  note,
  pager,
  paintSheet,
  perPage,
  tabs,
  UNDER_TABS,
} from './kit';

interface Body {
  widgets: Widget[];
  paint(ctx: Ctx): void;
}

const ORDER_H = 286;

function orderCard(
  ctx: Ctx,
  farm: Farm,
  order: Order,
  y: number,
  accepted: boolean
): void {
  card(ctx, 18, y, 764, ORDER_H - 10, accepted ? 'good' : 'slip');
  art(ctx, portrait(order.from), 30, y + 16, 112);
  text(ctx, VILLAGERS[order.from].name, 156, y + 42, {
    size: 36,
    weight: 800,
    max: 300,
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
    156,
    y + 90,
    { size: 31, color: urgent ? RED : INK_SOFT, weight: urgent ? 800 : 600 }
  );
  art(ctx, goodIcon(order.good), 462, y + 18, 104);
  text(ctx, `${order.qty} ${many(order.good)}`, 576, y + 48, {
    size: 34,
    weight: 800,
    max: 192,
  });
  text(ctx, `have ${held(farm, order.good)}`, 576, y + 96, {
    size: 31,
    color: held(farm, order.good) >= order.qty ? GREEN : INK_SOFT,
    weight: 700,
  });
  art(ctx, coinIcon(), 34, y + 168, 52);
  text(ctx, `${orderPay(farm, order)}`, 96, y + 196, {
    size: 46,
    weight: 800,
    max: 150,
  });
  const bonus = Math.round(streakBonus(farm) * 100);
  if (bonus) {
    text(ctx, `+${bonus}% in a row`, 36, y + 246, {
      size: 28,
      color: GREEN,
      weight: 800,
    });
  }
}

function promised(app: App): Body {
  const farm = app.farm;
  const widgets: Widget[] = farm.orders.map((order, i) =>
    button(
      `deliver-${order.id}`,
      { x: 450, y: UNDER_TABS + i * ORDER_H + 140, w: 318, h: 122 },
      {
        label: 'Deliver',
        size: 38,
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
        orderCard(ctx, farm, order, UNDER_TABS + i * ORDER_H, true)
      );
      if (!farm.orders.length) {
        text(ctx, 'No promises yet. Orders pay well.', 400, 420, {
          size: 34,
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
    const y = UNDER_TABS + i * ORDER_H + 140;
    widgets.push(
      button(
        `accept-${offer.id}`,
        { x: 368, y, w: 270, h: 122 },
        { label: 'Accept', size: 38, off: farm.orders.length >= MAX_ORDERS },
        () => send(app, { c: 'accept', id: offer.id })
      ),
      button(
        `decline-${offer.id}`,
        { x: 646, y, w: 122, h: 122 },
        { icon: toolIcon('close'), iconSize: 48 },
        () => send(app, { c: 'decline', id: offer.id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      list.forEach((offer, i) =>
        orderCard(ctx, farm, offer, UNDER_TABS + i * ORDER_H, false)
      );
      if (!list.length) {
        text(ctx, 'Nothing new today.', 400, 420, {
          size: 34,
          align: 'center',
        });
      }
    },
  };
}

const PROJECT_H = 380;

function projects(app: App): Body {
  const farm = app.farm;
  const { h } = app.stage;
  const suggested = advise(farm)?.goal;
  const list = projectList(farm, suggested ?? undefined);
  const count = perPage(h, PROJECT_H);
  const pages = Math.max(1, Math.ceil(list.length / count));
  app.page = Math.max(0, Math.min(app.page, pages - 1));
  const shown = list.slice(app.page * count, (app.page + 1) * count);
  const height = Math.min(
    PROJECT_H + 40,
    Math.floor((h - UNDER_TABS - 148) / count)
  );
  const widgets: Widget[] = [...pager(app, pages, h)];
  const foot = (i: number) => UNDER_TABS + i * height + height - 124;
  shown.forEach((id: GoalId, i) => {
    const goal = GOALS[id];
    const progress = progressOf(farm, id);
    if (progress.done) return;
    const canGive = goal.asks.some(
      ([good, qty]) => held(farm, good) > 0 && (progress.given[good] ?? 0) < qty
    );
    const paying = goal.money > progress.paid;
    widgets.push(
      button(
        `give-${id}`,
        { x: 32, y: foot(i), w: paying ? 362 : 736, h: 112 },
        { label: 'Give', size: 36, style: 'go', off: !canGive },
        () => send(app, { c: 'give', goal: id })
      )
    );
    if (paying) {
      widgets.push(
        button(
          `pay-${id}`,
          { x: 406, y: foot(i), w: 362, h: 112 },
          {
            label: `Pay $${goal.money - progress.paid}`,
            size: 34,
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
      shown.forEach((id: GoalId, i) => {
        const goal = GOALS[id];
        const progress = progressOf(farm, id);
        const y = UNDER_TABS + i * height;
        const style = progress.done
          ? 'good'
          : id === suggested
            ? 'active'
            : 'slip';
        card(ctx, 18, y, 764, height - 10, style);
        text(ctx, goal.name, 36, y + 44, { size: 40, weight: 800, max: 720 });
        note(ctx, goal.perk, 36, y + 88, 720, 29);
        if (progress.done) {
          art(ctx, toolIcon('check'), 640, y + height - 134, 100);
          return;
        }
        const need = goal.asks.length;
        const wide = Math.min(240, Math.floor(730 / need));
        goal.asks.forEach(([good, qty], k) => {
          const x = 36 + k * wide;
          const given = progress.given[good] ?? 0;
          art(ctx, goodIcon(good), x, y + 140, 66);
          text(ctx, `${given}/${qty}`, x + 72, y + 160, {
            size: 30,
            weight: 800,
            color: given >= qty ? GREEN : undefined,
            max: wide - 84,
          });
          meter(ctx, x + 72, y + 184, wide - 92, 14, given / qty, '#6fa044');
        });
        if (goal.money) {
          art(ctx, coinIcon(), 36, y + 210, 38);
          text(ctx, `${progress.paid}/${goal.money}`, 82, y + 231, {
            size: 30,
            weight: 800,
            max: 190,
          });
          meter(
            ctx,
            292,
            y + 222,
            470,
            16,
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
      card(ctx, 30, 290, 740, 520, 'slip');
      text(ctx, def.name, 400, 360, {
        size: 48,
        weight: 800,
        align: 'center',
        max: 700,
      });
      note(ctx, def.hook, 60, 440, 680, 34);
      const soil = def.goal.soil ? ` and soil ${def.goal.soil}` : '';
      text(ctx, `Reach $${def.goal.money}${soil}`, 400, 650, {
        size: 44,
        weight: 800,
        align: 'center',
        max: 700,
      });
      text(ctx, `${def.days - (farm.day - farm.start)} days left`, 400, 730, {
        size: 36,
        align: 'center',
      });
    },
  };
}

export function tallTown(app: App): View {
  const farm = app.farm;
  const { h } = app.stage;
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
    widgets: [closeButton(app), ...tabs(app, labels), ...body.widgets],
    focus: 'tab0',
    paint: ctx => {
      paintSheet(ctx, h, 'Town');
      // Renown opens doors: helpers come once the valley knows you.
      text(ctx, 'Renown', 372, 68, { size: 30, weight: 800, align: 'right' });
      meter(ctx, 388, 54, 196, 28, farm.rep / 100, '#c9861e');
      text(ctx, `${Math.round(farm.rep)}`, 598, 69, { size: 32, weight: 800 });
      body.paint(ctx);
    },
  };
}
