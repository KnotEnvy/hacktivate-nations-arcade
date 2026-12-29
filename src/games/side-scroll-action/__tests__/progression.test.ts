import { STAGE_ORDER } from '../content';
import { advance, newRun, RUSH, rushOpen, settle, stageOpen, worldFor } from '../meta/run';
import { freshSave, MEDAL, parseSave } from '../meta/save';
import { buyUpgrade, loadoutFor, pickMod, pickSecondary } from '../meta/workshop';
import { idleIntent } from '../sim/types';
import { heatPerShot, newSlot, WEAPON_IDS } from '../sim/weapons';
import { hold } from '../testing/bots';

describe('the save', () => {
  it('survives anything', () => {
    for (const raw of [null, 7, 'x', [], { upgrades: null, medals: 4, weapons: 'all' }]) {
      expect(parseSave(raw)).toEqual(freshSave());
    }
    const odd = parseSave({
      scrap: -50,
      upgrades: { plating: 99, punch: Number.NaN },
      weapons: ['nuke', 'disc'],
      mods: ['teeth', 'god'],
      equipped: { disc: 'choke', rivet: 'twin' },
      secondary: 'lance',
      difficulty: 'easy',
      cleared: ['moon', 'yard'],
      rushBest: -1,
    });
    expect(odd).toMatchObject({ scrap: 0, weapons: ['rivet', 'disc'], mods: ['teeth'], equipped: {}, secondary: null, difficulty: 'standard', cleared: ['yard'], rushBest: null });
    expect(odd.upgrades.plating).toBe(2);
    expect(odd.upgrades.punch).toBe(0);
  });

  it('round-trips purchases through JSON', () => {
    let save = { ...freshSave(), scrap: 1000, weapons: ['rivet', 'scatter'] as const } as ReturnType<typeof freshSave>;
    save = buyUpgrade(save, 'plating')!;
    save = pickMod(save, 'scatter', 'slag')!;
    save = pickSecondary(save, 'scatter')!;
    expect(save.scrap).toBe(1000 - 80 - 130);
    expect(parseSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
    expect(loadoutFor(save)).toMatchObject({ plating: 1, secondary: 'scatter', secondaryMod: 'slag' });
  });

  it('refuses what cannot be afforded or has not been found', () => {
    expect(buyUpgrade(freshSave(), 'punch')).toBeNull();
    expect(pickMod({ ...freshSave(), scrap: 999 }, 'lance', 'overbore')).toBeNull();
    expect(pickSecondary(freshSave(), 'disc')).toBeNull();
  });
});

describe('the run', () => {
  it('opens stages in order, then score attack and the rush', () => {
    let save = freshSave();
    expect(stageOpen(save, 'campaign', 'train')).toBe(false);
    expect(stageOpen(save, 'score', 'yard')).toBe(false);
    let run = newRun('campaign', 'yard', save, false, 1);
    for (const stage of STAGE_ORDER) {
      expect(run.stage).toBe(stage);
      expect(stageOpen(save, 'campaign', stage)).toBe(true);
      const world = worldFor(run, save);
      world.status = 'cleared';
      world.time = 100;
      world.stats.scrap = 40;
      const result = settle(run, save, world);
      save = result.save;
      expect(result.tally.medals & MEDAL.swift).toBeTruthy();
      run = advance(result.run, save, world.player.hp) ?? result.run;
    }
    expect(save.scrap).toBe(160);
    expect(run.stagesCleared).toBe(4);
    expect(rushOpen(save)).toBe(true);
    expect(stageOpen(save, 'score', 'yard')).toBe(true);
  });

  it('banks scrap but no unlock on a failed stage', () => {
    const run = newRun('campaign', 'yard', freshSave(), false, 1);
    const world = worldFor(run, freshSave());
    world.status = 'over';
    world.stats.scrap = 12;
    const result = settle(run, freshSave(), world);
    expect(result.save.scrap).toBe(12);
    expect(result.save.cleared).toEqual([]);
    expect(result.tally.medals).toBe(0);
  });

  it('carries health between rush bosses and finishes after the eighth', () => {
    const save = freshSave();
    let run = newRun('rush', 'yard', save, false, 1);
    expect(RUSH).toHaveLength(8);
    run = advance(run, save, 1)!;
    expect(worldFor(run, save).player.hp).toBe(3);
    expect(advance({ ...run, rushIndex: 7 }, save, 2)).toBeNull();
  });
});

describe('heat', () => {
  it('lets every weapon fire for seconds before it has to vent', () => {
    const seconds = { rivet: 6, scatter: 4.5, arc: 4, lance: 3.5, disc: 5 };
    const cadence = { rivet: 0.11, scatter: 0.5, arc: 0.17, lance: 0.66, disc: 0.38 };
    const world = worldFor(newRun('campaign', 'yard', freshSave(), false, 1), freshSave());
    for (const id of WEAPON_IDS) {
      const shots = 1 / heatPerShot(world, newSlot(id, null));
      expect(shots * cadence[id]).toBeGreaterThanOrEqual(seconds[id]);
    }
  });

  it('locks a hot barrel until it cools', () => {
    const world = worldFor(newRun('campaign', 'yard', freshSave(), false, 1), freshSave());
    const fire = { ...idleIntent(), fireHeld: true };
    let guard = 0;
    while (!world.player.slots[0].overheated && guard++ < 3000) hold(world, fire, 1);
    expect(world.player.slots[0].overheated).toBe(true);
    hold(world, idleIntent(), 240);
    expect(world.player.slots[0].overheated).toBe(false);
  });
});
