// The farm itself: the top strip, the tool shelf, one-tap chores and every
// thing in the scene that answers a tap.

import { CROPS } from '../content/crops';
import { ANIMALS, RECIPES, type AnimalId } from '../content/farm';
import { GOODS } from '../content/goods';
import { CHALLENGES } from '../content/modes';
import {
  coinIcon,
  dropIcon,
  energyIcon,
  goodIcon,
  toolIcon,
  weatherIcon,
} from '../render/icons';
import { card, meter, text } from '../render/kit';
import {
  BAR_Y,
  SPOTS,
  TILE_H,
  TILE_W,
  WORKSHOP_X,
  WORKSHOP_Y,
  tileX,
  tileY,
} from '../render/layout';
import { describeTile } from '../render/field';
import { INK, INK_SOFT, RED } from '../render/palette';
import type { Ctx } from '../render/brush';
import {
  averageSoil,
  dayOfSeason,
  maxEnergy,
  ownedTiles,
  owns,
  seasonOf,
  tankSize,
  wellYield,
  yearOf,
} from '../sim/rules';
import {
  SEASON_DAYS,
  SEASON_NAMES,
  type Farm,
  type Weather,
} from '../sim/types';
import { forecast } from '../sim/weather';
import { feedInStore } from '../sim/yard';
import type { App, Tool, View, Widget } from './app';
import { chores, starving, type Chore } from './chores';
import { art, button, paintButton } from './widgets';

const SEASON_TINT = ['#cfe6a8', '#ffe08a', '#f2b27a', '#cfe0f4'];

export const WEATHER_NAMES: Record<Weather, string> = {
  sun: 'Sunny',
  cloud: 'Cloudy',
  rain: 'Rain',
  storm: 'Storm',
  heat: 'Heat',
  frost: 'Frost',
  snow: 'Snow',
};

const money = (v: number): string =>
  `$${Math.floor(v).toLocaleString('en-US')}`;

function seasonCard(ctx: Ctx, farm: Farm): void {
  const season = seasonOf(farm.day);
  card(ctx, 6, 5, 172, 54, 'paper');
  ctx.fillStyle = SEASON_TINT[season];
  ctx.fillRect(11, 10, 8, 44);
  text(ctx, SEASON_NAMES[season], 27, 22, { size: 23, weight: 800 });
  const day = dayOfSeason(farm.day);
  if (farm.challenge) {
    const left = CHALLENGES[farm.challenge].days - (farm.day - farm.start);
    text(ctx, `${left} days left`, 27, 45, { size: 16, color: left <= 5 ? RED : INK_SOFT });
  } else {
    text(ctx, `Day ${day}/${SEASON_DAYS} · Yr ${yearOf(farm.day)}`, 27, 45, {
      size: 16,
      color: INK_SOFT,
      max: 144,
    });
  }
}

