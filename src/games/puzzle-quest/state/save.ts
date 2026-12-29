// The account save: the campaign in progress (down to the gems on the board)
// and what has been achieved. The parser trusts nothing it reads.

import { CLASSES, CLASS_IDS, DIFFICULTIES } from '../content/classes';
import { ENEMY_BY_ID } from '../content/enemies';
import { EVENT_BY_ID } from '../content/events';
import { RELIC_BY_ID } from '../content/relics';
import { SPELLS } from '../content/spells';
import type { ClassId, Difficulty } from '../content/types';
import { CELLS, COLORS, GEM_TYPES, type Gem } from '../logic/board';
import {
  LOADOUT_SIZE,
  emptyStats,
  type Card,
  type MapNode,
  type NodeKind,
  type Phase,
  type Run,
  type RunStats,
  type Ware,
} from '../logic/campaign';
import { STATUS_KINDS, type BattleState, type Combatant } from '../logic/state';

export const SAVE_ID = 'puzzle-quest';

export interface Meta {
  wins: Record<ClassId, number>;
  masterWins: number;
  bestScore: number;
  bestEndless: number;
  endlessUnlocked: boolean;
  taught: boolean;
}

export interface SaveData {
  version: 1;
  run: Run | null;
  meta: Meta;
}

export const emptyMeta = (): Meta => ({
  wins: { rubricator: 0, glazier: 0, apiarist: 0 },
  masterWins: 0,
  bestScore: 0,
  bestEndless: 0,
  endlessUnlocked: false,
  taught: false,
});

type Bag = Record<string, unknown>;

const bag = (v: unknown): Bag =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Bag) : {};

