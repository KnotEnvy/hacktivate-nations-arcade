// One map in play: its state, and every command a player can give while
// building. The battle itself is in battle.ts.

import { BRANCH_B, type BlueprintId } from '../content/blueprints';
import { STARTING_CRESTS } from '../content/crests';
import { MAPS } from '../content/maps';
import {
  BASIC_BAG,
  OFFCUT_BAG,
  PAINTS,
  WALL_SHAPES,
  orient,
} from '../content/pieces';
import { TOWERS } from '../content/towers';
import {
  blockRuns,
  buildable,
  colOf,
  inside,
  pathField,
  readLayout,
  route,
  rowOf,
  rulerPhase,
  solidTerrain,
  cellAt,
  type Layout,
} from './board';
import {
  CELLS,
  type Bastion,
  type Block,
  type Branch,
  type Crest,
  type Difficulty,
  type Enemy,
  type Paint,
  type Phase,
  type Piece,
  type Shot,
  type SimEvent,
  type Spawn,
  type TargetMode,
  type Tower,
  type TowerKind,
} from './types';

export interface DifficultyDef {
  name: string;
  /** Enemy health from wave eight on, and in the first three. */
  hp: number;
  opening: number;
  keep: number;
  cogs: number;
  /** Multiplier on the arcade score for this sheet. */
  score: number;
}

/**
 * The first three waves are near enough the same on every difficulty, so an
 * opening is lost by how it is played and not by the order of the drawer. The
 * rest of the difficulty comes on over the next five.
 */
export function difficultyHp(difficulty: Difficulty, wave: number): number {
  const { hp, opening } = DIFFICULTIES[difficulty];
  return opening + (hp - opening) * Math.max(0, Math.min(1, (wave - 2) / 5));
}

export const DIFFICULTIES: readonly DifficultyDef[] = [
  { name: 'Apprentice', hp: 0.7, opening: 0.7, keep: 25, cogs: 40, score: 1 },
  { name: 'Joiner', hp: 1.3, opening: 0.95, keep: 20, cogs: 0, score: 1.5 },
  { name: 'Master', hp: 1.95, opening: 1.05, keep: 15, cogs: 30, score: 2.2 },
];

export const START_COGS = 140;
export const REROLL_COST = 15;
export const HAMMER_COST = 15;

export interface Tally {
  kills: number;
  bosses: number;
  bastions: number;
  leaked: number;
}

export interface World {
  mapIndex: number;
  difficulty: Difficulty;
  endless: boolean;
  blueprints: Set<BlueprintId>;
  /** Highest map reached anywhere, which decides the towers on the bench. */
  reach: number;
  layout: Layout;
  blocks: Array<Block | null>;
  towers: Tower[];
  bastions: Bastion[];
  /** A fresh bastion waiting for its crest. */
  pending: { id: number; offers: Crest[] } | null;
  hand: Piece[];
  /** One block set aside for later. */
  shelf: Piece | null;
  bag: string[];
  paints: Paint[];
  lays: number;
  hammers: number;
  cogs: number;
  keepHp: number;
  keepMax: number;
  /** Index of the wave being built for, or fought. */
  wave: number;
  phase: Phase;
  enemies: Enemy[];
  shots: Shot[];
  queue: Spawn[];
  time: number;
  rng: number;
  nextId: number;
  field: Int16Array;
  /** Bumped whenever the walkable ground changes. */
  version: number;
  events: SimEvent[];
  tally: Tally;
  history: string[];
}

export type Outcome = { ok: true } | { ok: false; why: string };

const no = (why: string): Outcome => ({ ok: false, why });
const YES: Outcome = { ok: true };

