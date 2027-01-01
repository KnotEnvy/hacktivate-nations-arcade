// Scripted players for balance. They only use what a player can see and only
// act through the same commands the game's controls send.

import type { BlueprintId } from '../content/blueprints';
import { ENEMIES } from '../content/enemies';
import { distinctRotations } from '../content/pieces';
import { TOWER_KINDS } from '../content/towers';
import { blockRuns, cellAt, colOf, rowOf } from '../sim/board';
import { stepBattle, startWave } from '../sim/battle';
import { effectiveStats } from '../sim/effective';
import { starsFor } from '../sim/score';
import {
  BASTION_RUN,
  COLS,
  ROWS,
  type Branch,
  type Crest,
  type Difficulty,
  type Tower,
  type TowerKind,
} from '../sim/types';
import { waveGroups } from '../sim/waves';
import {
  branchUnlocked,
  buildTower,
  checkCells,
  findPiece,
  chooseCrest,
  createWorld,
  footprint,
  layPiece,
  rotatePiece,
  routes,
  shelve,
  towerAt,
  towerCost,
  towerUnlocked,
  upgradeCost,
  upgradeTower,
  type World,
} from '../sim/world';

export type MazeStyle = 'random' | 'flat' | 'greedy' | 'expert';
export type TowerStyle = 'random' | 'sensible' | 'expert' | TowerKind;

export interface Bot {
  name: string;
  maze: MazeStyle;
  towers: TowerStyle;
  /** Towers this player never builds, to measure what they are worth. */
  without?: TowerKind[];
}

export const BOTS = {
  careless: { name: 'careless', maze: 'random', towers: 'random' },
  nomaze: { name: 'no maze', maze: 'flat', towers: 'sensible' },
  sensible: { name: 'sensible', maze: 'greedy', towers: 'sensible' },
  expert: { name: 'expert', maze: 'expert', towers: 'expert' },
} satisfies Record<string, Bot>;

export const singleTower = (kind: TowerKind): Bot => ({
  name: `only ${kind}`,
  maze: 'expert',
  towers: kind,
});

export type Rand = () => number;

export interface Move {
  uid: number;
  rot: number;
  col: number;
  row: number;
}

/** Cells the toys will pass, ground and air, weighted by what is coming. */
export function threatCells(world: World): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  const groups = waveGroups(world.mapIndex, world.wave);
  const later = waveGroups(world.mapIndex, world.wave + 1);
  const doors = world.layout.entries.length;
  const air = [...groups, ...later].filter(g => ENEMIES[g.kind].flying);
  const lanes = routes(world);
  lanes.forEach(lane => {
    lane.forEach((cell, i) => {
      // The end of the walk is where leaks are saved.
      const late = 0.8 + (0.4 * i) / lane.length;
      out.push([colOf(cell) + 0.5, rowOf(cell) + 0.5, late / doors]);
    });
  });
  if (air.length) {
    // Flyers in the very next wave matter most.
    const weight = groups.some(g => ENEMIES[g.kind].flying) ? 1.5 : 0.7;
    const kx = colOf(world.layout.keep) + 0.5;
    const ky = rowOf(world.layout.keep) + 0.5;
    for (const door of new Set(air.map(g => (g.door < doors ? g.door : 0)))) {
      const sx = colOf(world.layout.entries[door]) + 0.5;
      const sy = rowOf(world.layout.entries[door]) + 0.5;
      const n = Math.ceil(Math.hypot(kx - sx, ky - sy));
      for (let i = 1; i <= n; i++) {
        out.push([sx + ((kx - sx) * i) / n, sy + ((ky - sy) * i) / n, weight]);
      }
    }
  }
  return out;
}

function coverage(
  cell: number,
  range: number,
  threat: Array<[number, number, number]>
): number {
  const x = colOf(cell) + 0.5;
  const y = rowOf(cell) + 0.5;
  let sum = 0;
  for (const [tx, ty, w] of threat) {
    if ((tx - x) ** 2 + (ty - y) ** 2 <= range * range) sum += w;
  }
  return sum;
}

// ---- Laying -------------------------------------------------------------

