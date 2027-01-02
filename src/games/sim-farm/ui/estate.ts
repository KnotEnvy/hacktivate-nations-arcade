// The farm office: buildings and land, animals, hired hands and the workshops.

import {
  ANIMALS,
  ANIMAL_IDS,
  HELPERS,
  HELPER_IDS,
  PARCELS,
  RECIPES,
  RECIPE_IDS,
  SLOTS_PER_BUILDING,
  UPGRADES,
  UPGRADE_IDS,
  type UpgradeId,
} from '../content/farm';
import { GOODS } from '../content/goods';
import { portrait } from '../render/creatures';
import {
  animalIcon,
  coinIcon,
  dropIcon,
  goodIcon,
  toolIcon,
  weatherIcon,
} from '../render/icons';
import { card, text, wrap } from '../render/kit';
import { GREEN, INK_SOFT, RED } from '../render/palette';
import { brushLine, type Ctx, type Layer } from '../render/brush';
import { held } from '../sim/barn';
import { landCost, rulesOf, upgradeCost } from '../sim/rules';
import { helperBlock } from '../sim/actions';
import type { Command, Farm } from '../sim/types';
import { busySlots, feedInStore, hasIngredients, roomFor } from '../sim/yard';
import type { App, View, Widget } from './app';
import { art, button, closeButton, pager, paintPanel, tabs } from './widgets';

interface Body {
  widgets: Widget[];
  paint(ctx: Ctx): void;
}

const send = (app: App, command: Command): void => {
  const result = app.run(command);
  if (!result.ok) app.say(result.why ?? 'Not now', 'bad');
};

export const upgradeArt: Record<UpgradeId, () => Layer> = {
  house: () => toolIcon('house'),
  can: () => toolIcon('can'),
  well: () => dropIcon(),
  barrel: () => weatherIcon('rain'),
  sprinkler: () => dropIcon(),
  scarecrow: () => goodIcon('corn'),
  cloth: () => weatherIcon('frost'),
  cellar: () => goodIcon('potato'),
  glass: () => weatherIcon('sun'),
  coop: () => animalIcon('chicken'),
  byre: () => animalIcon('cow'),
  mill: () => goodIcon('flour'),
  kitchen: () => goodIcon('bread'),
  dairy: () => goodIcon('cheese'),
  press: () => goodIcon('oil'),
  loom: () => goodIcon('cloth'),
};

export interface Offer {
  id: string;
  name: string;
  blurb: string;
  icon: Layer;
  cost: number | null;
  command: Command;
}

export function buildOffers(farm: Farm): Offer[] {
  const out: Offer[] = [];
  const land = landCost(farm);
  const next = PARCELS[farm.land + 1];
  if (!rulesOf(farm).noExpansion && next) {
    out.push({
      id: 'land',
      name: 'More land',
      blurb: `${next.cols} × ${next.rows} beds`,
      icon: toolIcon('farm'),
      cost: land,
      command: { c: 'land' },
    });
  }
  for (const id of UPGRADE_IDS) {
    const def = UPGRADES[id];
    const level = farm.upgrades[id];
    const many = def.costs.length > 1 && level > 0 ? ` ${level}/${def.costs.length}` : '';
    out.push({
      id,
      name: `${def.name}${many}`,
      blurb: def.blurb,
      icon: upgradeArt[id](),
      cost: upgradeCost(farm, id),
      command: { c: 'upgrade', id },
    });
  }
  // Things already owned sink to the back of the catalogue.
  return out.sort((a, b) => Number(a.cost === null) - Number(b.cost === null));
}

const BUILD_PAGE = 6;

/** The catalogue page an upgrade is on, `perPage` to a page. */
export const buildPageOf = (
  farm: Farm,
  id: UpgradeId,
  perPage = BUILD_PAGE
): number =>
  Math.max(
    0,
    Math.floor(buildOffers(farm).findIndex(o => o.id === id) / perPage)
  );

