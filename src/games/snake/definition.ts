import type { GameDefinition } from '@/games/shared/definition';

/**
 * Score limits, from the code.
 *
 *   apples     10 x combo (at most 5) = 50 each; the head takes at most 13
 *              cells a second, so 650/s only if every cell held an apple
 *   coins      25 x 5 = 125 each, one appears every 4s         -> ~31/s
 *   power-ups  30, one appears every 10s                       -> 3/s
 *   survival   pace tier + 1                                   -> 5/s
 *
 * A very good ten-minute run is a few tens of thousands.
 */
export const definition: GameDefinition = {
  id: 'snake',
  ownTitle: true,
  upright: true,
  showsScore: true,
  controls: [{ action: 'Turn', keys: 'Arrows or WASD', touch: 'Swipe' }],
  touch: 'native',
  // Scores are small; the score carries most of the pay.
  payout: { scorePerCoin: 10, coinsPerPickup: 5, maxCoinsPerMinute: 400 },
  scoring: {
    maxScore: 500_000,
    maxScorePerSecond: 700,
    scoreGrace: 1_000,
    maxPickups: 5_000,
    metrics: {
      // The board is 31 x 19 = 589 cells.
      snake_length: 600,
      max_length: 600,
      final_speed: 13,
      food_eaten: 20_000,
      powerupsUsed: 2_000,
      powerupTypesUsed: 5,
      powerup_types: 5,
      maxCombo: 25_000,
      max_combo: 25_000,
      livesRemaining: 3,
      pace_tier: 4,
    },
  },
};
