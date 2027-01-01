import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const goal = (
  id: string,
  title: string,
  description: string,
  icon: string,
  category: Achievement['category'],
  type: string,
  value: number,
  reward: number
): Achievement => ({
  id: `battle-arena-${id}`,
  title,
  description,
  icon,
  gameId: 'battle-arena',
  category,
  requirement: { type, value },
  reward,
  unlocked: false,
});

export const definition: GameDefinition = {
  id: 'battle-arena',
  ownTitle: true,
  upright: true,
  controls: [
    { action: 'Move', keys: 'WASD / arrows', touch: 'Stick' },
    { action: 'Attack', keys: 'J, Z or left click', touch: 'Hit' },
    { action: 'Heavy (hold)', keys: 'K, X or right click', touch: 'Heavy' },
    { action: 'Dodge', keys: 'Space or Shift', touch: 'Dodge' },
    { action: 'Parry', keys: 'L or C', touch: 'Parry' },
    { action: 'Signature', keys: 'E, V or I', touch: 'Sig' },
    { action: 'Lock target', keys: 'Q', touch: 'Automatic' },
    { action: 'Menus', keys: 'Arrows and Enter', touch: 'Tap' },
  ],
  touch: {
    stick: 'full',
    buttons: [
      { code: 'KeyJ', label: 'Hit' },
      { code: 'KeyK', label: 'Heavy' },
      { code: 'Space', label: 'Dodge' },
      { code: 'KeyL', label: 'Parry' },
      { code: 'KeyE', label: 'Sig' },
    ],
  },
  payout: { scorePerCoin: 15, coinsPerPickup: 10, maxCoinsPerMinute: 1000 },
  // Survival has no end, so the ceilings sit far above any honest run.
  scoring: {
    maxScore: 20_000_000,
    maxScorePerSecond: 4000,
    scoreGrace: 8000,
    maxPickups: 500,
    metrics: {
      arenaBoutsWon: 2000,
      arenaKos: 8000,
      arenaParries: 30000,
      arenaPeakFavour: 100,
      arenaChampions: 500,
      arenaBiggestMelee: 7,
      arenaFlawless: 2000,
      arenaGauntletClears: 1,
      arenaTournamentWins: 1,
      arenaSurvivalKos: 8000,
      arenaFightersWon: 6,
      arenaTrials: 12,
    },
  },
  achievements: [
    goal(
      'first-bout',
      'First Sand',
      'Win a bout in the colosseum',
      '🏟️',
      'gameplay',
      'arenaBoutsWon',
      1,
      50
    ),
    goal(
      'parry-master',
      'Read Like a Book',
      'Parry 10 blows in one run',
      '🛡️',
      'skill',
      'arenaParries',
      10,
      150
    ),
    goal(
      'crowd-darling',
      'Crowd Darling',
      'Fill the crowd favour meter',
      '🎭',
      'skill',
      'arenaPeakFavour',
      100,
      150
    ),
    goal(
      'champion-slayer',
      'Giant Among Sand',
      'Fell a champion',
      '👑',
      'progression',
      'arenaChampions',
      1,
      200
    ),
    goal(
      'grand-melee',
      'Last of Eight',
      'Win a melee against seven rivals',
      '⚔️',
      'skill',
      'arenaBiggestMelee',
      7,
      250
    ),
    goal(
      'gauntlet',
      'Sun-Crowned',
      'Clear the gauntlet',
      '☀️',
      'progression',
      'arenaGauntletClears',
      1,
      400
    ),
    goal(
      'tournament',
      'Bracket Breaker',
      'Win the tournament',
      '🏆',
      'progression',
      'arenaTournamentWins',
      1,
      300
    ),
    goal(
      'survivor',
      'Still Standing',
      'Fell 30 rivals in one survival run',
      '⏳',
      'skill',
      'arenaSurvivalKos',
      30,
      300
    ),
    goal(
      'roster',
      'Many Hands',
      'Win bouts with four different fighters',
      '🎽',
      'collection',
      'arenaFightersWon',
      4,
      200
    ),
    goal(
      'untouched',
      'Untouched',
      'Win a bout without being hit',
      '🪶',
      'skill',
      'arenaFlawless',
      1,
      150
    ),
    goal(
      'first-lesson',
      'First Lesson',
      'Pass a trial',
      '📜',
      'gameplay',
      'arenaTrials',
      1,
      50
    ),
    goal(
      'drillmaster',
      'Drillmaster',
      'Pass all twelve trials',
      '🎓',
      'skill',
      'arenaTrials',
      12,
      300
    ),
  ],
  save: true,
};
