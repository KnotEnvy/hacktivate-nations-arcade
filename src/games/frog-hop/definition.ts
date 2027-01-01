import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'frog-hop';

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
  controls: [
    { action: 'Hop', keys: 'Arrows or WASD', touch: 'Swipe' },
    { action: 'Hop forward', keys: 'Up, W or click', touch: 'Tap' },
    { action: 'Skip the score card', keys: 'Space or an arrow', touch: 'Tap' },
    { action: 'Gamepad', keys: 'D-pad or left stick' },
  ],
  touch: 'native',
  // The pond fills an upright phone with taller rows; the rules are unchanged.
  upright: true,
  showsScore: true,
  payout: { scorePerCoin: 8, coinsPerPickup: 10, maxCoinsPerMinute: 640 },
  // A very good lap of five places is about 100,000. The limits leave room for
  // many laps and for a last-second cove worth several thousand.
  scoring: {
    maxScore: 5_000_000,
    maxScorePerSecond: 2500,
    scoreGrace: 10_000,
    maxPickups: 5000,
    metrics: {
      roundsCompleted: 1000,
      maxRound: 1001,
      frogsRescued: 5000,
      coinsCollected: 5000,
      powerupsUsed: 5000,
      perfectRounds: 1000,
      closeCallCount: 100_000,
      fliesCaught: 5000,
      froglingsRescued: 5000,
      hopStreak: 5000,
      heronDodges: 20_000,
      starsEarned: 3000,
    },
  },
  achievements: [
    achievement('first-home', 'Home Dry', 'Bring a frog home to a cove.', '🐸', 'gameplay', 'frogsRescued', 1, 50),
    achievement('full-pond', 'Full Pond', 'Fill all five coves of a place.', '🪷', 'progression', 'roundsCompleted', 1, 100),
    achievement('market-night', 'After Dark', 'Cross three places in one run.', '🏮', 'progression', 'roundsCompleted', 3, 200),
    achievement('grand-tour', 'Grand Tour', 'Cross all five places in one run.', '🌙', 'progression', 'roundsCompleted', 5, 400),
    achievement('dry-feet', 'Dry Feet', 'Fill a place without losing a frog.', '✨', 'skill', 'perfectRounds', 1, 150),
    achievement('whisker', 'By a Whisker', 'Make 15 close calls in one run.', '💨', 'skill', 'closeCallCount', 15, 150),
    achievement('fly-supper', 'Fly Supper', 'Catch 5 flies in one run.', '🪰', 'collection', 'fliesCaught', 5, 150),
    achievement('big-sister', 'No Frog Left Behind', 'Rescue 3 froglets in one run.', '🎀', 'collection', 'froglingsRescued', 3, 200),
    achievement('heron', 'Too Quick for the Heron', 'Dodge 5 heron strikes in one run.', '🪶', 'skill', 'heronDodges', 5, 300),
  ],
};
