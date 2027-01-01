import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'block-defense';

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
    {
      action: 'Lay a block',
      keys: 'Click, or arrows then Space',
      touch: 'Drag it on, then tap the tick',
    },
    { action: 'Pick a block', keys: '1-4, E steps', touch: 'Tap the drawer' },
    { action: 'Set a block aside', keys: 'T', touch: 'Tap the dashed slot' },
    { action: 'Turn it', keys: 'R, or right click', touch: 'Tap Turn' },
    { action: 'Towers', keys: 'Click a block, then 1-6', touch: 'Tap a block' },
    { action: 'Upgrade, sell, aim', keys: 'U, I, C, V', touch: 'Tap a tower' },
    { action: 'Start wave', keys: 'G', touch: 'Tap March' },
    { action: 'Undo (between waves)', keys: 'Z', touch: 'Tap Undo' },
    { action: 'Speed, hold', keys: 'F, H', touch: 'Tap the clocks' },
    { action: 'Back', keys: 'X or Backspace', touch: 'Tap the cross' },
  ],
  touch: 'native',
  // Pad: A lays, B backs out, X undoes, Y upgrades or sets a block aside,
  // the left bumper turns and the right one steps through the drawer.
  gamepad: {
    1: 'KeyX',
    2: 'KeyZ',
    3: 'KeyU',
    4: 'KeyQ',
    5: 'KeyE',
    6: 'KeyH',
    7: 'KeyF',
    8: 'KeyG',
  },
  save: true,
  // No ceiling: a run can bank points from an earlier sitting.
  payout: { scorePerCoin: 0.8, coinsPerPickup: 30 },
  // A sheet is worth at most about 7,000, and only improvement is ever banked.
  // Unbanked points can wait in the save, hence the wide grace.
  scoring: {
    maxScore: 500_000,
    maxScorePerSecond: 150,
    scoreGrace: 100_000,
    maxPickups: 90,
    metrics: {
      bd_sheets: 10,
      bd_stars: 90,
      bd_master: 10,
      bd_blueprints: 15,
    },
  },
  achievements: [
    achievement(
      'first-line',
      'First Line Held',
      'Win your first sheet.',
      '🧱',
      'gameplay',
      'bd_sheets',
      1,
      50
    ),
    achievement(
      'fused',
      'Fused',
      'Make your first bastion.',
      '🔩',
      'gameplay',
      'bd_bastions',
      1,
      30
    ),
    achievement(
      'master-mason',
      'Master Mason',
      'Make 60 bastions.',
      '🏰',
      'progression',
      'bd_bastions',
      60,
      150
    ),
    achievement(
      'wound-down',
      'Wound Down',
      'Stop 1,000 wind-up toys.',
      '⚙️',
      'progression',
      'bd_kills',
      1000,
      100
    ),
    achievement(
      'spring-cleaning',
      'Spring Cleaning',
      'Stop 8,000 wind-up toys.',
      '🌀',
      'progression',
      'bd_kills',
      8000,
      250
    ),
    achievement(
      'big-key',
      'The Big Key',
      'Stop a boss.',
      '🗝️',
      'skill',
      'bd_bosses',
      1,
      80
    ),
    achievement(
      'half-desk',
      'Half the Desk',
      'Win 5 different sheets.',
      '📐',
      'progression',
      'bd_sheets',
      5,
      150
    ),
    achievement(
      'full-set',
      'The Full Set',
      'Win all 10 sheets.',
      '📜',
      'collection',
      'bd_sheets',
      10,
      400
    ),
    achievement(
      'gold-leaf',
      'Gold Leaf',
      'Earn 30 stars.',
      '⭐',
      'skill',
      'bd_stars',
      30,
      150
    ),
    achievement(
      'constellation',
      'Constellation',
      'Earn 60 stars.',
      '🌟',
      'skill',
      'bd_stars',
      60,
      300
    ),
    achievement(
      'not-a-scratch',
      'Not a Scratch',
      'Win a sheet without losing health.',
      '🛡️',
      'skill',
      'bd_flawless',
      1,
      120
    ),
    achievement(
      'draughtsman',
      'Draughtsman',
      'Own 5 blueprints.',
      '📏',
      'collection',
      'bd_blueprints',
      5,
      100
    ),
    achievement(
      'master-craft',
      'Master Craft',
      'Win a sheet on Master.',
      '🏅',
      'skill',
      'bd_master',
      1,
      200
    ),
    achievement(
      'grand-master',
      'Grand Master',
      'Win all 10 sheets on Master.',
      '👑',
      'skill',
      'bd_master',
      10,
      500
    ),
    achievement(
      'all-night',
      'All Night Shift',
      'Survive 10 waves past the end.',
      '🌙',
      'skill',
      'bd_endless',
      10,
      200
    ),
  ],
};
