// The farm card: the one next thing to do, how far along it is, and a tap that
// makes a start on it.

import { ANIMALS, RECIPES, UPGRADES, type AnimalId } from '../content/farm';
import { GOODS, isCrop, type GoodId } from '../content/goods';
import { CHALLENGES } from '../content/modes';
import { GOALS } from '../content/town';
import type { Ctx, Layer } from '../render/brush';
import { animalIcon, coinIcon, goodIcon, toolIcon } from '../render/icons';
import { card, meter, text } from '../render/kit';
import type { Rect } from '../render/layout';
import { INK_SOFT } from '../render/palette';
import { advise, type Advice, type Step } from '../sim/advice';
import { ownedTiles } from '../sim/rules';
import { goalsDone } from '../sim/town';
import { SEASON_NAMES } from '../sim/types';
import type { App, Widget } from './app';
import { buildPageOf, upgradeArt } from './estate';
import { BUILD_H } from './tall/estate';
import { perPage } from './tall/kit';
import { chores } from './chores';
import { art } from './widgets';

export const NEXT_RECT: Rect = { x: 146, y: 63, w: 394, h: 74 };

const PLURALS: Partial<Record<GoodId, string>> = {
  radish: 'radishes',
  potato: 'potatoes',
  strawberry: 'strawberries',
  carrot: 'carrots',
  tomato: 'tomatoes',
  melon: 'melons',
  sunflower: 'sunflowers',
  pumpkin: 'pumpkins',
  cabbage: 'cabbages',
  cake: 'cakes',
};

/** "potatoes", "wheat": a good as you would ask for some. */
export const many = (good: GoodId): string =>
  PLURALS[good] ?? GOODS[good].name.toLowerCase();

const capital = (value: string): string =>
  value.charAt(0).toUpperCase() + value.slice(1);

const HEAD: Record<AnimalId, string> = {
  chicken: 'a hen',
  cow: 'a cow',
  sheep: 'a sheep',
  hive: 'a beehive',
};

const animalOf = (good: GoodId): AnimalId | undefined =>
  (Object.keys(ANIMALS) as AnimalId[]).find(id => ANIMALS[id].product === good);

/** A few words for the step, and the picture that goes with them. */
export function describeStep(step: Step): { line: string; icon: Layer } {
  switch (step.kind) {
    case 'give':
      return { line: `Give ${many(step.good)}`, icon: goodIcon(step.good) };
    case 'pay':
      return { line: `Pay $${step.money}`, icon: coinIcon() };
    case 'earn':
      return { line: `Earn $${step.money}`, icon: coinIcon() };
    case 'sow':
      return { line: `Sow ${many(step.crop)}`, icon: goodIcon(step.crop) };
    case 'rest':
      return { line: `Rest soil: ${many(step.crop)}`, icon: goodIcon(step.crop) };
    case 'grow': {
      const animal = animalOf(step.good);
      const line = animal
        ? `Collect ${many(step.good)}`
        : isCrop(step.good)
          ? `${capital(many(step.good))} growing`
          : `${capital(many(step.good))} cooking`;
      return { line, icon: goodIcon(step.good) };
    }
    case 'wait':
      return {
        line: `${capital(many(step.crop))} in ${SEASON_NAMES[step.season].toLowerCase()}`,
        icon: goodIcon(step.crop),
      };
    case 'room':
      return {
        line: `Free a bed: ${many(step.crop)}`,
        icon: goodIcon(step.crop),
      };
    case 'build':
      return {
        line: `Build: ${UPGRADES[step.id].name.toLowerCase()}`,
        icon: upgradeArt[step.id](),
      };
    case 'buy':
      return {
        line: `Buy ${HEAD[step.animal]}`,
        icon: animalIcon(step.animal),
      };
    case 'make': {
      const made = RECIPES[step.recipe].makes;
      return { line: `Make ${many(made)}`, icon: goodIcon(made) };
    }
    case 'sell':
      return { line: 'Sell to win!', icon: coinIcon() };
  }
}

/** Start on the step: do it if it is one tap, else go where it is done. */
export function takeStep(app: App, advice: Advice): void {
  const { step, goal } = advice;
  const farm = app.farm;
  const tell = (result: { ok: boolean; why?: string }): void => {
    if (!result.ok) app.say(result.why ?? 'Not now', 'bad');
  };
  switch (step.kind) {
    case 'give':
      if (goal) tell(app.run({ c: 'give', goal }));
      return;
    case 'pay':
      if (goal) tell(app.run({ c: 'pay', goal, money: step.money }));
      return;
    case 'sow':
    case 'rest': {
      app.seed = step.crop;
      app.tool = 'seed';
      app.lens = 'none';
      const room = ownedTiles(farm).some(i => !farm.tiles[i].crop);
      app.say(room ? 'Drag over beds to sow' : 'Free a bed first');
      return;
    }
    case 'grow':
      if (animalOf(step.good)) app.go('estate', 1);
      else app.say(isCrop(step.good) ? 'Water, then sleep' : 'Sleep while it cooks');
      return;
    case 'wait':
      app.say(`Sow ${many(step.crop)} in ${SEASON_NAMES[step.season].toLowerCase()}`);
      return;
    case 'room':
      app.say('Pick a crop to free a bed');
      return;
    case 'build':
      app.go('estate', 0);
      app.page = buildPageOf(
        farm,
        step.id,
        app.stage.tall ? perPage(app.stage.h, BUILD_H) : undefined
      );
      return;
    case 'buy':
      app.go('estate', 1);
      return;
    case 'make':
      tell(app.run({ c: 'make', recipe: step.recipe }));
      return;
    case 'earn':
    case 'sell':
      app.go('market', 0);
      return;
  }
}

