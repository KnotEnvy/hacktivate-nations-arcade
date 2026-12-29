// Levels, skills, gear, the map's locks and what each victory pays.

import { createBattle, type FighterSetup } from '../battle/engine';
import type { BattleState } from '../battle/types';
import type { EnemyLook } from '../content/enemies';
import { BRUSHES, CHARMS } from '../content/gear';
import {
  HEROES,
  NODE_COST,
  type HeroId,
  type Mods,
  type SkillNode,
} from '../content/heroes';
import { PUZZLES } from '../content/puzzles';
import { REGIONS, type MapNode } from '../content/regions';
import { SCENES } from '../content/story';
import { PARTY_SIZE, type SaveData } from './save';

export const LEVEL_CAP = 20;
export const xpForLevel = (level: number): number => 24 * (level - 1) * level;

export function levelFor(xp: number): number {
  let level = 1;
  while (level < LEVEL_CAP && xp >= xpForLevel(level + 1)) level++;
  return level;
}

export function mergeMods(list: readonly Mods[]): Mods {
  const out: Mods = {};
  for (const m of list) {
    out.power = (out.power ?? 0) + (m.power ?? 0);
    out.hp = (out.hp ?? 0) + (m.hp ?? 0);
    out.charge = (out.charge ?? 0) + (m.charge ?? 0);
    out.head = Math.max(out.head ?? 0, m.head ?? 0);
    out.mend = (out.mend ?? 0) + (m.mend ?? 0);
    out.ward = (out.ward ?? 0) + (m.ward ?? 0);
    out.ink = (out.ink ?? 0) + (m.ink ?? 0);
    if (m.great) out.great = Math.min(out.great ?? 5, m.great);
    if (m.flags) out.flags = [...(out.flags ?? []), ...m.flags];
  }
  return out;
}

export interface Boon {
  id: string;
  name: string;
  text: string;
  mods: Mods;
}

export const BOONS: readonly Boon[] = [
  { id: 'edge', name: 'Sharpened Brush', text: '+15% power.', mods: { power: 0.15 } },
  { id: 'coat', name: 'Padded Coats', text: '+18% health.', mods: { hp: 0.18 } },
  { id: 'oil', name: 'Clear Oil', text: 'Skills need 1 fewer rune.', mods: { charge: 1 } },
  { id: 'wall', name: 'Paper Screens', text: 'Start with a 30 shield.', mods: { ward: 30 } },
  { id: 'dawn', name: 'Early Light', text: 'Start fully lit.', mods: { head: 1 } },
  { id: 'well', name: 'Deep Inkwell', text: '+1 ink (up to +2).', mods: { ink: 1 } },
];

export function heroMods(
  save: SaveData,
  id: HeroId,
  boons: readonly string[] = []
): Mods {
  const hero = save.heroes[id];
  const learned = HEROES[id].tree.filter(n => hero.skills.includes(n.id));
  const gear = hero.charm && CHARMS[hero.charm] ? [CHARMS[hero.charm].mods] : [];
  const blessed = boons.flatMap(b => {
    const boon = BOONS.find(x => x.id === b);
    return boon ? [boon.mods] : [];
  });
  return mergeMods([...learned.map(n => n.mods), ...gear, ...blessed]);
}

export function heroStats(
  save: SaveData,
  id: HeroId,
  boons: readonly string[] = []
): FighterSetup {
  const def = HEROES[id];
  const mods = heroMods(save, id, boons);
  const level = levelFor(save.xp);
  return {
    id,
    hp: Math.round(def.hp * (1 + 0.1 * (level - 1)) * (1 + (mods.hp ?? 0))),
    power: def.power * (1 + 0.085 * (level - 1)) * (1 + (mods.power ?? 0)),
    mods,
  };
}

export const spentPoints = (save: SaveData, id: HeroId): number =>
  HEROES[id].tree
    .filter(n => save.heroes[id].skills.includes(n.id))
    .reduce((n, node) => n + NODE_COST[node.tier], 0);

export const freePoints = (save: SaveData, id: HeroId): number =>
  levelFor(save.xp) - 1 - spentPoints(save, id);

export function canLearn(save: SaveData, id: HeroId, node: SkillNode): boolean {
  const skills = save.heroes[id].skills;
  if (skills.includes(node.id)) return false;
  const below = HEROES[id].tree.find(
    n => n.branch === node.branch && n.tier === node.tier - 1
  );
  if (below && !skills.includes(below.id)) return false;
  return freePoints(save, id) >= NODE_COST[node.tier];
}

