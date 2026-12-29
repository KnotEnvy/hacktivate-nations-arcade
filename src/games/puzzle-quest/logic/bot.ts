// A simulated player, used by the hint system and by the balance tests. It
// plays by the same rules and sees the same board as a person.

import { SPELLS } from '../content/spells';
import {
  CELLS,
  COLORS,
  SIZE,
  block3,
  cloneBoard,
  indexOf,
  type Gem,
} from './board';
import { doCast, doSwap } from './battle';
import {
  buy,
  chooseEvent,
  concludeBattle,
  enterNode,
  leaveEvent,
  leaveShop,
  nextChapter,
  nextEndlessFight,
  nodeById,
  openNodes,
  retry,
  takeCard,
  takeShrine,
  type Run,
} from './campaign';
import {
  aiRng,
  chooseEnemyAction,
  rankMoves,
  tally,
  type Action,
  type Judgement,
} from './ai';
import { nextFloat } from './rng';
import { besides, validTarget } from './spells';
import { canCast, type BattleState } from './state';

export interface BotSkill {
  judge: Judgement;
  /** Chance per turn of noticing an affordable spell. */
  casts: number;
}

export const BOT_SKILLS = {
  /** Takes what it sees; often forgets its spells. */
  novice: {
    judge: { style: { skull: 3, own: 1, other: 0.6, extra: 3, deny: 0 }, noise: 10, caution: 0, deny: 0 },
    casts: 0.5,
  },
  /** A player who has understood the game. */
  steady: {
    judge: { style: { skull: 3.5, own: 1.5, other: 0.5, extra: 6, deny: 0.6 }, noise: 3, caution: 0.4, deny: 1 },
    casts: 0.85,
  },
  /** Reads the board for both sides every turn. */
  sharp: {
    judge: { style: { skull: 3.5, own: 1.6, other: 0.5, extra: 8, deny: 1 }, noise: 0.3, caution: 0.9, deny: 1.3 },
    casts: 1,
  },
} satisfies Record<string, BotSkill>;

/** The most rewarding target for a spell that asks for one. */
export function bestTarget(s: BattleState, spellId: string): number {
  let best = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < CELLS; i++) {
    if (!validTarget(s, spellId, i)) continue;
    const score = targetScore(s, spellId, i);
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}

function targetScore(s: BattleState, spellId: string, i: number): number {
  const board = cloneBoard(s.board);
  const cell = board.cells[i];
  const value = (gem: Gem) =>
    gem.type === 'skull'
      ? 3
      : gem.type !== 'blot' && gem.type !== 'florin' && s.player.mana[gem.type] < 14
        ? 1
        : 0.3;
  let destroy: number[] | undefined;
  switch (spellId) {
    case 'strikethrough':
      destroy = Array.from({ length: SIZE }, (_, c) => indexOf(Math.floor(i / SIZE), c));
      break;
    case 'glass-cutter':
      destroy = Array.from({ length: SIZE }, (_, r) => indexOf(r, i % SIZE));
      break;
    case 'rose-shatter':
      destroy = board.cells.flatMap((gem, j) => (gem.type === cell.type ? [j] : []));
      break;
    case 'stain':
      for (const j of besides(i)) {
        if (board.cells[j].type !== 'blot') {
          board.cells[j] = { ...board.cells[j], type: cell.type };
        }
      }
      break;
    case 'kiln-kiss':
      return value(cell) * 3 + block3(i).reduce((n, j) => n + value(board.cells[j]), 0);
  }
  if (destroy) {
    const gone = destroy.reduce((n, j) => n + value(board.cells[j]), 0);
    const gains = tally(board, destroy);
    return gone + gains.skulls;
  }
  const gains = tally(board);
  const mana = COLORS.reduce((n, c) => n + gains.colors[c], 0);
  return gains.skulls * 3 + mana + (gains.extra ? 6 : 0);
}

