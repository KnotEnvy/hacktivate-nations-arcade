// Turn order. Every action resolves completely here and returns the events the
// view replays; nothing waits on an animation.

import { DIFFICULTIES } from '../content/classes';
import { ENEMY_BY_ID } from '../content/enemies';
import { SPELLS } from '../content/spells';
import type { ClassId, Difficulty } from '../content/types';
import {
  BASE_WEIGHTS,
  CELLS,
  COLORS,
  adjacent,
  createBoard,
  isLegalSwap,
  swap,
} from './board';
import {
  breakCharge,
  hurt,
  runBoard,
  setStatus,
  type Events,
} from './effects';
import { makeRng, sample } from './rng';
import { applySpell, validTarget } from './spells';
import {
  canCast,
  classOf,
  costOf,
  emptyMana,
  emptyStatus,
  has,
  other,
  type BattleState,
  type Combatant,
  type Side,
} from './state';

export interface BattleSetup {
  seed: number;
  enemyId: string;
  classId: ClassId;
  difficulty: Difficulty;
  relics: string[];
  loadout: string[];
  hp: number;
  maxHp: number;
  /** Extra toughness for endless depth; 1 in the campaign. */
  scale?: number;
  /** How hard it strikes for where in the book it lives. */
  menace?: number;
  phoenixUsed?: boolean;
}

const combatant = (hp: number, maxHp: number): Combatant => ({
  hp,
  maxHp,
  ward: 0,
  mana: emptyMana(),
  status: emptyStatus(),
});

export function createBattle(setup: BattleSetup): BattleState {
  const rng = makeRng(setup.seed);
  const difficulty = DIFFICULTIES[setup.difficulty];
  const enemy = ENEMY_BY_ID[setup.enemyId];
  const scale = setup.scale ?? 1;
  const enemyHp = Math.round(enemy.hp * difficulty.enemyHp * scale);
  const weights = { ...BASE_WEIGHTS };
  const state: BattleState = {
    enemyId: setup.enemyId,
    classId: setup.classId,
    difficulty: setup.difficulty,
    relics: [...setup.relics],
    loadout: [...setup.loadout],
    power: difficulty.enemyDamage * (1 + (scale - 1) * 0.6) * (setup.menace ?? 1),
    rng,
    weights,
    board: createBoard(rng, weights),
    player: combatant(setup.hp, setup.maxHp),
    enemy: combatant(enemyHp, enemyHp),
    turn: 'player',
    round: 1,
    spellCast: false,
    charge: null,
    freeSwapUsed: false,
    capitalUsed: false,
    phoenixUsed: setup.phoenixUsed ?? false,
    hourglassRound: 0,
    enraged: false,
    winner: null,
    stats: {
      damageDealt: 0,
      damageTaken: 0,
      bestCascade: 0,
      interrupts: 0,
      roses: 0,
      florins: 0,
      casts: {},
    },
  };

  if (has(state, 'rose-shard')) {
    const cells = state.board.cells;
    for (const i of sample(rng, Array.from({ length: CELLS }, (_, k) => k), 3)) {
      cells[i] = { ...cells[i], special: 'burst' };
    }
  }
  if (has(state, 'inkwell')) {
    for (const color of classOf(state).colors) state.player.mana[color] = 4;
  }
  if (has(state, 'vellum-aegis')) state.player.ward = 10;
  if (has(state, 'gall-flask')) state.enemy.status.venom = 3;
  if (setup.difficulty === 'master') {
    for (const color of COLORS) state.enemy.mana[color] = 2;
  }
  return state;
}

