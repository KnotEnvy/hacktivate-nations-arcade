// What each spell does. Costs and words live in content/spells.

import {
  CELLS,
  COLORS,
  SIZE,
  colOf,
  indexOf,
  rowOf,
  type Gem,
  type GemType,
} from './board';
import {
  addWard,
  breakCharge,
  changeMana,
  heal,
  hurt,
  runBoard,
  setStatus,
  transform,
  type Events,
} from './effects';
import { sample, shuffle } from './rng';
import type { BattleState, Side } from './state';

const all = Array.from({ length: CELLS }, (_, i) => i);
const rowCells = (row: number) =>
  Array.from({ length: SIZE }, (_, c) => indexOf(row, c));
const columnCells = (col: number) =>
  Array.from({ length: SIZE }, (_, r) => indexOf(r, col));

/** The two gems either side of one, or the next two inward at an edge. */
export function besides(i: number): number[] {
  const col = Math.max(1, Math.min(SIZE - 2, colOf(i)));
  return [col - 1, col, col + 1]
    .map(c => indexOf(rowOf(i), c))
    .filter(j => j !== i);
}

/** Random plain gems that pass `keep`. */
function choose(
  s: BattleState,
  count: number,
  keep: (gem: Gem) => boolean
): number[] {
  return sample(
    s.rng,
    all.filter(i => {
      const gem = s.board.cells[i];
      return gem.type !== 'blot' && gem.special === 'none' && keep(gem);
    }),
    count
  );
}

const paint = (
  s: BattleState,
  ev: Events,
  actor: Side,
  count: number,
  type: GemType
) =>
  transform(
    s,
    ev,
    actor,
    choose(s, count, gem => gem.type !== type).map(index => ({ index, type }))
  );

const repaintAll = (
  s: BattleState,
  ev: Events,
  from: GemType,
  to: GemType
) =>
  transform(
    s,
    ev,
    'player',
    all
      .filter(i => s.board.cells[i].type === from)
      .map(index => ({ index, type: to }))
  );

const fullestColor = (s: BattleState, side: Side) =>
  COLORS.reduce((best, c) => (s[side].mana[c] > s[side].mana[best] ? c : best));

/** Whether a target makes sense for a targeted spell. */
export function validTarget(
  s: BattleState,
  spellId: string,
  target: number
): boolean {
  if (!Number.isInteger(target) || target < 0 || target >= CELLS) return false;
  if (spellId === 'kiln-kiss') {
    const gem = s.board.cells[target];
    return gem.type !== 'blot' && gem.special === 'none';
  }
  if (spellId === 'stain' || spellId === 'rose-shatter') {
    return s.board.cells[target].type !== 'blot';
  }
  return true;
}

