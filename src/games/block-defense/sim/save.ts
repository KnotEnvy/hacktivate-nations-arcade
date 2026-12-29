// What is kept between visits: progress, and a sheet left half built. The
// parser takes anything and always hands back a whole, valid save.

import { owedTotals, readOwed } from '@/games/shared/save/purse';
import type { Earning } from '@/lib/earnings';
import {
  BLUEPRINTS,
  isBlueprintId,
  type BlueprintId,
} from '../content/blueprints';
import { CRESTS } from '../content/crests';
import { MAPS, mapIndex } from '../content/maps';
import { SHAPES, PAINTS } from '../content/pieces';
import { TOWERS } from '../content/towers';
import {
  CELLS,
  type Bastion,
  type Block,
  type Crest,
  type Difficulty,
  type Paint,
  type Piece,
  type Tower,
  type TowerKind,
} from './types';
import { createWorld, refreshField, type Tally, type World } from './world';

/** A sheet as it stood between waves. */
export interface RunSave {
  map: string;
  difficulty: Difficulty;
  endless: boolean;
  blueprints: BlueprintId[];
  reach: number;
  wave: number;
  rng: number;
  nextId: number;
  cogs: number;
  keepHp: number;
  keepMax: number;
  lays: number;
  hammers: number;
  hand: Piece[];
  shelf: Piece | null;
  bag: string[];
  paints: Paint[];
  pending: { id: number; offers: Crest[] } | null;
  blocks: Array<[number, number, Paint, number, number]>;
  towers: Array<
    [number, TowerKind, number, number, string, string, number, number]
  >;
  bastions: Array<[number, boolean, Crest]>;
  tally: Tally;
}

export type ByDifficulty = [number, number, number];

export interface Life {
  kills: number;
  bosses: number;
  bastions: number;
}

export interface SaveData {
  version: 1;
  stars: Record<string, ByDifficulty>;
  /** Best sheet points already counted, so replays only pay improvement. */
  best: Record<string, ByDifficulty>;
  /** Furthest endless waves past the last scripted one. */
  endless: Record<string, ByDifficulty>;
  /** Maps won while losing no health, per difficulty. */
  flawless: number;
  blueprints: BlueprintId[];
  difficulty: Difficulty;
  taught: boolean;
  life: Life;
  /** Earned, not yet banked by a run. */
  unpaid: number;
  unpaidStars: number;
  /** Both, visit by visit, so no copy of this save is paid twice. */
  owed: Earning[];
  run: RunSave | null;
}

export function freshSave(): SaveData {
  return {
    version: 1,
    stars: {},
    best: {},
    endless: {},
    flawless: 0,
    blueprints: [],
    difficulty: 1,
    taught: false,
    life: { kills: 0, bosses: 0, bastions: 0 },
    unpaid: 0,
    unpaidStars: 0,
    owed: [],
    run: null,
  };
}

// ---- Derived progress ---------------------------------------------------

export const bestStars = (save: SaveData, map: string): number =>
  Math.max(0, ...(save.stars[map] ?? [0]));

export const totalStars = (save: SaveData): number =>
  MAPS.reduce(
    (sum, m) =>
      sum + (save.stars[m.id] ?? [0, 0, 0]).reduce((a, b) => a + b, 0),
    0
  );

export const spentStars = (save: SaveData): number =>
  BLUEPRINTS.reduce(
    (sum, b) => sum + (save.blueprints.includes(b.id) ? b.cost : 0),
    0
  );

export const freeStars = (save: SaveData): number =>
  Math.max(0, totalStars(save) - spentStars(save));

/** The furthest sheet that may be opened. */
export function openMaps(save: SaveData): number {
  let open = 0;
  while (open < MAPS.length - 1 && bestStars(save, MAPS[open].id) > 0) open++;
  return open;
}

export const sheetsWon = (save: SaveData): number =>
  MAPS.filter(m => bestStars(save, m.id) > 0).length;

export function lifetimeMetrics(save: SaveData): Record<string, number> {
  const master = MAPS.filter(m => (save.stars[m.id]?.[2] ?? 0) > 0).length;
  const endless = Math.max(
    0,
    ...Object.values(save.endless).map(e => Math.max(...e))
  );
  return {
    bd_sheets: sheetsWon(save),
    bd_stars: totalStars(save),
    bd_bastions: save.life.bastions,
    bd_kills: save.life.kills,
    bd_bosses: save.life.bosses,
    bd_master: master,
    bd_flawless: save.flawless,
    bd_endless: endless,
    bd_blueprints: save.blueprints.length,
  };
}

// ---- The sheet in progress ----------------------------------------------