function beginTurn(s: BattleState, ev: Events, side: Side): void {
  s.turn = side;
  s.spellCast = false;
  if (side === 'player') s.round++;
  ev.push({ k: 'turn', side });

  // A long fight burns the candle down on both of them, so none can stall.
  if (s.round > 26) {
    hurt(s, ev, side, Math.floor((s.round - 26) / 3) + 1, 'dusk', true);
  }
  const c = s[side];
  if (c.status.venom > 0 && !s.winner) {
    hurt(s, ev, side, c.status.venom, 'venom', true);
    setStatus(s, ev, side, 'venom', c.status.venom - 1);
  }
  if (c.status.scorch > 0 && !s.winner) {
    hurt(s, ev, side, c.status.scorch, 'scorch');
    setStatus(s, ev, side, 'scorch', c.status.scorch - 1);
  }
  if (s.winner) return;

  if (c.status.daze > 0) {
    ev.push({ k: 'dazed', side });
    setStatus(s, ev, side, 'daze', c.status.daze - 1);
    if (side === 'enemy') breakCharge(s, ev);
    endTurn(s, ev, side);
    return;
  }

  if (side === 'enemy' && s.charge) {
    const { spellId } = s.charge;
    s.charge = null;
    s.spellCast = true;
    ev.push({ k: 'release', spellId });
    applySpell(s, ev, 'enemy', spellId);
    finishAction(s, ev, 'enemy', false);
  }
}

function endTurn(s: BattleState, ev: Events, side: Side): void {
  for (const status of ['gag', 'fury'] as const) {
    const value = s[side].status[status];
    if (value > 0) setStatus(s, ev, side, status, value - 1);
  }
  beginTurn(s, ev, other(side));
}

function finishAction(
  s: BattleState,
  ev: Events,
  actor: Side,
  earned: boolean
): void {
  if (s.winner) return;
  let extra = earned;
  if (
    actor === 'player' &&
    has(s, 'hourglass') &&
    s.round % 4 === 0 &&
    s.hourglassRound !== s.round
  ) {
    s.hourglassRound = s.round;
    extra = true;
  }
  if (extra) {
    s.spellCast = false;
    ev.push({ k: 'extra', side: actor });
  } else {
    endTurn(s, ev, actor);
  }
}

/** Swaps for whoever's turn it is. Null when the swap is not allowed. */
export function doSwap(s: BattleState, a: number, b: number): Events | null {
  if (s.winner) return null;
  const actor = s.turn;
  const legal = isLegalSwap(s.board, a, b);
  const ev: Events = [];
  if (!legal) {
    const free =
      actor === 'player' &&
      has(s, 'quicksilver') &&
      !s.freeSwapUsed &&
      adjacent(a, b) &&
      s.board.cells[a].type !== 'blot' &&
      s.board.cells[b].type !== 'blot';
    if (!free) return null;
    s.freeSwapUsed = true;
    swap(s.board, a, b);
    ev.push({ k: 'swap', a, b });
    return ev;
  }
  swap(s.board, a, b);
  ev.push({ k: 'swap', a, b });
  const extra = runBoard(s, ev, actor, { preferred: [b, a] });
  finishAction(s, ev, actor, extra);
  return ev;
}

/** Casts for whoever's turn it is. Null when it cannot be cast. */
export function doCast(
  s: BattleState,
  spellId: string,
  target?: number
): Events | null {
  const caster = s.turn;
  if (!canCast(s, caster, spellId)) return null;
  const spell = SPELLS[spellId];
  if (
    spell.target !== 'none' &&
    (target === undefined || !validTarget(s, spellId, target))
  ) {
    return null;
  }
  const ev: Events = [];
  const cost = costOf(s, caster, spellId);
  if (caster === 'player') s.capitalUsed = true;
  for (const color of COLORS) {
    const amount = cost[color];
    if (!amount) continue;
    s[caster].mana[color] -= amount;
    ev.push({
      k: 'mana',
      side: caster,
      color,
      amount: -amount,
      value: s[caster].mana[color],
    });
  }
  s.spellCast = true;
  s.stats.casts[spellId] = (s.stats.casts[spellId] ?? 0) + 1;

  if (caster === 'enemy' && spell.charge) {
    const stretch = s.difficulty === 'novice' ? 0.8 : s.difficulty === 'master' ? 1.15 : 1;
    const need = Math.round(spell.charge * stretch);
    s.charge = { spellId, need, broken: 0 };
    ev.push({ k: 'charge', spellId, need });
    return ev;
  }

  ev.push({ k: 'spell', side: caster, spellId });
  const extra = applySpell(s, ev, caster, spellId, target);
  if (!spell.quick) finishAction(s, ev, caster, extra);
  return ev;
}
