import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'speed-racer';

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
  upright: true,
  showsScore: true,
  controls: [
    { action: 'Steer', keys: 'Left/Right or A/D', touch: 'Stick' },
    { action: 'Fire guns', keys: 'Space', touch: 'Hold Fire' },
    { action: 'Drift for turbo', keys: 'C or Shift while steering', touch: 'Hold Drift while steering' },
    { action: 'Nitro', keys: 'X', touch: 'Boost' },
    { action: 'Special weapon', keys: 'Q, E or Z', touch: 'Weapon' },
    { action: 'Faster / brake', keys: 'Up / Down', touch: 'The car drives itself' },
  ],
  touch: {
    stick: 'horizontal',
    buttons: [
      { code: 'Space', label: 'Fire' },
      { code: 'KeyC', label: 'Drift' },
      { code: 'KeyX', label: 'Boost' },
      { code: 'KeyQ', label: 'Weapon' },
    ],
  },
  gamepad: { 5: 'KeyC', 6: 'ArrowDown', 7: 'ArrowUp' },
  payout: { scorePerCoin: 100, coinsPerPickup: 10, maxCoinsPerMinute: 640 },
  scoring: {
    maxScore: 3_000_000,
    maxScorePerSecond: 2500,
    scoreGrace: 30_000,
    maxPickups: 3000,
    metrics: {
      distance: 1_000_000,
      pacifist_distance: 1_000_000,
      speed: 700,
      max_speed: 700,
      combo: 5,
      max_combo: 5,
      powerups_used: 2000,
      enemies_destroyed: 5000,
      civilians_lost: 1000,
      van_pickups: 1000,
      sections_cleared: 1000,
      perfect_sections: 1000,
      choppers_killed: 1000,
      unique_sections_visited: 7,
      shots_fired: 200_000,
      rivals_beaten: 1000,
      nox_beaten: 200,
      big_drifts: 5000,
    },
  },
  achievements: [
    achievement('rival', 'Settled Score', 'Knock a rival out of the race.', '🏁', 'progression', 'rivals_beaten', 1, 100),
    achievement('nox', 'End of the Road', 'Beat Nox on Frost Pass.', '👑', 'skill', 'nox_beaten', 1, 250),
    achievement('drift', 'Sideways Saint', 'Release five full-charge drifts in one run.', '🌀', 'skill', 'big_drifts', 5, 75),
  ],
};
