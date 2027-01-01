// The market stall: sell what is in the barn, buy feed and sacks.

import { FEED_PRICE, FERT_PRICE } from '../content/farm';
import { GOODS, GOOD_IDS, isCrop, type GoodId } from '../content/goods';
import { coinIcon, goodIcon, toolIcon } from '../render/icons';
import { card, text } from '../render/kit';
import { GREEN, INK_SOFT, RED } from '../render/palette';
import { brushLine, type Ctx } from '../render/brush';
import { keptBack } from '../sim/advice';
import { priceMood, priceOf, quote } from '../sim/market';
import { rulesOf } from '../sim/rules';
import type { Farm, Result } from '../sim/types';
import { feedInStore } from '../sim/yard';
import { held, keepsFor } from '../sim/barn';
import type { App, View, Widget } from './app';
import { art, button, closeButton, pager, paintPanel, tabs } from './widgets';

const PER_PAGE = 5;

export function sellable(farm: Farm): GoodId[] {
  return GOOD_IDS.filter(id => held(farm, id) > 0).sort(
    (a, b) => priceMood(farm, b) - priceMood(farm, a)
  );
}

export function report(app: App, result: Result): void {
  if (!result.ok) app.say(result.why ?? 'Not now', 'bad');
}

/** Price mood as an arrow shape and a word, so colour is never the only clue. */
export function mood(ctx: Ctx, x: number, y: number, value: number): void {
  if (value >= 1.12) {
    brushLine(ctx, x, y + 9, x + 9, y - 7, 5, GREEN);
    brushLine(ctx, x + 9, y - 7, x + 18, y + 9, 5, GREEN);
    text(ctx, 'high', x + 24, y + 1, { size: 20, weight: 800, color: GREEN });
  } else if (value <= 0.85) {
    brushLine(ctx, x, y - 7, x + 9, y + 9, 5, RED);
    brushLine(ctx, x + 9, y + 9, x + 18, y - 7, 5, RED);
    text(ctx, 'low', x + 24, y + 1, { size: 20, weight: 800, color: RED });
  } else {
    brushLine(ctx, x, y + 1, x + 18, y + 1, 5, INK_SOFT);
    text(ctx, 'fair', x + 24, y + 1, { size: 20, color: INK_SOFT });
  }
}

export function spark(
  ctx: Ctx,
  values: readonly number[],
  x: number,
  y: number
): void {
  if (values.length < 2) return;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(0.5, hi - lo);
  ctx.strokeStyle = '#8a6240';
  ctx.lineWidth = 2;
  ctx.beginPath();
  values.forEach((v, i) => {
    const px = x + (i * 54) / (values.length - 1);
    const py = y + 12 - ((v - lo) / span) * 24;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  });
  ctx.stroke();
}

/** What one line of the stall says and what "All" would sell. */
export function sellLine(farm: Farm, good: GoodId) {
  const count = held(farm, good);
  const spare = count - keptBack(farm, good);
  const barred = rulesOf(farm).noRawSales === true && isCrop(good);
  const label = barred
    ? 'Cook it'
    : spare === count
      ? `All $${quote(farm, good, count)}`
      : spare > 0
        ? `Spare $${quote(farm, good, spare)}`
        : 'For town';
  const stack = farm.stock[good];
  const keeps = keepsFor(farm, good);
  const left = keeps && stack ? Math.max(0, Math.ceil(keeps - stack.age)) : null;
  const craze = farm.hot?.good === good;
  const kept = keptBack(farm, good);
  const soon = left !== null && left <= 2;
  const note = craze
    ? 'Town craze!'
    : kept && !soon
      ? `${kept} for town`
      : left === null
        ? 'keeps'
        : left === 0
          ? 'spoils tonight'
          : `${left} day${left === 1 ? '' : 's'} fresh`;
  return { count, spare, barred, label, note, urgent: craze || soon };
}

/** Everything the projects are not waiting for, and what it would fetch. */
export function openStock(farm: Farm, list: readonly GoodId[]) {
  const open = list
    .filter(g => !(rulesOf(farm).noRawSales && isCrop(g)))
    .map(good => ({ good, qty: held(farm, good) - keptBack(farm, good) }))
    .filter(entry => entry.qty > 0);
  const worth = open.reduce((sum, e) => sum + quote(farm, e.good, e.qty), 0);
  return { open, worth };
}

