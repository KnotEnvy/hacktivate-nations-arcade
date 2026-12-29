// How enemies choose. They see the same board the player does, never the gems
// still to fall, and they weigh what a move leaves behind for the other side.

import { SPELLS } from '../content/spells';
import type { AiStyle } from '../content/types';
import {
  COLORS,
  cloneBoard,
  legalMoves,
  resolve,
  swap,
  type Board,
  type Color,
} from './board';
import { makeRng, nextFloat, type Rng } from './rng';
import {
  canCast,
  difficultyOf,
  enemyOf,
  other,
  type BattleState,
  type Side,
} from './state';

export interface Gains {
  skulls: number;
  skullMatches: number;
  colors: Record<Color, number>;
  florins: number;
  extra: boolean;
}

export type Move = [number, number];

export interface Scored {
  move: Move;
  score: number;
  gains: Gains;
}

export type Action =
  | { kind: 'swap'; a: number; b: number; considered: Move[] }
  | { kind: 'cast'; spellId: string; target?: number };

export interface Judgement {
  style: AiStyle;
  noise: number;
  caution: number;
  deny: number;
}

/** What a swap would win, with unknown gems falling in as ink. */
export function preview(board: Board, a: number, b: number): [Gains, Board] {
  const next = cloneBoard(board);
  swap(next, a, b);
  return [tally(next, undefined, [b, a]), next];
}

export function tally(
  board: Board,
  destroy?: number[],
  preferred?: number[]
): Gains {
  const gains: Gains = {
    skulls: 0,
    skullMatches: 0,
    colors: { ember: 0, tide: 0, leaf: 0, dusk: 0 },
    florins: 0,
    extra: false,
  };
  const steps = resolve(board, {
    rng: makeRng(0),
    weights: { ember: 1, tide: 1, leaf: 1, dusk: 1, skull: 1, florin: 1 },
    blind: true,
    destroy,
    preferred,
  });
  for (const step of steps) {
    for (const { gem } of step.cleared) {
      if (gem.type === 'skull') gains.skulls++;
      else if (gem.type === 'florin') gains.florins++;
      else if (gem.type !== 'blot') gains.colors[gem.type]++;
    }
    for (const match of step.matches) {
      if (match.shape !== 'three') gains.extra = true;
      if (match.type === 'skull') gains.skullMatches++;
    }
  }
  return gains;
}

/** How short a side is of each colour for the spells it carries. */
function hunger(s: BattleState, side: Side): Record<Color, number> {
  const spells = side === 'player' ? s.loadout : enemyOf(s).spells;
  const want: Record<Color, number> = { ember: 0, tide: 0, leaf: 0, dusk: 0 };
  for (const id of spells) {
    for (const color of COLORS) {
      const cost = SPELLS[id].cost[color] ?? 0;
      want[color] = Math.max(want[color], cost - s[side].mana[color]);
    }
  }
  return want;
}

function skullBonus(s: BattleState, side: Side): number {
  const fury = s[side].status.fury > 0 ? 3 : 0;
  if (side === 'player') return fury + (s.classId === 'rubricator' ? 2 : 0);
  return fury + enemyOf(s).skullPower + (s.enraged ? 2 : 0);
}

function worth(
  s: BattleState,
  side: Side,
  gains: Gains,
  judge: Judgement,
  want: Record<Color, number>,
  theirs: Record<Color, number>
): number {
  const { style } = judge;
  const foe = s[other(side)];
  const damage = gains.skulls + gains.skullMatches * skullBonus(s, side);
  let score = damage * style.skull + gains.florins * (side === 'player' ? 0.5 : 0.2);
  if (damage >= foe.hp + foe.ward) score += 1000;
  if (side === 'player' && s.charge) score += damage * style.skull * 1.5;
  for (const color of COLORS) {
    const n = gains.colors[color];
    if (!n) continue;
    const useful = Math.min(n, want[color]);
    score += useful * style.own + (n - useful) * style.other;
    score += Math.min(n, theirs[color]) * style.deny * judge.deny;
  }
  if (gains.extra) score += style.extra;
  return score;
}

const REPLY_STYLE: AiStyle = { skull: 3, own: 1, other: 0.4, extra: 5, deny: 0 };

/** Every legal swap, best first. */
export function rankMoves(
  s: BattleState,
  side: Side,
  judge: Judgement,
  rng: Rng
): Scored[] {
  const want = hunger(s, side);
  const theirs = hunger(s, other(side));
  const scored = legalMoves(s.board).map(move => {
    const [gains, board] = preview(s.board, move[0], move[1]);
    const score =
      worth(s, side, gains, judge, want, theirs) +
      (nextFloat(rng) - 0.5) * judge.noise;
    return { move, score, gains, board };
  });
  scored.sort((a, b) => b.score - a.score);
  if (judge.caution > 0) {
    const reply: Judgement = { style: REPLY_STYLE, noise: 0, caution: 0, deny: 0 };
    for (const candidate of scored.slice(0, 10)) {
      if (candidate.gains.extra) continue;
      let best = 0;
      for (const [a, b] of legalMoves(candidate.board)) {
        const [gains] = preview(candidate.board, a, b);
        best = Math.max(
          best,
          worth(s, other(side), gains, reply, theirs, want)
        );
      }
      candidate.score -= Math.min(best, 60) * judge.caution * 0.6;
    }
    // Only the looked-ahead moves stay comparable.
    const head = scored.slice(0, 10).sort((a, b) => b.score - a.score);
    scored.splice(0, head.length, ...head);
  }
  return scored.map(({ move, score, gains }) => ({ move, score, gains }));
}

export const aiRng = (s: BattleState): Rng =>
  makeRng(s.rng.state ^ Math.imul(s.round + 1, 2654435761));

/** Spells that would be wasted right now. */
function pointless(s: BattleState, spellId: string): boolean {
  const manaHeld = COLORS.reduce((n, c) => n + s.player.mana[c], 0);
  switch (spellId) {
    case 'shell':
    case 'anoint':
    case 'stone-skin':
      return s.enemy.ward > 8;
    case 'brine-blessing':
      return s.enemy.hp > s.enemy.maxHp * 0.7;
    case 'paw-swipe':
    case 'undertow':
    case 'unwrite':
      return manaHeld < 4;
    case 'gutterspout':
      return s.enemy.ward < 6;
    default:
      return false;
  }
}

export function chooseEnemyAction(s: BattleState): Action {
  const difficulty = difficultyOf(s);
  const enemy = enemyOf(s);
  const rng = aiRng(s);
  const ranked = rankMoves(
    s,
    'enemy',
    {
      style: enemy.style,
      noise: difficulty.noise,
      caution: difficulty.caution,
      deny: difficulty.deny,
    },
    rng
  );
  const best = ranked[0];
  const lethal = best && best.score > 500;
  if (!lethal && !s.spellCast) {
    for (const id of enemy.spells) {
      if (!canCast(s, 'enemy', id) || pointless(s, id)) continue;
      // A free turn on the board is worth taking before a slow spell.
      if (!SPELLS[id].quick && best?.gains.extra) continue;
      if (s.difficulty === 'novice' && nextFloat(rng) < 0.35) continue;
      return { kind: 'cast', spellId: id };
    }
  }
  const [a, b] = best.move;
  const considered = [ranked[2], ranked[1], best]
    .filter(Boolean)
    .map(r => r.move);
  return { kind: 'swap', a, b, considered };
}