/** Whether casting now is better than holding the mana. */
export function wantsSpell(s: BattleState, spellId: string): boolean {
  const me = s.player;
  const foe = s.enemy;
  const missing = me.maxHp - me.hp;
  const count = (type: string) =>
    s.board.cells.filter(g => g.type === type).length;
  switch (spellId) {
    case 'honey-salve':
      return missing >= 9;
    case 'mend-lead':
      return missing >= 10;
    case 'came-ward':
      return me.ward < 8;
    case 'fevered-hand':
      return me.status.fury === 0;
    case 'scorching-rubric':
      // Burns do not stack: wait for the last one to die down.
      return foe.status.scorch < 3;
    case 'sting':
      return foe.status.venom < 7;
    case 'smoke-hive':
      return Boolean(s.charge) || foe.status.gag === 0;
    case 'drowsy-nectar':
      return true;
    case 'oak-gall':
      return COLORS.some(c => foe.mana[c] >= 5);
    case 'cinder-script':
      return count('tide') >= 9;
    case 'wax-seal':
      return count('skull') >= 5;
    case 'falling-pane':
      return me.ward >= 3 || foe.hp <= 10;
    case 'queens-wrath':
      return foe.status.venom >= 3 || foe.hp <= 8;
    default:
      return true;
  }
}

export function botAction(s: BattleState, skill: BotSkill): Action {
  const rng = aiRng(s);
  const ranked = rankMoves(s, 'player', skill.judge, rng);
  if (!s.spellCast && nextFloat(rng) < skill.casts) {
    const usable = s.loadout.filter(
      id => canCast(s, 'player', id) && wantsSpell(s, id)
    );
    // Dearest first: big spells should not be starved by small ones.
    usable.sort((a, b) => totalCost(b) - totalCost(a));
    const id = usable[0];
    if (id && !(ranked[0]?.score > 500)) {
      return SPELLS[id].target === 'none'
        ? { kind: 'cast', spellId: id }
        : { kind: 'cast', spellId: id, target: bestTarget(s, id) };
    }
  }
  const [a, b] = ranked[0].move;
  return { kind: 'swap', a, b, considered: [ranked[0].move] };
}

const totalCost = (id: string): number =>
  COLORS.reduce((n, c) => n + (SPELLS[id].cost[c] ?? 0), 0);

export function applyAction(s: BattleState, action: Action) {
  return action.kind === 'swap'
    ? doSwap(s, action.a, action.b)
    : doCast(s, action.spellId, action.target);
}

/** One campaign decision or battle action. False when the run has ended. */
export function botRunStep(run: Run, skill: BotSkill): boolean {
  const phase = run.phase;
  switch (phase.k) {
    case 'map': {
      if (run.endless !== null) {
        nextEndlessFight(run);
        return true;
      }
      const open = openNodes(run).map(id => nodeById(run, id)!);
      const healthy = run.hp > run.maxHp * 0.7;
      const rank = (kind: string) =>
        kind === 'elite' ? (healthy ? 3 : 0) : kind === 'shrine' ? (healthy ? 1 : 3) : 2;
      open.sort((a, b) => rank(b.kind) - rank(a.kind) || a.id - b.id);
      return enterNode(run, open[0].id);
    }
    case 'battle': {
      const battle = run.battle!;
      if (battle.winner) {
        concludeBattle(run);
        return true;
      }
      const action =
        battle.turn === 'player'
          ? botAction(battle, skill)
          : chooseEnemyAction(battle);
      if (!applyAction(battle, action)) {
        throw new Error(`Illegal ${battle.turn} action ${JSON.stringify(action)}`);
      }
      return true;
    }
    case 'reward': {
      const relic = phase.cards.findIndex(c => c.k === 'relic');
      const spell = phase.cards.findIndex(c => c.k === 'spell');
      const card = relic >= 0 ? relic : spell >= 0 ? spell : null;
      const learned = card === null ? undefined : phase.cards[card];
      takeCard(run, card);
      // Try a newly learned spell in place of one of the four.
      if (learned?.k === 'spell' && !run.loadout.includes(learned.id)) {
        run.loadout[run.rng.state % run.loadout.length] = learned.id;
      }
      return true;
    }
    case 'shrine':
      takeShrine(run, run.hp < run.maxHp * 0.75 ? 'rest' : 'vigil');
      return true;
    case 'merchant': {
      phase.stock.forEach((ware, i) => {
        if (ware.k === 'relic' || (ware.k === 'poultice' && run.hp < run.maxHp * 0.6)) {
          buy(run, i);
        }
      });
      leaveShop(run);
      return true;
    }
    case 'event':
      if (phase.result === null) {
        if (!chooseEvent(run, run.hp > run.maxHp * 0.5 ? 0 : 1)) chooseEvent(run, 1);
      }
      leaveEvent(run);
      return true;
    case 'defeat':
      return retry(run);
    case 'chapter':
      nextChapter(run);
      return true;
    case 'victory':
    case 'over':
      return false;
  }
}
