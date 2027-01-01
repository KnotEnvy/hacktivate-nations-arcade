import { NODE_BY_ID, REGIONS } from '../content/regions';
import { HEROES } from '../content/heroes';
import {
  claim, claimHeld, claimHelped, finishScene, freePoints, heroStats, learn, levelFor, nodeBattle, nodeStatus,
  regionOpen, toggleMember, xpForLevel, buy,
} from '../progress/campaign';
import { freshSave, parseSave } from '../progress/save';
import { simulateCampaign } from '../progress/simulate';

describe('the save', () => {
  it('returns a whole state for nothing, junk or a half-written file', () => {
    for (const raw of [null, 42, 'x', [], { heroes: 'no', party: [1, 2], cleared: 'all', battle: { node: 'r1-0' }, tower: null }]) {
      const save = parseSave(raw);
      expect(save.party[0]).toBe('wren');
      expect(save.battle).toBeNull();
      expect(save.tower.floor).toBeGreaterThanOrEqual(1);
      expect(Object.keys(save.heroes)).toHaveLength(6);
    }
    expect(parseSave({ version: 1, place: 'battle', started: true }).place).toBe('map');
  });

  it('round-trips a fight in progress and drops a damaged one', () => {
    const save = freshSave();
    save.started = true;
    save.place = 'battle';
    save.battle = { node: 'r1-0', state: nodeBattle(save, NODE_BY_ID.get('r1-0')!, 0, 5) };
    const back = parseSave(JSON.parse(JSON.stringify(save)));
    expect(back).toEqual(save);
    const broken = JSON.parse(JSON.stringify(save));
    broken.battle.state.tiles.pop();
    expect(parseSave(broken).battle).toBeNull();
  });
});

describe('progress', () => {
  it('opens the road node by node and the next region only past its boss', () => {
    const save = freshSave();
    const [first, second] = REGIONS[0].nodes;
    expect(nodeStatus(save, first)).toBe('open');
    expect(nodeStatus(save, second)).toBe('locked');
    claim(save, first, 10, 5);
    expect(nodeStatus(save, second)).toBe('open');
    expect(regionOpen(save, 1)).toBe(false);
    save.cleared.push(REGIONS[0].nodes[9].id);
    expect(regionOpen(save, 1)).toBe(true);
  });

  it('turns experience into levels, points and strength', () => {
    const save = freshSave();
    const weak = heroStats(save, 'wren');
    expect(freePoints(save, 'wren')).toBe(0);
    save.xp = xpForLevel(6);
    expect(levelFor(save.xp)).toBe(6);
    expect(heroStats(save, 'wren').power).toBeGreaterThan(weak.power);
    const [root] = HEROES.wren.tree;
    expect(learn(save, 'wren', root)).toBe(true);
    expect(learn(save, 'wren', root)).toBe(false);
  });

  it('brings recruits in through the story and keeps Wren leading four', () => {
    const save = freshSave();
    expect(finishScene(save, 'ilse')).toBe('ilse');
    expect(save.party).toEqual(['wren', 'bao', 'ilse']);
    expect(toggleMember(save, 'wren')).toBe(false);
  });

  it('holds a made room treasure back until the room is solved unaided', () => {
    const save = freshSave();
    const room = REGIONS[0].nodes.find(n => n.kind === 'puzzle')!;
    const helped = claimHelped(save, room, 30);
    expect([helped.xp, helped.oil, save.cleared.includes(room.id), save.helped]).toEqual([10, 0, true, [room.id]]);
    expect(claimHeld(save, room, 30, 12).xp).toBe(20);
    expect([save.xp, save.oil >= 12, save.helped]).toEqual([30, true, []]);
  });

  it('only sells what there is oil for', () => {
    const save = freshSave();
    expect(buy(save, 'brush', 'horsehair')).toBe(false);
    save.oil = 500;
    expect(buy(save, 'brush', 'horsehair')).toBe(true);
    expect(save.brushes).toContain('horsehair');
    expect(buy(save, 'brush', 'horsehair')).toBe(false);
    expect(save.oil).toBeLessThan(500);
  });
});

describe('the story, played through by a stand-in', () => {
  it('lets a casual player finish on Traveller, but not without falling', () => {
    const report = simulateCampaign('traveller', 'casual', 1);
    expect(report).toHaveLength(5);
    const losses = report.reduce((n, r) => n + r.losses, 0);
    expect(losses).toBeGreaterThanOrEqual(1);
    expect(losses).toBeLessThanOrEqual(10);
    expect(report.flatMap(r => r.walls)).toEqual([]);
    expect(report[4].level).toBeGreaterThanOrEqual(12);
  }, 60_000);

  it('stops a scribbler at the great foes', () => {
    const report = simulateCampaign('traveller', 'scribble', 1);
    for (const region of report) expect(region.walls.length).toBeGreaterThan(0);
  }, 60_000);

  // Long: whole campaigns over several seeds. PROOF=1 runs it.
  (process.env.PROOF === '1' ? it : it.skip)(
    'makes elements matter and keeps the last region from spiking',
    () => {
      const seeds = [1, 2, 3, 4];
      const pace = (blind: boolean) => {
        const reports = seeds.flatMap(seed =>
          simulateCampaign('traveller', 'planner', seed, true, blind ? { elements: true } : {})
        );
        return reports.reduce((a, r) => a + r.turns * r.battles, 0) / reports.reduce((a, r) => a + r.battles, 0);
      };
      const read = pace(false);
      const ignored = pace(true);
      const casual = Array.from({ length: 16 }, (_, i) => simulateCampaign('traveller', 'casual', i + 1));
      const fallen = casual[0].map((_, region) => casual.reduce((a, run) => a + run[region].losses, 0) / casual.length);
      console.log(
        `turns per fight ${read.toFixed(2)} reading elements, ${ignored.toFixed(2)} ignoring them; ` +
          `casual losses per region ${fallen.map(f => f.toFixed(1)).join(' ')}`
      );
      expect(ignored / read).toBeGreaterThan(1.18);
      expect(fallen[4]).toBeLessThan(2.5);
      expect(casual.flatMap(run => run.flatMap(r => r.walls))).toEqual([]);
    },
    600000
  );
});
