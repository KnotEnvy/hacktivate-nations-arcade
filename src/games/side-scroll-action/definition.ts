import type { GameDefinition } from '@/games/shared/definition';
import type { Achievement } from '@/services/AchievementService';

const GAME = 'side-scroll-action';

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
  id: `${GAME}-${slug}`,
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
  showsScore: true,
  controls: [
    { action: 'Move and aim', keys: 'A D / W S or arrows', touch: 'Stick' },
    { action: 'Jump (hold for height)', keys: 'Space or Z', touch: 'Jump' },
    { action: 'Fire', keys: 'J or X', touch: 'Fire, or auto-fire assist' },
    { action: 'Dash', keys: 'L or C', touch: 'Dash' },
    { action: 'Melee and parry', keys: 'K or V', touch: 'Hit' },
    { action: 'Swap weapon', keys: 'Q or E', touch: 'Swap' },
    { action: 'Lock aim (stand still)', keys: 'F or I', touch: 'Lock' },
    { action: 'Drop through a ledge', keys: 'Down + Jump', touch: 'Stick down + Jump' },
  ],
  touch: {
    stick: 'full',
    buttons: [
      { code: 'KeyX', label: 'Fire' },
      { code: 'Space', label: 'Jump' },
      { code: 'KeyC', label: 'Dash' },
      { code: 'KeyV', label: 'Hit' },
      { code: 'KeyQ', label: 'Swap' },
      { code: 'KeyF', label: 'Lock' },
    ],
  },
  // Face buttons: jump, dash, fire, melee; shoulders swap and lock.
  gamepad: { 0: 'Space', 1: 'KeyC', 2: 'KeyX', 3: 'KeyV', 4: 'KeyQ', 5: 'KeyF', 7: 'KeyX' },
  payout: { scorePerCoin: 5.5, coinsPerPickup: 10, maxCoinsPerMinute: 1000 },
  scoring: {
    // A four-stage Ironline run with long chains stays well under this.
    maxScore: 600000,
    maxScorePerSecond: 900,
    scoreGrace: 60000,
    maxPickups: 60,
    metrics: {
      rustline_stages: 4,
      rustline_bosses: 8,
      rustline_flawless: 8,
      rustline_parries: 2000,
      rustline_tags: 60,
      rustline_chain: 1000,
      rustline_campaign: 1,
      rustline_rush: 1,
      rustline_ironline: 4,
      max_combo: 1000,
    },
  },
  achievements: [
    achievement('first-stage', 'Out of the Yard', 'Clear a stage of the line', '🚂', 'progression', 'rustline_stages', 1, 100),
    achievement('breaker', 'Iron Breaker', 'Beat four bosses in one run', '🔨', 'gameplay', 'rustline_bosses', 4, 150),
    achievement('parry', 'Return to Sender', 'Parry 15 shots in one run', '🔁', 'skill', 'rustline_parries', 15, 100),
    achievement('chain', 'Chain Gang', 'Build a chain of 20', '⛓️', 'skill', 'rustline_chain', 20, 100),
    achievement('flawless', 'Not a Scratch', 'Beat a boss without being hit', '🛡️', 'skill', 'rustline_flawless', 1, 200),
    achievement('campaign', 'End of the Line', 'Clear all four stages in one run', '🏁', 'progression', 'rustline_campaign', 1, 400),
    achievement('rush', 'Eight Straight', 'Finish Boss Rush', '⚙️', 'skill', 'rustline_rush', 1, 400),
    achievement('ironline', 'Ironline', 'Clear a stage on Ironline', '🔥', 'skill', 'rustline_ironline', 1, 250),
  ],
  save: true,
};
