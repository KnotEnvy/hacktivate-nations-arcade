import { GameSave, gameSaveKey } from '../save/GameSave';
import { peekSide } from '../save/saveSlot';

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

test('a save too large for the account is reported, and still kept here', () => {
  const big = new GameSave<{ blob: string }>('big', raw => raw as { blob: string });
  // Three bytes per character: under the limit by length, over it in UTF-8.
  expect(big.store({ blob: '€'.repeat(25000) })).toBe(false);
  expect(big.load().blob).toHaveLength(25000);
});

describe('a full device', () => {
  const full = () =>
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
  afterEach(() => jest.restoreAllMocks());

  test('says so, and keeps the newest progress while the page is open', () => {
    save.load();
    const spy = full();
    expect(save.store({ level: 9 })).toBe(false);
    expect(save.load()).toEqual({ level: 9 });
    spy.mockRestore();
    expect(save.store({ level: 10 })).toBe(true);
    expect(localStorage.getItem(gameSaveKey('demo', 'guest'))).toBe('{"level":10}');
  });
});

test('progress goes back to the account it was loaded from', () => {
  localStorage.setItem('hacktivate-session-owner', 'a');
  save.load();
  localStorage.setItem('hacktivate-session-owner', 'b');
  save.store({ level: 5 });
  expect(localStorage.getItem(gameSaveKey('demo', 'a'))).toBe('{"level":5}');
  expect(localStorage.getItem(gameSaveKey('demo', 'b'))).toBeNull();
});

test('an out-of-date tab puts its copy to one side', () => {
  const key = gameSaveKey('demo', 'guest');
  localStorage.setItem(key, '{"level":1}');
  save.load();
  localStorage.setItem(key, '{"level":50}');
  save.store({ level: 2 });
  save.store({ level: 3 });
  expect(localStorage.getItem(key)).toBe('{"level":50}');
  expect(peekSide(key)).toBe('{"level":3}');
});
