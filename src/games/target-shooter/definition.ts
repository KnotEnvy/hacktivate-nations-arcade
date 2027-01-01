import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'target-shooter';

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
  ownTitle: true,
  upright: true,
  showsScore: true,
  controls: [
    {
      action: 'Aim',
      keys: 'Mouse, arrows or WASD',
      touch: 'Drag; the sights float above your thumb',
    },
    { action: 'Fire', keys: 'Click, Space or J', touch: 'Lift your finger' },
    {
      action: 'Reload (press again on the brass)',
      keys: 'Right-click or R',
      touch: 'Tap RELOAD',
    },
    {
      action: 'Steady your breath',
      keys: 'Hold Shift or K',
      touch: 'Hold STEADY',
    },
    { action: 'Back', keys: 'X or Backspace', touch: 'Tap Back' },
  ],
  touch: 'native',
  ownEvents: true,
  gamepad: {
    2: 'KeyR',
    4: 'ShiftLeft',
    5: 'ShiftLeft',
    6: 'ShiftLeft',
    7: 'Space',
  },
  save: true,
  payout: { scorePerCoin: 55, coinsPerPickup: 12, maxCoinsPerMinute: 800 },
  // Only improvement is banked: a whole career of drills is under 2m, and a
  // long Midnight Run banks a third of what it scores.
  scoring: {
    maxScore: 5_000_000,
    maxScorePerSecond: 2_000,
    scoreGrace: 40_000,
    maxPickups: 90,
    metrics: {
      ts_drills: 100_000,
      ts_medals: 90,
      ts_golds: 30,
      ts_bosses: 5,
      ts_combo: 10_000,
      ts_bulls: 1_000_000,
      ts_reloads: 100_000,
      ts_clean: 100_000,
      ts_banks: 100_000,
      ts_wave: 999,
      ts_dailies: 10_000,
    },
  },
  achievements: [
    achievement(
      'first-prize',
      'First Prize',
      'Clear your first drill.',
      '🎯',
      'gameplay',
      'ts_drills',
      1,
      40
    ),
    achievement(
      'centre-ring',
      'Centre Ring',
      'Land 25 bullseyes.',
      '⭕',
      'gameplay',
      'ts_bulls',
      25,
      60
    ),
    achievement(
      'dead-centre',
      'Dead Centre',
      'Land 500 bullseyes.',
      '🔘',
      'progression',
      'ts_bulls',
      500,
      150
    ),
    achievement(
      'brass-timing',
      'Brass Timing',
      'Catch the brass window 10 times.',
      '🔁',
      'skill',
      'ts_reloads',
      10,
      60
    ),
    achievement(
      'nothing-wasted',
      'Nothing Wasted',
      'Clear a drill without a wasted shot.',
      '✨',
      'skill',
      'ts_clean',
      1,
      100
    ),
    achievement(
      'hot-barrel',
      'Hot Barrel',
      'Chain 25 hits in a row.',
      '🔥',
      'skill',
      'ts_combo',
      25,
      100
    ),
    achievement(
      'off-the-brass',
      'Off the Brass',
      'Make 40 bounced hits.',
      '🔔',
      'skill',
      'ts_banks',
      40,
      100
    ),
    achievement(
      'prize-shelf',
      'Prize Shelf',
      'Win 15 medals.',
      '🥉',
      'collection',
      'ts_medals',
      15,
      100
    ),
    achievement(
      'top-shelf',
      'Top Shelf',
      'Win 60 medals.',
      '🥈',
      'collection',
      'ts_medals',
      60,
      250
    ),
    achievement(
      'golden-gallery',
      'Golden Gallery',
      'Take gold in all 30 drills.',
      '🥇',
      'collection',
      'ts_golds',
      30,
      500
    ),
    achievement(
      'machine-breaker',
      'Machine Breaker',
      'Wreck your first boss machine.',
      '⚙️',
      'progression',
      'ts_bosses',
      1,
      100
    ),
    achievement(
      'last-light',
      'Last Light on the Pier',
      'Wreck all five boss machines.',
      '🏮',
      'progression',
      'ts_bosses',
      5,
      300
    ),
    achievement(
      'after-hours',
      'After Hours',
      'Clear 10 waves of the Midnight Run.',
      '🌙',
      'skill',
      'ts_wave',
      10,
      150
    ),
    achievement(
      'regular',
      'A Regular',
      'Clear a Daily Gauntlet.',
      '📅',
      'gameplay',
      'ts_dailies',
      1,
      60
    ),
  ],
};
