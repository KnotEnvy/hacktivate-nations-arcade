// What a finished run of each game can report, and what cannot be true together.
// The server only ever drops or refuses with these, so every bound sits far
// above honest play. A new end-of-run metric must be listed here or it is
// dropped; `sessionRules.test.ts` checks the games against the list.

const words = (list: string) => list.trim().split(/\s+/);

export const REPORTED_METRICS: Readonly<Record<string, ReadonlyArray<string>>> = {
  runner: words(`distance jumps powerupsUsed powerupTypesUsed powerup_types speed max_speed combo
    max_combo bossesDefeated enemiesStomped nearMisses`),
  snake: words(`snake_length final_speed food_eaten max_length powerupsUsed powerupTypesUsed
    powerup_types maxCombo max_combo livesRemaining pace_tier`),
  memory: words(`matches_made levels_completed perfect_levels fast_completion total_moves
    completion_time max_streak fast_tables`),
  minesweeper: words('cells_cleared games_won fast_win flags_used'),
  breakout: words(`bricks_broken levels_cleared powerups_collected total_bricks_broken max_level
    final_lives`),
  tapdodge: words(`survival_time near_misses max_near_chain coins_collected gems_collected max_combo
    zone_reached max_fever_level rushes_cleared jumps powerupsUsed powerupTypesUsed powerup_types`),
  puzzle: words(`lines_cleared puzzle_level tetris_count unique_themes max_combo twists
    perfect_clears afterglow_best sprint_finished daily_lines`),
  'color-drop': words(`level_reached max_combo total_matches special_gems gems_cleared total_cascades
    levels_cleared crust_broken prisms_fired special_combos`),
  'tower-builder': words(`height_reached perfect_streak total_perfects blocks_placed tb_jobs
    tb_rescues`),
  'mini-golf': words(`holesCompleted totalStrokes scoreVsPar holeInOnes golfBirdies golfGolds
    golfMedalPoints golfRounds golfUnderPar golfDryRounds`),
  bubble: words(`bubbles_popped cascade_pops powerups_used shots_total shots_hit accuracy max_combo
    max_chain max_fever perfect_clears`),
  bowling: words(`totalScore isPerfectGame strikes spares gutterBalls maxConsecutiveStrikes
    cleanFrames splitsConverted rivalsBeaten leagueChampion trickStars trickCleared`),
  space: words(`maxCombo totalKills level wave waves_completed bosses_defeated max_stage
    enemies_destroyed powerups_collected survival_time space_wingmen space_flawless space_tour`),
  asteroids: words(`maxCombo totalKills wave lives ast_waves ast_sector ast_rocks ast_saucers
    ast_hunters ast_combo ast_flawless ast_upgrades ast_monoliths ast_motherships`),
  'frog-hop': words(`roundsCompleted maxRound frogsRescued coinsCollected powerupsUsed perfectRounds
    closeCallCount fliesCaught froglingsRescued hopStreak heronDodges starsEarned`),
  'platform-adventure': words(`levels_completed gems_collected run_gems guards_defeated deaths
    found_owl time_remaining captain_defeated shadow_defeated blocks_total owl_found flawless_level
    all_gems_level speedrun_complete time_bonus pacifist_level1 secrets_found`),
  'speed-racer': words(`distance pacifist_distance max_speed speed max_combo combo enemies_destroyed
    van_pickups sections_cleared perfect_sections unique_sections_visited civilians_lost
    choppers_killed shots_fired rivals_beaten nox_beaten big_drifts powerups_used`),
  'dungeon-crawl': words(`depth enemies_slain gold_collected bosses_slain relics_collected
    rooms_explored combo daggers_thrown mimics_found perfect_floors keys_used potions_used
    elites_slain items_bought gold_spent unique_bosses dashes_used fighter_depth thief_depth
    cleric_depth mage_depth abilities_used undead_slain unique_slain scrolls_used character_level
    xp_earned levels_gained boons_chosen quests_completed gold_banked sagas_completed secrets_found
    nests_cleared spells_learned spells_cast items_found chests_opened traps_disarmed foes_routed
    curses_suffered curses_lifted planes_walked lords_slain`),
  'target-shooter': words(`ts_drills ts_medals ts_golds ts_bosses ts_combo ts_bulls ts_reloads
    ts_clean ts_banks ts_wave ts_dailies`),
  'puzzle-quest': words(`battles_won chapters_cleared campaigns_won master_wins classes_won
    best_cascade roses interrupts flawless_wins endless_depth`),
  'ice-hockey': words(`ih_wins ih_goals ih_hits ih_one_timer_goals ih_hat_tricks ih_shutouts
    ih_power_play_goals ih_elite_wins ih_shootout_wins ih_playoffs ih_championships`),
  'block-defense': words(`bd_sheets bd_stars bd_bastions bd_kills bd_bosses bd_master bd_flawless
    bd_endless bd_blueprints`),
  'side-scroll-action': words(`rustline_stages rustline_bosses rustline_flawless rustline_parries
    rustline_tags rustline_chain rustline_campaign rustline_rush rustline_ironline max_combo`),
  'sim-farm': words(`sf_harvests sf_orders sf_made sf_goals sf_rotated sf_best_season sf_seasons
    sf_soil sf_ending sf_endings sf_cleared`),
  'battle-arena': words(`arenaParries arenaPeakFavour arenaTrials arenaBoutsWon arenaKos
    arenaChampions arenaBiggestMelee arenaFlawless arenaGauntletClears arenaTournamentWins
    arenaSurvivalKos arenaFightersWon`),
  'puzzle-rpg': words(`prpg_battles prpg_puzzles prpg_bosses prpg_story prpg_tower_floor prpg_rings
    prpg_clean_puzzles prpg_nodes prpg_max_level`),
  'rhythm-challenge': words(`rc_songs_cleared rc_full_combos rc_s_grades rc_all_perfects
    rc_hard_clears rc_venues_cleared rc_max_combo rc_endless_blocks`),
};

