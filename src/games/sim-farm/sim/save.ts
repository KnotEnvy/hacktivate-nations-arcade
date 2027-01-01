// What survives between visits. The parser trusts nothing: a damaged field
// falls back to its default and a broken farm is dropped, never thrown on.

import { owedTotals, readOwed } from '@/games/shared/save/purse';
import type { Earning } from '@/lib/earnings';
import { CROP_IDS } from '../content/crops';
import {
  ANIMAL_IDS,
  FIELD_COLS,
  FIELD_ROWS,
  HELPER_IDS,
  PARCELS,
  RECIPE_IDS,
  RECIPES,
  UPGRADES,
  UPGRADE_IDS,
} from '../content/farm';
import { GOOD_IDS } from '../content/goods';
import { CHALLENGE_IDS, type ChallengeId, type ModeId } from '../content/modes';
import { GOAL_IDS, VILLAGER_IDS } from '../content/town';
import { newFarm, newTile } from './newFarm';
import { WEATHERS, type Farm, type Order, type Sky } from './types';

export interface Life {
  harvests: number;
  orders: number;
  made: number;
  goals: number;
  rotated: number;
  bestSeason: number;
  seasons: number;
  /** Highest average soil reported at a season end. */
  soil: number;
  /** Most projects finished when a campaign ended, and endings seen. */
  ending: number;
  endings: number;
  cleared: ChallengeId[];
}

export interface SaveData {
  version: 1;
  farms: Record<ModeId, Farm | null>;
  /** Score earned and not yet banked by a finished run. */
  unpaid: number;
  /** The same score, visit by visit, so no copy of this save is paid twice. */
  owed: Earning[];
  taught: boolean;
  life: Life;
}

export const emptyLife = (): Life => ({
  harvests: 0,
  orders: 0,
  made: 0,
  goals: 0,
  rotated: 0,
  bestSeason: 0,
  seasons: 0,
  soil: 0,
  ending: 0,
  endings: 0,
  cleared: [],
});

export const emptySave = (): SaveData => ({
  version: 1,
  farms: { campaign: null, endless: null, challenge: null },
  unpaid: 0,
  owed: [],
  taught: false,
  life: emptyLife(),
});

type Raw = Record<string, unknown>;

const obj = (v: unknown): Raw =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {};
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback: number, lo = 0, hi = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(hi, Math.max(lo, v))
    : fallback;
const int = (v: unknown, fallback: number, lo = 0, hi = 1e9): number =>
  Math.floor(num(v, fallback, lo, hi));
const bool = (v: unknown): boolean => v === true;
function oneOf<T extends string>(v: unknown, list: readonly T[]): T | null {
  return list.includes(v as T) ? (v as T) : null;
}

/** Known names, once each, in the order the player chose them. */
function chosen<T extends string>(raw: unknown, list: readonly T[]): T[] {
  return [...new Set(arr(raw).filter((v): v is T => oneOf(v, list) !== null))];
}

function record<K extends string>(
  raw: unknown,
  keys: readonly K[],
  each: (value: unknown, key: K) => number
): Record<K, number> {
  const source = obj(raw);
  return Object.fromEntries(
    keys.map(key => [key, each(source[key], key)])
  ) as Record<K, number>;
}

function partial<K extends string, V>(
  raw: unknown,
  keys: readonly K[],
  each: (value: unknown) => V | null
): Partial<Record<K, V>> {
  const out: Partial<Record<K, V>> = {};
  const source = obj(raw);
  for (const key of keys) {
    if (source[key] === undefined) continue;
    const value = each(source[key]);
    if (value !== null) out[key] = value;
  }
  return out;
}

function parseOrder(raw: unknown): Order | null {
  const o = obj(raw);
  const from = oneOf(o.from, VILLAGER_IDS);
  const good = oneOf(o.good, GOOD_IDS);
  if (!from || !good) return null;
  return {
    id: int(o.id, 0),
    from,
    good,
    qty: int(o.qty, 1, 1, 999),
    pay: int(o.pay, 0, 0, 100_000),
    due: int(o.due, 0, 0, 100_000),
    days: int(o.days, 7, 1, 60),
  };
}