function legalMoves(world: World): Move[] {
  const moves: Move[] = [];
  const pieces = world.shelf ? [...world.hand, world.shelf] : world.hand;
  for (const piece of pieces) {
    for (const rot of distinctRotations(piece.shape)) {
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          const cells = footprint(piece.shape, rot, col, row);
          if (!cells || cells.some(c => world.blocks[c])) continue;
          moves.push({ uid: piece.uid, rot, col, row });
        }
      }
    }
  }
  return moves;
}

const pieceOf = (world: World, uid: number) => findPiece(world, uid)!;

/** How good a block looks: a longer walk, mounts beside it, bastions. */
function rate(world: World, move: Move, style: MazeStyle): number | null {
  const piece = pieceOf(world, move.uid);
  const cells = footprint(piece.shape, move.rot, move.col, move.row)!;
  const check = checkCells(world, cells);
  if (!check.ok) return null;
  const gain =
    check.after.reduce((s, v, i) => s + v - check.before[i], 0) /
    check.after.length;

  // Squares of the block that will look onto the route.
  let mounts = 0;
  for (const cell of cells) {
    const c = colOf(cell);
    const r = rowOf(cell);
    let looks = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc;
        const rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS) continue;
        const d = check.field[cellAt(cc, rr)];
        if (d >= 0) looks++;
      }
    }
    mounts += Math.min(looks, 3) / 3;
  }

  if (style === 'flat') {
    // Mounts beside the road without making it any longer.
    return mounts - Math.abs(gain) * 4;
  }

  const added = new Set(cells);
  // Blocks that touch other things make walls; lone ones leak.
  let joins = 0;
  for (const cell of cells) {
    const c = colOf(cell);
    const r = rowOf(cell);
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const cc = c + dc;
      const rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS) joins += 0.6;
      else if (!added.has(cellAt(cc, rr))) {
        const n = cellAt(cc, rr);
        const t = world.layout.terrain[n];
        if (world.blocks[n] || t === 'clutter' || t === 'mug') joins += 1;
      }
    }
  }
  let score = gain * 3 + mounts * 1.5 + joins * 0.5;
  if (style === 'expert') {
    const before = blockRuns(world.blocks, null, 3);
    const after = blockRuns(world.blocks, added, 3);
    const longest = (runs: typeof before) =>
      runs.reduce((s, r) => s + Math.min(r.cells.length, BASTION_RUN) ** 2, 0);
    score += (longest(after) - longest(before)) * 0.05;
    const fresh = after.filter(
      r =>
        r.cells.length >= BASTION_RUN &&
        r.cells.every(
          c => !world.blocks[c] || !world.blocks[c]![r.across ? 'h' : 'v']
        )
    );
    score += fresh.length * 5;
    for (const cell of cells) {
      const t = world.layout.terrain[cell];
      if (t === 'brass' || t === 'stud') score += 2;
    }
  } else {
    for (const cell of cells) {
      const t = world.layout.terrain[cell];
      if (t === 'brass' || t === 'stud') score += 1;
    }
  }
  return score;
}

export function chooseMove(
  world: World,
  style: MazeStyle,
  rand: Rand
): Move | null {
  const moves = legalMoves(world);
  if (!moves.length) return null;
  if (style === 'random') {
    for (let tries = 0; tries < 60; tries++) {
      const move = moves[Math.floor(rand() * moves.length)];
      const piece = pieceOf(world, move.uid);
      const cells = footprint(piece.shape, move.rot, move.col, move.row)!;
      if (checkCells(world, cells).ok) return move;
    }
    return null;
  }
  let best: Move | null = null;
  let score = -Infinity;
  for (const move of moves) {
    const s = rate(world, move, style);
    if (s === null) continue;
    const jitter = s + rand() * 0.5;
    if (jitter > score) {
      score = jitter;
      best = move;
    }
  }
  return best;
}

export function makeMove(world: World, move: Move): boolean {
  const piece = pieceOf(world, move.uid);
  rotatePiece(world, move.uid, (move.rot - piece.rot + 4) % 4);
  return layPiece(world, move.uid, move.col, move.row).ok;
}

export function pickCrest(world: World, rand: Rand, style: MazeStyle): Crest {
  const offers = world.pending!.offers;
  if (style === 'random') return offers[Math.floor(rand() * offers.length)];
  const order: Crest[] = [
    'gears',
    'mint',
    'tacks',
    'lookout',
    'varnish',
    'bell',
  ];
  return [...offers].sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
}