const num = (v: unknown, fallback = 0, min = 0, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.max(min, Math.min(max, v))
    : fallback;

const int = (v: unknown, fallback = 0, min = 0, max = 1e9): number =>
  Math.floor(num(v, fallback, min, max));

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const known = <T extends object>(v: unknown, table: T): v is string =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(table, v);

const names = (v: unknown, table: object): string[] =>
  Array.from(new Set(list(v).filter((x): x is string => known(x, table))));

function parseMeta(raw: unknown): Meta {
  const m = bag(raw);
  const wins = bag(m.wins);
  return {
    wins: {
      rubricator: int(wins.rubricator),
      glazier: int(wins.glazier),
      apiarist: int(wins.apiarist),
    },
    masterWins: int(m.masterWins),
    bestScore: int(m.bestScore),
    bestEndless: int(m.bestEndless),
    endlessUnlocked: m.endlessUnlocked === true,
    taught: m.taught === true,
  };
}

const NODE_KINDS: NodeKind[] = ['fight', 'elite', 'shrine', 'merchant', 'event', 'boss'];

function parseMap(raw: unknown): MapNode[] | null {
  const items = list(raw);
  if (items.length === 0 || items.length > 40) return null;
  const nodes: MapNode[] = [];
  for (const [i, item] of items.entries()) {
    const n = bag(item);
    const kind = n.kind as NodeKind;
    if (n.id !== i || !NODE_KINDS.includes(kind)) return null;
    const node: MapNode = {
      id: i,
      layer: int(n.layer, 0, 0, 9),
      x: num(n.x, 0.5, 0, 1),
      kind,
      next: list(n.next).filter(
        (x): x is number => Number.isInteger(x) && (x as number) > i && (x as number) < items.length
      ),
    };
    if (kind === 'fight' || kind === 'elite' || kind === 'boss') {
      if (!known(n.enemyId, ENEMY_BY_ID)) return null;
      node.enemyId = n.enemyId;
    }
    if (kind === 'event') {
      if (!known(n.eventId, EVENT_BY_ID)) return null;
      node.eventId = n.eventId;
    }
    nodes.push(node);
  }
  return nodes;
}

function parseCombatant(raw: unknown): Combatant | null {
  const c = bag(raw);
  const maxHp = int(c.maxHp, 0, 0, 9999);
  if (maxHp <= 0) return null;
  const mana = bag(c.mana);
  const status = bag(c.status);
  return {
    hp: int(c.hp, maxHp, 0, maxHp),
    maxHp,
    ward: int(c.ward, 0, 0, 60),
    mana: Object.fromEntries(COLORS.map(k => [k, int(mana[k], 0, 0, 30)])) as Combatant['mana'],
    status: Object.fromEntries(
      STATUS_KINDS.map(k => [k, int(status[k], 0, 0, 99)])
    ) as Combatant['status'],
  };
}

function parseGem(raw: unknown): Gem | null {
  const g = bag(raw);
  const type = g.type as Gem['type'];
  const special = g.special as Gem['special'];
  if (type !== 'blot' && !(GEM_TYPES as readonly string[]).includes(type)) return null;
  if (!['none', 'row', 'column', 'burst', 'rose'].includes(special)) return null;
  return { id: int(g.id), type, special };
}

function parseBattle(raw: unknown, run: Run): BattleState | null {
  const b = bag(raw);
  const board = bag(b.board);
  const cells = list(board.cells).map(parseGem);
  const player = parseCombatant(b.player);
  const enemy = parseCombatant(b.enemy);
  if (
    !known(b.enemyId, ENEMY_BY_ID) ||
    cells.length !== CELLS ||
    cells.some(cell => cell === null) ||
    !player ||
    !enemy
  ) {
    return null;
  }
  const gems = cells as Gem[];
  const weights = bag(b.weights);
  const stats = bag(b.stats);
  const charge = bag(b.charge);
  return {
    enemyId: b.enemyId,
    classId: run.classId,
    difficulty: run.difficulty,
    relics: [...run.relics],
    loadout: names(b.loadout, SPELLS).filter(id => run.spells.includes(id)),
    power: num(b.power, 1, 0.1, 20),
    rng: { state: int(bag(b.rng).state, 1, 0, 0xffffffff) },
    board: {
      cells: gems,
      nextId: Math.max(int(board.nextId, 1), ...gems.map(g => g.id + 1)),
    },
    weights: Object.fromEntries(
      GEM_TYPES.map(t => [t, num(weights[t], 1, 0.05, 10)])
    ) as BattleState['weights'],
    player,
    enemy,
    turn: b.turn === 'enemy' ? 'enemy' : 'player',
    round: int(b.round, 1, 1, 9999),
    spellCast: b.spellCast === true,
    charge: known(charge.spellId, SPELLS)
      ? { spellId: charge.spellId, need: int(charge.need, 8, 1, 999), broken: int(charge.broken) }
      : null,
    freeSwapUsed: b.freeSwapUsed === true,
    capitalUsed: b.capitalUsed === true,
    phoenixUsed: b.phoenixUsed === true,
    hourglassRound: int(b.hourglassRound),
    enraged: b.enraged === true,
    winner: b.winner === 'player' || b.winner === 'enemy' ? b.winner : null,
    stats: {
      damageDealt: int(stats.damageDealt),
      damageTaken: int(stats.damageTaken),
      bestCascade: int(stats.bestCascade),
      interrupts: int(stats.interrupts),
      roses: int(stats.roses),
      florins: int(stats.florins),
      casts: Object.fromEntries(
        Object.entries(bag(stats.casts))
          .filter(([id]) => known(id, SPELLS))
          .map(([id, n]) => [id, int(n)])
      ),
    },
  };
}

function parseCard(raw: unknown): Card | null {
  const c = bag(raw);
  if (c.k === 'relic' && known(c.id, RELIC_BY_ID)) return { k: 'relic', id: c.id };
  if (c.k === 'spell' && known(c.id, SPELLS)) return { k: 'spell', id: c.id };
  if (c.k === 'vigor') return { k: 'vigor', amount: int(c.amount, 7, 1, 30) };
  return null;
}

function parseWare(raw: unknown): Ware | null {
  const w = bag(raw);
  const price = int(w.price, 50, 1, 999);
  const sold = w.sold === true;
  if (w.k === 'poultice' || w.k === 'candle') return { k: w.k, price, sold };
  if (w.k === 'relic' && known(w.id, RELIC_BY_ID)) return { k: 'relic', id: w.id, price, sold };
  if (w.k === 'spell' && known(w.id, SPELLS)) return { k: 'spell', id: w.id, price, sold };
  return null;
}

const present = <T>(v: T | null): v is T => v !== null;

function parsePhase(raw: unknown): Phase {
  const p = bag(raw);
  switch (p.k) {
    case 'reward':
      return {
        k: 'reward',
        cards: list(p.cards).map(parseCard).filter(present).slice(0, 3),
        florins: int(p.florins),
        healed: int(p.healed),
      };
    case 'merchant':
      return { k: 'merchant', stock: list(p.stock).map(parseWare).filter(present).slice(0, 8) };
    case 'event':
      return known(p.eventId, EVENT_BY_ID)
        ? { k: 'event', eventId: p.eventId, result: typeof p.result === 'string' ? p.result : null }
        : { k: 'map' };
    case 'battle':
    case 'shrine':
    case 'defeat':
    case 'chapter':
    case 'victory':
      return { k: p.k };
    default:
      return { k: 'map' };
  }
}

function parseStats(raw: unknown): RunStats {
  const s = bag(raw);
  const out = emptyStats();
  for (const key of Object.keys(out) as Array<keyof RunStats>) out[key] = int(s[key]);
  return out;
}

export function parseRun(raw: unknown): Run | null {
  const r = bag(raw);
  if (!known(r.classId, CLASSES) || !CLASS_IDS.includes(r.classId as ClassId)) return null;
  if (!known(r.difficulty, DIFFICULTIES)) return null;
  const map = parseMap(r.map);
  if (!map || bag(r.phase).k === 'over') return null;
  const classId = r.classId as ClassId;
  const klass = CLASSES[classId];
  const spells = names(r.spells, SPELLS).filter(
    id => klass.starting.includes(id) || klass.learnable.includes(id)
  );
  for (const id of klass.starting) if (!spells.includes(id)) spells.push(id);
  let loadout = names(r.loadout, SPELLS)
    .filter(id => spells.includes(id))
    .slice(0, LOADOUT_SIZE);
  if (loadout.length === 0) loadout = klass.starting.slice(0, LOADOUT_SIZE);
  const maxHp = int(r.maxHp, klass.hp, 20, 999);
  const run: Run = {
    classId,
    difficulty: r.difficulty as Difficulty,
    rng: { state: int(bag(r.rng).state, 1, 0, 0xffffffff) },
    chapter: int(r.chapter, 1, 1, 4),
    map,
    at: Number.isInteger(r.at) && map[r.at as number] ? (r.at as number) : null,
    visited: list(r.visited).filter((x): x is number => Number.isInteger(x) && Boolean(map[x as number])),
    hp: int(r.hp, maxHp, 1, maxHp),
    maxHp,
    florins: int(r.florins, 0, 0, 999999),
    relics: names(r.relics, RELIC_BY_ID),
    spells,
    loadout,
    candles: int(r.candles, 1, 0, 99),
    phoenixUsed: r.phoenixUsed === true,
    phase: parsePhase(r.phase),
    battle: null,
    score: int(r.score),
    endless: typeof r.endless === 'number' ? int(r.endless, 0, 0, 9999) : null,
    stats: parseStats(r.stats),
  };
  if (run.phase.k === 'battle') {
    run.battle = parseBattle(r.battle, run);
    if (!run.battle) {
      // A spoilt battle costs nothing: step back to before the node.
      run.phase = { k: 'map' };
      if (run.endless === null) {
        run.visited = run.visited.filter(id => id !== run.at);
        run.at = run.visited.length ? run.visited[run.visited.length - 1] : null;
      }
    }
  }
  return run;
}

export function parseSave(raw: unknown): SaveData {
  const s = bag(raw);
  return { version: 1, run: parseRun(s.run), meta: parseMeta(s.meta) };
}
