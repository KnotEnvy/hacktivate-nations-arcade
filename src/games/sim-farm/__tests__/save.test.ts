import { newFarm } from '../sim/newFarm';
import { emptySave, parseSave, type SaveData } from '../sim/save';
import { CAMPAIGN_DAYS } from '../sim/types';
import { playFarm } from '../testing/bots';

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