export function learn(save: SaveData, id: HeroId, node: SkillNode): boolean {
  if (!canLearn(save, id, node)) return false;
  save.heroes[id].skills.push(node.id);
  return true;
}

/** Skills can be unpicked at will: experimenting should cost nothing. */
export function forget(save: SaveData, id: HeroId): void {
  save.heroes[id].skills = [];
}

export function equipCharm(
  save: SaveData,
  id: HeroId,
  charm: string | null
): void {
  if (charm && !save.charms.includes(charm)) return;
  for (const other of Object.values(save.heroes)) {
    if (charm && other.charm === charm) other.charm = null;
  }
  save.heroes[id].charm = charm;
}

export function toggleMember(save: SaveData, id: HeroId): boolean {
  if (id === 'wren' || !save.heroes[id].joined) return false;
  if (save.party.includes(id)) {
    save.party = save.party.filter(h => h !== id);
    return true;
  }
  if (save.party.length >= PARTY_SIZE) return false;
  save.party.push(id);
  return true;
}

export function buy(
  save: SaveData,
  kind: 'charm' | 'brush',
  id: string
): boolean {
  const item = kind === 'charm' ? CHARMS[id] : BRUSHES[id];
  const owned = kind === 'charm' ? save.charms : save.brushes;
  if (!item || !item.price || owned.includes(id) || save.oil < item.price)
    return false;
  save.oil -= item.price;
  owned.push(id);
  return true;
}

/** Whether the stall holds something new that the party's oil would buy. */
export const canShop = (save: SaveData): boolean =>
  [
    ...Object.values(CHARMS).map(w => ({ ...w, owned: save.charms })),
    ...Object.values(BRUSHES).map(w => ({ ...w, owned: save.brushes })),
  ].some(w => w.price > 0 && w.price <= save.oil && !w.owned.includes(w.id) && regionOpen(save, w.from));

export const regionOpen = (save: SaveData, index: number): boolean =>
  index === 0 ||
  save.cleared.includes(REGIONS[index - 1].nodes[9].id);

export const storyDone = (save: SaveData): boolean =>
  save.cleared.includes(REGIONS[4].nodes[9].id);

export type NodeStatus = 'cleared' | 'open' | 'locked';

export function nodeStatus(save: SaveData, node: MapNode): NodeStatus {
  if (save.cleared.includes(node.id)) return 'cleared';
  if (!node.from || save.cleared.includes(node.from)) return 'open';
  return 'locked';
}

export const oilForBattle = (region: number, foes: number): number =>
  (7 + region * 4) * foes;

export const puzzleIndex = (id: string): number =>
  PUZZLES.findIndex(p => p.id === id);

/** Stair rooms are not in the list; they pay by the tier their id ends in. */
export const puzzleXp = (id: string): number => {
  const index = puzzleIndex(id);
  return index >= 0 ? 24 + 3 * index : 60 + 20 * Number(id.slice(-1));
};

export interface Reward {
  xp: number;
  oil: number;
  charm?: string;
  brush?: string;
  levelled: number | null;
}

/** Pay out a cleared node once; a replayed fight pays less and no treasure. */
export function claim(
  save: SaveData,
  node: MapNode,
  xp: number,
  oil: number
): Reward {
  const first = !save.cleared.includes(node.id);
  const before = levelFor(save.xp);
  const reward: Reward = {
    xp: Math.round(first ? xp : xp * 0.5),
    oil: first ? oil + (node.loot?.oil ?? 0) : Math.round(oil * 0.4),
    levelled: null,
  };
  if (first) {
    save.cleared.push(node.id);
    const { charm, brush } = node.loot ?? {};
    if (charm) {
      if (!save.charms.includes(charm)) {
        save.charms.push(charm);
        reward.charm = charm;
      } else reward.oil += CHARMS[charm].price;
    }
    if (brush) {
      if (!save.brushes.includes(brush)) {
        save.brushes.push(brush);
        reward.brush = brush;
      } else reward.oil += BRUSHES[brush].price;
    }
  }
  save.xp += reward.xp;
  save.oil += reward.oil;
  const after = levelFor(save.xp);
  if (after > before) reward.levelled = after;
  return reward;
}

