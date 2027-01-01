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
import type { Stage } from '../render/stage';
import { describeTile } from '../render/field';
import { INK, INK_SOFT, RED } from '../render/palette';
import type { Ctx } from '../render/brush';
import {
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
  card(ctx, 4, 5, 182, 54, 'paper');
  ctx.fillStyle = SEASON_TINT[season];
  ctx.fillRect(9, 10, 8, 44);
  text(ctx, SEASON_NAMES[season], 23, 21, { size: 25, weight: 800 });
  const day = dayOfSeason(farm.day);
  if (farm.challenge) {
    const left = CHALLENGES[farm.challenge].days - (farm.day - farm.start);
    text(ctx, `${left} days left`, 23, 45, {
      size: 20,
      color: left <= 5 ? RED : INK_SOFT,
      max: 158,
    });
  } else {
    text(ctx, `Day ${day}/${SEASON_DAYS} · Yr ${yearOf(farm.day)}`, 23, 45, {
      size: 20,
      color: INK_SOFT,
      max: 158,
    });
  }
}

function forecastCard(ctx: Ctx, farm: Farm): void {
  card(ctx, 192, 5, 286, 54, 'paper');
  const tender = ownedTiles(farm).some(i => {
    const t = farm.tiles[i];
    return t.crop !== null && !t.dead && CROPS[t.crop].frostTender;
  });
  for (let d = 0; d < 4; d++) {
    const x = 197 + d * 70;
    const weather = forecast(farm, d);
    if (tender && (weather === 'frost' || weather === 'storm')) {
      ctx.strokeStyle = RED;
      ctx.lineWidth = 3;
      ctx.strokeRect(x, 8, 67, 47);
    }
    if (d === 0) {
      ctx.fillStyle = 'rgba(232,164,23,0.24)';
      ctx.fillRect(x, 8, 67, 47);
    }
    art(ctx, weatherIcon(weather), x + 13, 7, 40);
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
  card(ctx, 484, 5, 126, 54, 'paper');
  art(ctx, coinIcon(), 489, 17, 28);
  text(ctx, money(shown), 519, 32, { size: 24, weight: 800, max: 86 });
  card(ctx, 616, 5, 180, 54, 'paper');
  const energy = maxEnergy(farm);
  art(ctx, energyIcon(), 620, 8, 24);
  meter(ctx, 647, 13, 92, 13, farm.energy / energy, '#e0901c');
  text(ctx, `${Math.floor(farm.energy)}`, 790, 20, {
    size: 21,
    align: 'right',
    color: farm.energy < 3 ? RED : INK,
    weight: 800,
  });
  const tank = tankSize(farm);
  art(ctx, dropIcon(), 620, 33, 24);
  meter(ctx, 647, 39, 92, 13, farm.water / tank, '#3f86b8');
  text(ctx, `${Math.floor(farm.water)}`, 790, 46, {
    size: 21,
    align: 'right',
    color: farm.water < 3 ? RED : INK,
    weight: 800,
  });
}

/** The same strip on a tall screen, in two rows of larger figures. */
function tallHud(ctx: Ctx, farm: Farm, shown: number): void {
  const season = seasonOf(farm.day);
  card(ctx, 6, 6, 318, 76, 'paper');
  ctx.fillStyle = SEASON_TINT[season];
  ctx.fillRect(12, 12, 10, 64);
  text(ctx, SEASON_NAMES[season], 32, 29, { size: 36, weight: 800 });
  const left = farm.challenge
    ? CHALLENGES[farm.challenge].days - (farm.day - farm.start)
    : null;
  text(
    ctx,
    left === null
      ? `Day ${dayOfSeason(farm.day)}/${SEASON_DAYS} · Yr ${yearOf(farm.day)}`
      : `${left} days left`,
    32,
    62,
    { size: 28, color: left !== null && left <= 5 ? RED : INK_SOFT, max: 282 }
  );

  card(ctx, 330, 6, 200, 76, 'paper');
  art(ctx, coinIcon(), 338, 22, 44);
  text(ctx, money(shown), 388, 46, { size: 38, weight: 800, max: 134 });

  card(ctx, 536, 6, 258, 76, 'paper');
  const rows = [
    [energyIcon(), farm.energy, maxEnergy(farm), '#e0901c', 27],
    [dropIcon(), farm.water, tankSize(farm), '#3f86b8', 61],
  ] as const;
  for (const [icon, have, full, colour, y] of rows) {
    art(ctx, icon, 542, y - 17, 32);
    meter(ctx, 580, y - 9, 140, 18, have / full, colour);
    text(ctx, `${Math.floor(have)}`, 786, y + 1, {
      size: 32,
      align: 'right',
      color: have < 3 ? RED : INK,
      weight: 800,
    });
  }

  card(ctx, 6, 88, 788, 72, 'paper');
  const tender = ownedTiles(farm).some(i => {
    const t = farm.tiles[i];
    return t.crop !== null && !t.dead && CROPS[t.crop].frostTender;
  });
  for (let d = 0; d < 4; d++) {
    const x = 10 + d * 195;
    const weather = forecast(farm, d);
    if (d === 0) {
      ctx.fillStyle = 'rgba(232,164,23,0.24)';
      ctx.fillRect(x, 92, 192, 62);
    }
    if (tender && (weather === 'frost' || weather === 'storm')) {
      ctx.strokeStyle = RED;
      ctx.lineWidth = 4;
      ctx.strokeRect(x, 92, 192, 62);
    }
    art(ctx, weatherIcon(weather), x + 10, 92, 62);
    text(ctx, d === 0 ? 'Today' : WEATHER_NAMES[weather], x + 76, 110, {
      size: 28,
      weight: 800,
      max: 112,
    });
    // Full pips: certain. Fewer as the almanac looks further out.
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.arc(x + 86 + k * 20, 140, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = k < 4 - d ? INK : 'rgba(61,42,34,0.18)';
      ctx.fill();
    }
  }
}

export function paintHud(
  ctx: Ctx,
  farm: Farm,
  shownMoney: number,
  stage?: Stage
): void {
  if (stage?.tall) return tallHud(ctx, farm, shownMoney);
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

function dot(
  ctx: Ctx,
  x: number,
  y: number,
  label: string,
  big: boolean
): void {
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(x, y, big ? 20 : 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff6dd';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, x, y + 1, {
    size: big ? 29 : 20,
    weight: 800,
    align: 'center',
    color: '#fff6dd',
  });
}

function toolShelf(app: App): Widget[] {
  const farm = app.farm;
  const { shelf, tall } = app.stage;
  const size = tall ? 30 : 20;
  const iconSize = tall ? 62 : undefined;
  const tools: Array<[Tool, string]> = [
    ['hand', 'Hand'],
    ['seed', 'Seeds'],
    ['water', 'Water'],
    ['soil', app.tool === 'soil' ? SOIL_LABEL[app.soil] : 'Soil'],
  ];
  const widgets = tools.map(([tool, label]) =>
    button(
      `tool-${tool}`,
      shelf[tool],
      {
        label,
        size,
        iconSize,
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
  screens.forEach(([screen, label, icon, mark]) => {
    const rect = shelf[screen];
    widgets.push({
      ...rect,
      id: `go-${screen}`,
      press: () => app.go(screen, 0),
      draw: (ctx, state) => {
        paintButton(
          ctx,
          rect,
          { label, size, iconSize, stack: true, icon },
          state.held
        );
        if (mark) {
          const in_ = tall ? 21 : 14;
          dot(ctx, rect.x + rect.w - in_, rect.y + in_, mark, tall);
        }
      },
    });
  });
  widgets.push(
    button(
      'sleep',
      shelf.sleep,
      {
        label: 'Sleep',
        size: tall ? 32 : 23,
        iconSize,
        stack: true,
        icon: toolIcon('moon'),
        style: 'night',
      },
      () => app.sleep(),
      true
    ),
    button(
      'fast',
      shelf.fast,
      {
        label: app.fast ? 'Stop' : 'Days',
        size,
        iconSize,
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
  const { tall, chores: places } = app.stage;
  // A few at most, in order of urgency; the rest appear as these are done.
  const shown = chores(app.farm).slice(0, tall ? 2 : 3);
  const rects = places(shown.length);
  return shown
    .map((chore, i) =>
      button(
        `chore-${chore.id}`,
        rects[i],
        {
          label: `${chore.label} ${chore.count}`,
          size: tall ? 30 : 22,
          stack: tall,
          icon: CHORE_ICON[chore.id](),
          iconSize: tall ? 56 : 34,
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
  const { spots, shops } = app.stage;
  const out: Widget[] = [
    spot('house', spots.house, () => 'Farmhouse: tools and buildings', () => app.go('estate', 0)),
    spot('barn', spots.barn, () => 'Barn: what is in store', () => app.go('market', 0)),
    spot(
      'well',
      spots.well,
      () => `Well: +${wellYield(farm)} water a day`,
      () => app.go('estate', 0)
    ),
    spot('dog', spots.dog, () => 'Bracken', pet),
    spot('coop', spots.coop, () => animalLine(farm, 'chicken', 'hens'), () =>
      animalPress(app, 'chicken')
    ),
    spot(
      'pasture',
      spots.pasture,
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
    spot('hives', spots.hives, () => animalLine(farm, 'hive', 'hives'), () =>
      animalPress(app, 'hive')
    ),
  ];
  for (const building of ['mill', 'kitchen', 'dairy', 'press', 'loom'] as const) {
    if (farm.upgrades[building] <= 0) continue;
    const busy = farm.jobs.filter(j => RECIPES[j.recipe].building === building);
    const at = shops[building];
    out.push(
      spot(
        building,
        { x: at.x - 34, y: at.y - 68, w: 70, h: 72 },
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
      ...app.stage.bed(i),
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
  const { stage } = app;
  const widgets: Widget[] = [
    ...yardSpots(app, hooks.pet),
    ...fieldTiles(app),
    ...choreChips(app, hooks.chore),
    ...toolShelf(app),
    button(
      'lens',
      stage.shelf.lens,
      {
        stack: true,
        icon: toolIcon('lens'),
        iconSize: stage.tall ? 62 : 38,
        label:
          app.lens === 'water'
            ? 'Water'
            : app.lens === 'soil'
              ? 'Soil'
              : stage.tall
                ? 'View'
                : '',
        size: stage.tall ? 30 : 20,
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
      paintHud(ctx, farm, hooks.shownMoney, stage);
      const top = stage.barY + 1;
      card(ctx, -10, top, 820, stage.tall ? stage.h - top + 14 : 112, 'wood');
      if (starving(farm)) {
        if (stage.tall) {
          const { x, y, w } = stage.paddock;
          card(ctx, x + w / 2 - 88, y - 6, 176, 44, 'bad');
          text(ctx, 'No feed!', x + w / 2, y + 16, {
            size: 30,
            align: 'center',
            weight: 800,
          });
        } else {
          card(ctx, 668, 288, 126, 32, 'bad');
          text(ctx, 'No feed!', 731, 304, { size: 21, align: 'center', weight: 800 });
        }
      }
    },
  };
}