export function random(world: World): number {
  world.rng = (world.rng + 0x6d2b79f5) >>> 0;
  let t = world.rng;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffled<T>(world: World, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random(world) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const mapOf = (world: World) => MAPS[world.mapIndex];

export function handSize(world: World): number {
  return world.blueprints.has('drawer') ? 4 : 3;
}

function freshBag(world: World): string[] {
  const offcuts = mapOf(world).rule === 'offcuts';
  const set = offcuts ? [...OFFCUT_BAG] : [...BASIC_BAG];
  if (world.blueprints.has('dowel')) set.push('dowel');
  return shuffled(world, set);
}

function drawPiece(world: World): Piece {
  if (world.bag.length === 0) world.bag = freshBag(world);
  if (world.paints.length === 0) {
    world.paints = shuffled(world, [...PAINTS, ...PAINTS]);
  }
  return {
    uid: world.nextId++,
    shape: world.bag.pop() as string,
    paint: world.paints.pop() as Paint,
    rot: 0,
  };
}

/**
 * Tops the drawer up. It always holds at least one shape a wall can grow from,
 * so a bad run of the bag never leaves only squares and zigzags.
 */
export function refillHand(world: World): void {
  while (world.hand.length < handSize(world)) world.hand.push(drawPiece(world));
  if (world.hand.some(p => WALL_SHAPES.has(p.shape))) return;
  let at = world.bag.findIndex(shape => WALL_SHAPES.has(shape));
  if (at < 0) {
    // The bag is drawn from the end, so the next one goes underneath.
    const next = freshBag(world);
    world.bag = [...next, ...world.bag];
    at = next.findIndex(shape => WALL_SHAPES.has(shape));
  }
  const last = world.hand[world.hand.length - 1];
  [last.shape, world.bag[at]] = [world.bag[at], last.shape];
}

/**
 * Set a drawer block aside. Whatever was on the shelf takes its place; an
 * empty shelf means a fresh block is drawn instead.
 */
export function shelve(world: World, uid: number): Outcome {
  if (world.phase !== 'build') return no('Between waves only');
  if (world.pending) return no('Choose a crest first');
  const index = world.hand.findIndex(p => p.uid === uid);
  if (index < 0) return no('No such block');
  remember(world);
  const piece = world.hand[index];
  if (world.shelf) world.hand[index] = world.shelf;
  else world.hand.splice(index, 1);
  world.shelf = piece;
  refillHand(world);
  return YES;
}

export function laysFor(world: World, wave: number): number {
  const offcuts = mapOf(world).rule === 'offcuts';
  if (wave === 0) return offcuts ? 3 : 4;
  let lays = offcuts ? 1 : 2;
  if (world.blueprints.has('overtime') && wave % 3 === 0) lays++;
  return lays;
}

/** Terrain and blocks together, as the route sees them. */
export function solidAt(
  world: World,
  cell: number,
  phase = rulerPhase(world.wave)
): boolean {
  return (
    world.blocks[cell] !== null ||
    solidTerrain(world.layout.terrain[cell], phase)
  );
}

export function refreshField(world: World): void {
  pathField(c => solidAt(world, c), world.layout.keep, world.field);
  world.version++;
}

export interface NewWorld {
  mapIndex: number;
  difficulty: Difficulty;
  endless?: boolean;
  blueprints?: Iterable<BlueprintId>;
  reach?: number;
  seed: number;
}

export function createWorld(opts: NewWorld): World {
  const map = MAPS[opts.mapIndex];
  const layout = readLayout(map);
  const diff = DIFFICULTIES[opts.difficulty];
  const blueprints = new Set(opts.blueprints ?? []);
  const keep = diff.keep + (blueprints.has('chest') ? 5 : 0);
  const world: World = {
    mapIndex: opts.mapIndex,
    difficulty: opts.difficulty,
    endless: opts.endless ?? false,
    blueprints,
    reach: Math.max(opts.reach ?? 0, opts.mapIndex),
    layout,
    blocks: new Array<Block | null>(CELLS).fill(null),
    towers: [],
    bastions: [],
    pending: null,
    hand: [],
    shelf: null,
    bag: [],
    paints: [],
    lays: 0,
    hammers: blueprints.has('claw') ? 1 : 0,
    cogs: START_COGS + diff.cogs + (blueprints.has('spares') ? 50 : 0),
    keepHp: keep,
    keepMax: keep,
    wave: 0,
    phase: 'build',
    enemies: [],
    shots: [],
    queue: [],
    time: 0,
    rng: opts.seed >>> 0,
    nextId: 1,
    field: new Int16Array(CELLS),
    version: 0,
    events: [],
    tally: { kills: 0, bosses: 0, bastions: 0, leaked: 0 },
    history: [],
  };
  for (const cell of layout.fixed) {
    world.blocks[cell] = { piece: 0, paint: 'pine', h: 0, v: 0 };
  }
  world.lays = laysFor(world, 0);
  refillHand(world);
  refreshField(world);
  return world;
}

// ---- Undo ---------------------------------------------------------------

/** Everything a build command can change, as one string. */
export function snapshotBuild(world: World): string {
  return JSON.stringify({
    blocks: world.blocks,
    towers: world.towers,
    bastions: world.bastions,
    pending: world.pending,
    hand: world.hand,
    shelf: world.shelf,
    bag: world.bag,
    paints: world.paints,
    lays: world.lays,
    hammers: world.hammers,
    cogs: world.cogs,
    rng: world.rng,
    nextId: world.nextId,
    made: world.tally.bastions,
  });
}

function remember(world: World): void {
  // Once the toys are marching, what you build stays built.
  if (world.phase !== 'build') return;
  world.history.push(snapshotBuild(world));
  if (world.history.length > 60) world.history.shift();
}

export function undo(world: World): Outcome {
  if (world.phase !== 'build') return no('Too late to undo');
  const last = world.history.pop();
  if (!last) return no('Nothing to undo');
  const { made, ...state } = JSON.parse(last) as Record<string, unknown> & {
    made: number;
  };
  Object.assign(world, state);
  world.tally.bastions = made;
  refreshField(world);
  return YES;
}

// ---- Laying blocks ------------------------------------------------------

/** The cells a piece covers with its shape's (0, 0) corner at col,row. */
export function footprint(
  shape: string,
  rot: number,
  col: number,
  row: number
): number[] | null {
  const cells: number[] = [];
  for (const [dc, dr] of orient(shape, rot)) {
    if (!inside(col + dc, row + dr)) return null;
    cells.push(cellAt(col + dc, row + dr));
  }
  return cells;
}

export type Placement =
  | {
      ok: true;
      /** Steps from each door before and after. */
      before: number[];
      after: number[];
      field: Int16Array;
    }
  | { ok: false; why: string };

/** Would these cells make a legal block? Nothing is changed. */
export function checkCells(world: World, cells: readonly number[]): Placement {
  const { layout } = world;
  for (const cell of cells) {
    if (world.blocks[cell]) return { ok: false, why: 'Already built there' };
    if (!buildable(layout.terrain[cell])) {
      return { ok: false, why: 'Cannot build there' };
    }
  }
  const fighting = world.phase === 'wave';
  const added = new Set(cells);
  if (fighting) {
    for (const e of world.enemies) {
      if (!e.alive || isFlyer(e)) continue;
      if (added.has(e.cell) || added.has(e.next)) {
        return { ok: false, why: 'A toy is standing there' };
      }
    }
  }
  const phases: Array<0 | 1> = layout.hasRulers
    ? [0, 1]
    : [rulerPhase(world.wave)];
  let after: Int16Array | null = null;
  for (const phase of phases) {
    const field = pathField(
      c => added.has(c) || solidAt(world, c, phase),
      layout.keep
    );
    if (layout.entries.some(door => field[door] < 0)) {
      return { ok: false, why: 'That would seal the way' };
    }
    if (
      fighting &&
      world.enemies.some(
        e => e.alive && !isFlyer(e) && e.under <= 0 && field[e.next] < 0
      )
    ) {
      return { ok: false, why: 'That would trap a toy' };
    }
    if (phase === rulerPhase(world.wave)) after = field;
  }
  const now = after as Int16Array;
  return {
    ok: true,
    before: layout.entries.map(door => world.field[door]),
    after: layout.entries.map(door => now[door]),
    field: now,
  };
}

const isFlyer = (e: Enemy): boolean =>
  e.kind === 'spinner' || e.kind === 'plane' || e.kind === 'dragon';

export function canLay(world: World): Outcome {
  if (world.phase !== 'build' && world.phase !== 'wave') return no('Not now');
  if (world.pending) return no('Choose a crest first');
  if (world.lays <= 0) return no('No blocks left this wave');
  return YES;
}

export function layPiece(
  world: World,
  uid: number,
  col: number,
  row: number
): Outcome {
  const allowed = canLay(world);
  if (!allowed.ok) return allowed;
  const piece = findPiece(world, uid);
  if (!piece) return no('No such block');
  const cells = footprint(piece.shape, piece.rot, col, row);
  if (!cells) return no('Off the sheet');
  const check = checkCells(world, cells);
  if (!check.ok) return check;

  remember(world);
  for (const cell of cells) {
    world.blocks[cell] = { piece: piece.uid, paint: piece.paint, h: 0, v: 0 };
  }
  if (world.shelf === piece) world.shelf = null;
  else world.hand.splice(world.hand.indexOf(piece), 1);
  world.lays--;
  refillHand(world);
  fuse(world);
  refreshField(world);
  return YES;
}

/** Join fresh straight runs into bastions. One new crest is asked for. */
export function fuse(world: World): number[] {
  const made: number[] = [];
  for (const run of blockRuns(world.blocks)) {
    const side = run.across ? 'h' : 'v';
    const ids = run.cells.map(c => world.blocks[c]?.[side] ?? 0);
    const existing = ids.find(id => id > 0);
    if (existing) {
      for (const cell of run.cells) {
        const block = world.blocks[cell] as Block;
        if (!block[side]) block[side] = existing;
      }
      continue;
    }
    const id = world.nextId++;
    for (const cell of run.cells) (world.blocks[cell] as Block)[side] = id;
    world.bastions.push({ id, across: run.across, crest: 'gears', timer: 0 });
    world.tally.bastions++;
    made.push(id);
  }
  // Two at once is rare; the second takes the default crest.
  if (made.length) world.pending = { id: made[0], offers: offerCrests(world) };
  return made;
}

export function crestPool(world: World): Crest[] {
  const pool: Crest[] = [...STARTING_CRESTS];
  if (world.blueprints.has('lookout')) pool.push('lookout');
  if (world.blueprints.has('mint')) pool.push('mint');
  if (world.blueprints.has('varnish')) pool.push('varnish');
  return pool;
}

function offerCrests(world: World): Crest[] {
  return shuffled(world, crestPool(world)).slice(0, 2);
}

export function chooseCrest(world: World, crest: Crest): Outcome {
  const pending = world.pending;
  if (!pending) return no('No crest to choose');
  if (!pending.offers.includes(crest)) return no('Not on offer');
  const bastion = world.bastions.find(b => b.id === pending.id);
  if (bastion) bastion.crest = crest;
  world.pending = null;
  return YES;
}

/** A block in the drawer or on the shelf. */
export const findPiece = (world: World, uid: number): Piece | undefined =>
  world.shelf?.uid === uid ? world.shelf : world.hand.find(p => p.uid === uid);

export function rotatePiece(world: World, uid: number, turns = 1): void {
  const piece = findPiece(world, uid);
  if (piece) piece.rot = (((piece.rot + turns) % 4) + 4) % 4;
}

export function reroll(world: World): Outcome {
  if (world.phase !== 'build') return no('Between waves only');
  if (world.pending) return no('Choose a crest first');
  if (world.lays <= 0) return no('No blocks left this wave');
  if (world.cogs < REROLL_COST) return no('Not enough cogs');
  world.cogs -= REROLL_COST;
  world.hand = [];
  refillHand(world);
  // New blocks have been seen; there is no going back past them.
  world.history = [];
  return YES;
}

/** The claw hammer takes one square back out. */
export function hammer(world: World, cell: number): Outcome {
  if (world.phase !== 'build') return no('Between waves only');
  if (world.pending) return no('Choose a crest first');
  if (world.hammers <= 0) return no('Hammer already used');
  const block = world.blocks[cell];
  if (!block) return no('Nothing to pull up');
  if (block.h || block.v) return no('Bastions cannot be broken');
  if (world.cogs < HAMMER_COST) return no('Not enough cogs');
  remember(world);
  world.cogs -= HAMMER_COST;
  world.hammers--;
  const tower = towerAt(world, cell);
  if (tower) removeTower(world, tower, 0.75);
  world.blocks[cell] = null;
  refreshField(world);
  return YES;
}

// ---- Towers -------------------------------------------------------------

export const towerAt = (world: World, cell: number): Tower | undefined =>
  world.towers.find(t => t.cell === cell);

export const towerUnlocked = (world: World, kind: TowerKind): boolean =>
  world.reach + 1 >= TOWERS[kind].from;

export function towerCost(world: World, kind: TowerKind, cell: number): number {
  const base = TOWERS[kind].cost;
  return world.blocks[cell]?.paint === 'pine' ? Math.round(base * 0.75) : base;
}

export function buildTower(
  world: World,
  kind: TowerKind,
  cell: number
): Outcome {
  if (world.phase !== 'build' && world.phase !== 'wave') return no('Not now');
  if (world.pending) return no('Choose a crest first');
  if (!towerUnlocked(world, kind)) return no('Not unlocked yet');
  if (!world.blocks[cell]) return no('Towers stand on blocks');
  if (towerAt(world, cell)) return no('A tower is there');
  const cost = towerCost(world, kind, cell);
  if (world.cogs < cost) return no('Not enough cogs');
  remember(world);
  world.cogs -= cost;
  world.towers.push({
    id: world.nextId++,
    kind,
    level: 1,
    branch: null,
    cell,
    mode: kind === 'longbow' ? 'strong' : 'first',
    spent: cost,
    cooldown: 0,
    angle: -Math.PI / 2,
    recoil: 0,
    stun: 0,
    shots: 0,
    kills: 0,
    dealt: 0,
  });
  return YES;
}

export function upgradeCost(
  world: World,
  tower: Tower,
  branch: Branch | null = null
): number | null {
  const def = TOWERS[tower.kind];
  if (tower.level === 1) return def.upgrade;
  if (tower.level === 2 && branch) return def.branches[branch].cost;
  return null;
}

export const branchUnlocked = (
  world: World,
  kind: TowerKind,
  branch: Branch
): boolean => branch === 'a' || world.blueprints.has(BRANCH_B[kind]);

export function upgradeTower(
  world: World,
  id: number,
  branch: Branch | null = null
): Outcome {
  if (world.phase !== 'build' && world.phase !== 'wave') return no('Not now');
  if (world.pending) return no('Choose a crest first');
  const tower = world.towers.find(t => t.id === id);
  if (!tower) return no('No tower');
  if (tower.level === 3) return no('Fully built');
  if (tower.level === 2) {
    if (!branch) return no('Pick a finish');
    if (!branchUnlocked(world, tower.kind, branch)) {
      return no('Needs its blueprint');
    }
  }
  const cost = upgradeCost(world, tower, branch) as number;
  if (world.cogs < cost) return no('Not enough cogs');
  remember(world);
  // Snapshots are strings, so the tower is re-read after any undo.
  world.cogs -= cost;
  tower.spent += cost;
  tower.branch = tower.level === 2 ? branch : null;
  tower.level = (tower.level + 1) as 2 | 3;
  return YES;
}

function removeTower(world: World, tower: Tower, refund: number): void {
  world.cogs += Math.round(tower.spent * refund);
  world.towers = world.towers.filter(t => t !== tower);
}

export function sellTower(world: World, id: number): Outcome {
  if (world.phase !== 'build' && world.phase !== 'wave') return no('Not now');
  const tower = world.towers.find(t => t.id === id);
  if (!tower) return no('No tower');
  remember(world);
  removeTower(world, tower, 0.7);
  return YES;
}

export function setTargetMode(
  world: World,
  id: number,
  mode: TargetMode
): void {
  const tower = world.towers.find(t => t.id === id);
  if (tower) tower.mode = mode;
}

// ---- Looking ahead ------------------------------------------------------

/** The route from each door as the ground stands now. */
export function routes(world: World, field = world.field): number[][] {
  return world.layout.entries.map(door => route(field, door));
}

export const cellCentre = (cell: number): [number, number] => [
  colOf(cell) + 0.5,
  rowOf(cell) + 0.5,
];
