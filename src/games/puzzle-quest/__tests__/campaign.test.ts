import { CLASSES, CLASS_IDS } from '../content/classes';
import { BOT_SKILLS, botRunStep } from '../logic/bot';
import {
  buy,
  concludeBattle,
  enterNode,
  gainRelic,
  generateMap,
  newRun,
  openNodes,
  retry,
  startEndless,
  nextEndlessFight,
  takeCard,
  takeShrine,
  toggleLoadout,
  type Run,
} from '../logic/campaign';
import { makeRng } from '../logic/rng';

const finish = (run: Run, winner: 'player' | 'enemy') => {
  run.battle!.winner = winner;
  concludeBattle(run);
};

function atFirstFight(seed = 4): Run {
  const run = newRun('rubricator', 'journeyman', seed);
  enterNode(run, openNodes(run)[0]);
  return run;
}

describe('the quest', () => {
  it('draws chapter maps with no dead ends and nothing out of reach', () => {
    for (let seed = 1; seed <= 25; seed++) {
      for (let chapter = 1; chapter <= 4; chapter++) {
        const map = generateMap(makeRng(seed), chapter);
        const boss = map.filter(n => n.kind === 'boss');
        expect(boss).toHaveLength(1);
        const reached = new Set(map.filter(n => n.layer === 0).map(n => n.id));
        for (const node of map) {
          if (reached.has(node.id)) node.next.forEach(id => reached.add(id));
          if (node.kind !== 'boss') expect(node.next.length).toBeGreaterThan(0);
        }
        expect(reached.size).toBe(map.length);
      }
    }
  });

  it('only lets the traveller follow the road', () => {
    const run = newRun('glazier', 'novice', 2);
    const far = run.map.find(n => n.layer === 3)!;
    expect(enterNode(run, far.id)).toBe(false);
    expect(run.phase.k).toBe('map');
  });

  it('pays out a victory and moves on once a reward is taken', () => {
    const run = atFirstFight();
    finish(run, 'player');
    expect(run.phase.k).toBe('reward');
    expect(run.florins).toBeGreaterThan(0);
    expect(run.score).toBeGreaterThan(0);
    takeCard(run, 0);
    expect(run.phase.k).toBe('map');
    expect(run.relics).toHaveLength(1);
  });

  it('costs a candle to fall, lets the fight be retried, and ends on the last', () => {
    const run = atFirstFight();
    run.hp = 12;
    finish(run, 'enemy');
    expect(run.phase.k).toBe('defeat');
    expect(run.candles).toBe(2);
    expect(retry(run)).toBe(true);
    expect(run.battle!.player.hp).toBe(run.maxHp);
    run.candles = 1;
    finish(run, 'enemy');
    expect(run.phase.k).toBe('over');
  });

  it('keeps one to four spells readied', () => {
    const run = newRun('apiarist', 'novice', 1);
    run.spells.push('pollinate');
    expect(toggleLoadout(run, 'pollinate')).toBe(false);
    expect(toggleLoadout(run, run.loadout[0])).toBe(true);
    expect(toggleLoadout(run, 'pollinate')).toBe(true);
    for (const id of run.loadout.slice(1)) toggleLoadout(run, id);
    expect(run.loadout).toHaveLength(1);
    expect(toggleLoadout(run, run.loadout[0])).toBe(false);
  });

  it('sells only what can be paid for, once', () => {
    const run = newRun('glazier', 'journeyman', 9);
    run.phase = { k: 'merchant', stock: [{ k: 'relic', id: 'lapis', price: 60, sold: false }] };
    expect(buy(run, 0)).toBe(false);
    run.florins = 100;
    expect(buy(run, 0)).toBe(true);
    expect(buy(run, 0)).toBe(false);
    expect(run.florins).toBe(40);
  });

  it('applies relics that cost something, and shrines that give', () => {
    const run = newRun('rubricator', 'journeyman', 3);
    gainRelic(run, 'hollow-candle');
    const lowered = CLASSES.rubricator.hp - 10;
    expect(run.maxHp).toBe(lowered);
    run.at = run.map[0].id;
    run.phase = { k: 'shrine' };
    expect(takeShrine(run, 'vigil')).toBe(true);
    expect(run.maxHp).toBe(lowered + 8);
    expect(run.phase.k).toBe('map');
  });

  it('opens the Endless Margin after victory, where one fall ends it', () => {
    const run = newRun('rubricator', 'novice', 8);
    run.phase = { k: 'victory' };
    startEndless(run);
    nextEndlessFight(run);
    expect(run.battle).not.toBeNull();
    finish(run, 'player');
    expect(run.endless).toBe(1);
    takeCard(run, null);
    nextEndlessFight(run);
    finish(run, 'enemy');
    expect(run.phase.k).toBe('over');
  });

  it('can be played from the first beast to the last page', () => {
    // A strong simulated player on Novice, a few seeds per calling: every run
    // must reach an ending through legal actions, and each calling can win.
    for (const classId of CLASS_IDS) {
      let won = false;
      for (let seed = 1; seed <= 4 && !won; seed++) {
        const run = newRun(classId, 'novice', seed * 131);
        let going = true;
        for (let steps = 0; going && steps < 5000; steps++) going = botRunStep(run, BOT_SKILLS.steady);
        expect(going).toBe(false);
        expect(['victory', 'over']).toContain(run.phase.k);
        won = run.phase.k === 'victory';
        if (won) expect(run.stats.chapters).toBe(4);
      }
      expect(won).toBe(true);
    }
  }, 120000);
});
