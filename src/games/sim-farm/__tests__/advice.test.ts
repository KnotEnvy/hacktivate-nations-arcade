import { CHALLENGES } from '../content/modes';
import { GOAL_IDS, GOALS } from '../content/town';
import { act } from '../sim/actions';
import { advise, keptBack } from '../sim/advice';
import { held, store } from '../sim/barn';
import { newFarm } from '../sim/newFarm';
import { orderPay, progressOf, settleGoals } from '../sim/town';

describe('the next step', () => {
  it('starts a new farm on the bridge by sowing potatoes', () => {
    expect(advise(newFarm('campaign', 3))).toMatchObject({
      goal: 'bridge',
      good: 'potato',
      have: 0,
      need: 16,
      step: { kind: 'sow', crop: 'potato' },
    });
  });

  it('asks for what is in the barn, then for the money', () => {
    const farm = newFarm('campaign', 3);
    store(farm, 'potato', 20);
    expect(advise(farm)!.step).toEqual({ kind: 'give', good: 'potato', qty: 16 });
    // "Sell all" must not sell the bridge out from under the player.
    expect(keptBack(farm, 'potato')).toBe(16);
    expect(act(farm, { c: 'give', goal: 'bridge' }).ok).toBe(true);
    expect(held(farm, 'potato')).toBe(4);
    farm.money = GOALS.bridge.money * 3 + 200;
    expect(advise(farm)!.step).toEqual({ kind: 'pay', money: 120 });
  });

  it('takes a big sum in fifths, leaving seed money behind', () => {
    const farm = newFarm('campaign', 3);
    farm.day = 48;
    for (const id of GOAL_IDS.filter(g => g !== 'windmill')) {
      farm.goals[id] = { ...progressOf(farm, id), done: true };
    }
    farm.goals.windmill = { ...progressOf(farm, 'windmill'), given: { corn: 40 } };
    farm.money = 100;
    expect(advise(farm)!.step).toEqual({ kind: 'earn', money: 160 });
    farm.money = 170;
    const step = advise(farm)!.step;
    expect(step).toEqual({ kind: 'pay', money: 120 });
    act(farm, { c: 'pay', goal: 'windmill', money: 120 });
    expect(farm.money).toBe(50);
    expect(progressOf(farm, 'windmill').paid).toBe(120);
    farm.money = 900;
    expect(advise(farm)!.step).toEqual({ kind: 'pay', money: 480 });
  });

  it('never leaves a farm with nothing at all to sow', () => {
    const farm = newFarm('campaign', 3);
    let lent = 0;
    for (let day = 0; day < 12; day++) {
      farm.money = 0;
      act(farm, { c: 'sleep' });
      if (farm.money > 0) lent++;
    }
    expect(lent).toBeGreaterThanOrEqual(2);
  });

  it('says to sell once that would win a challenge', () => {
    const farm = newFarm('challenge', 3, 'onepair');
    farm.money = CHALLENGES.onepair.goal.money;
    expect(advise(farm)!.step).toEqual({ kind: 'sell' });
  });

  it('closes a project an older save has already met', () => {
    const farm = newFarm('campaign', 3);
    farm.goals.bakery = { given: { wheat: 32 }, paid: 60, done: false };
    expect(settleGoals(farm).map(e => e.t)).toContain('goal');
    expect(farm.goals.bakery.done).toBe(true);
  });
});

describe('orders in a row', () => {
  it('pay more each time, up to three quarters more', () => {
    const farm = newFarm('campaign', 3);
    const order = {
      id: 1,
      from: 'rosa' as const,
      good: 'egg' as const,
      qty: 4,
      pay: 100,
      due: 9,
      days: 5,
    };
    const at = (streak: number) => orderPay({ ...farm, streak }, order);
    expect([at(0), at(1), at(5), at(40)]).toEqual([100, 115, 175, 175]);
  });
});
