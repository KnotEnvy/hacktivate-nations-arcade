// The seed rack, soil shed and market stall for an upright phone.

import { CROPS, type CropId } from '../../content/crops';
import { FEED_PRICE, FERT_PRICE } from '../../content/farm';
import { GOODS } from '../../content/goods';
import { coinIcon, dropIcon, goodIcon, toolIcon } from '../../render/icons';
import { card, text } from '../../render/kit';
import type { Rect } from '../../render/layout';
import { INK_SOFT, RED } from '../../render/palette';
import { priceMood, priceOf } from '../../sim/market';
import { rulesOf, seasonOf } from '../../sim/rules';
import { SEASON_NAMES } from '../../sim/types';
import { feedInStore } from '../../sim/yard';
import type { App, View, Widget } from '../app';
import { mood, openStock, report, sellLine, sellable, spark } from '../market';
import { SOIL_ITEMS, THIRST, ripensInTime, seedChoices } from '../pickers';
import { art, button, paintButton } from '../widgets';
import {
  closeButton,
  note,
  pager,
  paintSheet,
  perPage,
  tabs,
  FOOT,
  UNDER_TABS,
  UNDER_TITLE,
} from './kit';

/** A seed card is this tall at least, and grows when the shelf is bare. */
const SEED_H = 232;
const SEED_MAX = 300;

function seedCard(app: App, id: CropId, rect: Rect): Widget {
  const crop = CROPS[id];
  const farm = app.farm;
  const poor = farm.money < crop.seed;
  const late = !ripensInTime(farm, id);
  const season = seasonOf(farm.day);
  return {
    ...rect,
    id: `seed-${id}`,
    press: () => {
      app.seed = id;
      app.tool = 'seed';
      app.go('farm');
    },
    draw: (ctx, state) => {
      paintButton(
        ctx,
        rect,
        { style: app.seed === id ? 'active' : 'button', off: poor },
        state.held
      );
      const y = rect.y + (state.held ? 3 : 0);
      text(ctx, crop.name, rect.x + 18, y + 34, {
        size: 38,
        weight: 800,
        max: rect.w - 32,
      });
      art(ctx, goodIcon(id), rect.x + 12, y + 58, 116);
      // How thirsty: one, two or three drops.
      for (let k = 0; k < THIRST[crop.thirst]; k++) {
        art(ctx, dropIcon(), rect.x + 128, y + 64 + k * 30, 30);
      }
      const right = rect.x + rect.w - 18;
      // The price line sits at the foot; anything extra goes above it.
      art(ctx, coinIcon(), right - 106, y + 60, 38);
      text(ctx, String(crop.seed), right, y + 80, {
        size: 38,
        weight: 800,
        align: 'right',
        color: poor ? RED : undefined,
      });
      text(ctx, `${crop.days} days`, right, y + 132, {
        size: 31,
        align: 'right',
      });
      // What a good bed pays on an ordinary day this season.
      const worth = Math.round(
        crop.units * GOODS[id].price * GOODS[id].season[season]
      );
      text(
        ctx,
        crop.regrow ? `$${worth} a pick` : `pays $${worth}`,
        rect.x + rect.w / 2,
        y + rect.h - 34,
        { size: 34, align: 'center', weight: 800, color: '#2f6b36' }
      );
      if (late) {
        card(ctx, rect.x + 160, y + 140, rect.w - 176, 44, 'bad');
        text(ctx, 'too late!', rect.x + 160 + (rect.w - 176) / 2, y + 162, {
          size: 30,
          weight: 800,
          align: 'center',
        });
      }
    },
  };
}

export function tallSeeds(app: App): View {
  const farm = app.farm;
  const { h } = app.stage;
  const list = seedChoices(farm);
  const count = perPage(h, SEED_H, UNDER_TITLE) * 2;
  const pages = Math.max(1, Math.ceil(list.length / count));
  app.page = Math.max(0, Math.min(app.page, pages - 1));
  const shown = list.slice(app.page * count, (app.page + 1) * count);
  const widgets: Widget[] = [closeButton(app)];
  const rows = Math.ceil(shown.length / 2) || 1;
  const row = Math.max(
    SEED_H,
    Math.min(SEED_MAX, Math.floor((h - UNDER_TITLE - FOOT) / rows))
  );
  shown.forEach((id, i) => {
    widgets.push(
      seedCard(app, id, {
        x: 18 + (i % 2) * 386,
        y: UNDER_TITLE + Math.floor(i / 2) * row,
        w: 378,
        h: row - 8,
      })
    );
  });
  if (pages > 1) {
    widgets.push(
      button(
        'more',
        { x: 534, y: h - 132, w: 248, h: 116 },
        {
          label: app.page >= pages - 1 ? 'First seeds' : 'More seeds',
          size: 32,
        },
        () => {
          app.page = (app.page + 1) % pages;
        }
      )
    );
  }
  return {
    widgets,
    focus: app.seed ? `seed-${app.seed}` : `seed-${shown[0]}`,
    paint: ctx => {
      paintSheet(ctx, h, `${SEASON_NAMES[seasonOf(farm.day)]} seeds`, farm.money);
      note(
        ctx,
        'Change family each time. Beans feed soil.',
        30,
        h - 100,
        pages > 1 ? 480 : 730
      );
    },
  };
}

