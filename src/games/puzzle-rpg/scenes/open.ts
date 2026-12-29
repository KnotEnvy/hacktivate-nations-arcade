// The doors between screens: what a map node, a region or a saved place opens.

import { REGIONS, type MapNode } from '../content/regions';
import { claim, isPuzzleFloor, nodeBattle, puzzleXp, towerBattle } from '../progress/campaign';
import { FAMILIES, stairId, TOP_TIER } from '../puzzles/generate';
import { BattleScreen } from './battle';
import type { Host, Screen } from './common';
import { MapScreen } from './map';
import { PuzzleScreen } from './puzzle';
import { RewardScreen, rewardLines } from './reward';
import { StoryScreen } from './story';
import { TitleScreen } from './title';
import { TownScreen } from './town';

/** A region's map, after its opening words the first time. */
export function mapOrIntro(host: Host, region = host.save.region): Screen {
  host.save.region = region;
  const intro = REGIONS[region].intro;
  if (!host.save.seen.includes(intro)) return new StoryScreen(host, intro, 'map');
  return new MapScreen(host, region);
}

/** The screen a save left off on. */
export function screenFor(host: Host): Screen {
  const { save } = host;
  if (save.place === 'story' && save.story) return new StoryScreen(host, save.story.id, save.story.then);
  if (save.place === 'battle' && save.battle) return new BattleScreen(host);
  if (save.place === 'puzzle' && save.puzzle) return new PuzzleScreen(host);
  if (save.place === 'map') return mapOrIntro(host);
  if (save.place === 'town') return new TownScreen(host);
  return new TitleScreen(host);
}

export function startPuzzle(host: Host, id: string, node: string, mirrored: boolean): void {
  const { save } = host;
  if (save.puzzle?.node !== node || save.puzzle.id !== id) {
    save.puzzle = { id, node, mirrored, state: null, history: [], hints: 0, made: 0 };
  }
  save.place = 'puzzle';
  host.persist();
  host.go(new PuzzleScreen(host));
}

export function openNode(host: Host, node: MapNode, region: number): void {
  const { save } = host;
  const first = !save.cleared.includes(node.id);
  if (node.kind === 'puzzle') {
    startPuzzle(host, node.puzzle!, node.id, false);
  } else if (node.kind === 'story') {
    if (first) claim(save, node, 0, 0);
    host.go(new StoryScreen(host, node.scene!, 'map'));
  } else if (node.kind === 'treasure') {
    if (!first) return;
    const reward = claim(save, node, 0, 0);
    host.award(150, 1);
    host.sounds.play('lamp');
    host.persist();
    host.go(new RewardScreen(host, 'A bundle left behind', rewardLines(reward), () => new MapScreen(host, region)));
  } else {
    const resume = save.battle?.node === node.id;
    if (!resume) save.battle = { node: node.id, state: nodeBattle(save, node, region, host.seed()) };
    const before = REGIONS[region].before;
    if (node.kind === 'boss' && !save.seen.includes(before)) {
      host.go(new StoryScreen(host, before, 'battle'));
      return;
    }
    save.place = 'battle';
    host.persist();
    host.go(new BattleScreen(host));
  }
}

export function climb(host: Host): void {
  const { save } = host;
  const floor = save.tower.floor;
  if (isPuzzleFloor(floor)) {
    // Each room of the stair is a different family from the last, and grows harder.
    const count = floor / 4;
    const tier = Math.min(TOP_TIER, 1 + Math.floor((count - 1) / 2));
    const held = save.puzzle?.node === 'tower' ? save.puzzle.id : null;
    startPuzzle(host, held ?? stairId(FAMILIES[count % 3], host.seed(), tier), 'tower', false);
    return;
  }
  if (save.battle?.node !== 'tower') save.battle = { node: 'tower', state: towerBattle(save, floor, host.seed()) };
  save.place = 'battle';
  host.persist();
  host.go(new BattleScreen(host));
}

export const puzzleReward = (id: string, node: string): number =>
  node === 'tower' ? Math.round(puzzleXp(id) * 0.6) : puzzleXp(id);
