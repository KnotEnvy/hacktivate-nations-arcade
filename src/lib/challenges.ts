import { AVAILABLE_GAMES } from '@/data/Games';

/**
 * What a task counts: a number every run reports (score, time, coins), or one
 * of the game's own end-of-run metrics, under the same name.
 */
export const CHALLENGE_METRICS = [
  'score',
  'games_played',
  'time_played',
  'coins_earned',
  'coins_collected',
  'distance',
  'speed',
  'powerups_used',
  'combo',
  'max_combo',
  'enemies_destroyed',
  'van_pickups',
  'sections_cleared',
  'max_length',
  'food_eaten',
  'games_won',
  'cells_cleared',
  'bricks_broken',
  'powerups_collected',
  'levels_completed',
  'matches_made',
  'survival_time',
  'lines_cleared',
  'tetris_count',
  'levels_cleared',
  'gems_cleared',
  'height_reached',
  'perfect_streak',
  'holesCompleted',
  'golfBirdies',
  'bubbles_popped',
  'totalScore',
  'strikes',
  'waves_completed',
  'ast_rocks',
  'ast_waves',
  'frogsRescued',
  'closeCallCount',
  'run_gems',
  'guards_defeated',
  'depth',
  'enemies_slain',
  'ih_wins',
  'ih_goals',
  'rustline_bosses',
  'arenaBoutsWon',
  'arenaParries',
  'rc_max_combo',
] as const;

export type ChallengeMetric = (typeof CHALLENGE_METRICS)[number];

export type ChallengeAggregation = 'sum' | 'max' | 'count';

export interface ChallengeRequirement {
  metric: ChallengeMetric;
  aggregation: ChallengeAggregation;
}

export interface ChallengeTemplate {
  templateId: string;
  title: string;
  description: string;
  type: 'daily' | 'weekly';
  gameId?: string;
  target: number;
  reward: number;
  requirement: ChallengeRequirement;
}

/** How many challenges a day offers, and so how many it can pay. */
export const DAILY_CHALLENGE_COUNT = 3;


/** The daily coin multiplier applies once a full set is complete. */
export const isDailyMultiplierActive = (
  challenges: ReadonlyArray<{ type: string; progress: number; target: number }>
): boolean => {
  const daily = challenges.filter(challenge => challenge.type === 'daily');
  return (
    daily.length >= DAILY_CHALLENGE_COUNT &&
    daily.every(challenge => challenge.progress >= challenge.target)
  );
};

type TaskRow = [
  templateId: string,
  title: string,
  description: string,
  metric: ChallengeMetric,
  aggregation: ChallengeAggregation,
  target: number,
  reward: number,
];

const gameTasks = (gameId: string, rows: TaskRow[]): ChallengeTemplate[] =>
  rows.map(([templateId, title, description, metric, aggregation, target, reward]) => ({
    templateId,
    title,
    description,
    type: 'daily',
    gameId,
    target,
    reward,
    requirement: { metric, aggregation },
  }));

