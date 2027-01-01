// The primitives every match, spell and status goes through. Each one changes
// the battle and records what happened for the view.

import {
  COLORS,
  legalMoves,
  reshuffle,
  resolve,
  type CascadeStep,
  type Color,
  type Gem,
} from './board';
import {
  classOf,
  enemyOf,
  has,
  manaCap,
  other,
  type BattleEvent,
  type BattleState,
  type DamageSource,
  type Side,
  type StatusKind,
} from './state';

export type Events = BattleEvent[];

const WARD_CAP = 18;

export function heal(s: BattleState, ev: Events, side: Side, n: number): void {
  const c = s[side];
  const amount = Math.min(Math.max(0, Math.round(n)), c.maxHp - c.hp);
  if (s.winner || amount <= 0) return;
  c.hp += amount;
  ev.push({ k: 'heal', side, amount, hp: c.hp });
}

export function addWard(s: BattleState, ev: Events, side: Side, n: number): void {
  const c = s[side];
  const amount = Math.min(n, WARD_CAP - c.ward);
  if (s.winner || amount <= 0) return;
  c.ward += amount;
  ev.push({ k: 'ward', side, amount, ward: c.ward });
}

export function setStatus(
  s: BattleState,
  ev: Events,
  side: Side,
  status: StatusKind,
  value: number
): void {
  s[side].status[status] = Math.max(0, value);
  ev.push({ k: 'status', side, status, value: s[side].status[status] });
}

export function changeMana(
  s: BattleState,
  ev: Events,
  side: Side,
  color: Color,
  delta: number
): number {
  const c = s[side];
  const next = Math.max(0, Math.min(manaCap(s, side), c.mana[color] + delta));
  const amount = next - c.mana[color];
  if (amount === 0) return 0;
  c.mana[color] = next;
  ev.push({ k: 'mana', side, color, amount, value: next });
  return amount;
}

export function breakCharge(s: BattleState, ev: Events): void {
  if (!s.charge) return;
  const { spellId } = s.charge;
  s.charge = null;
  s.stats.interrupts++;
  ev.push({ k: 'interrupt', spellId });
}

export function hurt(
  s: BattleState,
  ev: Events,
  side: Side,
  raw: number,
  source: DamageSource,
  pierce = false
): void {
  if (s.winner || raw <= 0) return;
  const c = s[side];
  let amount = Math.round(raw);
  if (side === 'player' && source !== 'dusk') {
    amount = Math.max(1, Math.round(raw * s.power));
    if ((source === 'scorch' || source === 'venom') && has(s, 'salamander-skin')) {
      amount = Math.max(1, Math.floor(amount / 2));
    }
  }
  const hadWard = c.ward > 0;
  const absorbed = pierce ? 0 : Math.min(c.ward, amount);
  c.ward -= absorbed;
  const lost = Math.min(c.hp, amount - absorbed);
  c.hp -= lost;
  if (side === 'enemy') s.stats.damageDealt += amount;
  else s.stats.damageTaken += lost;
  ev.push({ k: 'damage', side, amount, absorbed, hp: c.hp, ward: c.ward, source });

  if (side === 'enemy') {
    if (s.charge && source !== 'dusk') {
      s.charge.broken += amount;
      if (s.charge.broken >= s.charge.need) breakCharge(s, ev);
      else {
        ev.push({ k: 'chargeHit', broken: s.charge.broken, need: s.charge.need });
      }
    }
    if (enemyOf(s).boss && !s.enraged && c.hp > 0 && c.hp <= c.maxHp / 2) {
      s.enraged = true;
      ev.push({ k: 'enrage' });
    }
  } else if (source === 'skull' || source === 'spell') {
    if (has(s, 'hair-shirt')) {
      for (const color of classOf(s).colors) changeMana(s, ev, 'player', color, 2);
    }
    if (has(s, 'thorn-binding') && hadWard) hurt(s, ev, 'enemy', 3, 'thorn');
  }

  if (c.hp > 0 || s.winner) return;
  if (side === 'player' && has(s, 'phoenix-gall') && !s.phoenixUsed) {
    s.phoenixUsed = true;
    c.hp = Math.min(25, c.maxHp);
    ev.push({ k: 'phoenix', hp: c.hp });
    return;
  }
  s.winner = other(side);
  ev.push({ k: 'win', side: s.winner });
}