export function packRun(world: World): RunSave {
  return {
    map: MAPS[world.mapIndex].id,
    difficulty: world.difficulty,
    endless: world.endless,
    blueprints: [...world.blueprints],
    reach: world.reach,
    wave: world.wave,
    rng: world.rng,
    nextId: world.nextId,
    cogs: world.cogs,
    keepHp: world.keepHp,
    keepMax: world.keepMax,
    lays: world.lays,
    hammers: world.hammers,
    hand: world.hand.map(p => ({ ...p })),
    shelf: world.shelf && { ...world.shelf },
    bag: [...world.bag],
    paints: [...world.paints],
    pending: world.pending && {
      id: world.pending.id,
      offers: [...world.pending.offers],
    },
    blocks: world.blocks.flatMap((b, cell) =>
      b ? [[cell, b.piece, b.paint, b.h, b.v] as RunSave['blocks'][number]] : []
    ),
    towers: world.towers.map(t => [
      t.id,
      t.kind,
      t.level,
      t.cell,
      t.branch ?? '',
      t.mode,
      t.spent,
      t.kills,
    ]),
    bastions: world.bastions.map(b => [b.id, b.across, b.crest]),
    tally: { ...world.tally },
  };
}

export function unpackRun(run: RunSave): World {
  const world = createWorld({
    mapIndex: mapIndex(run.map),
    difficulty: run.difficulty,
    endless: run.endless,
    blueprints: run.blueprints,
    reach: run.reach,
    seed: 1,
  });
  world.wave = run.wave;
  world.rng = run.rng;
  world.nextId = run.nextId;
  world.cogs = run.cogs;
  world.keepHp = run.keepHp;
  world.keepMax = run.keepMax;
  world.lays = run.lays;
  world.hammers = run.hammers;
  world.hand = run.hand.map(p => ({ ...p }));
  world.shelf = run.shelf && { ...run.shelf };
  world.bag = [...run.bag];
  world.paints = [...run.paints];
  world.pending = run.pending && {
    id: run.pending.id,
    offers: [...run.pending.offers],
  };
  world.blocks = new Array<Block | null>(CELLS).fill(null);
  for (const [cell, piece, paint, h, v] of run.blocks) {
    world.blocks[cell] = { piece, paint, h, v };
  }
  world.towers = run.towers.map(
    ([id, kind, level, cell, branch, mode, spent, kills]): Tower => ({
      id,
      kind,
      level: level as 1 | 2 | 3,
      cell,
      branch: branch === 'a' || branch === 'b' ? branch : null,
      mode: mode as Tower['mode'],
      spent,
      kills,
      cooldown: 0,
      angle: -Math.PI / 2,
      recoil: 0,
      stun: 0,
      shots: 0,
      dealt: 0,
    })
  );
  world.bastions = run.bastions.map(
    ([id, across, crest]): Bastion => ({ id, across, crest, timer: 0 })
  );
  world.tally = { ...run.tally };
  refreshField(world);
  return world;
}

// ---- Parsing ------------------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const int = (v: unknown, min: number, max: number, fallback = min): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(max, Math.max(min, Math.floor(v)))
    : fallback;

const difficulty = (v: unknown): Difficulty => int(v, 0, 2, 1) as Difficulty;

function perDifficulty(
  raw: unknown,
  max: number
): Record<string, ByDifficulty> {
  const out: Record<string, ByDifficulty> = {};
  if (!isObject(raw)) return out;
  for (const map of MAPS) {
    const row = raw[map.id];
    if (!Array.isArray(row)) continue;
    out[map.id] = [
      int(row[0], 0, max),
      int(row[1], 0, max),
      int(row[2], 0, max),
    ];
  }
  return out;
}

const blueprintList = (v: unknown): BlueprintId[] =>
  Array.isArray(v) ? [...new Set(v.filter(isBlueprintId))] : [];

const isPaint = (v: unknown): v is Paint => PAINTS.includes(v as Paint);
const isCrest = (v: unknown): v is Crest =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(CRESTS, v);
const isShape = (v: unknown): v is string =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(SHAPES, v);
const isTower = (v: unknown): v is TowerKind =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(TOWERS, v);
const MODES = ['first', 'strong', 'close', 'weak'];

