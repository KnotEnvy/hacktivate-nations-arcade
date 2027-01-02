import type { GameDefinition } from '@/games/shared/definition';

// Achievements for this cabinet live in data/Achievements.
export const definition: GameDefinition = {
  id: 'bubble',
  controls: [
    {
      action: 'Aim',
      keys: 'Mouse, or Left/Right (Shift for fine)',
      touch: 'Drag on the tank',
    },
    { action: 'Fire', keys: 'Click, Space or Up', touch: 'Lift your finger' },
    { action: 'Swap', keys: 'Down, S or right-click', touch: 'Tap the dish' },
    {
      action: 'Call off a shot',
      keys: 'Drag below the wand',
      touch: 'Drag below the wand',
    },
  ],
  touch: 'native',
  upright: true,
  showsScore: true,
  gamepad: {
    1: 'KeyX',
    2: 'KeyX',
    3: 'KeyX',
    4: 'ShiftLeft',
    5: 'ShiftLeft',
  },
  save: true,
  // Scores reach the hundreds of thousands.
  payout: { scorePerCoin: 230, coinsPerPickup: 10, maxCoinsPerMinute: 420 },
  scoring: {
    maxScore: 20_000_000,
    maxScorePerSecond: 6_000,
    scoreGrace: 150_000,
    maxPickups: 0,
    metrics: {
      bubbles_popped: 100_000,
      cascade_pops: 100_000,
      powerups_used: 2_000,
      shots_total: 20_000,
      shots_hit: 20_000,
      accuracy: 100,
      max_combo: 5_000,
      max_chain: 5_000,
      max_fever: 5,
      perfect_clears: 1_000,
    },
  },
};
