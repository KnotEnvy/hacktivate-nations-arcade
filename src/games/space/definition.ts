import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'space';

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
    { action: 'Fly', keys: 'Arrows or WASD', touch: 'Drag, or the stick' },
    { action: 'Fire', keys: 'Hold Space, J or Z', touch: 'Automatic' },
    { action: 'Bomb', keys: 'B', touch: 'Bomb, or tap a second finger' },
    { action: 'Hangar', keys: 'Arrows, Space; X to launch', touch: 'Tap' },
    { action: 'Gamepad', keys: 'Stick to fly, A fire, B bomb' },
  ],
  touch: {
    stick: 'full',
    buttons: [{ code: 'KeyB', label: 'Bomb' }],
  },
  // Escape leaves the hangar, so only P pauses.
  pauseKeys: ['KeyP'],
  gamepad: { 1: 'KeyB', 3: 'KeyB', 5: 'KeyB' },
  payout: { scorePerCoin: 300, coinsPerPickup: 1.2, maxCoinsPerMinute: 640 },
  // A clean first stage is about 120,000 in two and a half minutes; a
  // flagship bounty lands all at once, hence the generous head start.
  scoring: {
    maxScore: 100_000_000,
    maxScorePerSecond: 5000,
    scoreGrace: 150_000,
    maxPickups: 100_000,
    metrics: { space_wingmen: 2 },
  },
  achievements: [
    achievement(
      'wingmen',
      'Tight Formation',
      'Fly with two wingmen at once.',
      '🛩️',
      'collection',
      'space_wingmen',
      2,
      100
    ),
    achievement(
      'flawless',
      'Not A Scratch',
      'Finish a stage without losing any hull, flagship included.',
      '🛡️',
      'skill',
      'space_flawless',
      1,
      250
    ),
    achievement(
      'tour',
      'Full Tour',
      'Clear all four stages in one run.',
      '🎖️',
      'progression',
      'space_tour',
      4,
      500
    ),
  ],
};
