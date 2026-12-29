import { validateTrustedGameSession } from '@/lib/trustedProgression';
import { COMBAT, PICKUPS } from '../data/constants';
import { BOSS, ELITE_CONFIGS, ENEMY_CONFIGS } from '../data/enemies';
import { definition } from '../definition';
import { generateFloor } from '../dungeon/DungeonGenerator';

/** Far faster than anyone can walk a floor, let alone clear it. */
const SECONDS_PER_FLOOR = 15;

/** Everything one floor can pay at full combo, and the gold lying on it. */
function richestFloor(floor: number): { score: number; gold: number } {
  const plan = generateFloor(floor * 7919, floor);
  let kills = plan.isBossFloor ? BOSS.SCORE : 0;
  for (const spawn of plan.enemies) {
    const config = ENEMY_CONFIGS[spawn.type];
    kills += config.score * (spawn.elite ? ELITE_CONFIGS[spawn.elite].scoreMult : 1);
    if (config.splitsInto) kills += 2 * ENEMY_CONFIGS[config.splitsInto].score;
  }
  const depth = 1 + COMBAT.DEPTH_MULT_PER_FLOOR * (floor - 1);
  const gold = plan.pickups.filter(p => p.kind === 'gold').length;
  const score =
    kills * COMBAT.MAX_COMBO * depth +
    (plan.isBossFloor ? COMBAT.BOSS_BONUS : 0) +
    gold * PICKUPS.GOLD_SCORE +
    plan.rooms.length * 10 +
    COMBAT.FLOOR_CLEAR_BONUS_BASE +
    COMBAT.FLOOR_CLEAR_BONUS_PER_FLOOR * floor;
  return { score: Math.round(score), gold };
}

it('accepts a perfect endless delve all the way to the platform ceiling', () => {
  const max = definition.scoring!.maxScore;
  let score = 0;
  let pickups = 0;
  let floor = 0;
  for (;;) {
    const next = richestFloor(floor + 1);
    if (score + next.score > max) break;
    floor++;
    score += next.score;
    pickups += next.gold;
    const run = {
      gameId: 'dungeon-crawl',
      score,
      pickups,
      timePlayedMs: floor * SECONDS_PER_FLOOR * 1000,
      metrics: { depth: floor },
    };
    expect(() => validateTrustedGameSession(run)).not.toThrow();
  }
  expect(floor).toBeGreaterThan(200);
}, 15000);

it('still rejects a score no delve could earn that fast', () => {
  expect(() =>
    validateTrustedGameSession({ gameId: 'dungeon-crawl', score: 5_000_000, pickups: 0, timePlayedMs: 30_000 }),
  ).toThrow();
});
