import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'ice-hockey';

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
  controls: [
    { action: 'Skate', keys: 'Arrows or WASD', touch: 'Stick' },
    {
      action: 'Shoot',
      keys: 'Hold Space, aim, let go',
      touch: 'Hold Shoot, let go',
    },
    { action: 'Pass', keys: 'X, aim with the arrows', touch: 'Pass' },
    { action: 'Sprint', keys: 'C or Shift', touch: 'Sprint' },
    { action: 'Poke / deke', keys: 'Z', touch: 'Poke' },
    { action: 'Body check', keys: 'Space without the puck', touch: 'Shoot' },
    { action: 'Change player', keys: 'X without the puck', touch: 'Pass' },
    { action: 'Gamepad', keys: 'A shoot, B pass, X poke, Y or RB sprint' },
    { action: 'Menus', keys: 'Arrows, Enter, Backspace', touch: 'Tap' },
  ],
  touch: {
    stick: 'full',
    buttons: [
      // The pad cannot change its words by screen, so two of these carry both
      // jobs. This order sits them two by two on a phone held upright, with
      // Shoot and Pass on the thumb's side.
      { code: 'KeyZ', label: 'Poke' },
      { code: 'Space', label: 'Shoot/OK' },
      { code: 'KeyC', label: 'Sprint' },
      { code: 'KeyX', label: 'Pass/Back' },
    ],
  },
  gamepad: { 5: 'KeyC' },
  payout: { scorePerCoin: 2, coinsPerPickup: 10, maxCoinsPerMinute: 800 },
  // One cup-winning match on the hardest settings is about 80,000, and a
  // saved match can be finished off seconds after it is picked up again.
  scoring: {
    maxScore: 2_000_000,
    maxScorePerSecond: 1200,
    scoreGrace: 120_000,
    maxPickups: 0,
    metrics: {
      ih_wins: 1,
      ih_goals: 99,
      ih_hits: 999,
      ih_one_timer_goals: 99,
      ih_hat_tricks: 3,
      ih_shutouts: 1,
      ih_power_play_goals: 99,
      ih_elite_wins: 1,
      ih_shootout_wins: 1,
      ih_playoffs: 1,
      ih_championships: 1,
    },
  },
  achievements: [
    achievement(
      'first-win',
      'Two Points',
      'Win a match.',
      '🏒',
      'gameplay',
      'ih_wins',
      1,
      50
    ),
    achievement(
      'one-timer',
      'First Time',
      'Score with a one-timer.',
      '⚡',
      'skill',
      'ih_one_timer_goals',
      1,
      75
    ),
    achievement(
      'hat-trick',
      'Hats on the Ice',
      'Score three with one skater in a match.',
      '🎩',
      'skill',
      'ih_hat_tricks',
      1,
      150
    ),
    achievement(
      'shutout',
      'Closed Harbour',
      'Win without conceding.',
      '🧤',
      'skill',
      'ih_shutouts',
      1,
      150
    ),
    achievement(
      'power-play',
      'Man Advantage',
      'Score on a power play.',
      '➕',
      'gameplay',
      'ih_power_play_goals',
      1,
      75
    ),
    achievement(
      'heavy-tide',
      'Heavy Tide',
      'Land ten body checks in a match.',
      '🌊',
      'gameplay',
      'ih_hits',
      10,
      75
    ),
    achievement(
      'ice-cold',
      'Ice Cold',
      'Win a shoot-out.',
      '🥶',
      'skill',
      'ih_shootout_wins',
      1,
      75
    ),
    achievement(
      'playoffs',
      'Still Playing',
      'Reach the playoffs.',
      '📅',
      'progression',
      'ih_playoffs',
      1,
      100
    ),
    achievement(
      'harbour-cup',
      'Harbour Cup',
      'Win the cup final series.',
      '🏆',
      'progression',
      'ih_championships',
      1,
      300
    ),
    achievement(
      'elite-win',
      'Deep Water',
      'Win a match on Elite.',
      '⚓',
      'skill',
      'ih_elite_wins',
      1,
      200
    ),
  ],
  save: true,
};
