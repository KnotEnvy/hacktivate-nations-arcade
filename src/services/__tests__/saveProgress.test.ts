import { GAME_DEFINITIONS } from '@/games/definitions';
import { parseProgress as arena } from '@/games/battle-arena/save/progress';
import { parseSave as defense } from '@/games/block-defense/sim/save';
import { parseBlockSave as block } from '@/games/block/state/save';
import { parseSave as bowling } from '@/games/bowling/logic/save';
import { parseSave as bubble } from '@/games/bubble/state/progress';
import { parseColorSave as color } from '@/games/color-drop/state/save';
import { parseProfile as hockey } from '@/games/ice-hockey/season/save';
import { parseSave as golf } from '@/games/mini-golf/logic/save';
import { parseSave as cavern } from '@/games/platform-adventure/systems/persistence';
import { parseSave as quest } from '@/games/puzzle-quest/state/save';
import { parseSave as rpg } from '@/games/puzzle-rpg/progress/save';
import { parseProgress as rhythm } from '@/games/rhythm-challenge/state/progress';
import { parseSave as rustline } from '@/games/side-scroll-action/meta/save';
import { parseSave as farm } from '@/games/sim-farm/sim/save';
import { parseSave as gallery } from '@/games/target-shooter/state/save';
import { parseSave as tower } from '@/games/tower-builder/state/progress';
import { describeSave } from '@/services/saveProgress';

const PARSERS: Record<string, (raw: unknown) => object> = {
  'battle-arena': arena,
  'block-defense': defense,
  puzzle: block,
  bowling,
  bubble,
  'color-drop': color,
  'ice-hockey': hockey,
  'mini-golf': golf,
  'platform-adventure': cavern,
  'puzzle-quest': quest,
  'puzzle-rpg': rpg,
  'rhythm-challenge': rhythm,
  'side-scroll-action': rustline,
  'sim-farm': farm,
  'target-shooter': gallery,
  'tower-builder': tower,
};

/** Notes every field that is read but that the game does not store. */
const watch = (value: object, missing: string[]): object =>
  new Proxy(value, {
    get(target, key) {
      const found = Reflect.get(target, key) as unknown;
      if (typeof key === 'string' && !Array.isArray(target) && !(key in target)) missing.push(key);
      return found && typeof found === 'object' ? watch(found, missing) : found;
    },
  });

describe('describeSave', () => {
  test('a new save field name in a game cannot silently empty its line', () => {
    const withSave = Object.values(GAME_DEFINITIONS).filter(definition => definition.save);
    expect(Object.keys(PARSERS).sort()).toEqual(withSave.map(({ id }) => id).sort());
    // A farm of each kind exists only once it was started.
    const optional = ['campaign', 'endless'];
    Object.entries(PARSERS).forEach(([id, parse]) => {
      const missing: string[] = [];
      describeSave(id, watch(parse(null), missing));
      expect([id, missing.filter(key => !optional.includes(key))]).toEqual([id, []]);
    });
  });

  test('every game with an account save has its own line', () => {
    const ids = ['dungeon-crawl'].concat(
      Object.values(GAME_DEFINITIONS)
        .filter(definition => definition.save)
        .map(definition => definition.id)
    );
    ids.forEach(id => expect([id, describeSave(id, {})]).toEqual([id, 'Just started']));
  });

  test('reads what the games really store', () => {
    expect(
      describeSave('dungeon-crawl', {
        version: 2,
        characters: { fighter: { classId: 'fighter', level: 9 }, wizard: { classId: 'wizard', level: 12 } },
      })
    ).toBe('Wizard level 12 · Fighter level 9');
    expect(describeSave('color-drop', color({ bestLevel: 7, bestScore: 1200 }))).toBe(
      'Best level 7 · best score 1,200'
    );
  });

  test('never fails on a damaged or strange save', () => {
    [null, 4, 'x', [], { farms: 3, stars: 'x', best: {}, xp: null }].forEach(payload =>
      Object.keys(GAME_DEFINITIONS).forEach(id =>
        expect(typeof describeSave(id, payload)).toBe('string')
      )
    );
  });
});