export const DAILY_CHALLENGE_TEMPLATES: ReadonlyArray<ChallengeTemplate> = [
  {
    templateId: 'runner_speed_demon',
    title: 'Speed Demon',
    description: 'Reach 2x speed in Endless Runner',
    type: 'daily',
    gameId: 'runner',
    target: 2,
    reward: 200,
    requirement: { metric: 'speed', aggregation: 'max' },
  },
  {
    templateId: 'runner_coin_collector',
    title: 'Coin Collector',
    description: 'Collect 50 coins in a single run',
    type: 'daily',
    gameId: 'runner',
    target: 50,
    reward: 300,
    requirement: { metric: 'coins_collected', aggregation: 'max' },
  },
  {
    templateId: 'runner_marathon',
    title: 'Marathon Runner',
    description: 'Run 1000 meters in Endless Runner',
    type: 'daily',
    gameId: 'runner',
    target: 1000,
    reward: 400,
    requirement: { metric: 'distance', aggregation: 'max' },
  },
  {
    templateId: 'runner_power_player',
    title: 'Power Player',
    description: 'Use 2 power-ups in one run',
    type: 'daily',
    gameId: 'runner',
    target: 2,
    reward: 250,
    requirement: { metric: 'powerups_used', aggregation: 'max' },
  },
  {
    templateId: 'runner_combo_master',
    title: 'Combo Master',
    description: 'Achieve a 10x coin combo',
    type: 'daily',
    gameId: 'runner',
    target: 10,
    reward: 350,
    requirement: { metric: 'combo', aggregation: 'max' },
  },
  {
    templateId: 'cross_daily_grind',
    title: 'Daily Grind',
    description: 'Play any game 3 times',
    type: 'daily',
    target: 3,
    reward: 150,
    requirement: { metric: 'games_played', aggregation: 'count' },
  },
  {
    templateId: 'cross_coin_hunter',
    title: 'Coin Hunter',
    description: 'Earn 500 coins from any source',
    type: 'daily',
    target: 500,
    reward: 100,
    requirement: { metric: 'coins_earned', aggregation: 'sum' },
  },
  {
    templateId: 'cross_high_scorer',
    title: 'High Scorer',
    description: 'Score 5000 points in any game',
    type: 'daily',
    target: 5000,
    reward: 200,
    requirement: { metric: 'score', aggregation: 'max' },
  },
  {
    templateId: 'cross_persistent_player',
    title: 'Persistent Player',
    description: 'Play for 10 minutes total',
    type: 'daily',
    target: 600,
    reward: 180,
    requirement: { metric: 'time_played', aggregation: 'sum' },
  },
  // ===== Speed Racer =====
  {
    templateId: 'speedracer_distance_haul',
    title: 'Long Haul',
    description: 'Travel 5,000m in a single Coastline Turbo run',
    type: 'daily',
    gameId: 'speed-racer',
    target: 5000,
    reward: 250,
    requirement: { metric: 'distance', aggregation: 'max' },
  },
  {
    templateId: 'speedracer_demolisher',
    title: 'Demolisher',
    description: 'Destroy 20 enemies in a single Coastline Turbo run',
    type: 'daily',
    gameId: 'speed-racer',
    target: 20,
    reward: 300,
    requirement: { metric: 'enemies_destroyed', aggregation: 'max' },
  },
  {
    templateId: 'speedracer_top_speed',
    title: 'Pedal to the Metal',
    description: 'Reach top speed in Coastline Turbo',
    type: 'daily',
    gameId: 'speed-racer',
    target: 640,
    reward: 150,
    requirement: { metric: 'speed', aggregation: 'max' },
  },
  {
    templateId: 'speedracer_bridge_burner',
    title: 'Section Hopper',
    description: 'Clear 3 sections in one Coastline Turbo run',
    type: 'daily',
    gameId: 'speed-racer',
    target: 3,
    reward: 350,
    requirement: { metric: 'sections_cleared', aggregation: 'max' },
  },
  {
    templateId: 'speedracer_quartermaster',
    title: 'Quartermaster',
    description: 'Dock with 2 weapon vans in one run',
    type: 'daily',
    gameId: 'speed-racer',
    target: 2,
    reward: 200,
    requirement: { metric: 'van_pickups', aggregation: 'max' },
  },
  {
    templateId: 'speedracer_combo_chain',
    title: 'Chain Reaction',
    description: 'Reach a x4 combo in Coastline Turbo',
    type: 'daily',
    gameId: 'speed-racer',
    target: 4,
    reward: 200,
    requirement: { metric: 'combo', aggregation: 'max' },
  },
  // ===== Every other game =====
  // Targets are for one run or a short sitting by an average player.
  ...gameTasks('snake', [
    ['snake_long_body', 'Long Body', 'Grow to 15 segments in one Snake run', 'max_length', 'max', 15, 250],
    ['snake_feast', 'Feast', 'Eat 30 pieces of food in Snake', 'food_eaten', 'sum', 30, 200],
  ]),
  ...gameTasks('minesweeper', [
    ['minesweeper_clear', 'All Clear', 'Win a game of Minesweeper', 'games_won', 'max', 1, 250],
    ['minesweeper_digger', 'Careful Steps', 'Open 150 squares in Minesweeper', 'cells_cleared', 'sum', 150, 200],
  ]),
  ...gameTasks('breakout', [
    ['breakout_bricks', 'Demolition', 'Break 60 bricks in Neon Bricks', 'bricks_broken', 'sum', 60, 200],
    ['breakout_catcher', 'Safe Hands', 'Catch 5 power-ups in Neon Bricks', 'powerups_collected', 'sum', 5, 200],
  ]),
  ...gameTasks('memory', [
    ['memory_tables', 'Table Turner', 'Clear 3 tables in one Memory Match run', 'levels_completed', 'max', 3, 250],
    ['memory_pairs', 'Good Recall', 'Find 30 pairs in Memory Match', 'matches_made', 'sum', 30, 200],
  ]),
  ...gameTasks('tapdodge', [
    ['tapdodge_survivor', 'Stay Alive', 'Survive 60 seconds in one Tap Dodge run', 'survival_time', 'max', 60, 250],
    ['tapdodge_collector', 'Magpie', 'Pick up 30 coins or gems in Tap Dodge', 'coins_collected', 'sum', 30, 200],
  ]),
  ...gameTasks('puzzle', [
    ['block_lines', 'Line Up', 'Clear 20 lines in one Block Puzzle run', 'lines_cleared', 'max', 20, 250],
    ['block_quad', 'Four at Once', 'Clear four lines at once in Block Puzzle', 'tetris_count', 'max', 1, 300],
  ]),
  ...gameTasks('color-drop', [
    ['colordrop_levels', 'Moving Up', 'Clear 2 levels in one Color Drop run', 'levels_cleared', 'max', 2, 250],
    ['colordrop_gems', 'Gem Sweep', 'Clear 300 gems in Color Drop', 'gems_cleared', 'sum', 300, 200],
  ]),
  ...gameTasks('tower-builder', [
    ['tower_height', 'Skyline', 'Build 14 floors in one Tower Builder run', 'height_reached', 'max', 14, 250],
    ['tower_steady', 'Steady Crane', 'Land 3 perfect floors in a row in Tower Builder', 'perfect_streak', 'max', 3, 200],
  ]),
  ...gameTasks('mini-golf', [
    ['golf_round', 'The Full Nine', 'Finish all nine holes in one Mini Golf round', 'holesCompleted', 'max', 9, 200],
    ['golf_birdies', 'Under Par', 'Beat par on 2 holes in one Mini Golf round', 'golfBirdies', 'max', 2, 300],
  ]),
  ...gameTasks('bubble', [
    ['bubble_popper', 'Popper', 'Pop 150 bubbles in one Bubble Pop run', 'bubbles_popped', 'max', 150, 250],
    ['bubble_combo', 'On a Roll', 'Reach a 5x combo in Bubble Pop', 'max_combo', 'max', 5, 200],
  ]),
  ...gameTasks('bowling', [
    ['bowling_century', 'Century', 'Bowl 100 or more in one Retro Strike match', 'totalScore', 'max', 100, 250],
    ['bowling_strikes', 'Strike Out', 'Roll 3 strikes in Retro Strike', 'strikes', 'sum', 3, 200],
  ]),
  ...gameTasks('space', [
    ['space_hunter', 'Clear Skies', 'Destroy 40 enemies in one Space Shooter run', 'enemies_destroyed', 'max', 40, 250],
    ['space_waves', 'Hold the Line', 'Clear 2 waves in one Space Shooter run', 'waves_completed', 'max', 2, 250],
  ]),
  ...gameTasks('asteroids', [
    ['asteroids_rocks', 'Rock Breaker', 'Break 40 rocks in one Rockfall run', 'ast_rocks', 'max', 40, 250],
    ['asteroids_sectors', 'Deeper Out', 'Clear 2 sectors in one Rockfall run', 'ast_waves', 'max', 2, 300],
  ]),
  ...gameTasks('frog-hop', [
    ['frog_rescue', 'Home Safe', 'Bring 4 frogs home in one Frog Hop run', 'frogsRescued', 'max', 4, 250],
    ['frog_close', 'Close Shave', 'Make 5 close calls in Frog Hop', 'closeCallCount', 'sum', 5, 200],
  ]),
  ...gameTasks('platform-adventure', [
    ['caverns_gems', 'Gem Hunter', 'Collect 15 gems in one Crystal Caverns run', 'run_gems', 'max', 15, 250],
    ['caverns_guards', 'Blade Work', 'Defeat 3 guards in one Crystal Caverns run', 'guards_defeated', 'max', 3, 300],
  ]),
  ...gameTasks('dungeon-crawl', [
    ['dungeon_depth', 'Going Down', 'Reach floor 3 in one Dungeon Crawl run', 'depth', 'max', 3, 300],
    ['dungeon_slayer', 'Monster Hunter', 'Slay 30 enemies in Dungeon Crawl', 'enemies_slain', 'sum', 30, 250],
  ]),
  // Target Shooter only scores a drill you better, so its task counts time.
  ...gameTasks('target-shooter', [
    ['shooter_practice', 'Range Day', 'Spend 5 minutes in Target Shooter', 'time_played', 'sum', 300, 200],
  ]),
  ...gameTasks('puzzle-quest', [
    ['quest_score', 'Good Fight', 'Score 1,200 in one sitting of The Gilded Psalter', 'score', 'max', 1200, 250],
    ['quest_time', 'On the Road', 'Play The Gilded Psalter for 10 minutes', 'time_played', 'sum', 600, 200],
  ]),
  ...gameTasks('ice-hockey', [
    ['hockey_win', 'Two Points', 'Win an Ice Hockey match', 'ih_wins', 'max', 1, 300],
    ['hockey_goals', 'Lamp Lighter', 'Score 2 goals in one Ice Hockey match', 'ih_goals', 'max', 2, 250],
  ]),
  // Block Defense only scores a sheet you better, so its task counts time.
  ...gameTasks('block-defense', [
    ['defense_watch', 'Night Watch', 'Play Block Defense for 8 minutes', 'time_played', 'sum', 480, 250],
  ]),
  ...gameTasks('side-scroll-action', [
    ['rustline_boss', 'Boss Down', 'Beat a boss in one Side-Scroll Action run', 'rustline_bosses', 'max', 1, 300],
    ['rustline_score', 'Full Steam', 'Score 5,000 in one Side-Scroll Action run', 'score', 'max', 5000, 250],
  ]),
  ...gameTasks('sim-farm', [
    ['farm_time', 'Field Hand', 'Work your farm in Sim Farm for 8 minutes', 'time_played', 'sum', 480, 200],
    ['farm_score', 'Market Day', 'Score 800 in one Sim Farm sitting', 'score', 'max', 800, 250],
  ]),
  ...gameTasks('battle-arena', [
    ['arena_bouts', 'On the Sand', 'Win 3 bouts in one Battle Arena run', 'arenaBoutsWon', 'max', 3, 300],
    ['arena_parry', 'Turned Aside', 'Parry 5 blows in one Battle Arena run', 'arenaParries', 'max', 5, 250],
  ]),
  ...gameTasks('puzzle-rpg', [
    ['rpg_score', 'Bright Road', 'Score 1,500 in one Puzzle RPG sitting', 'score', 'max', 1500, 250],
    ['rpg_time', 'Long March', 'Play Puzzle RPG for 10 minutes', 'time_played', 'sum', 600, 200],
  ]),
  ...gameTasks('rhythm-challenge', [
    ['rhythm_combo', 'In the Groove', 'Reach a 40-note combo in Rhythm Challenge', 'rc_max_combo', 'max', 40, 250],
    ['rhythm_score', 'Encore', 'Score 8,000 in one Rhythm Challenge session', 'score', 'max', 8000, 200],
  ]),
];

