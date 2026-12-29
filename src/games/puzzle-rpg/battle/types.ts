import type { Element } from '../content/elements';
import type { EnemyLook, IntentKind } from '../content/enemies';
import type { HeroId, Mods } from '../content/heroes';

export type TileKind = 'plain' | 'lamp' | 'blot' | 'cinder' | 'chain' | 'dark';

export interface Tile {
  e: Element;
  k: TileKind;
  /** Turns left on a cinder. */
  t: number;
}

export interface Fighter {
  id: HeroId;
  element: Element;
  hp: number;
  maxHp: number;
  power: number;
  shield: number;
  charge: number;
  need: number;
  mods: Mods;
}

export interface Foe {
  uid: number;
  id: EnemyLook;
  hp: number;
  maxHp: number;
  /** Turns until it acts. */
  wait: number;
  step: number;
  /** Hero index its next strike is aimed at. */
  aim: number;
  armor: number;
  shield: number;
  veil: number;
  mark: number;
  burn: number;
  burnDmg: number;
  held: boolean;
  phase: number;
  dmgScale: number;
}

export type Difficulty = 'story' | 'traveller' | 'adept';

export interface BattleState {
  tiles: Tile[];
  /** The rune waiting above each column. */
  next: Element[];
  elements: Element[];
  rng: number;
  heroes: Fighter[];
  foes: Foe[];
  target: number;
  turn: number;
  baseInk: number;
  bonusInk: number;
  brush: string;
  difficulty: Difficulty;
  /** A row about to be blown sideways, shown a turn ahead. */
  gust: { row: number; by: number } | null;
  uid: number;
  xp: number;
  rings: number;
  result: 'win' | 'loss' | null;
}

export type BattleEvent =
  | { t: 'clear'; cells: number[]; washed: number[] }
  | { t: 'wake'; hero: number; runes: number; great: boolean }
  /** The first colour struck a fear or a ward, and the rest of the stroke feels it. */
  | { t: 'open'; foe: number; tone: number }
  | { t: 'hit'; hero: number; foe: number; dmg: number; veiled: boolean; glanced?: boolean }
  | { t: 'heal'; hero: number; n: number }
  | { t: 'ward'; hero: number; n: number }
  | { t: 'mark'; foe: number }
  | { t: 'hold'; foe: number }
  | { t: 'burn'; foe: number; dmg: number }
  | { t: 'fall'; foe: number }
  | { t: 'act'; foe: number; kind: IntentKind; n: number }
  | { t: 'hurt'; hero: number; dmg: number; soaked: number }
  | { t: 'down'; hero: number }
  | { t: 'rouse'; hero: number }
  | { t: 'board'; cells: number[] }
  | { t: 'gust'; row: number }
  | { t: 'summon'; foe: number }
  | { t: 'phase'; foe: number; phase: number }
  | { t: 'end'; result: 'win' | 'loss' };
