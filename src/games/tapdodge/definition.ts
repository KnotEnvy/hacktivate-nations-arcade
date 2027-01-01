import type { GameDefinition } from '@/games/shared/definition';

// The game reads taps, drags and swipes itself, so it needs no touch pad.
//
// Scoring limits, per second of play (a slow-motion second moves the road
// less, so it only pays less):
//   * the road pays 20 x fever (at most x3): 60/s.
//   * rows are never closer than 0.55s of road. A gem (250) on every row
//     is 455/s; a coin line (5 x 50) takes over a second.
//   * close passes pay 25 x chain (at most x5) per hazard: two a row, one
//     each side, is 455/s.
//   * the drone's kills (40) add at most 320/s, a cleared RUSH 300 a time.
// All of them at once is under 1,300/s. maxScore is hours of expert play,
// and pickups are bounded by it: a coin is 50 points.
export const definition: GameDefinition = {
  id: 'tapdodge',
  ownTitle: true,
  upright: true,
  showsScore: true,
  controls: [
    {
      action: 'Change lane',
      keys: 'Left / Right or A / D',
      touch: 'Tap a side, or drag',
    },
    { action: 'Jump a LOW beam', keys: 'Up or W', touch: 'Swipe up' },
    { action: 'Duck a HIGH beam', keys: 'Down or S', touch: 'Swipe down' },
  ],
  touch: 'native',
  // A jumps and B ducks; the d-pad and stick already send the arrows.
  gamepad: { 0: 'ArrowUp', 1: 'ArrowDown' },
  payout: { scorePerCoin: 100, coinsPerPickup: 12, maxCoinsPerMinute: 400 },
  scoring: {
    maxScore: 2_000_000,
    maxScorePerSecond: 2_000,
    scoreGrace: 5_000,
    maxPickups: 40_000,
    metrics: {
      // The server's own run cap, four hours.
      survival_time: 14_400,
      // maxScore over what one is worth.
      near_misses: 80_000,
      coins_collected: 40_000,
      gems_collected: 8_000,
      max_combo: 40_000,
      max_near_chain: 5,
      zone_reached: 3,
      max_fever_level: 4,
      // Four hours at one RUSH each 55s and one power-up each 14s.
      rushes_cleared: 500,
      powerupsUsed: 2_000,
      powerupTypesUsed: 5,
      powerup_types: 5,
      // A dodge and its cooldown take 0.7s.
      jumps: 50_000,
    },
  },
};
