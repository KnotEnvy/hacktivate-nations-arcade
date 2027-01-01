import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

type Entry = [
  id: string,
  title: string,
  description: string,
  icon: string,
  category: Achievement['category'],
  metric: string,
  value: number,
  reward: number,
];

// The nine older Block Puzzle achievements live in data/Achievements.
const ENTRIES: Entry[] = [
  [
    'first-twist',
    'Slipped In',
    'Turn a piece into a tight slot for a twist',
    '🌀',
    'skill',
    'twists',
    1,
    100,
  ],
  [
    'afterglow',
    'Still Glowing',
    'Keep the afterglow through three special clears',
    '🪔',
    'skill',
    'afterglow_best',
    3,
    200,
  ],
  [
    'clean-glass',
    'Clean Glass',
    'Empty the whole well',
    '✨',
    'skill',
    'perfect_clears',
    1,
    250,
  ],
  [
    'sprint',
    'Forty Panes',
    'Finish a 40 row sprint',
    '🏁',
    'gameplay',
    'sprint_finished',
    1,
    100,
  ],
  [
    'daily',
    'Today’s Glazier',
    'Clear 20 rows in a daily run',
    '📅',
    'gameplay',
    'daily_lines',
    20,
    100,
  ],
];

const achievements: Achievement[] = ENTRIES.map(
  ([id, title, description, icon, category, type, value, reward]) => ({
    id: `puzzle-${id}`,
    title,
    description,
    icon,
    gameId: 'puzzle',
    category,
    requirement: { type, value },
    reward,
    unlocked: false,
  })
);

export const definition: GameDefinition = {
  id: 'puzzle',
  ownTitle: true,
  controls: [
    {
      action: 'Slide',
      keys: 'Left and Right, or A and D',
      touch: 'Drag sideways',
    },
    { action: 'Turn', keys: 'Up or X, Z turns back', touch: 'Tap' },
    { action: 'Lower', keys: 'Down or S', touch: 'Drag down' },
    { action: 'Drop', keys: 'Space', touch: 'Flick down' },
    { action: 'Hold', keys: 'C or Shift', touch: 'Swipe up' },
    {
      action: 'Change mode',
      keys: 'M, before the first piece lands',
      touch: 'Change mode',
    },
    { action: 'Gamepad', keys: 'A drop, B and X turn, Y or bumpers hold' },
  ],
  touch: 'native',
  gamepad: { 4: 'KeyC', 5: 'KeyC', 8: 'KeyM' },
  save: true,
  upright: true,
  showsScore: true,
  achievements,
  // A good run scores in the hundreds of thousands.
  payout: { scorePerCoin: 900, coinsPerPickup: 14, maxCoinsPerMinute: 420 },
  scoring: {
    // A long climb scores in the millions; these are far above it.
    maxScore: 100_000_000,
    maxScorePerSecond: 200_000,
    scoreGrace: 200_000,
    maxPickups: 20_000,
    metrics: {
      lines_cleared: 20_000,
      puzzle_level: 500,
      tetris_count: 5_000,
      unique_themes: 5,
      max_combo: 2_000,
      twists: 10_000,
      perfect_clears: 2_000,
      afterglow_best: 5_000,
      sprint_finished: 1,
      daily_lines: 2_000,
    },
  },
};
