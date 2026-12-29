import { enterNode, newRun, openNodes } from '../logic/campaign';
import { doSwap } from '../logic/battle';
import { legalMoves } from '../logic/board';
import { emptyMeta, parseSave, type SaveData } from '../state/save';

function midBattle(): SaveData {
  const run = newRun('apiarist', 'master', 77);
  enterNode(run, openNodes(run)[0]);
  const [a, b] = legalMoves(run.battle!.board)[0];
  doSwap(run.battle!, a, b);
  run.florins = 33;
  const meta = emptyMeta();
  meta.wins.glazier = 2;
  meta.taught = true;
  return { version: 1, run, meta };
}

const through = (value: unknown) => parseSave(JSON.parse(JSON.stringify(value)));

describe('the save', () => {
  it('brings a battle back exactly, gems and all', () => {
    const data = midBattle();
    expect(through(data)).toEqual(data);
  });

  it('survives anything it is handed', () => {
    for (const raw of [null, undefined, 3, 'x', [], {}, { run: 7, meta: 'no' }, { run: { classId: 'wizard' } }]) {
      const data = parseSave(raw);
      expect(data.run).toBeNull();
      expect(data.meta).toEqual(emptyMeta());
    }
  });

  it('steps back from a spoilt battle without losing the quest', () => {
    const data = midBattle();
    const raw = JSON.parse(JSON.stringify(data));
    raw.run.battle.board.cells.pop();
    const loaded = parseSave(raw);
    expect(loaded.run!.phase.k).toBe('map');
    expect(loaded.run!.florins).toBe(33);
    expect(openNodes(loaded.run!)).toContain(data.run!.at);
  });

  it('drops unknown content and fills what is missing', () => {
    const raw = JSON.parse(JSON.stringify(midBattle()));
    raw.run.relics = ['lapis', 'nonsense', 'lapis'];
    raw.run.spells = ['sting', 'red-stroke', 'nope'];
    raw.run.loadout = ['nope'];
    delete raw.run.stats;
    delete raw.meta.wins;
    const loaded = parseSave(raw);
    expect(loaded.run!.relics).toEqual(['lapis']);
    expect(loaded.run!.spells).toContain('sting');
    expect(loaded.run!.spells).not.toContain('red-stroke');
    expect(loaded.run!.loadout.length).toBeGreaterThan(0);
    expect(loaded.run!.stats.fightsWon).toBe(0);
    expect(loaded.meta.wins.glazier).toBe(0);
  });

  it('does not keep a quest that has ended', () => {
    const data = midBattle();
    data.run!.phase = { k: 'over' };
    expect(through(data).run).toBeNull();
    expect(through(data).meta.wins.glazier).toBe(2);
  });
});