function build(app: App): Body {
  const farm = app.farm;
  const list = buildOffers(farm);
  const pages = Math.max(1, Math.ceil(list.length / BUILD_PAGE));
  app.page = Math.min(app.page, pages - 1);
  const shown = list.slice(app.page * BUILD_PAGE, (app.page + 1) * BUILD_PAGE);
  const rect = (i: number) => ({
    x: 42 + (i % 2) * 362,
    y: 144 + Math.floor(i / 2) * 122,
    w: 354,
    h: 116,
  });
  const widgets: Widget[] = [...pager(app, pages, 42, 510)];
  shown.forEach((offer, i) => {
    const r = rect(i);
    if (offer.cost === null) return;
    widgets.push(
      button(
        `build-${offer.id}`,
        { x: r.x + r.w - 104, y: r.y + 14, w: 100, h: 96 },
        {
          label: `$${offer.cost}`,
          size: 22,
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
        const r = rect(i);
        card(ctx, r.x, r.y, r.w, r.h, offer.cost === null ? 'good' : 'slip');
        art(ctx, offer.icon, r.x + 8, r.y + 42, 58);
        text(ctx, offer.name, r.x + 16, r.y + 24, {
          size: 22,
          weight: 800,
          max: r.w - 128,
        });
        wrap(ctx, offer.blurb, 166, 20, 600)
          .slice(0, 2)
          .forEach((line, k, all) =>
            text(ctx, line, r.x + 76, r.y + 71 + (k - (all.length - 1) / 2) * 25, {
              size: 20,
              color: INK_SOFT,
              max: 170,
            })
          );
        if (offer.cost === null) {
          art(ctx, toolIcon('check'), r.x + r.w - 84, r.y + 46, 56);
        }
      });
    },
  };
}

function animals(app: App): Body {
  const farm = app.farm;
  const widgets: Widget[] = [];
  ANIMAL_IDS.forEach((id, i) => {
    const y = 144 + i * 96;
    const animal = ANIMALS[id];
    const count = farm.animals[id];
    widgets.push(
      button(
        `buy-${id}`,
        { x: 448, y: y + 2, w: 102, h: 88 },
        {
          label: `$${animal.cost}`,
          sub: 'buy',
          style: 'go',
          off: farm.money < animal.cost || roomFor(farm, id) <= 0,
        },
        () => send(app, { c: 'buyAnimal', animal: id })
      ),
      button(
        `tend-${id}`,
        { x: 556, y: y + 2, w: 104, h: 88 },
        {
          label: farm.tended[id] ? 'Fed' : 'Feed',
          sub: farm.tended[id] ? 'today' : '& collect',
          off: count <= 0 || farm.tended[id],
        },
        () => send(app, { c: 'tend', animal: id })
      ),
      button(
        `sell-${id}`,
        { x: 666, y: y + 2, w: 90, h: 88 },
        { label: 'Sell', size: 20, off: count <= 0 },
        () => send(app, { c: 'sellAnimal', animal: id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      ANIMAL_IDS.forEach((id, i) => {
        const y = 144 + i * 96;
        const animal = ANIMALS[id];
        card(ctx, 42, y, 716, 92, 'slip');
        art(ctx, animalIcon(id), 50, y + 11, 70);
        const room = farm.animals[id] + Math.max(0, roomFor(farm, id));
        text(ctx, `${animal.name} × ${farm.animals[id]}`, 128, y + 27, {
          size: 23,
          weight: 800,
          max: 190,
        });
        text(ctx, `room ${room}`, 440, y + 27, {
          size: 20,
          color: INK_SOFT,
          align: 'right',
        });
        art(ctx, goodIcon(animal.product), 124, y + 46, 38);
        const every = animal.every === 1 ? 'daily' : `in ${animal.every} days`;
        const eats = animal.eats ? ` · eats ${animal.eats}` : '';
        text(ctx, `${GOODS[animal.product].name} ${every}${eats}`, 164, y + 66, {
          size: 20,
          max: 278,
        });
      });
      text(ctx, `Feed in store: ${feedInStore(farm)}`, 46, 552, {
        size: 21,
        weight: 800,
        color: feedInStore(farm) ? undefined : RED,
      });
    },
  };
}

function helpers(app: App): Body {
  const farm = app.farm;
  const widgets: Widget[] = [];
  HELPER_IDS.forEach((id, i) => {
    const y = 144 + i * 96;
    const here = farm.helpers.includes(id);
    const block = helperBlock(farm, id);
    if (!here && block) return;
    widgets.push(
      button(
        `hire-${id}`,
        { x: 592, y: y + 2, w: 160, h: 88 },
        here
          ? { label: 'Send home', size: 21 }
          : { label: 'Hire', style: 'go', off: farm.money < HELPERS[id].wage },
        () => send(app, { c: here ? 'fire' : 'hire', helper: id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      HELPER_IDS.forEach((id, i) => {
        const y = 144 + i * 96;
        const helper = HELPERS[id];
        const here = farm.helpers.includes(id);
        const block = helperBlock(farm, id);
        card(ctx, 42, y, 716, 92, here ? 'good' : 'slip');
        art(ctx, portrait(id), 52, y + 11, 70);
        text(ctx, helper.name, 132, y + 28, { size: 23, weight: 800 });
        text(ctx, helper.job, 132, y + 64, {
          size: 20,
          color: INK_SOFT,
          max: 262,
        });
        art(ctx, coinIcon(), 402, y + 32, 28);
        text(ctx, `${helper.wage} a day`, 434, y + 46, { size: 21, weight: 800 });
        if (!here && block) {
          art(ctx, toolIcon('lock'), 540, y + 26, 40);
          wrap(ctx, block, 160, 20, 700).forEach((line, k, all) =>
            text(ctx, line, 668, y + 46 + (k - (all.length - 1) / 2) * 24, {
              size: 20,
              align: 'center',
              max: 164,
            })
          );
        }
      });
    },
  };
}

const RECIPE_PAGE = 4;

function make(app: App): Body {
  const farm = app.farm;
  const list = [...RECIPE_IDS].sort(
    (a, b) =>
      Number(farm.upgrades[RECIPES[b].building] > 0) -
      Number(farm.upgrades[RECIPES[a].building] > 0)
  );
  const pages = Math.ceil(list.length / RECIPE_PAGE);
  app.page = Math.min(app.page, pages - 1);
  const shown = list.slice(app.page * RECIPE_PAGE, (app.page + 1) * RECIPE_PAGE);
  const widgets: Widget[] = [...pager(app, pages, 42, 510)];
  shown.forEach((id, i) => {
    const y = 144 + i * 91;
    const recipe = RECIPES[id];
    if (farm.upgrades[recipe.building] <= 0) return;
    widgets.push(
      button(
        `make-${id}`,
        { x: 522, y: y + 1, w: 104, h: 86 },
        {
          label: 'Make',
          style: 'go',
          off:
            !hasIngredients(farm, id) ||
            busySlots(farm, recipe.building) >= SLOTS_PER_BUILDING,
        },
        () => send(app, { c: 'make', recipe: id })
      ),
      button(
        `auto-${id}`,
        { x: 632, y: y + 1, w: 122, h: 86 },
        {
          label: 'Auto',
          sub: farm.auto.includes(id) ? 'on' : 'off',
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
        const y = 144 + i * 91;
        const recipe = RECIPES[id];
        const built = farm.upgrades[recipe.building] > 0;
        card(ctx, 42, y, 716, 87, built ? 'slip' : 'dim');
        let x = 50;
        for (const [good, qty] of recipe.takes) {
          art(ctx, goodIcon(good), x + 4, y + 4, 46);
          text(ctx, `${held(farm, good)}/${qty}`, x + 27, y + 68, {
            size: 20,
            weight: 800,
            align: 'center',
            color: held(farm, good) >= qty ? GREEN : RED,
            max: 62,
          });
          x += 64;
        }
        brushLine(ctx, 254, y + 40, 278, y + 40, 6, INK_SOFT);
        brushLine(ctx, 269, y + 31, 279, y + 40, 5, INK_SOFT);
        brushLine(ctx, 269, y + 49, 279, y + 40, 5, INK_SOFT);
        art(ctx, goodIcon(recipe.makes), 286, y + 12, 60);
        const count = recipe.count > 1 ? ` × ${recipe.count}` : '';
        text(ctx, `${GOODS[recipe.makes].name}${count}`, 350, y + 26, {
          size: 22,
          weight: 800,
          max: 164,
        });
        art(ctx, coinIcon(), 350, y + 48, 24);
        const busy = farm.jobs.filter(j => j.recipe === id).length;
        const note = busy
          ? `${busy} cooking`
          : `${GOODS[recipe.makes].price} · ${recipe.days} day${recipe.days > 1 ? 's' : ''}`;
        text(ctx, note, 378, y + 61, { size: 20, max: 140 });
        if (!built) {
          text(ctx, `Build the ${UPGRADES[recipe.building].name.toLowerCase()}`, 636, y + 44, {
            size: 20,
            align: 'center',
            weight: 800,
            max: 224,
          });
        }
      });
    },
  };
}

export const TABS = ['Build', 'Animals', 'Helpers', 'Make'] as const;

export function estateView(app: App): View {
  const farm = app.farm;
  app.tab = Math.min(app.tab, TABS.length - 1);
  const body = [build, animals, helpers, make][app.tab](app);
  return {
    widgets: [closeButton(app), ...tabs(app, TABS, 42, 72, 140), ...body.widgets],
    focus: `tab${app.tab}`,
    paint: ctx => {
      paintPanel(ctx, 'The farm');
      art(ctx, coinIcon(), 228, 39, 32);
      text(ctx, `$${Math.floor(farm.money)}`, 264, 55, { size: 26, weight: 800 });
      body.paint(ctx);
    },
  };
}