// ---- Towers -------------------------------------------------------------

export type Shopping =
  | { kind: 'build'; tower: TowerKind; cell: number; cost: number }
  | {
      kind: 'upgrade';
      id: number;
      branch: Branch | null;
      cost: number;
    };

interface Threat {
  /** Toys that sprint, hop or dig: glue stops all three. */
  tricky: number;
  armour: number;
  shield: number;
  flying: number;
  swarm: number;
  sprint: number;
  stealth: number;
  boss: number;
}

/** Shares of the next two waves' health with each awkward trait. */
export function threatMix(world: World): Threat {
  const mix: Threat = {
    tricky: 0,
    armour: 0,
    shield: 0,
    flying: 0,
    swarm: 0,
    sprint: 0,
    stealth: 0,
    boss: 0,
  };
  let total = 0;
  for (const wave of [world.wave, world.wave + 1]) {
    for (const g of waveGroups(world.mapIndex, wave)) {
      const def = ENEMIES[g.kind];
      const weight = def.hp * g.count;
      total += weight;
      if (def.armour) mix.armour += weight * Math.min(1, def.armour / 8);
      if (def.shield) mix.shield += weight * 1.6;
      if (def.flying) mix.flying += weight;
      if (g.kind === 'marbles' || g.kind === 'mouse') mix.swarm += weight;
      if (g.kind === 'hare') mix.sprint += weight;
      if (g.kind === 'hare' || g.kind === 'frog' || g.kind === 'mole') {
        mix.tricky += weight;
      }
      if (g.kind === 'bunny') mix.stealth += weight;
      if (def.boss) mix.boss += weight;
    }
  }
  for (const key of Object.keys(mix) as Array<keyof Threat>) {
    mix[key] /= total || 1;
  }
  return mix;
}

const COVER_WEIGHT = 0.75;

/** Rough worth of a tower against that mix, before where it stands. */
function power(
  kind: TowerKind,
  level: 1 | 2 | 3,
  branch: Branch | null,
  world: World,
  cell: number,
  mix: Threat,
  threat: Array<[number, number, number]>,
  counts: Record<TowerKind, number>,
  backing: number
): number {
  const stats = effectiveStats(world, { kind, level, branch, cell });
  const cover = coverage(cell, stats.range, threat);
  if (!cover) return 0;
  const dps = stats.damage * stats.rate;
  let value = dps;
  switch (kind) {
    case 'pegger':
      value = dps * (1 + mix.shield * 1.5 - mix.armour * 0.7);
      if (branch === 'b') value = dps * (1 + mix.armour * 0.3);
      break;
    case 'mallet':
      value =
        dps *
        (stats.bomblets ? 2.6 : 1.9 + mix.swarm) *
        (1 - mix.flying) *
        (stats.stun ? 1.15 : 1);
      break;
    case 'dynamo':
      value =
        dps *
        (1.6 + mix.swarm + mix.flying * 0.6 + mix.shield) *
        Math.sqrt((stats.chain ?? 3) / 3);
      break;
    case 'longbow':
      value = dps * (0.9 + mix.armour * 1.5 + mix.boss - mix.shield * 0.6);
      if (stats.line) value *= 1.4;
      break;
    case 'glue': {
      // Support is worth a share of the damage it helps along.
      const help = (stats.slow ?? 0) * 0.8 + (stats.freezeEvery ? 0.12 : 0);
      value =
        ((stats.dot ?? 0) + backing * help * (1 + mix.tricky * 1.5)) *
        (1 - mix.flying);
      value /= 1 + counts.glue * 1.1;
      break;
    }
    case 'chalk':
      value =
        backing * (stats.mark ?? 0) * 0.7 * (1 + mix.stealth * 2 + mix.armour);
      value /= 1 + counts.chalk * 1.4;
      break;
  }
  return value * cover ** COVER_WEIGHT;
}

