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

const upgradeArt: Record<UpgradeId, () => Layer> = {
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

interface Offer {
  id: string;
  name: string;
  blurb: string;
  icon: Layer;
  cost: number | null;
  command: Command;
}

function buildOffers(farm: Farm): Offer[] {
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

const BUILD_PAGE = 8;

function build(app: App): Body {
  const farm = app.farm;
  const list = buildOffers(farm);
  const pages = Math.max(1, Math.ceil(list.length / BUILD_PAGE));
  app.page = Math.min(app.page, pages - 1);
  const shown = list.slice(app.page * BUILD_PAGE, (app.page + 1) * BUILD_PAGE);
  const rect = (i: number) => ({
    x: 42 + (i % 2) * 362,
    y: 138 + Math.floor(i / 2) * 92,
    w: 354,
    h: 86,
  });
  const widgets: Widget[] = [...pager(app, pages, 42, 514)];
  shown.forEach((offer, i) => {
    const r = rect(i);
    if (offer.cost === null) return;
    widgets.push(
      button(
        `build-${offer.id}`,
        { x: r.x + r.w - 98, y: r.y + 14, w: 90, h: 60 },
        {
          label: `$${offer.cost}`,
          size: 20,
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
        art(ctx, offer.icon, r.x + 8, r.y + 16, 54);
        text(ctx, offer.name, r.x + 70, r.y + 30, { size: 19, weight: 800, max: 178 });
        text(ctx, offer.blurb, r.x + 70, r.y + 57, { size: 15, color: INK_SOFT, max: 180 });
        if (offer.cost === null) art(ctx, toolIcon('check'), r.x + r.w - 76, r.y + 18, 48);
      });
    },
  };
}

function animals(app: App): Body {
  const farm = app.farm;
  const widgets: Widget[] = [];
  ANIMAL_IDS.forEach((id, i) => {
    const y = 140 + i * 96;
    const animal = ANIMALS[id];
    const count = farm.animals[id];
    widgets.push(
      button(
        `buy-${id}`,
        { x: 452, y: y + 14, w: 104, h: 62 },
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
        { x: 562, y: y + 14, w: 104, h: 62 },
        {
          label: farm.tended[id] ? 'Fed' : 'Feed',
          sub: farm.tended[id] ? 'today' : '& collect',
          off: count <= 0 || farm.tended[id],
        },
        () => send(app, { c: 'tend', animal: id })
      ),
      button(
        `sell-${id}`,
        { x: 672, y: y + 14, w: 80, h: 62 },
        { label: 'Sell', size: 17, off: count <= 0 },
        () => send(app, { c: 'sellAnimal', animal: id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      ANIMAL_IDS.forEach((id, i) => {
        const y = 140 + i * 96;
        const animal = ANIMALS[id];
        card(ctx, 42, y, 716, 90, 'slip');
        art(ctx, animalIcon(id), 50, y + 10, 70);
        const room = farm.animals[id] + Math.max(0, roomFor(farm, id));
        text(ctx, `${animal.name} × ${farm.animals[id]}`, 130, y + 25, { size: 22, weight: 800 });
        text(ctx, `room for ${room}`, 320, y + 25, { size: 15, color: INK_SOFT });
        art(ctx, goodIcon(animal.product), 126, y + 42, 36);
        const every = animal.every === 1 ? 'daily' : `every ${animal.every} days`;
        text(ctx, `${GOODS[animal.product].name} ${every}`, 166, y + 62, { size: 17 });
        text(
          ctx,
          animal.eats ? `eats ${animal.eats} a day` : 'loves flowers',
          320,
          y + 62,
          { size: 17 }
        );
      });
      text(ctx, `Feed in store: ${feedInStore(farm)}`, 46, 540, {
        size: 19,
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
    const y = 140 + i * 96;
    const here = farm.helpers.includes(id);
    const block = helperBlock(farm, id);
    if (!here && block) return;
    widgets.push(
      button(
        `hire-${id}`,
        { x: 592, y: y + 14, w: 156, h: 62 },
        here
          ? { label: 'Send home', size: 18 }
          : { label: 'Hire', style: 'go', off: farm.money < HELPERS[id].wage },
        () => send(app, { c: here ? 'fire' : 'hire', helper: id })
      )
    );
  });
  return {
    widgets,
    paint: ctx => {
      HELPER_IDS.forEach((id, i) => {
        const y = 140 + i * 96;
        const helper = HELPERS[id];
        const here = farm.helpers.includes(id);
        const block = helperBlock(farm, id);
        card(ctx, 42, y, 716, 90, here ? 'good' : 'slip');
        art(ctx, portrait(id), 52, y + 10, 70);
        text(ctx, helper.name, 134, y + 28, { size: 22, weight: 800 });
        text(ctx, helper.job, 134, y + 60, { size: 17, color: INK_SOFT });
        art(ctx, coinIcon(), 404, y + 30, 26);
        text(ctx, `${helper.wage} a day`, 434, y + 44, { size: 19, weight: 800 });
        if (!here && block) {
          art(ctx, toolIcon('lock'), 566, y + 24, 40);
          wrap(ctx, block, 130, 17, 700).forEach((line, k, all) =>
            text(ctx, line, 678, y + 45 + (k - (all.length - 1) / 2) * 22, {
              size: 17,
              align: 'center',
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
  const widgets: Widget[] = [...pager(app, pages, 42, 514)];
  shown.forEach((id, i) => {
    const y = 140 + i * 92;
    const recipe = RECIPES[id];
    if (farm.upgrades[recipe.building] <= 0) return;
    widgets.push(
      button(
        `make-${id}`,
        { x: 522, y: y + 14, w: 104, h: 60 },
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
        { x: 632, y: y + 14, w: 118, h: 60 },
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
        const y = 140 + i * 92;
        const recipe = RECIPES[id];
        const built = farm.upgrades[recipe.building] > 0;
        card(ctx, 42, y, 716, 86, built ? 'slip' : 'dim');
        let x = 52;
        for (const [good, qty] of recipe.takes) {
          art(ctx, goodIcon(good), x, y + 6, 46);
          text(ctx, `${held(farm, good)}/${qty}`, x + 23, y + 68, {
            size: 15,
            weight: 800,
            align: 'center',
            color: held(farm, good) >= qty ? GREEN : RED,
          });
          x += 52;
        }
        brushLine(ctx, 254, y + 32, 280, y + 32, 6, INK_SOFT);
        brushLine(ctx, 271, y + 23, 281, y + 32, 5, INK_SOFT);
        brushLine(ctx, 271, y + 41, 281, y + 32, 5, INK_SOFT);
        art(ctx, goodIcon(recipe.makes), 288, y + 6, 58);
        text(ctx, `${GOODS[recipe.makes].name}${recipe.count > 1 ? ` × ${recipe.count}` : ''}`, 352, y + 26, {
          size: 19,
          weight: 800,
          max: 160,
        });
        art(ctx, coinIcon(), 350, y + 44, 22);
        text(ctx, `~${GOODS[recipe.makes].price} · ${recipe.days} day${recipe.days > 1 ? 's' : ''}`, 376, y + 56, {
          size: 16,
        });
        if (built) {
          const busy = farm.jobs.filter(j => j.recipe === id).length;
          if (busy) text(ctx, `${busy} cooking`, 350, y + 74, { size: 14, color: INK_SOFT });
        } else {
          text(ctx, `Build the ${UPGRADES[recipe.building].name.toLowerCase()}`, 638, y + 44, {
            size: 17,
            align: 'center',
            weight: 800,
          });
        }
      });
    },
  };
}

const TABS = ['Build', 'Animals', 'Helpers', 'Make'] as const;

export function estateView(app: App): View {
  const farm = app.farm;
  app.tab = Math.min(app.tab, TABS.length - 1);
  const body = [build, animals, helpers, make][app.tab](app);
  return {
    widgets: [closeButton(app), ...tabs(app, TABS, 42, 80, 140), ...body.widgets],
    focus: `tab${app.tab}`,
    paint: ctx => {
      paintPanel(ctx, 'The farm');
      art(ctx, coinIcon(), 210, 40, 30);
      text(ctx, `$${Math.floor(farm.money)}`, 244, 55, { size: 24, weight: 800 });
      body.paint(ctx);
    },
  };
}