const SOIL_H = 166;

export function tallSoil(app: App): View {
  const farm = app.farm;
  const { h } = app.stage;
  const sacks = !rulesOf(farm).noFertiliser;
  const widgets: Widget[] = [closeButton(app)];
  const top = UNDER_TITLE + 60;
  SOIL_ITEMS.forEach((item, i) => {
    const y = top + i * SOIL_H;
    const which = item.id === 'compost' || item.id === 'dig' ? null : item.id;
    const selling = sacks && which !== null;
    const rect: Rect = { x: 18, y, w: selling ? 524 : 764, h: SOIL_H - 10 };
    const have =
      item.id === 'compost'
        ? Math.floor(farm.compost)
        : item.id === 'dig'
          ? null
          : farm.fert[item.id];
    widgets.push({
      ...rect,
      id: `soil-${item.id}`,
      press: () => {
        app.soil = item.id;
        app.tool = 'soil';
        app.lens = item.id === 'dig' ? 'none' : 'soil';
        app.go('farm');
      },
      draw: (ctx, state) => {
        paintButton(
          ctx,
          rect,
          { style: app.soil === item.id ? 'active' : 'button' },
          state.held
        );
        const at = rect.y + (state.held ? 3 : 0);
        art(
          ctx,
          toolIcon(
            item.id === 'dig'
              ? 'hand'
              : item.id === 'compost'
                ? 'farm'
                : 'sack'
          ),
          rect.x + 20,
          at + 22,
          108
        );
        text(ctx, item.name, rect.x + 150, at + 48, { size: 38, weight: 800 });
        text(ctx, item.line, rect.x + 150, at + 104, {
          size: 31,
          color: INK_SOFT,
        });
        if (have !== null) {
          text(ctx, `have ${have}`, rect.x + rect.w - 22, at + 76, {
            size: 34,
            weight: 800,
            align: 'right',
            color: have ? '#2f6b36' : RED,
          });
        }
      },
    });
    if (!selling) return;
    widgets.push(
      button(
        `buy-${which}`,
        { x: 552, y, w: 230, h: SOIL_H - 10 },
        {
          label: `+5  $${FERT_PRICE * 5}`,
          size: 34,
          style: 'go',
          off: farm.money < FERT_PRICE * 5,
        },
        () => {
          const result = app.run({ c: 'buyFert', which, qty: 5 });
          if (!result.ok) app.say(result.why ?? 'Not now', 'bad');
          else app.soil = which;
        }
      )
    );
  });
  return {
    widgets,
    focus: `soil-${app.soil}`,
    paint: ctx => {
      paintSheet(ctx, h, 'Soil shed', farm.money);
      note(ctx, 'Pick one, then drag it over the beds.', 30, 158, 740, 30);
      let y = top + SOIL_ITEMS.length * SOIL_H + 30;
      for (const line of [
        'Each crop takes N, P or K at harvest.',
        'Animals make compost. Young clover feeds a bed.',
        'Same family twice halves the harvest.',
      ]) {
        if (y > h - 40) break;
        y = note(ctx, line, 30, y, 740, 30) + 8;
      }
    },
  };
}

const SELL_H = 158;