/** A room opened with made moves: the road goes on, the treasure does not. */
export function claimHelped(save: SaveData, node: MapNode, xp: number): Reward {
  const before = levelFor(save.xp);
  const share = Math.round(xp / 3);
  if (!save.cleared.includes(node.id)) {
    save.cleared.push(node.id);
    save.helped.push(node.id);
    save.xp += share;
  }
  const after = levelFor(save.xp);
  return { xp: share, oil: 0, levelled: after > before ? after : null };
}

/** The same room solved unaided afterwards pays everything it held back. */
export function claimHeld(save: SaveData, node: MapNode, xp: number, oil: number): Reward {
  save.helped = save.helped.filter(id => id !== node.id);
  save.cleared = save.cleared.filter(id => id !== node.id);
  return claim(save, node, xp - Math.round(xp / 3), oil);
}

export function finishScene(save: SaveData, id: string): HeroId | null {
  if (!save.seen.includes(id)) save.seen.push(id);
  const joins = SCENES[id]?.joins;
  if (!joins || save.heroes[joins].joined) return null;
  save.heroes[joins].joined = true;
  if (save.party.length < PARTY_SIZE) save.party.push(joins);
  return joins;
}

export function nodeBattle(
  save: SaveData,
  node: MapNode,
  region: number,
  seed: number
): BattleState {
  const def = REGIONS[region];
  return createBattle({
    heroes: save.party.map(id => heroStats(save, id)),
    foes: node.foes ?? ['blot'],
    difficulty: save.difficulty,
    brush: save.brush,
    seed,
    // The first fight is a lesson; it should not take long or hurt much.
    hpScale:
      (node.kind === 'boss' ? def.bossHp : def.hp) *
      (node.id === 'r1-0' ? 0.8 : 1),
    dmgScale:
      (node.kind === 'boss' ? def.bossDmg : def.dmg) *
      (node.id === 'r1-0' ? 0.6 : 1),
  });
}

// --- The endless stair ------------------------------------------------------

const TOWER_POOLS: EnemyLook[][] = [
  ['blot', 'reed', 'toad'],
  ['ash', 'imp', 'root'],
  ['husk', 'chime', 'crab'],
  ['hawk', 'sprite', 'spider', 'moth'],
  ['echo', 'wisp', 'eater'],
];
const TOWER_BOSSES: EnemyLook[] = [
  'heron',
  'stag',
  'warden',
  'mothmother',
  'keeper',
];
const POOL_HP = [1.9, 1.6, 1.35, 1.45, 1.55];

export const isPuzzleFloor = (floor: number): boolean => floor % 4 === 0;

export function towerBattle(
  save: SaveData,
  floor: number,
  seed: number
): BattleState {
  let roll = (seed ^ (floor * 2654435761)) >>> 0;
  const next = (n: number) => {
    roll = (Math.imul(roll, 1664525) + 1013904223) >>> 0;
    return Math.floor((roll / 4294967296) * n);
  };
  const boss = floor % 5 === 0;
  const tier = next(5);
  const foes: EnemyLook[] = boss
    ? [TOWER_BOSSES[(Math.floor(floor / 5) - 1) % TOWER_BOSSES.length]]
    : Array.from(
        { length: 2 + (floor > 6 ? 1 : 0) },
        () => TOWER_POOLS[tier][next(TOWER_POOLS[tier].length)]
      );
  // Lower pools hold smaller creatures, so they are scaled up to the floor.
  const tierWeight = boss ? 1 : [2.3, 1.7, 1.2, 1, 0.8][tier];
  return createBattle({
    heroes: save.party.map(id => heroStats(save, id, save.tower.boons)),
    foes,
    difficulty: save.difficulty,
    brush: save.brush,
    seed: roll,
    hpScale: (boss ? POOL_HP[0] * 0.8 : 1) * tierWeight * (1 + floor * 0.09),
    dmgScale: (boss ? 1.3 : 2) * (tierWeight * 0.5 + 0.5) * (1 + floor * 0.055),
  });
}

/** A boon is owed for every third floor left behind. */
export const boonOwed = (floor: number, held: number): boolean =>
  Math.floor((floor - 1) / 3) > held;

/** Three boons to choose between, fixed for a floor so reloading cannot reroll. */
export function boonChoices(save: SaveData, floor: number): Boon[] {
  const inks = save.tower.boons.filter(b => b === 'well').length;
  const dawn = save.tower.boons.includes('dawn');
  const pool = BOONS.filter(
    b => !(b.id === 'well' && inks >= 2) && !(b.id === 'dawn' && dawn)
  );
  return [0, 1, 2].map(i => pool[(floor * 2 + i) % pool.length]);
}
