import type { GameDefinition } from '@/games/shared/definition';

/**
 * Score limits, from the code. `score = distance / 10 + bonuses`.
 *
 *   distance   speed < 3.1, 100 units/s per 1x           -> under 31 points/s
 *   clean run  150 per 750 units                         -> under 62 points/s
 *   near miss  40 at most per hazard; hazards arrive at
 *              under 7/s even in a boss volley           -> under 280 points/s
 *   bosses     25 a stomp (0.4s apart), 250 a kill, and
 *              stomped drones at 25                      -> under 90 points/s
 *
 * Pickups: up to 4 a coin, coin showers at 18 coins/s, so 72/s at the very
 * most and nothing like that for long. Each limit is far above a real run.
 */
export const definition: GameDefinition = {
  id: 'runner',
  ownTitle: true,
  upright: true,
  showsScore: true,
  controls: [
    { action: 'Jump (hold to go higher)', keys: 'Space', touch: 'Tap, or JUMP' },
    { action: 'Slide', keys: 'Down or S', touch: 'Hold SLIDE' },
    { action: 'Move', keys: 'Left / Right or A / D', touch: 'Stick' },
    { action: 'Pick a menu item', keys: 'Up / Down, Space', touch: 'Tap it' },
  ],
  // Without the pad a phone could only jump: no slide, and no way to line up
  // a stomp on a boss.
  touch: {
    stick: 'horizontal',
    buttons: [
      { code: 'ArrowDown', label: 'SLIDE' },
      { code: 'Space', label: 'JUMP' },
    ],
  },
  // A jumps (the default), B slides.
  gamepad: { 1: 'ArrowDown' },
  // Coins here are frequent, so each is worth 2.
  payout: { scorePerCoin: 100, coinsPerPickup: 2, maxCoinsPerMinute: 400 },
  scoring: {
    maxScore: 2_000_000,
    maxScorePerSecond: 500,
    scoreGrace: 2_000,
    maxPickups: 200_000,
    metrics: {
      distance: 2_000_000,
      jumps: 20_000,
      powerupsUsed: 5_000,
      powerupTypesUsed: 4,
      powerup_types: 4,
      speed: 3.5,
      max_speed: 3.5,
      combo: 100_000,
      max_combo: 100_000,
      bossesDefeated: 2_000,
      enemiesStomped: 20_000,
      nearMisses: 50_000,
    },
  },
};