function forecastCard(ctx: Ctx, farm: Farm): void {
  card(ctx, 186, 5, 292, 54, 'paper');
  const tender = ownedTiles(farm).some(i => {
    const t = farm.tiles[i];
    return t.crop !== null && !t.dead && CROPS[t.crop].frostTender;
  });
  for (let d = 0; d < 4; d++) {
    const x = 192 + d * 71;
    const weather = forecast(farm, d);
    if (tender && (weather === 'frost' || weather === 'storm')) {
      ctx.strokeStyle = RED;
      ctx.lineWidth = 3;
      ctx.strokeRect(x, 8, 68, 47);
    }
    if (d === 0) {
      ctx.fillStyle = 'rgba(232,164,23,0.24)';
      ctx.fillRect(x, 8, 68, 47);
    }
    art(ctx, weatherIcon(weather), x + 14, 7, 40);
    // Full pips: certain. Fewer as the almanac looks further out.
    const sure = 4 - d;
    for (let k = 0; k < 4; k++) {
      const px = x + 17 + k * 11;
      ctx.beginPath();
      ctx.arc(px + 0.5, 51, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = k < sure ? INK : 'rgba(61,42,34,0.18)';
      ctx.fill();
    }
  }
}

function purse(ctx: Ctx, farm: Farm, shown: number): void {
  card(ctx, 486, 5, 118, 54, 'paper');
  art(ctx, coinIcon(), 491, 16, 30);
  text(ctx, money(shown), 524, 32, { size: 23, weight: 800, max: 74 });
  card(ctx, 612, 5, 182, 54, 'paper');
  const energy = maxEnergy(farm);
  art(ctx, energyIcon(), 616, 8, 24);
  meter(ctx, 644, 13, 96, 13, farm.energy / energy, '#e0901c');
  text(ctx, `${Math.floor(farm.energy)}`, 788, 20, {
    size: 17,
    align: 'right',
    color: farm.energy < 3 ? RED : INK,
    weight: 800,
  });
  const tank = tankSize(farm);
  art(ctx, dropIcon(), 616, 33, 24);
  meter(ctx, 644, 39, 96, 13, farm.water / tank, '#3f86b8');
  text(ctx, `${Math.floor(farm.water)}`, 788, 46, {
    size: 17,
    align: 'right',
    color: farm.water < 3 ? RED : INK,
    weight: 800,
  });
}

export function paintHud(ctx: Ctx, farm: Farm, shownMoney: number): void {
  seasonCard(ctx, farm);
  forecastCard(ctx, farm);
  purse(ctx, farm, shownMoney);
}

const chooseTool = (app: App, tool: Tool): void => {
  const again = app.tool === tool;
  app.tool = tool;
  if (tool === 'seed' && (again || !app.seed)) app.go('seeds');
  if (tool === 'soil') {
    app.lens = 'soil';
    // With an empty compost heap there is nothing to spread yet: choose.
    if (again || (app.soil === 'compost' && app.farm.compost < 1)) app.go('soil');
  } else if (app.lens === 'soil') {
    app.lens = 'none';
  }
};

const SOIL_LABEL = { compost: 'Compost', n: 'Sack N', p: 'Sack P', k: 'Sack K', dig: 'Dig up' };

function dot(ctx: Ctx, x: number, y: number, label: string): void {
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff6dd';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, x, y + 1, { size: 15, weight: 800, align: 'center', color: '#fff6dd' });
}

function toolShelf(app: App): Widget[] {
  const farm = app.farm;
  const tools: Array<[Tool, string]> = [
    ['hand', 'Hand'],
    ['seed', app.seed ? CROPS[app.seed].name : 'Seeds'],
    ['water', 'Water'],
    ['soil', app.tool === 'soil' ? SOIL_LABEL[app.soil] : 'Soil'],
  ];
  const widgets = tools.map(([tool, label], i) =>
    button(
      `tool-${tool}`,
      { x: 6 + i * 82, y: 508, w: 80, h: 88 },
      {
        label,
        size: 16,
        stack: true,
        icon:
          tool === 'seed'
            ? app.seed
              ? goodIcon(app.seed)
              : toolIcon('seed')
            : toolIcon(tool === 'water' ? 'can' : tool === 'soil' ? 'sack' : 'hand'),
        style: app.tool === tool ? 'active' : 'button',
      },
      () => chooseTool(app, tool)
    )
  );
  const screens = [
    ['market', 'Market', toolIcon('market'), farm.hot ? '!' : ''],
    [
      'town',
      'Town',
      toolIcon('town'),
      String(chores(farm).find(c => c.id === 'deliver')?.count ?? ''),
    ],
    ['estate', 'Farm', toolIcon('farm'), ''],
  ] as const;
  screens.forEach(([screen, label, icon, mark], i) => {
    const rect = { x: 340 + i * 80, y: 508, w: 78, h: 88 };
    widgets.push({
      ...rect,
      id: `go-${screen}`,
      press: () => app.go(screen, 0),
      draw: (ctx, state) => {
        paintButton(ctx, rect, { label, size: 16, stack: true, icon }, state.held);
        if (mark) dot(ctx, rect.x + rect.w - 12, rect.y + 12, mark);
      },
    });
  });
  widgets.push(
    button(
      'sleep',
      { x: 584, y: 508, w: 132, h: 88 },
      { label: 'Sleep', size: 21, stack: true, icon: toolIcon('moon'), style: 'night' },
      () => app.sleep(),
      true
    ),
    button(
      'fast',
      { x: 722, y: 508, w: 72, h: 88 },
      {
        label: app.fast ? 'Stop' : 'Days',
        size: 16,
        stack: true,
        icon: toolIcon(app.fast ? 'pause' : 'fast'),
        style: app.fast ? 'active' : 'button',
      },
      () => app.toggleFast()
    )
  );
  return widgets;
}

const CHORE_ICON: Record<Chore['id'], () => ReturnType<typeof toolIcon>> = {
  cover: () => goodIcon('cloth'),
  harvest: () => toolIcon('hand'),
  clear: () => toolIcon('bug'),
  water: () => toolIcon('can'),
  tend: () => goodIcon('wheat'),
  deliver: () => toolIcon('town'),
};

function choreChips(app: App, run: (chore: Chore) => void): Widget[] {
  // Three at most, in order of urgency; the rest appear as these are done.
  return chores(app.farm)
    .slice(0, 3)
    .map((chore, i) =>
      button(
        `chore-${chore.id}`,
        { x: 6, y: 452 - i * 50, w: 122, h: 48 },
        {
          label: `${chore.label} ${chore.count}`,
          size: 18,
          icon: CHORE_ICON[chore.id](),
          iconSize: 32,
          style: chore.id === 'cover' ? 'bad' : chore.id === 'harvest' ? 'good' : 'button',
        },
        () => run(chore),
        true
      )
    );
}

function animalPress(app: App, id: AnimalId): void {
  const farm = app.farm;
  if (farm.animals[id] > 0 && !farm.tended[id]) {
    const result = app.run({ c: 'tend', animal: id });
    if (!result.ok) app.say(result.why ?? 'Not now', 'bad');
    return;
  }
  app.go('estate', 1);
}

const animalLine = (farm: Farm, id: AnimalId, plural: string): string => {
  const count = farm.animals[id];
  if (!count) return `Room for ${plural}`;
  const fed = farm.tended[id] ? 'fed today' : 'waiting';
  const feed = ANIMALS[id].eats ? ` · feed ${feedInStore(farm)}` : '';
  return `${count} ${count === 1 ? ANIMALS[id].name.toLowerCase() : plural}, ${fed}${feed}`;
};

function yardSpots(app: App, pet: () => void): Widget[] {
  const farm = app.farm;
  const spot = (
    id: string,
    rect: { x: number; y: number; w: number; h: number },
    info: () => string,
    press: () => void
  ): Widget => ({ ...rect, id, info, press, spot: true });
  const out: Widget[] = [
    spot('house', SPOTS.house, () => 'Farmhouse: tools and buildings', () => app.go('estate', 0)),
    spot('barn', SPOTS.barn, () => 'Barn: what is in store', () => app.go('market', 0)),
    spot(
      'well',
      SPOTS.well,
      () => `Well: +${wellYield(farm)} water a day`,
      () => app.go('estate', 0)
    ),
    spot('dog', { x: 80, y: 192, w: 56, h: 46 }, () => 'Bracken', pet),
    spot('coop', SPOTS.coop, () => animalLine(farm, 'chicken', 'hens'), () =>
      animalPress(app, 'chicken')
    ),
    spot(
      'pasture',
      { ...SPOTS.pasture, h: 130 },
      () =>
        farm.animals.cow || farm.animals.sheep
          ? [
              farm.animals.cow ? animalLine(farm, 'cow', 'cows') : '',
              farm.animals.sheep ? animalLine(farm, 'sheep', 'sheep') : '',
            ]
              .filter(Boolean)
              .join(' · ')
          : 'Pasture: room for cows and sheep',
      () =>
        animalPress(
          app,
          farm.animals.cow > 0 && !farm.tended.cow ? 'cow' : 'sheep'
        )
    ),
    spot('hives', SPOTS.hives, () => animalLine(farm, 'hive', 'hives'), () =>
      animalPress(app, 'hive')
    ),
  ];
  for (const building of ['mill', 'kitchen', 'dairy', 'press', 'loom'] as const) {
    if (farm.upgrades[building] <= 0) continue;
    const busy = farm.jobs.filter(j => RECIPES[j.recipe].building === building);
    const x = WORKSHOP_X[building] - 34;
    out.push(
      spot(
        building,
        { x, y: WORKSHOP_Y - 68, w: 70, h: 72 },
        () => {
          const making = busy.length
            ? GOODS[RECIPES[busy[0].recipe].makes].name
            : 'idle';
          return `${building[0].toUpperCase()}${building.slice(1)}: ${making}`;
        },
        () => app.go('estate', 3)
      )
    );
  }
  return out;
}

function fieldTiles(app: App): Widget[] {
  const out: Widget[] = [];
  for (let i = 0; i < app.farm.tiles.length; i++) {
    if (!owns(app.farm, i)) continue;
    out.push({
      id: `t${i}`,
      x: tileX(i),
      y: tileY(i),
      w: TILE_W,
      h: TILE_H,
      tile: i,
      quiet: true,
      info: () => {
        const soil = app.farm.tiles[i].soil;
        const lens = app.tool === 'soil' || app.lens === 'soil';
        return lens
          ? `N ${Math.round(soil.n)} · P ${Math.round(soil.p)} · K ${Math.round(soil.k)}`
          : describeTile(app.farm, i);
      },
    });
  }
  return out;
}

export interface FarmViewHooks {
  chore(chore: Chore): void;
  pet(): void;
  shownMoney: number;
}

export function farmView(app: App, hooks: FarmViewHooks): View {
  const farm = app.farm;
  const widgets: Widget[] = [
    ...yardSpots(app, hooks.pet),
    ...fieldTiles(app),
    ...choreChips(app, hooks.chore),
    ...toolShelf(app),
    button(
      'lens',
      { x: 734, y: 438, w: 60, h: 60 },
      {
        stack: true,
        icon: toolIcon('lens'),
        iconSize: 34,
        label: app.lens === 'none' ? '' : app.lens === 'water' ? 'Water' : 'Soil',
        size: 14,
        style: app.lens === 'none' ? 'button' : 'active',
      },
      () => {
        app.lens = app.lens === 'none' ? 'water' : app.lens === 'water' ? 'soil' : 'none';
      }
    ),
  ];
  // The keyboard cursor starts in the middle of the field.
  const beds = widgets.filter(w => w.tile !== undefined);
  return {
    widgets,
    focus: beds[Math.floor(beds.length / 2) - 1]?.id ?? 'tool-hand',
    paint: ctx => {
      paintHud(ctx, farm, hooks.shownMoney);
      card(ctx, -10, BAR_Y + 2, 820, 110, 'wood');
      if (farm.challenge) {
        const goal = CHALLENGES[farm.challenge].goal;
        card(ctx, 560, 66, 234, 26, 'slip');
        const soil = goal.soil ? ` · soil ${Math.round(averageSoil(farm))}/${goal.soil}` : '';
        text(ctx, `Goal ${money(goal.money)}${soil}`, 677, 80, {
          size: 16,
          align: 'center',
          weight: 800,
        });
      }
      if (starving(farm)) {
        card(ctx, 668, 290, 126, 28, 'bad');
        text(ctx, 'No feed!', 731, 304, { size: 17, align: 'center', weight: 800 });
      }
    },
  };
}