/** Runs a spell's effect. True when it earned another turn (heavy spells). */
export function applySpell(
  s: BattleState,
  ev: Events,
  caster: Side,
  spellId: string,
  target = 0
): boolean {
  const foe: Side = caster === 'player' ? 'enemy' : 'player';
  const wound = (n: number, pierce = false) =>
    hurt(s, ev, foe, n, 'spell', pierce);
  // Burns do not stack (a fresh one only re-lights); venom does, to a limit.
  const scorch = (n: number) =>
    setStatus(s, ev, foe, 'scorch', Math.max(n, s[foe].status.scorch));
  const envenom = (n: number) =>
    setStatus(s, ev, foe, 'venom', Math.min(8, s[foe].status.venom + n));
  const gag = (turns: number) => {
    setStatus(s, ev, foe, 'gag', turns);
    if (foe === 'enemy') breakCharge(s, ev);
  };

  switch (spellId) {
    case 'red-stroke':
      wound(11);
      break;
    case 'skull-ink':
      paint(s, ev, caster, 5, 'skull');
      break;
    case 'scorching-rubric':
      scorch(5);
      break;
    case 'fevered-hand':
      setStatus(s, ev, caster, 'fury', 3);
      break;
    case 'strikethrough':
      wound(3);
      return runBoard(s, ev, caster, { destroy: rowCells(rowOf(target)) });
    case 'final-flourish':
      wound(s.enemy.hp * 2 < s.enemy.maxHp ? 24 : 16);
      break;
    case 'oak-gall':
      for (const c of COLORS) changeMana(s, ev, 'enemy', c, -5);
      break;
    case 'cinder-script':
      repaintAll(s, ev, 'tide', 'ember');
      break;
    case 'came-ward':
      addWard(s, ev, caster, 6);
      break;
    case 'glass-cutter':
      wound(6);
      return runBoard(s, ev, caster, { destroy: columnCells(colOf(target)) });
    case 'kiln-kiss':
      transform(s, ev, caster, [{ index: target, special: 'burst' }]);
      break;
    case 'stain': {
      const type = s.board.cells[target].type;
      transform(
        s,
        ev,
        caster,
        besides(target)
          .filter(i => {
            const gem = s.board.cells[i];
            return gem.type !== type && gem.type !== 'blot';
          })
          .map(index => ({ index, type }))
      );
      break;
    }
    case 'rose-shatter': {
      const type = s.board.cells[target].type;
      const cells = all.filter(i => s.board.cells[i].type === type);
      // Skulls already strike as they shatter.
      if (type !== 'skull') wound(cells.length);
      return runBoard(s, ev, caster, { destroy: cells });
    }
    case 'mend-lead':
      heal(s, ev, caster, 12);
      break;
    case 'falling-pane':
      wound(9 + Math.floor(s.player.ward / 2));
      break;
    case 'lancet-light':
      transform(
        s,
        ev,
        caster,
        choose(s, 4, () => true).map((index, k) => ({
          index,
          special: k % 2 ? ('column' as const) : ('row' as const),
        }))
      );
      break;
    case 'sting':
      envenom(3);
      break;
    case 'honey-salve':
      heal(s, ev, caster, 12);
      setStatus(s, ev, caster, 'scorch', 0);
      break;
    case 'swarm':
      for (let i = 0; i < 4; i++) wound(2, true);
      break;
    case 'smoke-hive':
      gag(2);
      break;
    case 'pollinate':
      paint(s, ev, caster, 4, 'leaf');
      break;
    case 'drowsy-nectar':
      setStatus(s, ev, foe, 'daze', 1);
      breakCharge(s, ev);
      break;
    case 'wax-seal':
      transform(
        s,
        ev,
        caster,
        choose(s, 5, gem => gem.type === 'skull').map(index => ({ index, type: 'leaf' as const }))
      );
      break;
    case 'queens-wrath':
      wound(6 + 3 * s.enemy.status.venom);
      break;

    case 'shell':
      addWard(s, ev, caster, 8);
      break;
    case 'hunting-call':
      paint(s, ev, caster, 3, 'skull');
      break;
    case 'paw-swipe': {
      const color = fullestColor(s, 'player');
      const taken = -changeMana(s, ev, 'player', color, -5);
      changeMana(s, ev, 'enemy', color, taken);
      break;
    }
    case 'discord': {
      const picked = choose(s, 9, () => true);
      const types = shuffle(
        s.rng,
        picked.map(i => s.board.cells[i].type)
      );
      transform(
        s,
        ev,
        caster,
        picked.map((index, k) => ({ index, type: types[k] }))
      );
      break;
    }
    case 'anoint':
      addWard(s, ev, caster, 6);
      heal(s, ev, caster, 3);
      break;
    case 'slow-crusade':
      wound(13);
      break;
    case 'burning-dung':
      scorch(3);
      break;
    case 'twin-fang':
      wound(4);
      envenom(2);
      break;
    case 'crowing-hex':
      wound(4);
      gag(2);
      break;
    case 'talon-dive':
      wound(16);
      break;
    case 'stone-gaze':
      paint(s, ev, caster, 5, 'blot');
      break;
    case 'regents-glare':
      wound(15);
      gag(2);
      break;
    case 'great-foot': {
      let best = 0;
      let bestCount = -1;
      for (let c = 0; c < SIZE; c++) {
        const count = columnCells(c).filter(
          i => s.board.cells[i].type === 'skull' || s.board.cells[i].type === 'leaf'
        ).length;
        if (count > bestCount) {
          best = c;
          bestCount = count;
        }
      }
      runBoard(s, ev, caster, { destroy: columnCells(best) });
      break;
    }
    case 'undertow': {
      let drained = 0;
      for (const c of COLORS) drained -= changeMana(s, ev, 'player', c, -4);
      heal(s, ev, caster, Math.ceil(drained / 2));
      break;
    }
    case 'ink-cloud':
      paint(s, ev, caster, 6, 'blot');
      break;
    case 'brine-blessing':
      heal(s, ev, caster, 22);
      break;
    case 'tail-lash':
      wound(9);
      break;
    case 'swallow-page':
      runBoard(s, ev, caster, {
        destroy: [...rowCells(SIZE - 2), ...rowCells(SIZE - 1)],
      });
      wound(12);
      break;
    case 'belly-bellow':
      paint(s, ev, caster, 4, 'skull');
      break;
    case 'stone-skin':
      addWard(s, ev, caster, 14);
      break;
    case 'gutterspout':
      wound(4 + Math.floor(s.enemy.ward / 2));
      break;
    case 'unwrite':
      changeMana(s, ev, 'player', fullestColor(s, 'player'), -8);
      paint(s, ev, caster, 3, 'blot');
      break;
    case 'cinder-canticle':
      scorch(6);
      break;
    case 'ember-lick':
      wound(8);
      break;
    case 'erasure':
      for (const c of COLORS) changeMana(s, ev, 'player', c, -99);
      wound(17);
      break;
    case 'blotfall':
      paint(s, ev, caster, 7, 'blot');
      break;
    case 'rend':
      wound(9);
      envenom(3);
      break;
  }
  return false;
}
