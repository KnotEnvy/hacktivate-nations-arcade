// The one saved document. Everything needed to resume on any device, at any
// moment: mid-battle, mid-puzzle or mid-sentence. The parser never throws and
// never trusts a field.

import { isElement } from '../content/elements';
import { isEnemyId } from '../content/enemies';
import { isBrushId, isCharmId } from '../content/gear';
import { HEROES, HERO_IDS, isHeroId, type HeroId } from '../content/heroes';
import { PUZZLE_BY_ID } from '../content/puzzles';
import { puzzleById } from '../puzzles/generate';
import { NODE_BY_ID } from '../content/regions';
import { SCENES } from '../content/story';
import { CELLS, COLS } from '../battle/path';
import type { BattleState, Difficulty, TileKind } from '../battle/types';

export type Place =
  | 'title'
  | 'town'
  | 'map'
  | 'battle'
  | 'puzzle'
  | 'story';

export interface HeroSave {
  joined: boolean;
  skills: string[];
  charm: string | null;
}

export interface PuzzleSave {
  id: string;
  /** Node it belongs to, or 'tower'. */
  node: string;
  /** Flipped left to right, for tower floors. */
  mirrored: boolean;
  /** Family-specific board state; the puzzle scene validates it. */
  state: unknown;
  history: unknown[];
  hints: number;
  made: number;
}

export interface BattleSave {
  /** Node being fought over, or 'tower'. */
  node: string;
  state: BattleState;
}

const TIPS = ['ink', 'push'] as const;
export type Tip = (typeof TIPS)[number];

export interface Stats {
  battles: number;
  bosses: number;
  rings: number;
  cleanPuzzles: number;
  losses: number;
  towerBest: number;
}

export interface SaveData {
  version: 1;
  started: boolean;
  difficulty: Difficulty;
  xp: number;
  oil: number;
  party: HeroId[];
  heroes: Record<HeroId, HeroSave>;
  charms: string[];
  brushes: string[];
  brush: string;
  cleared: string[];
  seen: string[];
  /** Lessons already given, so each is said once. */
  tips: Tip[];
  solved: string[];
  /** Rooms opened with made moves, whose treasure still waits. */
  helped: string[];
  stats: Stats;
  region: number;
  place: Place;
  story: { id: string; line: number; then: Place } | null;
  battle: BattleSave | null;
  puzzle: PuzzleSave | null;
  tower: { floor: number; boons: string[] };
}

export const PARTY_SIZE = 4;

export function freshSave(): SaveData {
  return {
    version: 1,
    started: false,
    difficulty: 'traveller',
    xp: 0,
    oil: 0,
    party: ['wren', 'bao'],
    heroes: Object.fromEntries(
      HERO_IDS.map(id => [
        id,
        { joined: id === 'wren' || id === 'bao', skills: [], charm: null },
      ])
    ) as unknown as Record<HeroId, HeroSave>,
    charms: [],
    brushes: ['reed'],
    brush: 'reed',
    cleared: [],
    seen: [],
    tips: [],
    solved: [],
    helped: [],
    stats: {
      battles: 0,
      bosses: 0,
      rings: 0,
      cleanPuzzles: 0,
      losses: 0,
      towerBest: 0,
    },
    region: 0,
    place: 'title',
    story: null,
    battle: null,
    puzzle: null,
    tower: { floor: 1, boons: [] },
  };
}

type Json = Record<string, unknown>;

const obj = (v: unknown): Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : {};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback: number, min = 0, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(max, Math.max(min, v))
    : fallback;
const int = (v: unknown, fallback: number, min = 0, max = 1e9): number =>
  Math.floor(num(v, fallback, min, max));
const names = (v: unknown, ok: (s: string) => boolean, cap = 400): string[] => [
  ...new Set(
    list(v)
      .filter((s): s is string => typeof s === 'string' && ok(s))
      .slice(0, cap)
  ),
];

const DIFFICULTIES: readonly Difficulty[] = ['story', 'traveller', 'adept'];
const PLACES: readonly Place[] = [
  'title',
  'town',
  'map',
  'battle',
  'puzzle',
  'story',
];
const KINDS: readonly TileKind[] = [
  'plain',
  'lamp',
  'blot',
  'cinder',
  'chain',
  'dark',
];

const isNode = (s: string) => s === 'tower' || NODE_BY_ID.has(s);