function options(
  world: World,
  style: TowerStyle,
  without: TowerKind[]
): Array<Shopping & { value: number }> {
  const mix = threatMix(world);
  const threat = threatCells(world);
  const counts = Object.fromEntries(TOWER_KINDS.map(k => [k, 0])) as Record<
    TowerKind,
    number
  >;
  let backing = 0;
  for (const t of world.towers) {
    counts[t.kind]++;
    if (t.kind === 'glue' || t.kind === 'chalk') continue;
    const s = effectiveStats(world, t);
    // Splash and chains reach several toys at once.
    backing += s.damage * s.rate * (s.splash || s.chain ? 1.8 : 1);
  }
  const only = TOWER_KINDS.includes(style as TowerKind)
    ? (style as TowerKind)
    : null;
  const kinds = TOWER_KINDS.filter(
    k =>
      towerUnlocked(world, k) && (!only || k === only) && !without.includes(k)
  );
  const free = world.blocks.flatMap((b, cell) =>
    b && !towerAt(world, cell) ? [cell] : []
  );
  const out: Array<Shopping & { value: number }> = [];
  for (const tower of kinds) {
    let best: (Shopping & { value: number }) | null = null;
    for (const cell of free) {
      const cost = towerCost(world, tower, cell);
      const value = power(
        tower,
        1,
        null,
        world,
        cell,
        mix,
        threat,
        counts,
        backing
      );
      // A tower on a prime spot is worth waiting to fill well.
      if (value > 0 && (!best || value / cost > best.value / best.cost)) {
        best = { kind: 'build', tower, cell, cost, value };
      }
    }
    if (best) out.push(best);
  }
  for (const t of world.towers) {
    const branches: Array<Branch | null> =
      t.level === 1
        ? [null]
        : t.level === 2
          ? (['a', 'b'] as Branch[]).filter(b =>
              branchUnlocked(world, t.kind, b)
            )
          : [];
    for (const branch of branches) {
      const cost = upgradeCost(world, t, branch)!;
      const now = power(
        t.kind,
        t.level,
        t.branch,
        world,
        t.cell,
        mix,
        threat,
        counts,
        backing
      );
      const level = (t.level + 1) as 2 | 3;
      const next = power(
        t.kind,
        level,
        branch,
        world,
        t.cell,
        mix,
        threat,
        counts,
        backing
      );
      let value = next - now;
      // Finishes do more than their damage figures.
      if (level === 3) value *= 1.25;
      if (value > 0) {
        out.push({ kind: 'upgrade', id: t.id, branch, cost, value });
      }
    }
  }
  return out;
}

export function chooseSpend(
  world: World,
  style: TowerStyle,
  rand: Rand,
  without: TowerKind[] = []
): Shopping | null {
  if (style === 'random') {
    const kinds = TOWER_KINDS.filter(k => towerUnlocked(world, k));
    const free = world.blocks.flatMap((b, cell) =>
      b && !towerAt(world, cell) ? [cell] : []
    );
    const upgradable = world.towers.filter(t => t.level < 3);
    if (upgradable.length && rand() < 0.25) {
      const t = upgradable[Math.floor(rand() * upgradable.length)];
      const branch = t.level === 2 ? 'a' : null;
      const cost = upgradeCost(world, t, branch)!;
      return cost <= world.cogs
        ? { kind: 'upgrade', id: t.id, branch, cost }
        : null;
    }
    const tower = kinds[Math.floor(rand() * kinds.length)];
    const threat = threatCells(world);
    const useful = free.filter(c => coverage(c, 2.5, threat) > 0);
    if (!useful.length) return null;
    const cell = useful[Math.floor(rand() * useful.length)];
    const cost = towerCost(world, tower, cell);
    return cost <= world.cogs ? { kind: 'build', tower, cell, cost } : null;
  }
  const all = options(world, style, without).sort(
    (a, b) => b.value / b.cost - a.value / a.cost
  );
  if (!all.length) return null;
  if (style === 'sensible') {
    // Buys the best thing it can pay for now, with a little muddle.
    const affordable = all.filter(o => o.cost <= world.cogs);
    if (!affordable.length) return null;
    const top = affordable.slice(0, 3);
    return top[Math.floor(rand() * rand() * top.length)];
  }
  const best = all[0];
  if (best.cost <= world.cogs) return best;
  const ratio = best.value / best.cost;
  const next = all.find(
    o => o.cost <= world.cogs && o.value / o.cost > ratio * 0.65
  );
  return next ?? null;
}