/** A game with no list (there is none today) keeps what it sends. */
export const keepReportedMetrics = (
  gameId: string,
  metrics: Record<string, number>
): Record<string, number> => {
  const reported = REPORTED_METRICS[gameId];
  if (!reported) return metrics;
  return Object.fromEntries(Object.entries(metrics).filter(([key]) => reported.includes(key)));
};

/**
 * `[at once, then per second]`. A game that banks pickups from an earlier
 * sitting (Sim Farm, Block Defense, Side Scroll) has no time rule.
 */
const PICKUP_RATES: Readonly<Record<string, readonly [number, number]>> = {
  runner: [300, 60],
  snake: [20, 2],
  memory: [30, 5],
  minesweeper: [30, 15],
  breakout: [50, 10],
  tapdodge: [40, 10],
  puzzle: [60, 8],
  'color-drop': [100, 5],
  'tower-builder': [20, 10],
  'mini-golf': [600, 30],
  bowling: [100, 10],
  space: [300, 30],
  asteroids: [400, 60],
  'frog-hop': [20, 5],
  'platform-adventure': [100, 5],
  'speed-racer': [100, 15],
  'dungeon-crawl': [300, 30],
  'puzzle-quest': [30, 2],
  'puzzle-rpg': [30, 5],
  'battle-arena': [20, 5],
};

interface RunNumbers {
  pickups: number;
  seconds: number;
  /** A metric the run did not report counts as zero. */
  m: (key: string) => number;
}

/** `[what is wrong, whether the run is possible]`. */
type Rule = readonly [string, (run: RunNumbers) => boolean];

const atMost = (key: string, limit: (run: RunNumbers) => number): Rule => [
  key,
  run => run.m(key) <= limit(run),
];
const notAbove = (key: string, other: string, times = 1): Rule =>
  atMost(key, run => run.m(other) * times);