function sellRows(app: App, list: ReturnType<typeof sellable>, count: number) {
  const farm = app.farm;
  const shown = list.slice(app.page * count, (app.page + 1) * count);
  const widgets: Widget[] = [];
  shown.forEach((good, i) => {
    const y = UNDER_TABS + i * SELL_H;
    const { spare, barred, label } = sellLine(farm, good);
    widgets.push(
      button(
        `one-${good}`,
        { x: 468, y: y + 12, w: 130, h: 126 },
        { label: 'Sell 1', size: 30, off: barred },
        () => report(app, app.run({ c: 'sell', good, qty: 1 })),
        true
      ),
      button(
        `all-${good}`,
        { x: 604, y: y + 12, w: 170, h: 126 },
        { label, size: 30, style: 'go', off: barred || spare <= 0 },
        () => report(app, app.run({ c: 'sell', good, qty: spare })),
        true
      )
    );
  });
  return {
    widgets,
    paint: (ctx: CanvasRenderingContext2D) => {
      shown.forEach((good, i) => {
        const y = UNDER_TABS + i * SELL_H;
        const { count: have, note: words, urgent } = sellLine(farm, good);
        card(ctx, 18, y, 764, SELL_H - 8, 'slip');
        art(ctx, goodIcon(good), 30, y + 24, 100);
        text(ctx, `${GOODS[good].name} × ${have}`, 142, y + 34, {
          size: 34,
          weight: 800,
          max: 316,
        });
        text(ctx, words, 142, y + 78, {
          size: 28,
          color: urgent ? RED : INK_SOFT,
          weight: urgent ? 800 : 600,
          max: 316,
        });
        art(ctx, coinIcon(), 142, y + 100, 32);
        text(ctx, priceOf(farm, good).toFixed(1), 180, y + 118, {
          size: 31,
          weight: 800,
        });
        ctx.save();
        ctx.translate(258, y + 117);
        ctx.scale(1.45, 1.45);
        mood(ctx, 0, 0, priceMood(farm, good));
        ctx.restore();
        spark(ctx, farm.history[good] ?? [], 392, y + 118);
      });
      if (!shown.length) {
        text(ctx, 'The barn is empty. Harvest something!', 400, 400, {
          size: 34,
          align: 'center',
        });
      }
    },
  };
}

const BUY_H = 176;

function buyRows(app: App) {
  const farm = app.farm;
  const sacks = !rulesOf(farm).noFertiliser;
  const names = { n: 'Sack N', p: 'Sack P', k: 'Sack K' } as const;
  const rows = [
    {
      id: 'feed',
      icon: goodIcon('wheat'),
      title: 'Animal feed',
      line: `in store: ${feedInStore(farm)}`,
      price: `10 for $${FEED_PRICE * 10}`,
      off: farm.money < FEED_PRICE * 10,
      buy: () => report(app, app.run({ c: 'buyFeed', qty: 10 })),
    },
    ...(sacks ? (['n', 'p', 'k'] as const) : []).map(which => ({
      id: `fert-${which}`,
      icon: toolIcon('sack'),
      title: names[which],
      line: `have ${farm.fert[which]} · one per bed`,
      price: `5 for $${FERT_PRICE * 5}`,
      off: farm.money < FERT_PRICE * 5,
      buy: () => report(app, app.run({ c: 'buyFert', which, qty: 5 })),
    })),
  ];
  const widgets: Widget[] = rows.map((row, i) =>
    button(
      row.id,
      { x: 526, y: UNDER_TABS + i * BUY_H + 18, w: 248, h: 130 },
      { label: row.price, size: 31, style: 'go', off: row.off },
      row.buy
    )
  );
  return {
    widgets,
    paint: (ctx: CanvasRenderingContext2D) => {
      rows.forEach((row, i) => {
        const y = UNDER_TABS + i * BUY_H;
        card(ctx, 18, y, 764, BUY_H - 10, 'slip');
        art(ctx, row.icon, 30, y + 30, 106);
        text(ctx, row.title, 150, y + 58, { size: 36, weight: 800 });
        text(ctx, row.line, 150, y + 112, {
          size: 29,
          color: INK_SOFT,
          max: 364,
        });
      });
      if (!sacks) {
        text(ctx, 'No fertiliser is sold here.', 400, UNDER_TABS + 240, {
          size: 32,
          align: 'center',
        });
      }
    },
  };
}

export function tallMarket(app: App): View {
  const farm = app.farm;
  const { h } = app.stage;
  const list = sellable(farm);
  const count = perPage(h, SELL_H);
  const pages = Math.max(1, Math.ceil(list.length / count));
  app.page = Math.max(0, Math.min(app.page, pages - 1));
  const body = app.tab === 0 ? sellRows(app, list, count) : buyRows(app);
  const widgets: Widget[] = [
    closeButton(app),
    ...tabs(app, ['Sell', 'Buy']),
    ...body.widgets,
  ];
  if (app.tab === 0) {
    widgets.push(...pager(app, pages, h));
    // Sell-all leaves behind what the projects are waiting for.
    const { open, worth } = openStock(farm, list);
    if (open.length > 1) {
      widgets.push(
        button(
          'sellall',
          { x: 430, y: h - 132, w: 352, h: 116 },
          {
            label: `Sell all $${worth}`,
            size: 34,
            icon: coinIcon(),
            iconSize: 48,
            style: 'go',
          },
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
      paintSheet(ctx, h, 'Market', farm.money);
      body.paint(ctx);
      if (app.tab === 0 && list.length) {
        const bare = UNDER_TABS + Math.min(list.length, count) * SELL_H + 36;
        if (bare < h - 160) {
          text(ctx, 'Big sales lower the price', 400, bare, {
            size: 30,
            align: 'center',
            color: INK_SOFT,
          });
        }
      }
    },
  };
}
