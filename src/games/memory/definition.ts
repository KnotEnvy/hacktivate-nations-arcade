import type { GameDefinition } from '@/games/shared/definition';

// The game reads taps itself, so it needs no touch pad.
//
// Scoring limits, from systems/rules.ts (57 pairs across the five tables):
//   * a match pays 100 + 20 x the matches already in the streak, which
//     carries across tables: at most 37,620 for a flawless night.
//   * par bonuses are 150 x table (2,250) and the time bonus 2 points per
//     second under each clock (870). The ceiling is 40,740.
//   * late in a long streak a pair is worth over 1,000 and can be turned in
//     well under a second, hence the high rate.
//   * pickups are matches. CLASSIC has no clock, so moves and seconds are
//     bounded only by patience.
export const definition: GameDefinition = {
  id: 'memory',
  ownTitle: true,
  upright: true,
  showsScore: true,
  controls: [
    { action: 'Turn a card', keys: 'Click, or arrows and Space', touch: 'Tap' },
    { action: 'Peek (once a table)', keys: 'P', touch: 'Tap PEEK' },
    { action: 'Hint', keys: 'H', touch: 'Tap HINT' },
  ],
  touch: 'native',
  // P is PEEK here, so only Escape pauses.
  pauseKeys: ['Escape'],
  // X peeks and Y hints; A already sends Space, the d-pad the arrows.
  gamepad: { 2: 'KeyP', 3: 'KeyH' },
  payout: { scorePerCoin: 50, coinsPerPickup: 20, maxCoinsPerMinute: 400 },
  scoring: {
    maxScore: 45_000,
    maxScorePerSecond: 2_000,
    scoreGrace: 5_000,
    maxPickups: 100,
    metrics: {
      matches_made: 100,
      levels_completed: 5,
      perfect_levels: 5,
      fast_tables: 5,
      fast_completion: 30,
      max_streak: 100,
      total_moves: 100_000,
      completion_time: 100_000,
    },
  },
};
