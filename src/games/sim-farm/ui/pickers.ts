// The seed rack and the soil shed.

import { CROPS, CROP_IDS, FAMILY_NAMES, inSeason, type CropId } from '../content/crops';
import { FERT_PRICE } from '../content/farm';
import { GOODS } from '../content/goods';
import { coinIcon, dropIcon, goodIcon, toolIcon } from '../render/icons';
import { card, text } from '../render/kit';
import { RED } from '../render/palette';
import type { Rect } from '../render/layout';
import { dayOfSeason, rulesOf, seasonOf } from '../sim/rules';
import { SEASON_DAYS, SEASON_NAMES, type Farm } from '../sim/types';
import type { App, SoilChoice, View, Widget } from './app';
import { art, button, closeButton, paintButton, paintPanel } from './widgets';

/** Will a sowing today ripen before this crop's season runs out? */
export function ripensInTime(farm: Farm, id: CropId): boolean {
  const season = seasonOf(farm.day);
  const next = (season + 1) % 4;
  if (inSeason(id, next)) return true;
  return CROPS[id].days <= SEASON_DAYS - dayOfSeason(farm.day);
}

export function seedChoices(farm: Farm): CropId[] {
  const season = seasonOf(farm.day);
  const glass = farm.upgrades.glass > 0;
  return CROP_IDS.filter(id => glass || inSeason(id, season)).sort(
    (a, b) =>
      Number(inSeason(b, season)) - Number(inSeason(a, season)) ||
      CROPS[a].seed - CROPS[b].seed
  );
}

const THIRST = { hardy: 1, normal: 2, thirsty: 3 } as const;
const PER_PAGE = 8;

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
    info: () =>
      `${FAMILY_NAMES[crop.family]}${crop.gives ? ' · feeds the soil' : ''}${crop.regrow ? ' · keeps bearing' : ''}${crop.frostTender ? ' · hates frost' : ''}`,
    draw: (ctx, state) => {
      paintButton(
        ctx,
        rect,
        { style: app.seed === id ? 'active' : 'button', off: poor },
        state.held
      );
      const y = rect.y + (state.held ? 3 : 0);
      const mid = rect.x + rect.w / 2;
      text(ctx, crop.name, mid, y + 24, {
        size: 21,
        weight: 800,
        align: 'center',
        max: rect.w - 16,
      });
      art(ctx, goodIcon(id), mid - 40, y + 38, 80);
      // How thirsty: one, two or three drops.
      for (let k = 0; k < THIRST[crop.thirst]; k++) {
        art(ctx, dropIcon(), rect.x + 10, y + 42 + k * 20, 20);
      }
      art(ctx, coinIcon(), rect.x + 12, y + 122, 24);
      text(ctx, String(crop.seed), rect.x + 42, y + 135, {
        size: 21,
        weight: 800,
        color: poor ? RED : undefined,
      });
      text(ctx, `${crop.days} days`, rect.x + rect.w - 12, y + 135, {
        size: 18,
        align: 'right',
      });
      // What a good bed pays on an ordinary day this season.
      const worth = Math.round(crop.units * GOODS[id].price * GOODS[id].season[season]);
      text(ctx, crop.regrow ? `$${worth} each pick` : `pays $${worth}`, mid, y + 163, {
        size: 19,
        align: 'center',
        weight: 800,
        color: '#2f6b36',
      });
      if (late) {
        card(ctx, rect.x + 24, y + 98, rect.w - 48, 26, 'bad');
        text(ctx, 'too late!', mid, y + 111, {
          size: 17,
          weight: 800,
          align: 'center',
        });
      }
    },
  };
}

