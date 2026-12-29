// Players' heroes are on disk in these shapes. The fixtures were written by the
// code as it stood before the polish pass, so a change that drops, renames or
// clamps anything fails here. Do not regenerate them to make this pass.

import fs from 'fs';
import path from 'path';
import { ALL_CLASS_IDS } from '@/games/dungeon-crawl/data/classes';
import { DungeonCrawlGame } from '@/games/dungeon-crawl/DungeonCrawlGame';
import {
  CharacterStore,
  SavePayloadV2,
} from '@/games/dungeon-crawl/persistence/CharacterStore';
import { initGame } from '@/games/shared/gameTestHarness';

const KEY = 'dungeon-crawl-save:guest';

const fixture = (name: string): string =>
  fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8').trim();

const stored = (): string => window.localStorage.getItem(KEY) ?? '';

function resave(input: string): string {
  window.localStorage.setItem(KEY, input);
  const store = new CharacterStore();
  store.save(store.load());
  return stored();
}

describe('saved heroes', () => {
  test.each(['fresh-hero.json', 'mid-party.json', 'cap-party.json'])(
    '%s loads and re-saves byte for byte',
    name => {
      const input = fixture(name);
      expect(resave(input)).toBe(input);
    },
  );

  test.each(['older-v2', 'v1-single'])(
    '%s from an older build migrates exactly as before',
    name => {
      expect(resave(fixture(`${name}.input.json`))).toBe(
        fixture(`${name}.loaded.json`),
      );
    },
  );

  test('taking each cap hero into town changes nothing but the expedition count', () => {
    for (const [index, classId] of ALL_CLASS_IDS.entries()) {
      window.localStorage.clear();
      window.localStorage.setItem(KEY, fixture('cap-party.json'));
      const h = initGame(new DungeonCrawlGame());
      const held = new Set<string>();
      const input = h.services.input as unknown as { isKeyPressed: jest.Mock };
      input.isKeyPressed.mockImplementation((code: string) => held.has(code));
      const tap = (code: string) => {
        held.add(code);
        h.game.update(1 / 60);
        held.delete(code);
        h.game.update(1 / 60);
      };
      tap('Space'); // title
      tap(`Digit${index + 1}`);
      tap('Space'); // set out with the saved hero
      for (let i = 0; i < 30; i++) h.game.update(1 / 60);
      h.game.destroy?.();

      const expected = JSON.parse(fixture('cap-party.json')) as SavePayloadV2;
      expected.characters[classId]!.stats.expeditions++;
      expect(JSON.parse(stored())).toEqual(expected);
    }
  });
});
