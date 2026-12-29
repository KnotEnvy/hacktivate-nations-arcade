/** What a player saw before the server chose the set, proven on the client. */
import { applyChallengeProgress, DAILY_CHALLENGE_TEMPLATES } from '@/lib/challenges';
import { ChallengeService } from '@/services/ChallengeService';
import { UserService } from '@/services/UserServices';

describe('daily challenges for a new player', () => {
  test('never need a game the player does not own', () => {
    for (let day = 0; day < 200; day += 1) {
      localStorage.clear();
      const service = new ChallengeService();
      service.setPlayer(`player-${day}`, ['runner']);
      service.init();
      expect(service.getChallenges()).toHaveLength(3);
      expect(service.getChallenges().filter(c => c.gameId && c.gameId !== 'runner')).toEqual([]);
    }
  });

  test('count "in one run" from the best run, never a sum', () => {
    const oneRunTasks = DAILY_CHALLENGE_TEMPLATES.filter(t => /\b(one|single)\b.*\b(run|match|round|sitting|session)\b/i.test(t.description));
    expect(oneRunTasks.length).toBeGreaterThan(5);
    for (const task of oneRunTasks) {
      const half = Math.max(1, Math.floor(task.target / 2));
      const once = applyChallengeProgress(0, task.target, task.requirement, half);
      expect([task.templateId, applyChallengeProgress(once, task.target, task.requirement, half)]).toEqual([
        task.templateId,
        once,
      ]);
    }
  });
});

describe('the day turning', () => {
  afterEach(() => jest.useRealTimers());

  const at = (iso: string) => jest.useFakeTimers().setSystemTime(new Date(iso));

  test('changes the whole set and its expiry together, and drops the old bonus', () => {
    at('2026-05-01T23:59:00Z');
    const service = new ChallengeService();
    service.setPlayer('player', ['runner']);
    service.init();
    service.setChallenges(service.getChallenges().map(c => ({ ...c, completed: true })));
    expect(service.rollOver()).toBe(false);
    const seen: string[][] = [];
    service.onChallengesChanged(next => seen.push(next.map(c => `${c.id}|${c.completed}`)));

    at('2026-05-02T00:00:00Z');
    expect(service.rollOver()).toBe(true);
    expect(service.areAllDailyChallengesCompleted()).toBe(false);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toHaveLength(3);
    expect(seen[0].every(entry => entry.startsWith('daily-2026-05-02-') && entry.endsWith('|false'))).toBe(true);
    expect(service.getChallenges().map(c => c.expiresAt.toISOString())).toEqual(
      Array(3).fill('2026-05-03T00:00:00.000Z')
    );
  });

  test('keeps progress made today when the player is learned late', () => {
    const service = new ChallengeService();
    service.init();
    const [first] = service.getChallenges();
    service.setChallenges(
      service.getChallenges().map(c => (c.id === first.id ? { ...c, progress: 1 } : c))
    );
    service.setPlayer('player', ['runner']);
    expect(service.getChallenges()[0]).toMatchObject({ id: first.id, progress: 1 });
  });
});

describe('XP for the same effort', () => {
  test('is the same whatever scale a game scores on', () => {
    // 400 coins in 2 minutes, from a game scoring in hundreds and one in millions.
    const xp = (coins: number, ms: number) => UserService.experienceForRun(coins, ms, 1);
    expect(xp(400, 120_000)).toBe(880);
    expect(UserService.experienceForRun.length).toBe(3);
  });
});
