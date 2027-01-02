import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'asteroids';

const achievement = (
  name: string,
  title: string,
  description: string,
  icon: string,
  category: Achievement['category'],
  type: string,
  value: number,
  reward: number
): Achievement => ({
  id: `${ID}-${name}`,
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
    { action: 'Turn', keys: 'Left/Right or A/D', touch: 'Stick' },
    { action: 'Thrust', keys: 'Up or W', touch: 'Stick up' },
    { action: 'Fire', keys: 'Hold Space or J', touch: 'Hold Fire' },
    { action: 'Auto-fire', keys: 'F', touch: 'Auto (starts on)' },
    { action: 'Warp', keys: 'Shift or K', touch: 'Warp' },
    {
      action: 'Refit',
      keys: '1, 2, 3 or arrows and Space',
      touch: 'Tap a card',
    },
    { action: 'Gamepad', keys: 'Stick to fly, A fire, B warp' },
  ],
  touch: {
    stick: 'full',
    // Warp sits across the pad from Fire, so a thumb cannot roll onto it
    buttons: [
      { code: 'ShiftLeft', label: 'Warp' },
      { code: 'KeyF', label: 'Auto' },
      { code: 'Space', label: 'Fire' },
    ],
  },
  gamepad: { 1: 'ShiftLeft', 2: 'ShiftLeft', 5: 'ShiftLeft', 7: 'ArrowUp' },
  // Score and pickups both run very high.
  payout: { scorePerCoin: 700, coinsPerPickup: 0.65, maxCoinsPerMinute: 640 },
  // Ten sectors are roughly 250,000; bonuses land in lumps, so the head
  // start is generous.
  scoring: {
    maxScore: 100_000_000,
    maxScorePerSecond: 4000,
    scoreGrace: 100_000,
    maxPickups: 100_000,
  },
  achievements: [
    achievement(
      'first-field',
      'Field Cleared',
      'Clear your first sector.',
      '☄️',
      'progression',
      'ast_waves',
      1,
      50
    ),
    achievement(
      'rockbreaker',
      'Rockbreaker',
      'Break 100 rocks in one run.',
      '🪨',
      'gameplay',
      'ast_rocks',
      100,
      150
    ),
    achievement(
      'saucers',
      'Saucer Scrapper',
      'Down 5 saucers in one run.',
      '🛸',
      'gameplay',
      'ast_saucers',
      5,
      150
    ),
    achievement(
      'hunter',
      'Hunted The Hunter',
      'Down a hunter saucer.',
      '🎯',
      'skill',
      'ast_hunters',
      1,
      200
    ),
    achievement(
      'chain',
      'Chain Reaction',
      'Reach a chain of 15 kills.',
      '⛓️',
      'skill',
      'ast_combo',
      15,
      150
    ),
    achievement(
      'clean',
      'Untouched',
      'Clear 3 sectors in one run without losing a ship in them.',
      '✨',
      'skill',
      'ast_flawless',
      3,
      200
    ),
    achievement(
      'refit',
      'Refitted',
      'Fit 5 upgrades in one run.',
      '🔧',
      'collection',
      'ast_upgrades',
      5,
      100
    ),
    achievement(
      'monolith',
      'Stone Cutter',
      'Break a monolith.',
      '🗿',
      'progression',
      'ast_monoliths',
      1,
      200
    ),
    achievement(
      'deep',
      'Deep Survey',
      'Reach sector 10.',
      '🧭',
      'progression',
      'ast_sector',
      10,
      250
    ),
    achievement(
      'mothership',
      'Mothership Down',
      'Destroy a mothership.',
      '💥',
      'skill',
      'ast_motherships',
      1,
      500
    ),
  ],
};
