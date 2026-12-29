import { AchievementService } from '@/services/AchievementService';

describe('AchievementService', () => {
  let consoleLog: jest.SpyInstance;

  beforeEach(() => {
    consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleLog.mockRestore();
  });

  test('unlocks achievements when requirement is met', () => {
    const svc = new AchievementService();
    svc.init();

    const unlocked = svc.checkAchievement('jumps', 1);
    expect(unlocked.length).toBeGreaterThan(0);
    expect(unlocked.some(a => a.id === 'first_jump')).toBe(true);
    expect(svc.getUnlockedAchievements().some(a => a.id === 'first_jump')).toBe(true);
    expect(consoleLog).toHaveBeenCalledWith(
      expect.stringContaining('Achievement unlocked')
    );
  });

  test('respects gameId filtering (only unlocks when matching game)', () => {
    const svc = new AchievementService();
    svc.init();

    // Wrong gameId should not unlock "puzzle" achievements
    const none = svc.checkAchievement('unique_themes', 3, 'runner');
    expect(none.some(a => a.gameId === 'puzzle')).toBe(false);

    // Correct gameId unlocks
    const some = svc.checkAchievement('unique_themes', 3, 'puzzle');
    expect(some.some(a => a.gameId === 'puzzle')).toBe(true);
    expect(consoleLog).toHaveBeenCalledWith(
      expect.stringContaining('Achievement unlocked')
    );
  });

  test('hands each run its tracked stats once, and forgets them for a new account', () => {
    const service = new AchievementService();
    service.init();
    service.trackGameSpecificStat('runner', 'near_misses', 3);
    service.trackGameSpecificStat('runner', 'near_misses', 2);
    service.trackGameSpecificStat('snake', 'food_eaten', 1);

    expect(service.takeRunMetrics('runner')).toEqual({ near_misses: 3 });
    expect(service.takeRunMetrics('runner')).toEqual({});

    service.init();
    expect(service.takeRunMetrics('snake')).toEqual({});
  });
});
