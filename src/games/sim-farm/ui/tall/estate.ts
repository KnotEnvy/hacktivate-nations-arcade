// The farm office for an upright phone.

import {
  ANIMALS,
  ANIMAL_IDS,
  HELPERS,
  HELPER_IDS,
  RECIPES,
  RECIPE_IDS,
  SLOTS_PER_BUILDING,
  UPGRADES,
} from '../../content/farm';
import { GOODS } from '../../content/goods';
import type { Ctx } from '../../render/brush';
import { portrait } from '../../render/creatures';
import { animalIcon, coinIcon, goodIcon, toolIcon } from '../../render/icons';
import { card, text } from '../../render/kit';
import { GREEN, INK_SOFT, RED } from '../../render/palette';
import { helperBlock } from '../../sim/actions';
import { held } from '../../sim/barn';
import { busySlots, feedInStore, hasIngredients, roomFor } from '../../sim/yard';
import type { App, View, Widget } from '../app';
import { TABS, buildOffers } from '../estate';
import { send } from '../townView';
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

export const BUILD_H = 166;

function build(app: App): Body {
  const farm = app.farm;
  const { h } = app.stage;
  const list = buildOffers(farm);
  const count = perPage(h, BUILD_H);
  const pages = Math.max(1, Math.ceil(list.length / count));
  app.page = Math.max(0, Math.min(app.page, pages - 1));
  const shown = list.slice(app.page * count, (app.page + 1) * count);
  const widgets: Widget[] = [...pager(app, pages, h)];
  shown.forEach((offer, i) => {
    if (offer.cost === null) return;
    widgets.push(
      button(
        `build-${offer.id}`,
        { x: 594, y: UNDER_TABS + i * BUILD_H + 16, w: 180, h: 128 },
        {
          label: `$${offer.cost}`,
          size: 36,
          style: 'go',
          off: farm.money < offer.cost,
        },
        () => send(app, offer.command)
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      shown.forEach((offer, i) => {
        const y = UNDER_TABS + i * BUILD_H;
        card(
          ctx,
          18,
          y,
          764,
          BUILD_H - 8,
          offer.cost === null ? 'good' : 'slip'
        );
        art(ctx, offer.icon, 28, y + 30, 100);
        text(ctx, offer.name, 142, y + 40, {
          size: 35,
          weight: 800,
          max: 436,
        });
        note(ctx, offer.blurb, 142, y + 86, 430, 28);
        if (offer.cost === null) art(ctx, toolIcon('check'), 640, y + 36, 88);
      });
    },
  };
}

const ANIMAL_H = 226;

function animals(app: App): Body {
  const farm = app.farm;
  const widgets: Widget[] = [];
  ANIMAL_IDS.forEach((id, i) => {
    const y = UNDER_TABS + i * ANIMAL_H + 102;
    const animal = ANIMALS[id];
    const count = farm.animals[id];
    widgets.push(
      button(
        `buy-${id}`,
        { x: 30, y, w: 250, h: 110 },
        {
          label: `Buy $${animal.cost}`,
          size: 32,
          style: 'go',
          off: farm.money < animal.cost || roomFor(farm, id) <= 0,
        },
        () => send(app, { c: 'buyAnimal', animal: id })
      ),
      button(
        `tend-${id}`,
        { x: 288, y, w: 298, h: 110 },
        {
          label: farm.tended[id] ? 'Fed today' : 'Feed, collect',
          size: 32,
          off: count <= 0 || farm.tended[id],
        },
        () => send(app, { c: 'tend', animal: id })
      ),
      button(
        `sell-${id}`,
        { x: 594, y, w: 176, h: 110 },
        { label: 'Sell', size: 32, off: count <= 0 },
        () => send(app, { c: 'sellAnimal', animal: id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      ANIMAL_IDS.forEach((id, i) => {
        const y = UNDER_TABS + i * ANIMAL_H;
        const animal = ANIMALS[id];
        card(ctx, 18, y, 764, ANIMAL_H - 8, 'slip');
        art(ctx, animalIcon(id), 30, y + 10, 88);
        const room = farm.animals[id] + Math.max(0, roomFor(farm, id));
        text(ctx, `${animal.name} × ${farm.animals[id]}`, 132, y + 32, {
          size: 36,
          weight: 800,
          max: 420,
        });
        text(ctx, `room ${room}`, 766, y + 32, {
          size: 29,
          color: INK_SOFT,
          align: 'right',
        });
        art(ctx, goodIcon(animal.product), 132, y + 52, 46);
        const every = animal.every === 1 ? 'daily' : `in ${animal.every} days`;
        const eats = animal.eats ? ` · eats ${animal.eats}` : '';
        text(ctx, `${GOODS[animal.product].name} ${every}${eats}`, 184, y + 76, {
          size: 28,
          max: 580,
        });
      });
      text(ctx, `Feed in store: ${feedInStore(farm)}`, 30, h(app) - 74, {
        size: 34,
        weight: 800,
        color: feedInStore(farm) ? undefined : RED,
      });
    },
  };
}

const h = (app: App): number => app.stage.h;

const HELPER_H = 196;

function helpers(app: App): Body {
  const farm = app.farm;
  const widgets: Widget[] = [];
  HELPER_IDS.forEach((id, i) => {
    const y = UNDER_TABS + i * HELPER_H;
    const here = farm.helpers.includes(id);
    const block = helperBlock(farm, id);
    if (!here && block) return;
    widgets.push(
      button(
        `hire-${id}`,
        { x: 558, y: y + 38, w: 214, h: 124 },
        here
          ? { label: 'Send home', size: 30 }
          : {
              label: 'Hire',
              size: 36,
              style: 'go',
              off: farm.money < HELPERS[id].wage,
            },
        () => send(app, { c: here ? 'fire' : 'hire', helper: id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      HELPER_IDS.forEach((id, i) => {
        const y = UNDER_TABS + i * HELPER_H;
        const helper = HELPERS[id];
        const here = farm.helpers.includes(id);
        const block = helperBlock(farm, id);
        card(ctx, 18, y, 764, HELPER_H - 8, here ? 'good' : 'slip');
        art(ctx, portrait(id), 30, y + 38, 108);
        text(ctx, helper.name, 152, y + 40, { size: 38, weight: 800 });
        note(ctx, helper.job, 152, y + 90, 390, 29);
        art(ctx, coinIcon(), 152, y + 128, 36);
        text(ctx, `${helper.wage} a day`, 196, y + 148, {
          size: 31,
          weight: 800,
        });
        if (!here && block) {
          art(ctx, toolIcon('lock'), 636, y + 30, 62);
          note(ctx, block, 560, y + 122, 206, 28);
        }
      });
    },
  };
}

const RECIPE_H = 214;

function make(app: App): Body {
  const farm = app.farm;
  const list = [...RECIPE_IDS].sort(
    (a, b) =>
      Number(farm.upgrades[RECIPES[b].building] > 0) -
      Number(farm.upgrades[RECIPES[a].building] > 0)
  );
  const count = perPage(app.stage.h, RECIPE_H);
  const pages = Math.ceil(list.length / count);
  app.page = Math.max(0, Math.min(app.page, pages - 1));
  const shown = list.slice(app.page * count, (app.page + 1) * count);
  const widgets: Widget[] = [...pager(app, pages, app.stage.h)];
  shown.forEach((id, i) => {
    const y = UNDER_TABS + i * RECIPE_H;
    const recipe = RECIPES[id];
    if (farm.upgrades[recipe.building] <= 0) return;
    widgets.push(
      button(
        `make-${id}`,
        { x: 448, y: y + 90, w: 162, h: 110 },
        {
          label: 'Make',
          size: 34,
          style: 'go',
          off:
            !hasIngredients(farm, id) ||
            busySlots(farm, recipe.building) >= SLOTS_PER_BUILDING,
        },
        () => send(app, { c: 'make', recipe: id })
      ),
      button(
        `auto-${id}`,
        { x: 618, y: y + 90, w: 154, h: 110 },
        {
          label: farm.auto.includes(id) ? 'Auto on' : 'Auto off',
          size: 29,
          style: farm.auto.includes(id) ? 'active' : 'button',
        },
        () => send(app, { c: 'auto', recipe: id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      shown.forEach((id, i) => {
        const y = UNDER_TABS + i * RECIPE_H;
        const recipe = RECIPES[id];
        const built = farm.upgrades[recipe.building] > 0;
        card(ctx, 18, y, 764, RECIPE_H - 8, built ? 'slip' : 'dim');
        art(ctx, goodIcon(recipe.makes), 30, y + 12, 76);
        const batch = recipe.count > 1 ? ` × ${recipe.count}` : '';
        text(ctx, `${GOODS[recipe.makes].name}${batch}`, 118, y + 40, {
          size: 36,
          weight: 800,
          max: 330,
        });
        art(ctx, coinIcon(), 466, y + 22, 34);
        const busy = farm.jobs.filter(j => j.recipe === id).length;
        const words = busy
          ? `${busy} cooking`
          : `${GOODS[recipe.makes].price} · ${recipe.days} day${recipe.days > 1 ? 's' : ''}`;
        text(ctx, words, 508, y + 40, { size: 30, max: 256 });
        // What goes in, and how much of it is in the barn.
        recipe.takes.forEach(([good, qty], k) => {
          const x = 30 + k * 138;
          art(ctx, goodIcon(good), x, y + 108, 62);
          text(ctx, `${held(farm, good)}/${qty}`, x + 66, y + 142, {
            size: 31,
            weight: 800,
            color: held(farm, good) >= qty ? GREEN : RED,
            max: 70,
          });
        });
        if (!built) {
          note(
            ctx,
            `Build the ${UPGRADES[recipe.building].name.toLowerCase()}`,
            460,
            y + 130,
            300,
            30
          );
        }
      });
    },
  };
}

export function tallEstate(app: App): View {
  const farm = app.farm;
  app.tab = Math.min(app.tab, TABS.length - 1);
  const body = [build, animals, helpers, make][app.tab](app);
  return {
    widgets: [closeButton(app), ...tabs(app, TABS), ...body.widgets],
    focus: `tab${app.tab}`,
    paint: ctx => {
      paintSheet(ctx, app.stage.h, 'The farm', farm.money);
      body.paint(ctx);
    },
  };
}
