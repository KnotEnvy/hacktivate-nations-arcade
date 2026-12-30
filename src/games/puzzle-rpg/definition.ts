import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const achievement = (
  id: string,
  title: string,
  description: string,
  type: string,
  value: number,
  reward: number,
  category: Achievement['category'] = 'progression'
): Achievement => ({
  id: `puzzle-rpg-${id}`,
  title,
  description,
  icon: '🏮',
  gameId: 'puzzle-rpg',
  category,
  requirement: { type, value },
  reward,
  unlocked: false,
});

export const definition: GameDefinition = {
  id: 'puzzle-rpg',
  ownTitle: true,
  controls: [
    { action: 'Trace a stroke', keys: 'Space, arrows, Space', touch: 'Drag across runes' },
    { action: 'Corner to corner', keys: 'Q E Z C, or two arrows', touch: 'Drag diagonally' },
    { action: 'Step back', keys: 'Backspace or X', touch: 'Drag back' },
    { action: 'Hero skills', keys: '1 2 3 4', touch: 'Tap the skill' },
    { action: 'Change target', keys: 'T', touch: 'Tap a foe' },
    { action: 'Puzzle undo, reset, hint', keys: 'U, R, H', touch: 'Buttons below' },
    { action: 'Leave a fight or puzzle', keys: 'M', touch: 'Flee or Leave' },
  ],
  touch: 'native',
  upright: true,
  gamepad: { 2: 'KeyU', 3: 'KeyH', 6: 'Digit1', 7: 'Digit2', 10: 'Digit3', 11: 'Digit4' },
  // Points come slowly: a long fight is a few hundred.
  payout: { scorePerCoin: 0.6, coinsPerPickup: 10, maxCoinsPerMinute: 1000 },
  scoring: {
    maxScore: 3_000_000,
    // A boss pays up to 10,000 at once, so the grace covers a lucky first minute.
    maxScorePerSecond: 500,
    scoreGrace: 40_000,
    maxPickups: 300,
  },
  achievements: [
    achievement('first-light', 'First Light', 'Win your first fight.', 'prpg_battles', 1, 20),
    achievement('road-warden', 'Road Warden', 'Win 25 fights.', 'prpg_battles', 25, 120),
    achievement('one-circle', 'One Circle', 'Ring the foes with a single stroke.', 'prpg_rings', 1, 40, 'skill'),
    achievement('circle-master', 'Full Circle', 'Trace 25 rings.', 'prpg_rings', 25, 150, 'skill'),
    achievement('thinker', 'Quiet Thinker', 'Solve 10 room puzzles.', 'prpg_puzzles', 10, 80),
    achievement('every-room', 'Every Room Lit', 'Solve all 33 room puzzles.', 'prpg_puzzles', 33, 400, 'collection'),
    achievement('no-hints', 'Unaided', 'Solve 15 puzzles without a hint.', 'prpg_clean_puzzles', 15, 200, 'skill'),
    achievement('first-beacon', 'The First Beacon', 'Relight the Marsh beacon.', 'prpg_bosses', 1, 60),
    achievement('all-beacons', 'Five Beacons', 'Relight every beacon.', 'prpg_bosses', 5, 500),
    achievement('dawn', 'The Road Is Lit', 'Finish the story.', 'prpg_story', 1, 600),
    achievement('seasoned', 'Seasoned Company', 'Reach party level 12.', 'prpg_max_level', 12, 150),
    achievement('night-stair', 'Night Stair', 'Climb to floor 10 of the endless stair.', 'prpg_tower_floor', 10, 300, 'skill'),
  ],
  save: true,
};