export function spend(world: World, buy: Shopping): boolean {
  return buy.kind === 'build'
    ? buildTower(world, buy.tower, buy.cell).ok
    : upgradeTower(world, buy.id, buy.branch).ok;
}

/** The drawer block with the poorest best square, if the shelf is free. */
export function chooseShelved(world: World, style: MazeStyle): number | null {
  if (style !== 'expert' || world.shelf || world.phase !== 'build') return null;
  const moves = legalMoves(world);
  const best = new Map<number, number>();
  for (const move of moves) {
    const score = rate(world, move, style);
    if (score === null) continue;
    best.set(move.uid, Math.max(best.get(move.uid) ?? -Infinity, score));
  }
  const ranked = [...best].sort((a, b) => a[1] - b[1]);
  // Only a clearly poor block is worth a turn on the shelf.
  return ranked.length > 1 && ranked[0][1] < ranked[ranked.length - 1][1] - 4
    ? ranked[0][0]
    : null;
}

export function buildPhase(world: World, bot: Bot, rand: Rand): void {
  const poor = world.pending ? null : chooseShelved(world, bot.maze);
  if (poor !== null) shelve(world, poor);
  let guard = 0;
  while (world.lays > 0 && guard++ < 12) {
    const move = chooseMove(world, bot.maze, rand);
    if (!move || !makeMove(world, move)) break;
    if (world.pending) chooseCrest(world, pickCrest(world, rand, bot.maze));
  }
  for (let i = 0; i < 40; i++) {
    const buy = chooseSpend(world, bot.towers, rand, bot.without);
    if (!buy || !spend(world, buy)) break;
  }
  if (bot.towers === 'expert') setModes(world);
}

/** Longbows go for the dangerous, everything else for the foremost. */
function setModes(world: World): void {
  for (const t of world.towers) {
    t.mode = t.kind === 'longbow' && t.branch !== 'a' ? 'strong' : 'first';
  }
}

export interface SimResult {
  won: boolean;
  stars: number;
  waves: number;
  keep: number;
  seconds: number;
  /** Mean steps from door to box at the end. */
  path: number;
  dealt: Record<TowerKind, number>;
  built: Record<TowerKind, number>;
}

export interface SimOptions {
  map: number;
  difficulty: Difficulty;
  seed: number;
  blueprints?: BlueprintId[];
  reach?: number;
  endless?: boolean;
  maxWaves?: number;
  dt?: number;
}

export function mulberry(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function simulate(bot: Bot, opts: SimOptions): SimResult {
  const world = createWorld({
    mapIndex: opts.map,
    difficulty: opts.difficulty,
    seed: opts.seed,
    blueprints: opts.blueprints,
    reach: opts.reach,
    endless: opts.endless,
  });
  const rand = mulberry(opts.seed * 7919 + 13);
  const dt = opts.dt ?? 1 / 20;
  const dealt = Object.fromEntries(TOWER_KINDS.map(k => [k, 0])) as Record<
    TowerKind,
    number
  >;
  const seen = new Map<number, Tower>();
  let seconds = 0;
  let waves = 0;
  const limit = opts.maxWaves ?? 60;
  while (world.phase === 'build' && waves < limit) {
    buildPhase(world, bot, rand);
    if (world.pending) chooseCrest(world, pickCrest(world, rand, bot.maze));
    if (!startWave(world).ok) break;
    let t = 0;
    while ((world.phase as string) === 'wave' && t < 600) {
      stepBattle(world, dt);
      world.events.length = 0;
      t += dt;
    }
    seconds += t;
    for (const tower of world.towers) seen.set(tower.id, tower);
    if ((world.phase as string) === 'lost' || t >= 600) break;
    waves++;
  }
  const built = Object.fromEntries(TOWER_KINDS.map(k => [k, 0])) as Record<
    TowerKind,
    number
  >;
  for (const tower of seen.values()) {
    dealt[tower.kind] += tower.dealt;
    built[tower.kind]++;
  }
  return {
    won: world.phase === 'won',
    stars: starsFor(world),
    waves,
    keep: world.keepHp,
    seconds,
    path:
      world.layout.entries.reduce((s, d) => s + world.field[d], 0) /
      world.layout.entries.length,
    dealt,
    built,
  };
}