const DAILY_TEMPLATE_LOOKUP = new Map(
  DAILY_CHALLENGE_TEMPLATES.map(template => [template.templateId, template])
);

const normalizeMetricValue = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.floor(value));
};

export const createDailyChallengeId = (dateKey: string, templateId: string): string =>
  `daily-${dateKey}-${templateId}`;

export const getChallengeTemplateId = (challengeId: string): string => {
  if (!challengeId.startsWith('daily-')) {
    return challengeId;
  }

  return challengeId.split('-').slice(4).join('-');
};

export const getChallengeTemplate = (challengeId: string): ChallengeTemplate | null =>
  DAILY_TEMPLATE_LOOKUP.get(getChallengeTemplateId(challengeId)) ?? null;

export const getDailyChallengeExpiresAt = (challengeId: string): string | null => {
  const match = /^daily-(\d{4})-(\d{2})-(\d{2})-/.exec(challengeId);
  if (!match) {
    return null;
  }

  const [, year, month, day] = match.map(Number);
  const start = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC rolls impossible dates over (month 99 lands years ahead).
  if (start.getUTCMonth() !== month - 1 || start.getUTCDate() !== day) {
    return null;
  }

  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString();
};

/**
 * A task swapped out of its day keeps its row but was expired early. Told by
 * the day's own end, not by the clock, which the database and server may not share.
 */