/** A saved fight is all or nothing: a damaged one is dropped, not repaired. */
export function parseBattle(raw: unknown): BattleState | null {
  const b = obj(raw);
  const tiles = list(b.tiles).map(obj);
  const heroes = list(b.heroes).map(obj);
  const foes = list(b.foes).map(obj);
  const next = list(b.next);
  const elements = list(b.elements);
  const finite = (o: Json, keys: string[]) =>
    keys.every(k => typeof o[k] === 'number' && Number.isFinite(o[k]));
  const sound =
    tiles.length === CELLS &&
    tiles.every(
      t => isElement(t.e) && KINDS.includes(t.k as TileKind) && finite(t, ['t'])
    ) &&
    next.length === COLS &&
    next.every(isElement) &&
    elements.length > 0 &&
    elements.every(isElement) &&
    heroes.length > 0 &&
    heroes.length <= PARTY_SIZE &&
    heroes.every(
      h =>
        isHeroId(h.id) &&
        h.element === HEROES[h.id].element &&
        typeof h.mods === 'object' &&
        h.mods !== null &&
        finite(h, ['hp', 'maxHp', 'power', 'shield', 'charge', 'need'])
    ) &&
    foes.length > 0 &&
    foes.length <= 8 &&
    foes.every(
      f =>
        isEnemyId(f.id) &&
        finite(f, [
          'uid',
          'hp',
          'maxHp',
          'wait',
          'step',
          'aim',
          'armor',
          'shield',
          'veil',
          'mark',
          'burn',
          'burnDmg',
          'phase',
          'dmgScale',
        ])
    ) &&
    finite(b, ['rng', 'turn', 'baseInk', 'bonusInk', 'target', 'uid', 'xp']) &&
    isBrushId(b.brush) &&
    DIFFICULTIES.includes(b.difficulty as Difficulty) &&
    b.result === null;
  if (!sound) return null;
  const state = b as unknown as BattleState;
  const gust = obj(b.gust);
  state.gust = finite(gust, ['row', 'by'])
    ? { row: int(gust.row, 0, 0, 4), by: int(gust.by, 1, 1, 5) }
    : null;
  state.rings = int(b.rings, 0);
  return state;
}

export function parseSave(raw: unknown): SaveData {
  const out = freshSave();
  const r = obj(raw);
  if (r.version !== 1) return out;
  out.started = r.started === true;
  if (DIFFICULTIES.includes(r.difficulty as Difficulty)) {
    out.difficulty = r.difficulty as Difficulty;
  }
  out.xp = int(r.xp, 0);
  out.oil = int(r.oil, 0, 0, 999_999);
  out.charms = names(r.charms, isCharmId);
  out.brushes = [...new Set(['reed', ...names(r.brushes, isBrushId)])];
  out.brush =
    typeof r.brush === 'string' && out.brushes.includes(r.brush)
      ? r.brush
      : 'reed';

  const heroes = obj(r.heroes);
  const worn = new Set<string>();
  for (const id of HERO_IDS) {
    const h = obj(heroes[id]);
    const tree = new Set(HEROES[id].tree.map(n => n.id));
    out.heroes[id].joined ||= h.joined === true;
    out.heroes[id].skills = names(h.skills, s => tree.has(s));
    const charm = h.charm;
    if (
      typeof charm === 'string' &&
      out.charms.includes(charm) &&
      !worn.has(charm)
    ) {
      out.heroes[id].charm = charm;
      worn.add(charm);
    }
  }
  const joined = (id: string): id is HeroId =>
    isHeroId(id) && out.heroes[id].joined;
  const party = names(r.party, joined) as HeroId[];
  // Wren leads; the road is Wren's to walk.
  out.party = [
    'wren' as HeroId,
    ...party.filter(id => id !== 'wren'),
  ].slice(0, PARTY_SIZE);

  out.cleared = names(r.cleared, s => NODE_BY_ID.has(s));
  out.seen = names(r.seen, s => s in SCENES);
  out.tips = names(r.tips, s => (TIPS as readonly string[]).includes(s)) as Tip[];
  out.solved = names(r.solved, s => PUZZLE_BY_ID.has(s));
  out.helped = names(r.helped, s => out.cleared.includes(s));
  const stats = obj(r.stats);
  for (const key of Object.keys(out.stats) as (keyof Stats)[]) {
    out.stats[key] = int(stats[key], 0);
  }
  out.region = int(r.region, 0, 0, 4);

  const story = obj(r.story);
  if (typeof story.id === 'string' && story.id in SCENES) {
    out.story = {
      id: story.id,
      line: int(story.line, 0, 0, SCENES[story.id].lines.length - 1),
      then: PLACES.includes(story.then as Place) ? (story.then as Place) : 'map',
    };
  }
  const battle = obj(r.battle);
  if (typeof battle.node === 'string' && isNode(battle.node)) {
    const state = parseBattle(battle.state);
    if (state) out.battle = { node: battle.node, state };
  }
  const puzzle = obj(r.puzzle);
  if (
    typeof puzzle.id === 'string' &&
    puzzleById(puzzle.id) &&
    typeof puzzle.node === 'string' &&
    isNode(puzzle.node)
  ) {
    out.puzzle = {
      id: puzzle.id,
      node: puzzle.node,
      mirrored: puzzle.mirrored === true,
      state: puzzle.state,
      history: list(puzzle.history).slice(-60),
      hints: int(puzzle.hints, 0),
      made: int(puzzle.made, 0),
    };
  }
  const tower = obj(r.tower);
  out.tower = {
    floor: int(tower.floor, 1, 1, 9999),
    boons: list(tower.boons)
      .filter((s): s is string => typeof s === 'string' && s.length < 20)
      .slice(0, 60),
  };

  if (PLACES.includes(r.place as Place)) out.place = r.place as Place;
  // Never resume into a place whose contents did not survive.
  if (out.place === 'battle' && !out.battle) out.place = 'map';
  if (out.place === 'puzzle' && !out.puzzle) out.place = 'map';
  if (out.place === 'story' && !out.story) out.place = 'map';
  return out;
}
