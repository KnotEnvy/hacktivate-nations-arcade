import { CLASSES, DIFFICULTIES } from '../content/classes';
import { SPELLS } from '../content/spells';
import { ENEMY_BY_ID } from '../content/enemies';
import type { ClassId, Cost, Difficulty } from '../content/types';
import {
  COLORS,
  type Board,
  type CascadeStep,
  type Color,
  type Gem,
  type GemWeights,
} from './board';
import type { Rng } from './rng';

export type Side = 'player' | 'enemy';
export const STATUS_KINDS = ['scorch', 'venom', 'gag', 'daze', 'fury'] as const;
export type StatusKind = (typeof STATUS_KINDS)[number];

export interface Combatant {
  hp: number;
  maxHp: number;
  ward: number;
  mana: Record<Color, number>;
  status: Record<StatusKind, number>;
}

export interface BattleStats {
  damageDealt: number;
  damageTaken: number;
  bestCascade: number;
  interrupts: number;
  roses: number;
  florins: number;
  casts: Record<string, number>;
}

export interface Charge {
  spellId: string;
  need: number;
  broken: number;
}

export interface BattleState {
  enemyId: string;
  classId: ClassId;
  difficulty: Difficulty;
  relics: string[];
  loadout: string[];
  /** Multiplier on what the enemy deals, from difficulty and depth. */
  power: number;
  rng: Rng;
  board: Board;
  weights: GemWeights;
  player: Combatant;
  enemy: Combatant;
  turn: Side;
  round: number;
  spellCast: boolean;
  charge: Charge | null;
  freeSwapUsed: boolean;
  capitalUsed: boolean;
  phoenixUsed: boolean;
  hourglassRound: number;
  enraged: boolean;
  winner: Side | null;
  stats: BattleStats;
}

export type DamageSource =
  | 'skull'
  | 'spell'
  | 'scorch'
  | 'venom'
  | 'thorn'
  | 'dusk';

export type BattleEvent =
  | { k: 'swap'; a: number; b: number }
  | { k: 'step'; step: CascadeStep; side: Side; chain: number }
  | { k: 'transform'; cells: Array<{ index: number; gem: Gem }> }
  | { k: 'reshuffle'; cells: Gem[] }
  | {
      k: 'damage';
      side: Side;
      amount: number;
      absorbed: number;
      hp: number;
      ward: number;
      source: DamageSource;
    }
  | { k: 'heal'; side: Side; amount: number; hp: number }
  | { k: 'ward'; side: Side; amount: number; ward: number }
  | { k: 'mana'; side: Side; color: Color; amount: number; value: number }
  | { k: 'florin'; amount: number }
  | { k: 'status'; side: Side; status: StatusKind; value: number }
  | { k: 'spell'; side: Side; spellId: string }
  | { k: 'charge'; spellId: string; need: number }
  | { k: 'chargeHit'; broken: number; need: number }
  | { k: 'interrupt'; spellId: string }
  | { k: 'release'; spellId: string }
  | { k: 'extra'; side: Side }
  | { k: 'turn'; side: Side }
  | { k: 'dazed'; side: Side }
  | { k: 'enrage' }
  | { k: 'phoenix'; hp: number }
  | { k: 'win'; side: Side };

export const other = (side: Side): Side =>
  side === 'player' ? 'enemy' : 'player';

export const has = (s: BattleState, relic: string): boolean =>
  s.relics.includes(relic);

export const manaCap = (s: BattleState, side: Side): number =>
  side === 'player' && has(s, 'inkwell') ? 26 : 20;

export const emptyMana = (): Record<Color, number> => ({
  ember: 0,
  tide: 0,
  leaf: 0,
  dusk: 0,
});

export const emptyStatus = (): Record<StatusKind, number> => ({
  scorch: 0,
  venom: 0,
  gag: 0,
  daze: 0,
  fury: 0,
});

/** What a spell costs this caster right now. */
export function costOf(s: BattleState, side: Side, spellId: string): Cost {
  const spell = SPELLS[spellId];
  if (side !== 'player') return spell.cost;
  const out: Cost = {};
  const free = has(s, 'capital') && !s.capitalUsed;
  for (const color of COLORS) {
    const base = spell.cost[color];
    if (!base) continue;
    out[color] = free ? 0 : has(s, 'hollow-candle') ? Math.max(1, base - 2) : base;
  }
  return out;
}

export function canAfford(s: BattleState, side: Side, spellId: string): boolean {
  const cost = costOf(s, side, spellId);
  return COLORS.every(color => s[side].mana[color] >= (cost[color] ?? 0));
}

export function canCast(s: BattleState, side: Side, spellId: string): boolean {
  if (s.winner || s.turn !== side || s.spellCast) return false;
  if (s[side].status.gag > 0) return false;
  if (side === 'player') {
    if (!s.loadout.includes(spellId)) return false;
  } else if (!ENEMY_BY_ID[s.enemyId].spells.includes(spellId)) {
    return false;
  } else if (s.charge) {
    return false;
  }
  return canAfford(s, side, spellId);
}

export const classOf = (s: BattleState) => CLASSES[s.classId];
export const enemyOf = (s: BattleState) => ENEMY_BY_ID[s.enemyId];
export const difficultyOf = (s: BattleState) => DIFFICULTIES[s.difficulty];
