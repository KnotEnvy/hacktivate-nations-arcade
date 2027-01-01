import { CLASSES, CLASS_IDS, DIFFICULTY_IDS } from '../content/classes';
import { ENEMIES } from '../content/enemies';
import { chooseEnemyAction } from '../logic/ai';
import { createBattle, doCast, doSwap, type BattleSetup } from '../logic/battle';
import { CELLS, type GemType } from '../logic/board';
import { BOT_SKILLS, applyAction, botAction } from '../logic/bot';
import { canCast } from '../logic/state';

const setup = (over: Partial<BattleSetup> = {}): BattleSetup => ({
  seed: 11,
  enemyId: 'snail',
  classId: 'rubricator',
  difficulty: 'journeyman',
  relics: [],
  loadout: CLASSES.rubricator.starting,
  hp: 80,
  maxHp: 80,
  ...over,
});

/** A battle whose window is quiet except for the cells given. */
function staged(cells: Record<number, GemType>, over: Partial<BattleSetup> = {}) {
  const state = createBattle(setup(over));
  const filler: GemType[][] = [
    ['ember', 'tide'],
    ['leaf', 'dusk'],
  ];
  state.board.cells = Array.from({ length: CELLS }, (_, i) => ({
    id: i + 1,
    type: cells[i] ?? filler[Math.floor(i / 8) % 2][i % 2],
    special: 'none' as const,
  }));
  state.board.nextId = CELLS + 1;
  return state;
}

// Three in the top row once cell 10 is swapped up into cell 2.
const line = (type: GemType): Record<number, GemType> => ({ 0: type, 1: type, 2: 'florin', 10: type });

describe('the duel', () => {
  it('wounds with skulls and fills inkpots with colour', () => {
    const skulls = staged(line('skull'));
    const before = skulls.enemy.hp;
    expect(doSwap(skulls, 2, 10)).not.toBeNull();
    // Three skulls and the Rubricator's red ink.
    expect(skulls.enemy.hp).toBeLessThan(before - 3);

    const colour = staged(line('dusk'));
    doSwap(colour, 2, 10);
    expect(colour.player.mana.dusk).toBeGreaterThanOrEqual(3);
  });

  it('takes wounds from ward first', () => {
    const state = staged(line('skull'));
    state.enemy.ward = 3;
    const events = doSwap(state, 2, 10)!;
    const hit = events.find(e => e.k === 'damage' && e.side === 'enemy');
    expect(hit).toMatchObject({ absorbed: 3 });
  });

  it('gives another turn for four in a line', () => {
    const state = staged({ 0: 'skull', 1: 'skull', 2: 'florin', 3: 'skull', 10: 'skull' });
    const events = doSwap(state, 2, 10)!;
    expect(events.some(e => e.k === 'extra' && e.side === 'player')).toBe(true);
    expect(state.turn).toBe('player');
  });

  it('refuses a swap that makes nothing, at no cost', () => {
    const state = staged({});
    const snapshot = JSON.stringify(state);
    expect(doSwap(state, 0, 1)).toBeNull();
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('spends mana on spells, one a turn, and a quick one keeps the swap', () => {
    const state = staged({});
    state.player.mana.ember = 20;
    expect(doCast(state, 'red-stroke')).not.toBeNull();
    expect(state.turn).toBe('player');
    expect(state.player.mana.ember).toBeLessThan(20);
    expect(canCast(state, 'player', 'red-stroke')).toBe(false);
  });

  it('lets a chant be broken by harm, and lands it otherwise', () => {
    const chant = () => {
      const state = staged(line('skull'), { enemyId: 'prior' });
      state.turn = 'enemy';
      state.enemy.mana.leaf = 20;
      doCast(state, 'slow-crusade');
      expect(state.charge).not.toBeNull();
      state.turn = 'player';
      return state;
    };

    const broken = chant();
    broken.charge!.need = 3;
    const events = doSwap(broken, 2, 10)!;
    expect(events.some(e => e.k === 'interrupt')).toBe(true);
    expect(broken.charge).toBeNull();
    expect(broken.stats.interrupts).toBe(1);

    const landed = chant();
    landed.charge!.need = 999;
    const after = doSwap(landed, 2, 10)!;
    expect(after.some(e => e.k === 'release')).toBe(true);
  });

  it('has every beast play legally to a finish against a reasonable player', () => {
    ENEMIES.forEach((enemy, i) => {
      const classId = CLASS_IDS[i % 3];
      const state = createBattle(
        setup({
          seed: 100 + i,
          enemyId: enemy.id,
          classId,
          loadout: CLASSES[classId].starting,
          difficulty: DIFFICULTY_IDS[i % 3],
          hp: 200,
          maxHp: 200,
        })
      );
      for (let turn = 0; turn < 600 && !state.winner; turn++) {
        const action = state.turn === 'player' ? botAction(state, BOT_SKILLS.steady) : chooseEnemyAction(state);
        expect(applyAction(state, action)).not.toBeNull();
      }
      expect(state.winner).not.toBeNull();
    });
  });

  it('decides the same way from the same position', () => {
    const state = createBattle(setup());
    state.turn = 'enemy';
    expect(chooseEnemyAction(state)).toEqual(chooseEnemyAction(state));
  });
});