function heading(app: App, advice: Advice): string {
  const farm = app.farm;
  if (advice.goal) return GOALS[advice.goal].name;
  const goal = farm.challenge ? CHALLENGES[farm.challenge].goal : null;
  if (!goal) return '';
  return goal.soil ? `$${goal.money} and soil ${goal.soil}` : `Reach $${goal.money}`;
}

function paint(
  ctx: Ctx,
  r: Rect,
  title: string,
  line: string,
  icon: Layer,
  progress: { label: string; counts: string; share: number } | null,
  held: boolean
): void {
  const y = r.y + (held ? 3 : 0);
  card(ctx, r.x, y, r.w, r.h - 4, 'button');
  // A tall screen's card is deeper, with room for bigger words.
  if (r.h > 90) {
    art(ctx, icon, r.x + 8, y + 16, 68);
    const room = r.w - 96 - (progress ? 150 : 0);
    text(ctx, title, r.x + 86, y + 30, { size: 28, color: INK_SOFT, max: room });
    text(ctx, line, r.x + 86, y + 70, { size: 34, weight: 800, max: room });
    if (!progress) return;
    const at = r.x + r.w - 76;
    text(ctx, progress.label, at, y + 30, {
      size: 30,
      weight: 800,
      align: 'center',
      max: 136,
    });
    text(ctx, progress.counts, at, y + 60, {
      size: 28,
      color: INK_SOFT,
      align: 'center',
      max: 136,
    });
    meter(ctx, at - 62, y + 78, 124, 12, progress.share, '#6fa044');
    return;
  }
  art(ctx, icon, r.x + 8, y + 11, 48);
  const wide = progress ? 218 : r.w - 76;
  text(ctx, title, r.x + 64, y + 23, { size: 20, color: INK_SOFT, max: wide });
  text(ctx, line, r.x + 64, y + 49, { size: 23, weight: 800, max: wide });
  if (!progress) return;
  const mid = r.x + r.w - 56;
  text(ctx, progress.label, mid, y + 19, {
    size: 21,
    weight: 800,
    align: 'center',
    max: 96,
  });
  // What the number counts: sowing a crop does not move "given".
  text(ctx, progress.counts, mid, y + 41, {
    size: 20,
    color: INK_SOFT,
    align: 'center',
    max: 96,
  });
  meter(ctx, mid - 44, y + 55, 88, 9, progress.share, '#6fa044');
}

/** Null on a challenge farm with nothing to say. */
/** On a tall screen the card shares its row with the one-tap chores. */
function nextRect(app: App): Rect {
  const stage = app.stage;
  if (!stage?.tall) return NEXT_RECT;
  const chips = Math.min(2, chores(app.farm).length);
  return { ...stage.next, w: stage.next.w - chips * 152 };
}

export function nextCard(app: App): Widget | null {
  const farm = app.farm;
  const advice = advise(farm);
  const rect = nextRect(app);
  const base = { ...rect, id: 'next' };
  if (!advice) {
    if (farm.challenge || farm.over) return null;
    const all = goalsDone(farm) >= Object.keys(GOALS).length;
    const title = all ? 'Every project is done' : 'All done for now';
    const line = all ? 'The valley thanks you' : 'More next spring';
    return {
      ...base,
      press: () => app.go('town', 2),
      draw: (ctx, state) =>
        paint(ctx, rect, title, line, toolIcon('check'), null, state.held),
    };
  }
  const step = advice.step;
  const words = describeStep(step);
  const { icon } = words;
  let { line } = words;
  let have = advice.have;
  let need = advice.need;
  let cash = advice.good === null;
  // A challenge counts coins in hand and what the barn would fetch.
  let counts = !advice.goal ? 'with barn' : cash ? 'paid' : 'given';
  // Something not yet affordable shows how the saving is going.
  const saving =
    (step.kind === 'buy' || step.kind === 'build') && farm.money < step.cost;
  if (saving) {
    line =
      step.kind === 'buy'
        ? `Save for ${HEAD[step.animal]}`
        : `Save for the ${UPGRADES[step.id].name.toLowerCase()}`;
    have = Math.floor(farm.money);
    need = step.cost;
    cash = true;
    counts = 'saved';
  }
  const progress = {
    label: cash ? `$${have}/${need}` : `${have}/${need}`,
    counts,
    share: need ? have / need : 0,
  };
  return {
    ...base,
    press: () => (saving ? app.go('market', 0) : takeStep(app, advice)),
    draw: (ctx, state) =>
      paint(ctx, rect, heading(app, advice), line, icon, progress, state.held),
  };
}
