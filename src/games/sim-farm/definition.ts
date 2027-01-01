import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'sim-farm';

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
  runPhase: game =>
    /^(title|confirm|challenges|help|over)$/.test(
      (game as { session: { screen: string } }).session.screen
    )
      ? 'menu'
      : 'play',
  controls: [
    {
      action: 'Work a bed',
      keys: 'Arrows, then Space (hold to sweep)',
      touch: 'Tap, or drag across beds',
    },
    { action: 'Tools', keys: '1-4, or Q and E', touch: 'Tap the shelf' },
    { action: 'Sleep', keys: 'N', touch: 'Tap the moon' },
    { action: 'Skip days', keys: 'Z', touch: 'Tap Days' },
    { action: 'Market, Town, Farm', keys: 'M, T, F' },
    { action: 'Pick all, water all', keys: 'H, R', touch: 'Tap the round' },
    { action: 'Water and soil view', keys: 'O', touch: 'Tap the glass' },
    { action: 'Back', keys: 'X or Backspace', touch: 'Tap the cross' },
  ],
  touch: 'native',
  gamepad: { 2: 'KeyN', 3: 'KeyH', 4: 'KeyQ', 5: 'KeyE', 8: 'KeyO' },
  save: true,
  // No ceiling: a run can bank points from an earlier sitting.
  payout: { scorePerCoin: 0.4, coinsPerPickup: 10 },
  // A run banks at most 2,000 plus 35 a second played; the limits sit above it.
  scoring: {
    maxScore: 2_000_000,
    maxScorePerSecond: 60,
    scoreGrace: 5_000,
    maxPickups: 0,
    metrics: { sf_soil: 100, sf_ending: 9, sf_cleared: 7 },
  },
  achievements: [
    achievement('first-harvest', 'First Basket', 'Pick your first crop.', '🧺', 'gameplay', 'sf_harvests', 1, 40),
    achievement('green-thumb', 'Green Thumb', 'Pick 500 harvests.', '🌱', 'progression', 'sf_harvests', 500, 150),
    achievement('good-neighbour', 'Good Neighbour', 'Fill 10 orders.', '📦', 'progression', 'sf_orders', 10, 100),
    achievement('never-twice', 'Never Twice', 'Make 60 rotated sowings pay off.', '🔄', 'skill', 'sf_rotated', 60, 100),
    achievement('from-scratch', 'From Scratch', 'Make 40 goods in the workshops.', '🍞', 'gameplay', 'sf_made', 40, 100),
    achievement('rich-earth', 'Rich Earth', 'End a season with soil health 80.', '🪱', 'skill', 'sf_soil', 80, 150),
    achievement('bumper', 'Bumper Season', 'Take 4,000 in one season.', '💰', 'skill', 'sf_best_season', 4000, 150),
    achievement('first-stone', 'Laying Stones', 'Finish a town project.', '🌉', 'progression', 'sf_goals', 1, 80),
    achievement('valley-awake', 'The Valley Awake', 'Finish a three-year farm with 6 projects.', '🏮', 'progression', 'sf_ending', 6, 250),
    achievement('full-bloom', 'In Full Bloom', 'Finish a three-year farm with all 9.', '🌻', 'skill', 'sf_ending', 9, 400),
    achievement('odd-ground', 'Odd Ground', 'Clear 3 challenge farms.', '🪨', 'skill', 'sf_cleared', 3, 150),
    achievement('any-ground', 'Any Ground at All', 'Clear all 7 challenge farms.', '🏆', 'collection', 'sf_cleared', 7, 400),
  ],
};