function sellRows(app: App, list: GoodId[]): { widgets: Widget[]; paint(ctx: Ctx): void } {
  const farm = app.farm;
  const shown = list.slice(app.page * PER_PAGE, (app.page + 1) * PER_PAGE);
  const widgets: Widget[] = [];
  shown.forEach((good, i) => {
    const y = 144 + i * 72;
    const { spare, barred, label } = sellLine(farm, good);
    widgets.push(
      button(
        `one-${good}`,
        { x: 500, y: y + 1, w: 90, h: 70 },
        { label: 'Sell 1', size: 20, off: barred },
        () => report(app, app.run({ c: 'sell', good, qty: 1 })),
        true
      ),
      button(
        `all-${good}`,
        { x: 596, y: y + 1, w: 162, h: 70 },
        { label, size: 22, style: 'go', off: barred || spare <= 0 },
        () => report(app, app.run({ c: 'sell', good, qty: spare })),
        true
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      shown.forEach((good, i) => {
        const y = 144 + i * 72;
        card(ctx, 42, y + 1, 450, 68, 'slip');
        art(ctx, goodIcon(good), 48, y + 6, 58);
        text(ctx, `${GOODS[good].name} × ${held(farm, good)}`, 112, y + 22, {
          size: 22,
          weight: 800,
          max: 172,
        });
        const { note, urgent } = sellLine(farm, good);
        text(ctx, note, 112, y + 50, {
          size: 20,
          color: urgent ? RED : INK_SOFT,
          weight: urgent ? 800 : 600,
          max: 172,
        });
        art(ctx, coinIcon(), 290, y + 23, 24);
        text(ctx, priceOf(farm, good).toFixed(1), 318, y + 36, { size: 21, weight: 800 });
        mood(ctx, 366, y + 35, priceMood(farm, good));
        spark(ctx, farm.history[good] ?? [], 436, y + 35);
      });
      if (!shown.length) {
        text(ctx, 'The barn is empty. Harvest something!', 400, 280, {
          size: 22,
          align: 'center',
        });
      }
    },
  };
}

function buyRows(app: App): { widgets: Widget[]; paint(ctx: Ctx): void } {
  const farm = app.farm;
  const widgets: Widget[] = [
    button(
      'feed',
      { x: 560, y: 146, w: 196, h: 74 },
      { label: `10 for $${FEED_PRICE * 10}`, size: 22, style: 'go', off: farm.money < FEED_PRICE * 10 },
      () => report(app, app.run({ c: 'buyFeed', qty: 10 }))
    ),
  ];
  const sacks = !rulesOf(farm).noFertiliser;
  const names = { n: 'Sack N', p: 'Sack P', k: 'Sack K' } as const;
  if (sacks) {
    (['n', 'p', 'k'] as const).forEach((which, i) => {
      widgets.push(
        button(
          `fert-${which}`,
          { x: 560, y: 228 + i * 80, w: 196, h: 74 },
          { label: `5 for $${FERT_PRICE * 5}`, style: 'go', off: farm.money < FERT_PRICE * 5 },
          () => report(app, app.run({ c: 'buyFert', which, qty: 5 }))
        )
      );
    });
  }
  return {
    widgets,
    paint: ctx => {
      card(ctx, 42, 150, 508, 66, 'slip');
      art(ctx, goodIcon('wheat'), 50, 154, 58);
      text(ctx, 'Animal feed', 120, 170, { size: 22, weight: 800 });
      text(ctx, `in store: ${feedInStore(farm)}`, 120, 199, {
        size: 20,
        color: INK_SOFT,
      });
      if (!sacks) {
        text(ctx, 'No fertiliser is sold here.', 400, 290, { size: 20, align: 'center' });
        return;
      }
      (['n', 'p', 'k'] as const).forEach((which, i) => {
        const y = 230 + i * 80;
        card(ctx, 42, y, 508, 66, 'slip');
        art(ctx, toolIcon('sack'), 50, y + 4, 58);
        text(ctx, names[which], 120, y + 21, { size: 22, weight: 800 });
        text(ctx, `have ${farm.fert[which]} · one per bed`, 120, y + 49, {
          size: 20,
          color: INK_SOFT,
        });
      });
    },
  };
}

export function marketView(app: App): View {
  const farm = app.farm;
  const list = sellable(farm);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  app.page = Math.min(app.page, pages - 1);
  const body = app.tab === 0 ? sellRows(app, list) : buyRows(app);
  const widgets: Widget[] = [
    closeButton(app),
    ...tabs(app, ['Sell', 'Buy'], 42, 72),
    ...body.widgets,
  ];
  if (app.tab === 0) {
    widgets.push(...pager(app, pages, 42, 510));
    // Sell-all leaves behind what the projects are waiting for.
    const { open, worth } = openStock(farm, list);
    if (open.length > 1) {
      widgets.push(
        button(
          'sellall',
          { x: 496, y: 510, w: 262, h: 64 },
          { label: `Sell all $${worth}`, size: 22, icon: coinIcon() },
          () => {
            for (const { good, qty } of open) app.run({ c: 'sell', good, qty });
          },
          true
        )
      );
    }
  }
  return {
    widgets,
    focus: 'tab0',
    paint: ctx => {
      paintPanel(ctx, 'Market');
      art(ctx, coinIcon(), 200, 39, 32);
      text(ctx, `$${Math.floor(farm.money)}`, 236, 55, { size: 26, weight: 800 });
      if (app.tab === 0) {
        text(ctx, 'Big sales lower the price', 752, 126, {
          size: 20,
          align: 'right',
          color: INK_SOFT,
        });
      }
      body.paint(ctx);
    },
  };
}
