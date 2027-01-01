import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const GAME = 'mini-golf';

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
    {
      action: 'Aim and power',
      keys: 'Drag back with the mouse',
      touch: 'Drag back on the course',
    },
    { action: 'Putt', keys: 'Release, or Space', touch: 'Let go' },
    { action: 'Turn the aim', keys: 'Left / Right (Shift is fine)', touch: 'Drag around' },
    { action: 'Set power', keys: 'Up / Down', touch: 'Drag further' },
    { action: 'Scorecard', keys: 'C', touch: 'Card button' },
  ],
  touch: 'native',
  // Buttons 0 putts, 3 opens the scorecard; the stick aims and sets power.
  gamepad: { 0: 'Space', 3: 'KeyC' },
  // The ceiling also stops restarting for hole 1 aces.
  payout: { scorePerCoin: 2.5, coinsPerPickup: 3, maxCoinsPerMinute: 500 },
  scoring: {
    // Nine aces and the under-par bonus come to about 4,400.
    maxScore: 5000,
    maxScorePerSecond: 110,
    scoreGrace: 1500,
    maxPickups: 1400,
    metrics: {
      holesCompleted: 9,
      totalStrokes: 72,
      holeInOnes: 9,
      golfBirdies: 9,
      golfGolds: 9,
      golfMedalPoints: 27,
      golfRounds: 1,
      golfUnderPar: 22,
      golfDryRounds: 1,
    },
  },
  achievements: [
    achievement('clubhouse', 'Clubhouse', 'Finish all nine holes', '⛳', 'progression', 'golfRounds', 1, 100),
    achievement('ace', 'Ace', 'Sink a hole in one', '🎯', 'skill', 'holeInOnes', 1, 75),
    achievement('hat_trick', 'Three Aces', 'Three holes in one in a round', '✨', 'skill', 'holeInOnes', 3, 250),
    achievement('under_par', 'Under Par', 'Finish a round under par', '🏌️', 'skill', 'golfUnderPar', 1, 150),
    achievement('scratch', 'Tour Card', 'Finish a round 6 under par', '🏆', 'skill', 'golfUnderPar', 6, 400),
    achievement('gold_rush', 'Gold Rush', 'Five gold medals in a round', '🥇', 'skill', 'golfGolds', 5, 200),
    achievement('dry', 'Dry Feet', 'Finish a round without finding water', '🦆', 'gameplay', 'golfDryRounds', 1, 100),
    achievement('collector', 'Full Cabinet', 'Earn 18 medal points in one round', '🏅', 'progression', 'golfMedalPoints', 18, 150),
  ],
  save: true,
};
