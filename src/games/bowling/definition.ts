import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const GAME = 'bowling';

/** Additions only: the original bowling achievements live in data/Achievements. */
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
  id: `${GAME}_${slug}`,
  title,
  description,
  icon,
  gameId: GAME,
  category,
  requirement: { type, value },
  reward,
  unlocked: false,
});

export const definition: GameDefinition = {
  id: GAME,
  ownTitle: true,
  upright: true,
  controls: [
    { action: 'Pick stance, aim or hook', keys: 'Up / Down', touch: 'Tap the arrows' },
    { action: 'Adjust it', keys: 'Left / Right', touch: 'Drag the lane or your ball' },
    { action: 'Swing, then throw', keys: 'Space, then Space (or hold and let go)', touch: 'Press BOWL, then tap' },
    { action: 'Change ball', keys: 'B', touch: 'Tap the ball card' },
    { action: 'Back', keys: 'Backspace', touch: 'Back button' },
  ],
  touch: 'native',
  gamepad: { 1: 'Backspace', 3: 'KeyB' },
  // A game scores at most 300, so each pin is about 6 coins.
  payout: { scorePerCoin: 0.17, coinsPerPickup: 2, maxCoinsPerMinute: 500 },
  scoring: {
    maxScore: 300,
    // A perfect game is twelve balls, each a few seconds on the lane.
    maxScorePerSecond: 8,
    scoreGrace: 120,
    maxPickups: 600,
    metrics: {
      totalScore: 300,
      strikes: 12,
      spares: 10,
      gutterBalls: 21,
      maxConsecutiveStrikes: 12,
      cleanFrames: 10,
      isPerfectGame: 1,
      splitsConverted: 10,
      rivalsBeaten: 6,
      leagueChampion: 1,
      trickStars: 36,
      trickCleared: 12,
    },
  },
  achievements: [
    achievement('split_saver', 'Split Saver', 'Convert a split into a spare', '🎳', 'skill', 'splitsConverted', 1, 100),
    achievement('league_win', 'League Night', 'Beat your first rival', '🤝', 'progression', 'rivalsBeaten', 1, 75),
    achievement('league_champion', 'Velvet Dethroned', 'Win the league', '👑', 'progression', 'leagueChampion', 1, 400),
    achievement('trickster', 'Trickster', 'Earn 12 trick shot stars', '🎯', 'skill', 'trickStars', 12, 150),
    achievement('showman', 'Showman', 'Earn 30 trick shot stars', '🌟', 'collection', 'trickStars', 30, 300),
  ],
  save: true,
};
