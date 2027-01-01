import type { SupabaseArcadeService } from '@/services/SupabaseArcadeService';

// A game opts into cloud saves with `save: true` in its definition.
jest.mock('@/games/definitions', () => ({
  GAME_DEFINITIONS: {
    runner: { id: 'runner', save: true },
    memory: { id: 'memory' },
  },
  getGameDefinition: () => undefined,
}));

const load = () => import('@/services/GameSaveSync');

const service = () =>
  ({
    fetchGameSave: jest.fn().mockResolvedValue(null),
    saveGame: jest.fn().mockResolvedValue(null),
    upsertGameSave: jest.fn().mockResolvedValue('2026-07-15T10:00:00.000Z'),
  }) as unknown as jest.Mocked<SupabaseArcadeService>;

describe('synced game saves', () => {
  test('cover exactly the games that ask for it, under the key they write', async () => {
    const { SYNCED_GAME_SAVES } = await load();
    expect(SYNCED_GAME_SAVES.map(game => game.gameId)).toEqual(['dungeon-crawl', 'runner']);
    const { gameSaveKey } = await import('@/games/shared/save/GameSave');
    expect(SYNCED_GAME_SAVES[1].storageKeyFor('u1')).toBe(gameSaveKey('runner', 'u1'));
  });

  test('are limited by bytes, not characters', async () => {
    const { GameSaveSync, SYNCED_GAME_SAVES } = await load();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const key = SYNCED_GAME_SAVES[1].storageKeyFor('u1');
    const push = async (value: string) => {
      const target = service();
      localStorage.setItem(key, JSON.stringify({ value }));
      await new GameSaveSync('u1').pushIfChanged(target, 'token', 'runner');
      return target.upsertGameSave.mock.calls.length;
    };

    // {"value":""} is 12 bytes, so this is exactly 65,536.
    expect(await push('a'.repeat(65524))).toBe(1);
    expect(await push('a'.repeat(65525))).toBe(0);
    // 22,000 characters but 66,000 bytes.
    expect(await push('€'.repeat(22000))).toBe(0);
    expect(warn).toHaveBeenCalledWith('Game save is too large to sync to the account.');
    warn.mockRestore();
  });
});