// Only relations the game's own code guarantees. Counters a game keeps across
// sittings get no time rule.
const RULES: Readonly<Record<string, ReadonlyArray<Rule>>> = {
  runner: [
    atMost('distance', r => 200 + 350 * r.seconds),
    atMost('jumps', r => 10 + 5 * r.seconds),
    // Every link in a chain is a coin or a stomp, and each pays a pickup.
    atMost('max_combo', r => r.pickups),
    atMost('combo', r => r.pickups),
    atMost('enemiesStomped', r => r.pickups / 2),
    notAbove('powerup_types', 'powerupsUsed'),
  ],
  snake: [
    atMost('food_eaten', r => 10 + 13 * r.seconds),
    notAbove('powerup_types', 'powerupsUsed'),
  ],
  memory: [
    atMost('matches_made', r => r.pickups),
    notAbove('max_streak', 'matches_made'),
    notAbove('perfect_levels', 'levels_completed'),
    notAbove('fast_tables', 'levels_completed'),
  ],
  tapdodge: [
    atMost('survival_time', r => r.seconds + 5),
    atMost('coins_collected', r => r.pickups),
    atMost('gems_collected', r => r.pickups),
    atMost('jumps', r => 10 + 3 * r.seconds),
  ],
  puzzle: [atMost('tetris_count', r => r.m('lines_cleared') / 4)],
  'tower-builder': [
    notAbove('height_reached', 'blocks_placed'),
    notAbove('total_perfects', 'blocks_placed'),
    notAbove('perfect_streak', 'total_perfects'),
  ],
  'mini-golf': [
    notAbove('holeInOnes', 'holesCompleted'),
    notAbove('golfBirdies', 'holesCompleted'),
    notAbove('golfGolds', 'holesCompleted'),
    notAbove('golfMedalPoints', 'holesCompleted', 3),
  ],
  bubble: [notAbove('shots_hit', 'shots_total')],
  bowling: [
    notAbove('maxConsecutiveStrikes', 'strikes'),
    atMost('isPerfectGame', r => (r.m('totalScore') === 300 ? 1 : 0)),
  ],
  'frog-hop': [
    atMost('coinsCollected', r => r.pickups),
    notAbove('perfectRounds', 'roundsCompleted'),
  ],
  'speed-racer': [
    // 700 km/h, the top the game allows, is under 200 metres a second.
    atMost('distance', r => 200 + 220 * r.seconds),
    atMost('pacifist_distance', r => r.m('distance') + 1),
    // A section is over 4 km long.
    atMost('sections_cleared', r => 1 + r.m('distance') / 1500),
    notAbove('perfect_sections', 'sections_cleared'),
    atMost('unique_sections_visited', r => r.m('sections_cleared') + 1),
    notAbove('nox_beaten', 'rivals_beaten'),
  ],
  'ice-hockey': [
    notAbove('ih_one_timer_goals', 'ih_goals'),
    notAbove('ih_power_play_goals', 'ih_goals'),
    atMost('ih_hat_tricks', r => r.m('ih_goals') / 3),
    notAbove('ih_shutouts', 'ih_wins'),
  ],
  'side-scroll-action': [notAbove('rustline_flawless', 'rustline_bosses')],
};

/** What makes a run impossible, or null when it could have happened. */
export const findImpossibility = (
  gameId: string,
  pickups: number,
  timePlayedMs: number,
  metrics: Record<string, number>
): string | null => {
  const run: RunNumbers = {
    pickups,
    seconds: timePlayedMs / 1000,
    m: key => metrics[key] ?? 0,
  };
  const rate = PICKUP_RATES[gameId];
  if (rate && pickups > rate[0] + rate[1] * run.seconds) return 'pickups';
  const broken = RULES[gameId]?.find(([, possible]) => !possible(run));
  return broken ? `metric "${broken[0]}"` : null;
};
