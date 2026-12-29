import { GameSave, gameSaveKey } from '../save/GameSave';

interface State {
  level: number;
}

const save = new GameSave<State>('demo', raw => {
  const level = (raw as Partial<State> | null)?.level;
  return { level: typeof level === 'number' && level > 0 ? level : 1 };
});

test('round trips, per account', () => {
  expect(save.store({ level: 7 })).toBe(true);
  expect(save.load()).toEqual({ level: 7 });
  localStorage.setItem('hacktivate-session-owner', 'user-1');
  expect(save.load()).toEqual({ level: 1 });
  save.store({ level: 3 });
  expect(localStorage.getItem(gameSaveKey('demo', 'user-1'))).toBe(
    '{"level":3}'
  );
});

test.each(['not json', '"text"', '[1,2]', '{"level":-4}', 'null'])(
  'damaged data %s falls back to defaults',
  raw => {
    localStorage.setItem(gameSaveKey('demo', 'guest'), raw);
    expect(save.load()).toEqual({ level: 1 });
  }
);

test('refuses a payload the server would reject', () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const big = new GameSave<{ blob: string }>('big', () => ({ blob: '' }));
  // Three bytes per character: under the limit by length, over it in UTF-8.
  expect(big.store({ blob: '€'.repeat(25000) })).toBe(false);
  expect(localStorage.getItem(gameSaveKey('big', 'guest'))).toBeNull();
  jest.restoreAllMocks();
});
