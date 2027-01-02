import type { GameDefinition } from '@/games/shared/definition';

// The game reads drags and taps itself, so it needs no touch pad.
//
// Scoring limits, from constants.ts and BreakoutGame:
//   * a tile breaks for 50, x3 at most (150) and a crack pays 10; a cleared
//     set pays 200 + 50 x level.
//   * a set is 10 columns by at most 8 rows: 80 tiles at 150, a crack on
//     each and a set-30 bonus come to about 14,500 a set, so 2,000,000 is
//     over 130 sets, far past any real run.
//   * rate: six balls at most (MAX_BALLS) at 560 px/s, and BLAST can take a
//     3x3 block at once (1,350). Over a whole run nothing sustains 2,000
//     points a second; the grace covers a burst right after the serve.
//   * pickups: one for every two tiles broken.
export const definition: GameDefinition = {
  id: 'breakout',
  // Readouts above the court and thumb room under it on an upright phone.
  upright: true,
  showsScore: true,
  controls: [
    { action: 'Move', keys: 'Mouse, or arrows / A D', touch: 'Drag' },
    { action: 'Serve', keys: 'Click or Space', touch: 'Tap' },
  ],
  touch: 'native',
  payout: { scorePerCoin: 50, coinsPerPickup: 17, maxCoinsPerMinute: 400 },
  scoring: {
    maxScore: 2_000_000,
    maxScorePerSecond: 2_000,
    scoreGrace: 10_000,
    maxPickups: 20_000,
    metrics: {
      bricks_broken: 40_000,
      total_bricks_broken: 40_000,
      levels_cleared: 1_000,
      max_level: 1_001,
      powerups_collected: 10_000,
      final_lives: 5,
    },
  },
};
