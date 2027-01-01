import type { Color } from '../logic/board';

export type ClassId = 'rubricator' | 'glazier' | 'apiarist';
export type Difficulty = 'novice' | 'journeyman' | 'master';

export type SpellTarget = 'none' | 'cell' | 'row' | 'column' | 'color';
export type Cost = Partial<Record<Color, number>>;

export interface SpellDef {
  id: string;
  name: string;
  cost: Cost;
  /** A quick spell leaves you your swap; a heavy one ends the turn. */
  quick: boolean;
  target: SpellTarget;
  text: string;
  /** Enemy spells that are announced a turn ahead and can be broken. */
  charge?: number;
}

export interface AiStyle {
  skull: number;
  /** Mana its own spells are short of. */
  own: number;
  other: number;
  extra: number;
  /** Taking colours the player's spells need. */
  deny: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  chapter: 1 | 2 | 3 | 4;
  boss?: boolean;
  hp: number;
  /** Added to each of its skull matches. */
  skullPower: number;
  /** Ward it gains from each match of this colour. */
  shellColor?: Color;
  style: AiStyle;
  spells: string[];
  /** One line shown as the fight opens. */
  taunt: string;
  /** How to beat it, shown when it beats you. */
  tip: string;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  motto: string;
  hp: number;
  colors: [Color, Color];
  passive: string;
  plan: string;
  starting: string[];
  learnable: string[];
}

export interface RelicDef {
  id: string;
  name: string;
  text: string;
  price: number;
}

export interface DifficultyDef {
  id: Difficulty;
  name: string;
  text: string;
  candles: number;
  enemyHp: number;
  enemyDamage: number;
  /** Randomness in the enemy's choice of move. */
  noise: number;
  /** How much it weighs what it leaves for you. */
  caution: number;
  deny: number;
  scoreMultiplier: number;
}