export function seedsView(app: App): View {
  const farm = app.farm;
  const list = seedChoices(farm);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  app.page = Math.min(app.page, pages - 1);
  const shown = list.slice(app.page * PER_PAGE, (app.page + 1) * PER_PAGE);
  const widgets: Widget[] = [closeButton(app)];
  shown.forEach((id, i) => {
    widgets.push(
      seedCard(app, id, {
        x: 42 + (i % 4) * 181,
        y: 90 + Math.floor(i / 4) * 198,
        w: 173,
        h: 190,
      })
    );
  });
  if (pages > 1) {
    widgets.push(
      button(
        'more',
        { x: 610, y: 492, w: 148, h: 62 },
        { label: app.page ? 'First' : 'More seeds', size: 19 },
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
      paintPanel(ctx, `${SEASON_NAMES[seasonOf(farm.day)]} seeds`);
      art(ctx, coinIcon(), 330, 40, 30);
      text(ctx, `$${Math.floor(farm.money)}`, 364, 55, { size: 24, weight: 800 });
      card(ctx, 42, 496, 556, 54, 'slip');
      text(ctx, 'Swap families each sowing. Beans, peas and clover feed the soil.', 320, 523, {
        size: 17,
        align: 'center',
        max: 532,
      });
    },
  };
}

interface SoilItem {
  id: SoilChoice;
  name: string;
  line: string;
}

const SOIL_ITEMS: readonly SoilItem[] = [
  { id: 'compost', name: 'Compost', line: 'A bit of everything' },
  { id: 'n', name: 'Sack N', line: 'Leaves and grain' },
  { id: 'p', name: 'Sack P', line: 'Roots and flowers' },
  { id: 'k', name: 'Sack K', line: 'Fruit' },
  { id: 'dig', name: 'Dig up', line: 'Clear a bed' },
];

export function soilView(app: App): View {
  const farm = app.farm;
  const sacks = !rulesOf(farm).noFertiliser;
  const widgets: Widget[] = [closeButton(app)];
  SOIL_ITEMS.forEach((item, i) => {
    const rect: Rect = { x: 42 + i * 144, y: 140, w: 136, h: 200 };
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
        paintButton(ctx, rect, { style: app.soil === item.id ? 'active' : 'button' }, state.held);
        const y = rect.y + (state.held ? 3 : 0);
        art(
          ctx,
          toolIcon(item.id === 'dig' ? 'hand' : item.id === 'compost' ? 'farm' : 'sack'),
          rect.x + 34,
          y + 12,
          68
        );
        text(ctx, item.name, rect.x + 68, y + 100, { size: 21, weight: 800, align: 'center' });
        text(ctx, item.line, rect.x + 68, y + 126, { size: 14, align: 'center', max: 126 });
        if (have !== null) {
          text(ctx, `have ${have}`, rect.x + 68, y + 166, {
            size: 22,
            weight: 800,
            align: 'center',
            color: have ? '#2f6b36' : RED,
          });
        }
      },
    });
  });
  if (sacks) {
    (['n', 'p', 'k'] as const).forEach((which, k) => {
      widgets.push(
        button(
          `buy-${which}`,
          { x: 42 + (k + 1) * 144, y: 350, w: 136, h: 66 },
          {
            label: `+5  $${FERT_PRICE * 5}`,
            size: 19,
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
  }
  return {
    widgets,
    focus: `soil-${app.soil}`,
    paint: ctx => {
      paintPanel(ctx, 'Soil shed');
      text(ctx, 'Pick one, then drag it over the beds. The soil view shows what each bed lacks.', 400, 112, {
        size: 17,
        align: 'center',
        max: 720,
      });
      card(ctx, 42, 436, 716, 112, 'slip');
      text(ctx, 'N, P and K feed different crops. A crop takes its share at harvest.', 400, 466, {
        size: 17,
        align: 'center',
      });
      text(ctx, 'Animals make compost. Clover dug in young feeds the bed for free.', 400, 494, {
        size: 17,
        align: 'center',
      });
      text(ctx, 'Sowing the same family twice halves the harvest.', 400, 522, {
        size: 17,
        align: 'center',
        weight: 800,
      });
    },
  };
}
