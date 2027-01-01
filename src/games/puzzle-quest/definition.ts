import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

type Entry = [id: string, title: string, description: string, icon: string, metric: string, value: number, reward: number];

// Metric names match the report in PuzzleQuestGame.
const ENTRIES: Entry[] = [
  ['first-binding', 'First Binding', 'Win a battle', '📜', 'battles_won', 1, 50],
  ['chapter-bound', 'Chapter and Verse', 'Bind the first chapter', '📖', 'chapters_cleared', 1, 100],
  ['book-whole', 'The Book Is Whole', 'Complete all four chapters', '📚', 'campaigns_won', 1, 300],
  ['three-callings', 'Three Callings', 'Complete the quest with all three classes', '🎭', 'classes_won', 3, 500],
  ['master-hand', 'Master’s Hand', 'Complete the quest on Master', '👑', 'master_wins', 1, 500],
  ['long-cascade', 'Falling Glass', 'Set off a cascade of five', '🌈', 'best_cascade', 5, 75],
  ['rose-window', 'Rose Window', 'Match five in a line', '🌹', 'roses', 1, 75],
  ['unsaid', 'Unsaid', 'Break five chants in one quest', '🤫', 'interrupts', 5, 150],
  ['unmarked', 'Unmarked Page', 'Win a battle without taking damage', '✨', 'flawless_wins', 1, 150],
  ['deep-margin', 'Deep in the Margin', 'Bind ten beasts in the Endless Margin', '🕯️', 'endless_depth', 10, 250],
];

const achievements: Achievement[] = ENTRIES.map(([id, title, description, icon, type, value, reward]) => ({
  id: `puzzle-quest-${id}`,
  title,
  description,
  icon,
  gameId: 'puzzle-quest',
  category: 'skill',
  requirement: { type, value },
  reward,
  unlocked: false,
}));

export const definition: GameDefinition = {
  id: 'puzzle-quest',
  ownTitle: true,
  controls: [
    { action: 'Swap two panes', keys: 'Arrows, Space on each', touch: 'Drag, or tap both' },
    { action: 'Cast a spell', keys: '1 to 4, then Space on a target', touch: 'Tap its card, then a target' },
    { action: 'Put a spell back', keys: 'X', touch: 'Tap its card again' },
    { action: 'Menus and map', keys: 'Arrows and Space', touch: 'Tap' },
  ],
  touch: 'native',
  upright: true,
  // Pad buttons X, Y and the shoulders cast the four spells; B puts one back.
  gamepad: { 1: 'KeyX', 2: 'Digit1', 3: 'Digit2', 4: 'Digit3', 5: 'Digit4' },
  save: true,
  achievements,
  // Points come slowly: a fight is a few hundred.
  payout: { scorePerCoin: 0.6, coinsPerPickup: 10, maxCoinsPerMinute: 800 },
  scoring: {
    maxScore: 5_000_000,
    maxScorePerSecond: 500,
    scoreGrace: 40_000,
    maxPickups: 500,
    // Quest-long counts, so a resumed quest reports far more than one sitting.
    metrics: {
      battles_won: 2000,
      chapters_cleared: 4,
      campaigns_won: 100_000,
      classes_won: 3,
      best_cascade: 100,
      endless_depth: 2000,
    },
  },
};
