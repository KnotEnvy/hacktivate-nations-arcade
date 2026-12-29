import { CHALLENGES } from '../content/modes';
import { act } from '../sim/actions';
import { held, store } from '../sim/barn';
import { harvestSize } from '../sim/field';
import { priceOf } from '../sim/market';
import { newFarm } from '../sim/newFarm';
import { isRipe, ownedTiles } from '../sim/rules';
import { CAMPAIGN_DAYS, type Farm, type Weather } from '../sim/types';

const sky = (farm: Farm, w: Weather) => {
  farm.sky = [0, 1, 2, 3].map(() => ({ w, u: 0, alt: w }));
};

/** A night with the weather held fixed. */
const night = (farm: Farm, w: Weather = 'sun') => {
  sky(farm, w);
  act(farm, { c: 'sleep' });
  act(farm, { c: 'closeReport' });
};

const start = (): Farm => {
  const farm = newFarm('campaign', 3);
  farm.money = 500;
  return farm;
};

const [A, B] = ownedTiles(start());

const plant = (farm: Farm, tile: number, crop: Parameters<typeof harvestSize>[1]['crop']) => {
  act(farm, { c: 'till', tile });
  act(farm, { c: 'sow', tile, crop: crop! });
  act(farm, { c: 'water', tile });
};

describe('the field', () => {
  it('ripens a watered radish in three days and draws on the soil', () => {
    const farm = start();
    plant(farm, A, 'radish');
    const before = farm.tiles[A].soil.p;
    for (let d = 0; d < 3; d++) {
      expect(isRipe(farm.tiles[A])).toBe(false);
      act(farm, { c: 'water', tile: A });
      night(farm);
    }
    expect(isRipe(farm.tiles[A])).toBe(true);
    expect(act(farm, { c: 'harvest', tile: A }).ok).toBe(true);
    expect(held(farm, 'radish')).toBeGreaterThan(0);
    expect(farm.tiles[A].soil.p).toBeLessThan(before);
  });

  it('does not grow a dry bed', () => {
    const farm = start();
    act(farm, { c: 'till', tile: A });
    act(farm, { c: 'sow', tile: A, crop: 'radish' });
    night(farm);
    expect(farm.tiles[A].age).toBe(0);
  });

  it('punishes the same family twice and rewards following beans or peas', () => {
    const farm = start();
    const size = (last: 'root' | 'legume' | null) => {
      const tile = farm.tiles[A];
      tile.crop = null;
      tile.last = last;
      tile.repeat = 0;
      tile.tilled = true;
      farm.energy = 30;
      act(farm, { c: 'sow', tile: A, crop: 'potato' });
      return harvestSize(farm, tile);
    };
    const fresh = size(null);
    expect(size('root')).toBeLessThan(fresh * 0.8);
    expect(size('legume')).toBeGreaterThan(fresh * 1.1);
  });

  it('loses a tender crop to frost unless it is under cloth', () => {
    const farm = start();
    farm.upgrades.cloth = 1;
    plant(farm, A, 'lettuce');
    plant(farm, B, 'lettuce');
    act(farm, { c: 'cover', tile: B });
    sky(farm, 'frost');
    act(farm, { c: 'sleep' });
    expect(farm.tiles[A].dead).toBe(true);
    expect(farm.tiles[B].dead).toBe(false);
  });
});

describe('the economy', () => {
  it('pays less for a flooded market, which then recovers', () => {
    const farm = start();
    store(farm, 'radish', 80);
    const before = priceOf(farm, 'radish');
    act(farm, { c: 'sell', good: 'radish', qty: 80 });
    const flooded = priceOf(farm, 'radish');
    expect(flooded).toBeLessThan(before * 0.5);
    for (let d = 0; d < 6; d++) night(farm);
    expect(priceOf(farm, 'radish')).toBeGreaterThan(flooded * 1.3);
  });

  it('scores for selling, never for sleeping', () => {
    const farm = start();
    for (let d = 0; d < 30; d++) night(farm);
    expect(farm.score).toBe(0);
    store(farm, 'wheat', 20);
    act(farm, { c: 'sell', good: 'wheat', qty: 20 });
    expect(farm.score).toBeGreaterThan(0);
  });

  it('pays an order and costs renown for a missed one', () => {
    const farm = start();
    farm.rep = 20;
    const [first, second] = farm.offers;
    act(farm, { c: 'accept', id: first.id });
    act(farm, { c: 'accept', id: second.id });
    store(farm, first.good, first.qty);
    const money = farm.money;
    expect(act(farm, { c: 'deliver', id: first.id }).ok).toBe(true);
    expect(farm.money).toBe(money + first.pay);
    expect(farm.rep).toBe(24);
    farm.stock = {};
    for (let d = 0; d <= second.days; d++) night(farm);
    expect(farm.orders).toHaveLength(0);
    expect(farm.rep).toBe(18);
  });

  it('finishes a project once its goods and money are in', () => {
    const farm = start();
    store(farm, 'potato', 30);
    act(farm, { c: 'give', goal: 'bridge' });
    expect(farm.goals.bridge?.done).toBe(false);
    act(farm, { c: 'pay', goal: 'bridge' });
    expect(farm.goals.bridge?.done).toBe(true);
    expect(held(farm, 'potato')).toBe(14);
  });

  it('turns wheat into flour overnight in the mill', () => {
    const farm = start();
    store(farm, 'wheat', 8);
    expect(act(farm, { c: 'make', recipe: 'flour' }).ok).toBe(false);
    farm.upgrades.mill = 1;
    act(farm, { c: 'make', recipe: 'flour' });
    night(farm);
    expect(held(farm, 'flour')).toBe(1);
    expect(held(farm, 'wheat')).toBe(4);
  });
});

describe('the shape of a game', () => {
  it('ends the three-year story with an ending', () => {
    const farm = start();
    for (let d = 0; d < CAMPAIGN_DAYS; d++) night(farm);
    expect(farm.over).toEqual({ won: false, goals: 0 });
    expect(act(farm, { c: 'sleep' }).ok).toBe(false);
  });

  it('wins a challenge the moment its goal is met and loses it on time', () => {
    const won = newFarm('challenge', 1, 'dry');
    won.money = CHALLENGES.dry.goal.money - 1;
    store(won, 'potato', 4);
    act(won, { c: 'sell', good: 'potato', qty: 4 });
    expect(won.over?.won).toBe(true);

    const lost = newFarm('challenge', 1, 'dry');
    for (let d = 0; d < CHALLENGES.dry.days; d++) night(lost);
    expect(lost.over?.won).toBe(false);
  });

  it('never rains in Dry Gulch, not even in a wrong forecast', () => {
    const farm = newFarm('challenge', 5, 'dry');
    const seen = new Set<Weather>();
    for (let d = 0; d < CHALLENGES.dry.days; d++) {
      for (const { w, alt } of farm.sky) seen.add(w).add(alt);
      act(farm, { c: 'sleep' });
      act(farm, { c: 'closeReport' });
    }
    expect(seen.has('rain') || seen.has('storm')).toBe(false);
  });
});