const orders = (raw: unknown): Order[] =>
  arr(raw)
    .map(parseOrder)
    .filter((o): o is Order => o !== null)
    .slice(0, 3);

export function parseFarm(raw: unknown): Farm | null {
  const f = obj(raw);
  const mode = oneOf(f.mode, ['campaign', 'endless', 'challenge'] as const);
  const challenge = oneOf(f.challenge, CHALLENGE_IDS);
  if (!mode || (mode === 'challenge' && !challenge)) return null;
  const tiles = arr(f.tiles);
  if (tiles.length !== FIELD_COLS * FIELD_ROWS) return null;

  const base = newFarm(mode, int(f.rng, 1, 0, 0xffffffff), challenge);
  const day = int(f.day, base.day, 0, 100_000);
  const sky: Sky[] = arr(f.sky)
    .slice(0, 4)
    .map(entry => {
      const s = obj(entry);
      return {
        w: oneOf(s.w, WEATHERS) ?? 'sun',
        u: num(s.u, 0.5, 0, 1),
        alt: oneOf(s.alt, WEATHERS) ?? 'cloud',
      };
    });
  while (sky.length < 4) sky.push({ w: 'sun', u: 0.5, alt: 'cloud' });

  const ledger = (value: unknown) => ({
    ...record(value, ['income', 'spent', 'harvests', 'orders', 'goals', 'lost', 'points'] as const, v =>
      num(v, 0)
    ),
  });
  const report = f.report ? obj(f.report) : null;
  const over = f.over ? obj(f.over) : null;
  const hot = obj(f.hot);
  const hotGood = oneOf(hot.good, GOOD_IDS);

  return {
    ...base,
    challenge: mode === 'challenge' ? challenge : null,
    rng: int(f.rng, base.rng, 0, 0xffffffff),
    day,
    start: int(f.start, base.start, 0, day),
    money: int(f.money, 0, 0, 10_000_000),
    energy: num(f.energy, base.energy, 0, 100),
    water: num(f.water, base.water, 0, 500),
    land: int(f.land, base.land, 0, PARCELS.length - 1),
    tiles: tiles.map((entry, i) => {
      const t = obj(entry);
      const soil = obj(t.soil);
      const fresh = newTile(
        num(soil.n, base.tiles[i].soil.n, 0, 100),
        num(soil.p, base.tiles[i].soil.p, 0, 100),
        num(soil.k, base.tiles[i].soil.k, 0, 100)
      );
      const crop = oneOf(t.crop, CROP_IDS);
      return {
        ...fresh,
        tilled: bool(t.tilled) || crop !== null,
        crop,
        age: num(t.age, 0, 0, 100),
        water: num(t.water, 0, 0, 6),
        dry: int(t.dry, 0, 0, 20),
        over: int(t.over, 0, 0, 20),
        last: oneOf(t.last, ['leaf', 'root', 'legume', 'grain', 'fruit', 'flower'] as const),
        repeat: int(t.repeat, 0, 0, 20),
        boost: bool(t.boost),
        pest: bool(t.pest),
        dead: bool(t.dead) && crop !== null,
        covered: bool(t.covered),
        harm: num(t.harm, 0, 0, 1),
      };
    }),
    upgrades: record(f.upgrades, UPGRADE_IDS, (v, id) =>
      int(v, 0, 0, UPGRADES[id].costs.length)
    ),
    animals: record(f.animals, ANIMAL_IDS, v => int(v, 0, 0, 12)),
    tended: Object.fromEntries(
      ANIMAL_IDS.map(id => [id, bool(obj(f.tended)[id])])
    ) as Farm['tended'],
    hunger: int(f.hunger, 0, 0, 10),
    woolDays: int(f.woolDays, 0, 0, 10),
    honeyDays: int(f.honeyDays, 0, 0, 10),
    stock: partial(f.stock, GOOD_IDS, v => {
      const qty = int(obj(v).qty, 0, 0, 99_999);
      return qty > 0 ? { qty, age: num(obj(v).age, 0, 0, 999) } : null;
    }),
    feed: int(f.feed, 0, 0, 9999),
    compost: num(f.compost, 0, 0, 999),
    fert: record(f.fert, ['n', 'p', 'k'] as const, v => int(v, 0, 0, 999)),
    jobs: arr(f.jobs)
      .map(entry => {
        const j = obj(entry);
        const recipe = oneOf(j.recipe, RECIPE_IDS);
        return recipe
          ? { recipe, left: int(j.left, 1, 1, RECIPES[recipe].days) }
          : null;
      })
      .filter(<T>(j: T | null): j is T => j !== null)
      .slice(0, 20),
    auto: chosen(f.auto, RECIPE_IDS),
    helpers: chosen(f.helpers, HELPER_IDS),
    drift: partial(f.drift, GOOD_IDS, v => num(v, 0, -0.6, 0.9)),
    glut: partial(f.glut, GOOD_IDS, v => num(v, 0, 0, 100)),
    history: partial(f.history, GOOD_IDS, v =>
      arr(v)
        .map(x => num(x, 0, 0, 10_000))
        .slice(-8)
    ),
    hot: hotGood ? { good: hotGood, days: int(hot.days, 1, 1, 5) } : null,
    sky,
    offers: orders(f.offers),
    orders: orders(f.orders),
    nextId: int(f.nextId, 1000, 1),
    goals: partial(f.goals, GOAL_IDS, v => {
      const g = obj(v);
      return {
        given: partial(g.given, GOOD_IDS, x => int(x, 0, 0, 999)),
        paid: int(g.paid, 0, 0, 100_000),
        done: bool(g.done),
      };
    }),
    rep: num(f.rep, 0, 0, 100),
    streak: int(f.streak, 0, 0, 999),
    ledger: ledger(f.ledger),
    yearGoals: int(f.yearGoals, 0, 0, 9),
    totals: record(
      f.totals,
      ['harvests', 'sales', 'orders', 'made', 'goals', 'rotated', 'bestSeason', 'seasons'] as const,
      v => num(v, 0)
    ),
    score: int(f.score, 0),
    report: report
      ? {
          ...ledger(report),
          year: int(report.year, 1, 1, 9999),
          season: int(report.season, 0, 0, 3),
          soil: int(report.soil, 0, 0, 100),
          festival:
            typeof report.festival === 'number'
              ? int(report.festival, 0, 0, 9)
              : null,
        }
      : null,
    over: over ? { won: bool(over.won), goals: int(over.goals, 0, 0, 9) } : null,
    lentSeason: int(f.lentSeason, -1, -1),
  };
}

const MAX_UNPAID = 2_000_000;

export function parseSave(raw: unknown): SaveData {
  const s = obj(raw);
  if (s.version !== 1) return emptySave();
  const farms = obj(s.farms);
  const slot = (mode: ModeId): Farm | null => {
    try {
      const farm = parseFarm(farms[mode]);
      return farm?.mode === mode ? farm : null;
    } catch {
      return null;
    }
  };
  const life = obj(s.life);
  const owed = readOwed(s.owed, int(s.unpaid, 0, 0, MAX_UNPAID));
  return {
    version: 1,
    farms: {
      campaign: slot('campaign'),
      endless: slot('endless'),
      challenge: slot('challenge'),
    },
    unpaid: Math.min(MAX_UNPAID, owedTotals(owed).score),
    owed,
    taught: bool(s.taught),
    life: {
      ...record(
        life,
        ['harvests', 'orders', 'made', 'goals', 'rotated', 'bestSeason', 'seasons', 'soil', 'ending', 'endings'] as const,
        v => int(v, 0)
      ),
      cleared: CHALLENGE_IDS.filter(id => arr(life.cleared).includes(id)),
    },
  };
}
