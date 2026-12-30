import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const ID = 'rhythm-challenge';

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
  // Practice, menus and calibration are not a run; a quit after songs is.
  runPhase: game => {
    const { screen } = game as { screen?: { spec?: { kind: string } } };
    return screen?.spec && screen.spec.kind !== 'practice' ? 'play' : 'menu';
  },
  ending: () => 'quit',
  controls: [
    {
      action: 'Strike',
      keys: 'D F J K or arrows (remappable)',
      touch: 'Tap the four pads',
    },
    { action: 'Hold', keys: 'Keep the key down', touch: 'Keep a finger down' },
    { action: 'Slide', keys: 'Press each new lane', touch: 'Drag across' },
    { action: 'Gamepad', keys: 'D-pad left two, face buttons right two' },
    { action: 'Menus', keys: 'Arrows, Enter, Backspace', touch: 'Tap' },
  ],
  touch: 'native',
  upright: true,
  ownEvents: true,
  // The ceiling narrows the gap between easy and hard charts.
  payout: { scorePerCoin: 11.5, coinsPerPickup: 10, maxCoinsPerMinute: 600 },
  // A flawless Hard chart is about 25,000 over 80 seconds or more; a run is
  // any number of songs back to back.
  scoring: {
    maxScore: 5_000_000,
    maxScorePerSecond: 600,
    scoreGrace: 30_000,
    maxPickups: 0,
    metrics: {
      rc_songs_cleared: 9,
      rc_full_combos: 27,
      rc_s_grades: 27,
      rc_all_perfects: 27,
      rc_hard_clears: 9,
      rc_venues_cleared: 3,
      rc_max_combo: 100_000,
      rc_endless_blocks: 10_000,
    },
  },
  achievements: [
    achievement(
      'opening-night',
      'Opening Night',
      'Finish a song.',
      '🎟️',
      'gameplay',
      'rc_songs_cleared',
      1,
      50
    ),
    achievement(
      'whole-crate',
      'The Whole Crate',
      'Finish all nine records.',
      '💿',
      'progression',
      'rc_songs_cleared',
      9,
      200
    ),
    achievement(
      'unbroken',
      'Unbroken',
      'Full combo on any chart.',
      '🔗',
      'skill',
      'rc_full_combos',
      1,
      100
    ),
    achievement(
      'rave-review',
      'Rave Review',
      'Earn an S grade.',
      '📰',
      'skill',
      'rc_s_grades',
      1,
      100
    ),
    achievement(
      'critics-choice',
      "Critics' Choice",
      'Hold an S grade on nine charts.',
      '🏅',
      'skill',
      'rc_s_grades',
      9,
      300
    ),
    achievement(
      'first-pressing',
      'First Pressing',
      'Strike every note of a chart PERFECT.',
      '💎',
      'skill',
      'rc_all_perfects',
      1,
      250
    ),
    achievement(
      'hard-copy',
      'Hard Copy',
      'Finish a song on Hard.',
      '🧱',
      'skill',
      'rc_hard_clears',
      1,
      100
    ),
    achievement(
      'hundred',
      'Hundred in a Row',
      'Reach a 100 combo.',
      '🔥',
      'skill',
      'rc_max_combo',
      100,
      75
    ),
    achievement(
      'wall-of-sound',
      'Wall of Sound',
      'Reach a 300 combo.',
      '🔊',
      'skill',
      'rc_max_combo',
      300,
      200
    ),
    achievement(
      'headliner',
      'Headliner',
      'Clear all three venues on the tour.',
      '🎤',
      'progression',
      'rc_venues_cleared',
      3,
      300
    ),
    achievement(
      'all-nighter',
      'All Nighter',
      'Reach the twelfth block of an endless remix.',
      '🌙',
      'gameplay',
      'rc_endless_blocks',
      12,
      150
    ),
  ],
  save: true,
};