/** Turns a match, or a shattered line, into mana, damage and passives. */
function reap(
  s: BattleState,
  ev: Events,
  actor: Side,
  step: CascadeStep,
  chain: number
): boolean {
  const colors: Record<Color, number> = { ember: 0, tide: 0, leaf: 0, dusk: 0 };
  let skulls = 0;
  let florins = 0;
  for (const { gem } of step.cleared) {
    if (gem.type === 'skull') skulls++;
    else if (gem.type === 'florin') florins++;
    else if (gem.type !== 'blot') colors[gem.type]++;
  }

  const player = actor === 'player';
  const klass = classOf(s);
  let skullMatches = 0;
  let florinMatches = 0;
  let big = 0;
  let leafMatches = 0;
  let shells = 0;
  for (const match of step.matches) {
    if (match.shape !== 'three') {
      big++;
      if (match.type !== 'skull' && match.type !== 'florin' && match.type !== 'blot') {
        colors[match.type] += 1 + (player && has(s, 'lapis') ? 4 : 0);
      }
    }
    if (match.type === 'skull') skullMatches++;
    if (match.type === 'florin') florinMatches++;
    if (match.type === 'leaf') leafMatches++;
    if (!player && match.type === enemyOf(s).shellColor) shells++;
  }
  s.stats.roses += step.created.filter(c => c.gem.special === 'rose').length;

  for (const color of COLORS) {
    if (colors[color]) changeMana(s, ev, actor, color, colors[color]);
  }

  if (player) {
    if (florins) {
      s.stats.florins += florins;
      ev.push({ k: 'florin', amount: florins });
    }
    if (skullMatches && has(s, 'bone-quill')) {
      for (const color of klass.colors) changeMana(s, ev, 'player', color, 1);
    }
    if (chain > 1 && step.matches.length && has(s, 'weathercock')) {
      for (const color of klass.colors) changeMana(s, ev, 'player', color, 2);
    }
    if (big && s.classId === 'glazier') addWard(s, ev, 'player', 2 * big);
    if (s.classId === 'glazier' && step.triggered.length) {
      hurt(s, ev, 'enemy', 4 * step.triggered.length, 'spell');
    }
    if (big && has(s, 'bookmark')) heal(s, ev, 'player', 4 * big);
    if (leafMatches && s.classId === 'apiarist') {
      heal(s, ev, 'player', leafMatches);
      hurt(s, ev, 'enemy', 2 * leafMatches, 'spell', true);
    }
    if (florinMatches && has(s, 'scales')) {
      hurt(s, ev, 'enemy', 3 * florinMatches, 'spell');
    }
  } else if (shells) {
    addWard(s, ev, 'enemy', 2 * shells);
  }

  if (skulls) {
    let bonus = s[actor].status.fury > 0 ? 3 : 0;
    if (player) {
      if (s.classId === 'rubricator') bonus += 1;
      if (has(s, 'black-letter')) bonus += 3;
    } else {
      bonus += enemyOf(s).skullPower;
      if (has(s, 'black-letter')) bonus += 1;
      if (s.enraged) bonus += 2;
    }
    hurt(s, ev, other(actor), skulls + bonus * skullMatches, 'skull');
  }
  return big > 0;
}

/**
 * Lets the board settle for whoever moved it, then reshuffles if it is stuck.
 * True when a match of four or more earned another turn.
 */
export function runBoard(
  s: BattleState,
  ev: Events,
  actor: Side,
  options: { preferred?: number[]; destroy?: number[] } = {}
): boolean {
  const steps = resolve(s.board, {
    rng: s.rng,
    weights: s.weights,
    ...options,
  });
  let extra = false;
  steps.forEach((step, i) => {
    const chain = i + 1;
    ev.push({ k: 'step', step, side: actor, chain });
    s.stats.bestCascade = Math.max(s.stats.bestCascade, chain);
    if (reap(s, ev, actor, step, chain)) extra = true;
  });
  if (legalMoves(s.board).length === 0) {
    reshuffle(s.board, s.rng, s.weights);
    ev.push({ k: 'reshuffle', cells: s.board.cells.slice() });
  }
  return extra;
}

/** Rewrites gems in place (spells), then lets any new matches fall. */
export function transform(
  s: BattleState,
  ev: Events,
  actor: Side,
  changes: Array<{ index: number; type?: Gem['type']; special?: Gem['special'] }>
): void {
  if (changes.length === 0) return;
  const cells = changes.map(({ index, type, special }) => {
    const old = s.board.cells[index];
    const gem: Gem = {
      id: old.id,
      type: type ?? old.type,
      special: type === 'blot' ? 'none' : (special ?? old.special),
    };
    s.board.cells[index] = gem;
    return { index, gem };
  });
  ev.push({ k: 'transform', cells });
  runBoard(s, ev, actor);
}