/** A half-built sheet is only resumed if every part of it makes sense. */
function parseRun(raw: unknown): RunSave | null {
  if (!isObject(raw) || typeof raw.map !== 'string') return null;
  if (mapIndex(raw.map) < 0) return null;
  const lists = ['hand', 'bag', 'paints', 'blocks', 'towers', 'bastions'];
  if (lists.some(k => !Array.isArray(raw[k]))) return null;
  const big = Number.MAX_SAFE_INTEGER;

  const piece = (p: unknown): Piece | null =>
    isObject(p) && isShape(p.shape) && isPaint(p.paint)
      ? {
          uid: int(p.uid, 0, big),
          shape: p.shape,
          paint: p.paint,
          rot: int(p.rot, 0, 3),
        }
      : null;
  const hand: Piece[] = [];
  for (const p of raw.hand as unknown[]) {
    const read = piece(p);
    if (!read) return null;
    hand.push(read);
  }
  const seen = new Set<number>();
  const blocks: RunSave['blocks'] = [];
  for (const b of raw.blocks as unknown[]) {
    if (!Array.isArray(b) || !isPaint(b[2])) return null;
    const cell = int(b[0], -1, CELLS, -1);
    if (cell < 0 || cell >= CELLS || seen.has(cell)) return null;
    seen.add(cell);
    blocks.push([
      cell,
      int(b[1], 0, big),
      b[2],
      int(b[3], 0, big),
      int(b[4], 0, big),
    ]);
  }
  const towers: RunSave['towers'] = [];
  const stood = new Set<number>();
  for (const t of raw.towers as unknown[]) {
    if (!Array.isArray(t) || !isTower(t[1])) return null;
    const cell = int(t[3], 0, CELLS - 1);
    const level = int(t[2], 1, 3);
    if (!seen.has(cell) || stood.has(cell)) return null;
    stood.add(cell);
    towers.push([
      int(t[0], 0, big),
      t[1],
      level,
      cell,
      level === 3 ? (t[4] === 'b' ? 'b' : 'a') : '',
      MODES.includes(t[5]) ? (t[5] as string) : 'first',
      int(t[6], 0, 100000),
      int(t[7], 0, big),
    ]);
  }
  const bastions: RunSave['bastions'] = [];
  for (const b of raw.bastions as unknown[]) {
    if (!Array.isArray(b) || !isCrest(b[2])) return null;
    bastions.push([int(b[0], 1, big), b[1] === true, b[2]]);
  }
  const bag = (raw.bag as unknown[]).filter(isShape);
  const paints = (raw.paints as unknown[]).filter(isPaint);
  let pending: RunSave['pending'] = null;
  if (isObject(raw.pending) && Array.isArray(raw.pending.offers)) {
    const offers = raw.pending.offers.filter(isCrest);
    const id = int(raw.pending.id, 0, big);
    if (offers.length && bastions.some(b => b[0] === id)) {
      pending = { id, offers };
    }
  }
  const tally = isObject(raw.tally) ? raw.tally : {};
  const keepMax = int(raw.keepMax, 1, 99, 20);
  const keepHp = int(raw.keepHp, 0, keepMax, keepMax);
  if (keepHp <= 0) return null;
  return {
    map: raw.map,
    difficulty: difficulty(raw.difficulty),
    endless: raw.endless === true,
    blueprints: blueprintList(raw.blueprints),
    reach: int(raw.reach, 0, MAPS.length - 1),
    wave: int(raw.wave, 0, 9999),
    rng: int(raw.rng, 0, 4294967295),
    nextId: int(raw.nextId, 1, big),
    cogs: int(raw.cogs, 0, 1_000_000),
    keepHp,
    keepMax,
    lays: int(raw.lays, 0, 8),
    hammers: int(raw.hammers, 0, 1),
    hand: hand.slice(0, 4),
    // Runs saved before the shelf have none.
    shelf: piece(raw.shelf),
    bag,
    paints,
    pending,
    blocks,
    towers,
    bastions,
    tally: {
      kills: int(tally.kills, 0, big),
      bosses: int(tally.bosses, 0, big),
      bastions: int(tally.bastions, 0, big),
      leaked: int(tally.leaked, 0, big),
    },
  };
}

export function parseSave(raw: unknown): SaveData {
  const save = freshSave();
  if (!isObject(raw)) return save;
  const life = isObject(raw.life) ? raw.life : {};
  save.stars = perDifficulty(raw.stars, 3);
  save.best = perDifficulty(raw.best, 100000);
  save.endless = perDifficulty(raw.endless, 9999);
  save.flawless = int(raw.flawless, 0, 1_000_000);
  save.blueprints = blueprintList(raw.blueprints);
  save.difficulty = difficulty(raw.difficulty);
  save.taught = raw.taught === true;
  save.life = {
    kills: int(life.kills, 0, 100_000_000),
    bosses: int(life.bosses, 0, 1_000_000),
    bastions: int(life.bastions, 0, 1_000_000),
  };
  save.owed = readOwed(raw.owed, int(raw.unpaid, 0, 400_000), int(raw.unpaidStars, 0, 90));
  const owed = owedTotals(save.owed);
  save.unpaid = Math.min(400_000, owed.score);
  save.unpaidStars = Math.min(90, owed.pickups);
  try {
    save.run = parseRun(raw.run);
  } catch {
    save.run = null;
  }
  return save;
}
