// Every written track, who it belongs to, and which one a game means when it
// asks for music by one of the shared names.

import type { Score } from './notation';
import * as adventure from './scores/adventure';
import * as arcade from './scores/arcade';
import * as quiet from './scores/quiet';
import * as scenes from './scores/scenes';

export type Mood = 'energetic' | 'chill' | 'intense' | 'focus' | 'retro' | 'mysterious' | 'epic' | 'playful';

export interface Theme {
  name: string;
  mood: Mood;
  intensity: number;
  /** As shown in the track list. */
  scale: 'major' | 'minor' | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'harmonicMinor' | 'desert';
  score: Score;
}

const theme = (name: string, mood: Mood, intensity: number, scale: Theme['scale'], score: Score): Theme => ({
  name,
  mood,
  intensity,
  scale,
  score,
});

/** Players' choices are saved by these names: add to them, never rename. */
export const THEMES = {
  theme_runner: theme('Open Country', 'energetic', 0.8, 'mixolydian', arcade.openCountry),
  theme_snake: theme('Garden Creeper', 'playful', 0.5, 'dorian', arcade.gardenCreeper),
  theme_minesweeper: theme('Careful Now', 'focus', 0.3, 'minor', quiet.carefulNow),
  theme_breakout: theme('Neon Court', 'retro', 0.7, 'minor', arcade.neonCourt),
  theme_memory: theme('Velvet Table', 'chill', 0.35, 'major', quiet.velvetTable),
  theme_tapdodge: theme('Cloud Deck', 'energetic', 0.8, 'minor', arcade.cloudDeck),
  theme_puzzle: theme('Glass Steps', 'focus', 0.45, 'lydian', quiet.glassSteps),
  theme_color_drop: theme('Paint Drops', 'playful', 0.5, 'major', quiet.paintDrops),
  theme_tower_builder: theme('Paper Storeys', 'playful', 0.5, 'major', arcade.paperStoreys),
  theme_mini_golf: theme('Windmill Nine', 'chill', 0.4, 'major', quiet.windmillNine),
  theme_bubble: theme('Soap and Steel', 'playful', 0.5, 'major', quiet.soapAndSteel),
  theme_bowling: theme('Ten Frames', 'retro', 0.7, 'mixolydian', arcade.tenFrames),
  theme_space: theme('Hold the Line', 'intense', 0.85, 'minor', adventure.holdTheLine),
  theme_asteroids: theme('No Brakes', 'mysterious', 0.6, 'phrygian', adventure.noBrakes),
  theme_frog_hop: theme('Lily Pad Stomp', 'playful', 0.6, 'major', arcade.lilyPadStomp),
  theme_platform_adventure: theme('Singing Crystal', 'mysterious', 0.45, 'minor', adventure.singingCrystal),
  theme_speed_racer: theme('Coast Road', 'energetic', 0.8, 'major', arcade.coastRoad),
  theme_dungeon_crawl: theme('Ember Depths', 'mysterious', 0.6, 'phrygian', adventure.emberDepths),
  theme_target_shooter: theme('Lantern Row', 'playful', 0.5, 'major', adventure.lanternRow),
  theme_puzzle_quest: theme('Marginalia', 'epic', 0.55, 'dorian', adventure.marginalia),
  theme_ice_hockey: theme('Harbour Cup', 'energetic', 0.85, 'major', arcade.harbourCup),
  theme_block_defense: theme('Timber and Gear', 'focus', 0.6, 'harmonicMinor', adventure.timberAndGear),
  theme_side_scroll_action: theme('Last Iron Road', 'intense', 0.9, 'minor', adventure.lastIronRoad),
  theme_sim_farm: theme('Sleepy Valley', 'chill', 0.3, 'major', quiet.sleepyValley),
  theme_battle_arena: theme('Closing Ring', 'intense', 0.85, 'desert', adventure.closingRing),
  theme_puzzle_rpg: theme('The Unlit Road', 'mysterious', 0.35, 'minor', quiet.unlitRoad),

  theme_runner_coast: theme('Ember Coast', 'energetic', 0.8, 'mixolydian', scenes.emberCoast),
  theme_runner_skyline: theme('Neon Skyline', 'energetic', 0.8, 'mixolydian', scenes.neonSkyline),
  theme_runner_dunes: theme('Dune Sea', 'energetic', 0.75, 'desert', scenes.duneSea),
  theme_runner_canopy: theme('Deep Canopy', 'playful', 0.7, 'mixolydian', scenes.deepCanopy),
  theme_runner_boss: theme('End of the Stretch', 'intense', 0.9, 'minor', scenes.runnerBoss),
  theme_runner_rest: theme('Roadside Rest', 'chill', 0.4, 'mixolydian', scenes.roadsideRest),
  theme_racer_span: theme('Steel Span', 'intense', 0.85, 'major', scenes.steelSpan),
  theme_racer_sunset: theme('Sunset Coast', 'energetic', 0.75, 'major', scenes.sunsetCoast),
  theme_racer_sea: theme('Open Sea', 'chill', 0.45, 'major', scenes.openSea),
  theme_racer_alpine: theme('Alpine Pass', 'intense', 0.9, 'major', scenes.alpinePass),
  theme_racer_frost: theme('Frost Pass', 'energetic', 0.8, 'major', scenes.frostPass),
  theme_caverns_duel: theme('Crystal Duel', 'intense', 0.8, 'minor', scenes.crystalDuel),
  theme_caverns_owl: theme('The Golden Owl', 'epic', 0.7, 'major', scenes.goldenOwl),
} satisfies Record<string, Theme>;

export type ThemeName = keyof typeof THEMES;

/**
 * Some games ask for a shared track by name as their scenes change. Inside that
 * game the name means the game's own music for that moment.
 */
export const SCENE_MUSIC: Record<string, Record<string, ThemeName>> = {
  runner: {
    arcade_bounce: 'theme_runner',
    action_chase: 'theme_runner_coast',
    space_exploration: 'theme_runner_skyline',
    action_intense: 'theme_runner_dunes',
    epic_heroic: 'theme_runner_canopy',
    epic_tension: 'theme_runner_boss',
    arcade_retro: 'theme_runner_rest',
  },
  'speed-racer': {
    action_chase: 'theme_speed_racer',
    epic_tension: 'theme_racer_span',
    epic_heroic: 'theme_racer_sunset',
    casual_chill: 'theme_racer_sea',
    action_intense: 'theme_racer_alpine',
    sports_competitive: 'theme_racer_frost',
  },
  'platform-adventure': {
    epic_tension: 'theme_platform_adventure',
    action_intense: 'theme_caverns_duel',
    epic_heroic: 'theme_caverns_owl',
  },
};
