// Every game's platform facts in one place. Imported by the server too, so
// definitions must never import game code.

import type { GameDefinition } from './shared/definition';
import { definition as runner } from './runner/definition';
import { definition as snake } from './snake/definition';
import { definition as minesweeper } from './minesweeper/definition';
import { definition as breakout } from './breakout/definition';
import { definition as memory } from './memory/definition';
import { definition as tapdodge } from './tapdodge/definition';
import { definition as puzzle } from './block/definition';
import { definition as colorDrop } from './color-drop/definition';
import { definition as towerBuilder } from './tower-builder/definition';
import { definition as miniGolf } from './mini-golf/definition';
import { definition as bubble } from './bubble/definition';
import { definition as bowling } from './bowling/definition';
import { definition as space } from './space/definition';
import { definition as asteroids } from './asteroids/definition';
import { definition as frogHop } from './frog-hop/definition';
import { definition as platformAdventure } from './platform-adventure/definition';
import { definition as speedRacer } from './speed-racer/definition';
import { definition as dungeonCrawl } from './dungeon-crawl/definition';
import { definition as targetShooter } from './target-shooter/definition';
import { definition as puzzleQuest } from './puzzle-quest/definition';
import { definition as iceHockey } from './ice-hockey/definition';
import { definition as blockDefense } from './block-defense/definition';
import { definition as sideScrollAction } from './side-scroll-action/definition';
import { definition as simFarm } from './sim-farm/definition';
import { definition as battleArena } from './battle-arena/definition';
import { definition as puzzleRpg } from './puzzle-rpg/definition';
import { definition as rhythmChallenge } from './rhythm-challenge/definition';

export const GAME_DEFINITIONS: Record<string, GameDefinition> =
  Object.fromEntries(
    [
      runner,
      snake,
      minesweeper,
      breakout,
      memory,
      tapdodge,
      puzzle,
      colorDrop,
      towerBuilder,
      miniGolf,
      bubble,
      bowling,
      space,
      asteroids,
      frogHop,
      platformAdventure,
      speedRacer,
      dungeonCrawl,
      targetShooter,
      puzzleQuest,
      iceHockey,
      blockDefense,
      sideScrollAction,
      simFarm,
      battleArena,
      puzzleRpg,
      rhythmChallenge,
    ].map(definition => [definition.id, definition])
  );

export const getGameDefinition = (id: string): GameDefinition | null =>
  GAME_DEFINITIONS[id] ?? null;
