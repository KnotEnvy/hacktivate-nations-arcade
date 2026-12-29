import { newFarm } from '../sim/newFarm';
import { emptySave, parseSave, type SaveData } from '../sim/save';
import { goalsDone } from '../sim/town';
import { CAMPAIGN_DAYS } from '../sim/types';
import { playFarm } from '../testing/bots';
import firstRelease from './fixtures/save-v1-first-release.json';

/** A save with all three farms well developed. */
function fullSave(): SaveData {
  const save = emptySave();
  const campaign = newFarm('campaign', 5);
  playFarm(campaign, { strategy: 'expert', seed: 5 }, 100);
  const endless = newFarm('endless', 6);
  playFarm(endless, { strategy: 'sensible', seed: 6 }, CAMPAIGN_DAYS);
  const challenge = newFarm('challenge', 7, 'keeper');
  playFarm(challenge, { strategy: 'expert', seed: 7 }, 20);
  save.farms = { campaign, endless, challenge };
  save.unpaid = 1234;
  save.owed = [['a-visit', 0, 1234, 0, 0]];
  save.taught = true;
  save.life.harvests = 99;
  save.life.cleared = ['dry'];
  return save;
}

const reload = (value: unknown): SaveData =>
  parseSave(JSON.parse(JSON.stringify(value)));

describe('the save', () => {
  const save = fullSave();

  it('brings every farm back exactly', () => {
    expect(reload(save)).toEqual(JSON.parse(JSON.stringify(save)));
  });

  it('fits the account save limit with all three farms', () => {
    expect(new Blob([JSON.stringify(save)]).size).toBeLessThan(60_000);
  });

  it('starts fresh from nonsense', () => {
    for (const junk of [null, 7, 'x', [], {}, { version: 2 }]) {
      expect(parseSave(junk)).toEqual(emptySave());
    }
  });

  it('keeps what it can of a damaged farm and drops what it cannot', () => {
    const raw = JSON.parse(JSON.stringify(save));
    raw.farms.campaign.money = 'lots';
    raw.farms.campaign.tiles[2] = null;
    raw.farms.campaign.tiles[3].crop = 'triffid';
    raw.farms.campaign.animals = { cow: -4, chicken: 1e12 };
    raw.farms.campaign.sky = 'sunny';
    raw.farms.campaign.jobs = [null, { recipe: 'gold' }];
    raw.farms.campaign.upgrades = { mill: 99 };
    raw.farms.endless.tiles = [1, 2, 3];
    raw.farms.challenge.challenge = 'moon';
    raw.unpaid = -50;
    raw.owed = [['a-visit', 9, 1, 0, 0]];
    const loaded = parseSave(raw);
    const farm = loaded.farms.campaign!;
    expect(farm.money).toBe(0);
    expect(farm.tiles[3].crop).toBeNull();
    expect(farm.animals.cow).toBe(0);
    expect(farm.animals.chicken).toBe(12);
    expect(farm.sky).toHaveLength(4);
    expect(farm.jobs).toEqual([]);
    expect(farm.upgrades.mill).toBe(1);
    expect(loaded.farms.endless).toBeNull();
    expect(loaded.farms.challenge).toBeNull();
    expect(loaded.unpaid).toBe(0);
    expect(() => playFarm(farm, { strategy: 'sensible' }, 10)).not.toThrow();
  });
});

describe('a save from the first release', () => {
  // Written by the build before orders had streaks and projects new asks.
  const save = reload(firstRelease);
  const farm = save.farms.campaign!;

  it('loads every farm with what it had', () => {
    expect(farm).toMatchObject({ day: 62, money: 191, streak: 0 });
    expect(farm.helpers).toEqual(['pip', 'bram', 'nell']);
    expect(farm.orders).toHaveLength(2);
    expect(farm.goals.school!.done).toBe(true);
    expect(farm.goals.fair).toMatchObject({ done: false, paid: 150 });
    expect(goalsDone(farm)).toBe(3);
    expect(save.farms.challenge).toMatchObject({ challenge: 'keeper', day: 14 });
    expect(save).toMatchObject({ unpaid: 4321, taught: true });
    expect(save.life).toMatchObject({ harvests: 312, cleared: ['dry'] });
  });

  it('plays on to the end of the story', () => {
    const on = reload(firstRelease).farms.campaign!;
    playFarm(on, { strategy: 'sensible', seed: 5 }, CAMPAIGN_DAYS - on.day);
    expect(on.over).not.toBeNull();
    expect(goalsDone(on)).toBeGreaterThanOrEqual(5);
  });
});