export const isSwappedOut = (row: { challenge_id: string; expires_at?: string }): boolean =>
  Date.parse(row.expires_at ?? '') < Date.parse(getDailyChallengeExpiresAt(row.challenge_id) ?? '');

/** The UTC day a moment falls in: `YYYY-MM-DD`. */
export const getDayKey = (now: Date = new Date()): string => now.toISOString().slice(0, 10);

/** The same seed gives the same numbers, on the server and in the browser. */
const seededRandom = (seed: string): (() => number) => {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const GAME_KINDS = new Map(AVAILABLE_GAMES.map(game => [game.id, game.category]));

/**
 * The tasks to add to a day that holds `heldTemplateIds`, to make three: two
 * from games the account owns, of different kinds and different games when it
 * has them, and one that any game counts toward. The same account, day and
 * games always give the same answer, so two requests at once cannot disagree.
 */
export const pickDailyChallenges = ({
  seed,
  dayKey,
  ownedGameIds,
  heldTemplateIds = [],
}: {
  seed: string;
  dayKey: string;
  ownedGameIds: readonly string[];
  heldTemplateIds?: readonly string[];
}): ChallengeTemplate[] => {
  const random = seededRandom(`${seed}:${dayKey}`);
  const one = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];

  const held = heldTemplateIds
    .map(id => DAILY_TEMPLATE_LOOKUP.get(id))
    .filter((template): template is ChallengeTemplate => Boolean(template));
  const picked = [...held];
  const owned = new Set(ownedGameIds);
  const unused = DAILY_CHALLENGE_TEMPLATES.filter(t => !heldTemplateIds.includes(t.templateId));
  const room = () => picked.length < DAILY_CHALLENGE_COUNT;
  const take = (template: ChallengeTemplate) => {
    picked.push(template);
    unused.splice(unused.indexOf(template), 1);
  };

  // Keep one place for an any-game task, unless the day already holds one.
  const forGames = () => DAILY_CHALLENGE_COUNT - (picked.some(t => !t.gameId) ? 0 : 1);
  while (picked.length < forGames()) {
    const open = unused.filter(t => t.gameId && owned.has(t.gameId));
    if (open.length === 0) break;
    const games = new Set(picked.map(t => t.gameId));
    const kinds = new Set(picked.map(t => t.gameId && GAME_KINDS.get(t.gameId)));
    const otherGame = open.filter(t => !games.has(t.gameId));
    const otherKind = otherGame.filter(t => !kinds.has(GAME_KINDS.get(t.gameId!)));
    const otherMetric = open.filter(
      t => !picked.some(p => p.requirement.metric === t.requirement.metric)
    );
    const from = [otherKind, otherGame, otherMetric, open].find(list => list.length > 0)!;
    // A game first, then one of its tasks: games with more tasks are no likelier.
    const gameId = one(Array.from(new Set(from.map(t => t.gameId))));
    take(one(from.filter(t => t.gameId === gameId)));
  }

  while (room()) {
    const open = unused.filter(t => !t.gameId);
    if (open.length === 0) break;
    take(one(open));
  }

  return picked.slice(held.length);
};

export const applyChallengeProgress = (
  currentProgress: number,
  target: number,
  requirement: ChallengeRequirement,
  value: number
): number => {
  const normalizedCurrent = normalizeMetricValue(currentProgress);
  const normalizedTarget = Math.max(0, Math.floor(target));
  const normalizedValue = normalizeMetricValue(value);

  switch (requirement.aggregation) {
    case 'sum':
      return Math.min(normalizedTarget, normalizedCurrent + normalizedValue);
    case 'count':
      return Math.min(normalizedTarget, normalizedCurrent + 1);
    case 'max':
      return Math.min(normalizedTarget, Math.max(normalizedCurrent, normalizedValue));
    default:
      return normalizedCurrent;
  }
};
