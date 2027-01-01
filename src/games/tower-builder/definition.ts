import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'tower-builder';

const achievement = (
  slug: string,
  title: string,
  description: string,
  icon: string,
  category: Achievement['category'],
  type: string,
  value: number,
  reward: number
): Achievement => ({
  id: `${ID}-${slug}`,
  title,
  description,
  icon,
  gameId: ID,
  category,
  requirement: { type, value },
  reward,
  unlocked: false,
});

export const definition: GameDefinition = {
  id: ID,
  upright: true,
  showsScore: true,
  controls: [
    { action: 'Drop the floor', keys: 'Space, Enter or click', touch: 'Tap' },
    {
      action: 'Hold a floor for later',
      keys: 'X, S, Down or right-click',
      touch: 'Tap the HOLD card',
    },
  ],
  touch: 'native',
  gamepad: { 1: 'KeyX', 2: 'KeyX', 3: 'KeyX' },
  save: true,
  payout: { scorePerCoin: 150, coinsPerPickup: 6, maxCoinsPerMinute: 500 },
  // A doubled glass floor on a long streak is worth 1,200 and a floor takes
  // most of a second, so these sit well above any honest run.
  scoring: {
    maxScore: 3_000_000,
    maxScorePerSecond: 2_500,
    scoreGrace: 10_000,
    maxPickups: 200,
    metrics: {
      height_reached: 5_000,
      perfect_streak: 5_000,
      total_perfects: 5_000,
      blocks_placed: 5_000,
      tb_jobs: 500,
      tb_rescues: 500,
    },
  },
  achievements: [
    achievement(
      'rooftops',
      'Above the Shops',
      'Build 7 floors and reach the rooftops',
      '🏘️',
      'progression',
      'height_reached',
      7,
      50
    ),
    achievement(
      'clouds',
      'Head in the Clouds',
      'Build 14 floors in one run',
      '☁️',
      'progression',
      'height_reached',
      14,
      100
    ),
    achievement(
      'storm',
      'Storm Chaser',
      'Build 22 floors in one run',
      '⛈️',
      'skill',
      'height_reached',
      22,
      150
    ),
    achievement(
      'stratosphere',
      'Thin Air',
      'Build 30 floors in one run',
      '🎈',
      'skill',
      'height_reached',
      30,
      200
    ),
    achievement(
      'stars',
      'Penthouse Among Stars',
      'Build 40 floors in one run',
      '🌠',
      'skill',
      'height_reached',
      40,
      400
    ),
    achievement(
      'streak-3',
      'Good Eye',
      'Land 3 perfect floors in a row',
      '🎯',
      'skill',
      'perfect_streak',
      3,
      50
    ),
    achievement(
      'streak-7',
      'Steady Hands',
      'Land 7 perfect floors in a row',
      '✨',
      'skill',
      'perfect_streak',
      7,
      200
    ),
    achievement(
      'perfects-20',
      'Master Builder',
      'Land 20 perfect floors in one run',
      '📐',
      'skill',
      'total_perfects',
      20,
      250
    ),
    achievement(
      'jobs-3',
      'Overachiever',
      'Finish 3 job orders in one run',
      '📋',
      'gameplay',
      'tb_jobs',
      3,
      150
    ),
    achievement(
      'rescue',
      'Back from the Brink',
      'Straighten a tipping tower',
      '🛟',
      'skill',
      'tb_rescues',
      1,
      100
    ),
  ],
};
