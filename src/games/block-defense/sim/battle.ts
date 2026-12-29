// The march and the defence. Deterministic for a given world and step size.

import { ENEMIES } from '../content/enemies';
import {
  cellAt,
  colOf,
  doorHeading,
  downhill,
  inside,
  neighbours,
  rowOf,
} from './board';
import { effectiveStats, type Effective } from './effective';
import {
  CELLS,
  COLS,
  type Crest,
  type Enemy,
  type EnemyKind,
  type Payload,
  type Shot,
  type Tower,
} from './types';
import { schedule, waveGroups } from './waves';
import {
  difficultyHp,
  laysFor,
  mapOf,
  random,
  refillHand,
  refreshField,
  solidAt,
  type Outcome,
  type World,
} from './world';

const HEADINGS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

const UNDER_TIME = 1.3;
const LEAP_TIME = 0.6;
const LOB_TIME = 0.42;
const CHAIN_FALLOFF = 0.7;
const CHAIN_JUMP = 1.6;
/** What Glue and Chalk are worth to the towers around them. */
export const GLUED_SPLASH = 1.8;
export const BOW_MARKED = 1.6;
export const BOW_BULL = 2.2;
export const MARK_BOUNTY = 0.2;
const WAVE_BONUS = 12;
const WAVE_BONUS_STEP = 2;

export const isFlying = (e: Enemy): boolean => !!ENEMIES[e.kind].flying;

export function hpScale(world: World, kind: EnemyKind): number {
  const map = mapOf(world);
  const wave = ENEMIES[kind].boss ? 0 : world.wave;
  let k =
    map.toughness *
    difficultyHp(world.difficulty, world.wave) *
    (1 + 0.12 * wave);
  const past = world.wave - map.waves.length + 1;
  if (past > 0) k *= Math.pow(1.09, past);
  return k;
}

function newEnemy(world: World, kind: EnemyKind, cell: number): Enemy {
  const def = ENEMIES[kind];
  const hp = Math.round(def.hp * hpScale(world, kind));
  const x = colOf(cell) + 0.5;
  const y = rowOf(cell) + 0.5;
  return {
    id: world.nextId++,
    kind,
    hp,
    maxHp: hp,
    shield: def.shield ?? 0,
    x,
    y,
    cell,
    next: cell,
    t: 0,
    dx: 1,
    dy: 0,
    straight: 0,
    slow: 0,
    slowT: 0,
    glueT: 0,
    freezeT: 0,
    stunT: 0,
    markT: 0,
    mark: 0,
    bull: false,
    wetT: 0,
    dot: 0,
    dotT: 0,
    hasteT: 0,
    under: 0,
    leap: 0,
    fromX: x,
    fromY: y,
    // Head starts, so a boss shows its trick before it can be shot down.
    timer:
      kind === 'frog' ? 2.5 : kind === 'tick' ? 5 : kind === 'dragon' ? 4.5 : 0,
    charges: kind === 'mole' ? 2 : kind === 'roller' ? 3 : 0,
    phase: 0,
    flight: 0,
    startX: x,
    startY: y,
    alive: true,
    hurt: 9,
  };
}

function enter(world: World, kind: EnemyKind, door: number): void {
  const cell = world.layout.entries[door];
  const e = newEnemy(world, kind, cell);
  [e.dx, e.dy] = doorHeading(cell);
  if (ENEMIES[kind].flying) {
    // Flyers come through the door high up, not all in one file.
    e.startY += (random(world) - 0.5) * 1.2;
    e.startX += (random(world) - 0.5) * 0.4;
    e.x = e.startX;
    e.y = e.startY;
  } else {
    e.next = downhill(world.field, cell, e.dx, e.dy);
    e.dx = colOf(e.next) - colOf(cell) || (e.next === cell ? e.dx : 0);
    e.dy = rowOf(e.next) - rowOf(cell);
    // Doors are drawn off the sheet edge; toys walk in through them.
  }
  world.enemies.push(e);
  world.events.push({ t: 'spawn', kind, x: e.x, y: e.y });
  if (ENEMIES[kind].boss) world.events.push({ t: 'boss', kind });
}

/** A toy that appears beside another, partway along the same step. */
function spawnBeside(
  world: World,
  kind: EnemyKind,
  parent: Enemy,
  lag: number
): void {
  const e = newEnemy(world, kind, parent.cell);
  e.next = parent.next;
  e.t = Math.max(0, parent.t - lag);
  e.dx = parent.dx;
  e.dy = parent.dy;
  e.x = parent.x;
  e.y = parent.y;
  e.startX = parent.x;
  e.startY = parent.y;
  if (isFlying(parent) && !ENEMIES[kind].flying) return;
  world.enemies.push(e);
}

export function startWave(world: World): Outcome {
  if (world.phase !== 'build') return { ok: false, why: 'Already marching' };
  if (world.pending) return { ok: false, why: 'Choose a crest first' };
  world.queue = schedule(
    waveGroups(world.mapIndex, world.wave),
    world.layout.entries.length
  );
  world.phase = 'wave';
  world.time = 0;
  world.enemies = [];
  world.shots = [];
  world.history = [];
  for (const tower of world.towers) {
    tower.cooldown = 0;
    tower.stun = 0;
  }
  for (const b of world.bastions) b.timer = 1;
  return { ok: true };
}

// ---- Harm ---------------------------------------------------------------

export function armourOf(e: Enemy): number {
  if (e.kind === 'clockmaker') return e.phase === 0 ? 16 : 0;
  return ENEMIES[e.kind].armour ?? 0;
}

interface Hit {
  amount: number;
  pierce?: number;
  splash?: boolean;
  /** Burns and pricks slip past lids and armour. */
  soft?: boolean;
  tower?: Tower;
  mint?: boolean;
}

function harm(world: World, e: Enemy, hit: Hit): void {
  if (!e.alive) return;
  if (!hit.soft && e.shield > 0) {
    e.shield--;
    e.hurt = 0;
    world.events.push({ t: 'shield', x: e.x, y: e.y });
    return;
  }
  let dmg = hit.amount;
  if (!hit.soft) {
    // Chalk finds the seams: marked tin turns only half as much aside.
    const plate = e.markT > 0 ? armourOf(e) / 2 : armourOf(e);
    const armour = Math.max(0, plate - (hit.pierce ?? 0));
    if (armour > 0) dmg = Math.max(dmg * 0.2, dmg - armour);
  }
  if (e.markT > 0) dmg *= 1 + e.mark;
  if (e.freezeT > 0) dmg *= 1.25;
  if (hit.splash && e.glueT > 0) dmg *= GLUED_SPLASH;
  if (e.kind === 'tick' && e.phase === 1) dmg *= 1.6;
  if (hit.tower) hit.tower.dealt += Math.min(dmg, e.hp);
  e.hp -= dmg;
  if (!hit.soft) e.hurt = 0;
  if (e.hp <= 0) kill(world, e, hit);
}

function kill(world: World, e: Enemy, hit: Hit): void {
  e.alive = false;
  e.hp = 0;
  const def = ENEMIES[e.kind];
  let reward = def.reward + (def.reward > 2 ? Math.floor(world.wave / 6) : 0);
  if (hit.mint) reward = Math.round(reward * 1.5);
  // A marked toy is a tallied one.
  if (e.markT > 0 && reward > 0) reward += Math.round(reward * MARK_BOUNTY);
  world.cogs += reward;
  world.tally.kills++;
  if (def.boss) world.tally.bosses++;
  if (hit.tower) hit.tower.kills++;
  world.events.push({ t: 'die', kind: e.kind, x: e.x, y: e.y, reward });
  if (e.kind === 'jack') {
    spawnBeside(world, 'jacklet', e, 0);
    spawnBeside(world, 'jacklet', e, 0.45);
  }
}

function leak(world: World, e: Enemy): void {
  e.alive = false;
  const damage = ENEMIES[e.kind].bite;
  world.keepHp = Math.max(0, world.keepHp - damage);
  world.tally.leaked += damage;
  world.events.push({ t: 'leak', kind: e.kind, damage, x: e.x, y: e.y });
}

// ---- Walking ------------------------------------------------------------

function speedOf(world: World, e: Enemy): number {
  if (e.freezeT > 0 || e.stunT > 0) return 0;
  let speed = ENEMIES[e.kind].speed;
  if (e.slowT > 0) speed *= 1 - e.slow;
  if (e.hasteT > 0) speed *= 1.35;
  if (e.kind === 'hare' && e.straight >= 2 && e.glueT <= 0) speed *= 2.4;
  if (e.kind === 'tick') speed *= e.phase === 1 ? 0 : e.phase === 2 ? 2.4 : 1;
  if (e.kind === 'clockmaker' && e.phase === 2) speed *= 1.7;
  if (isFlying(e)) return speed;
  const terrain = world.layout.terrain[e.t < 0.5 ? e.cell : e.next];
  if (terrain === 'ink') speed *= 0.65;
  const belt =
    terrain === 'beltR'
      ? [1, 0]
      : terrain === 'beltL'
        ? [-1, 0]
        : terrain === 'beltU'
          ? [0, -1]
          : terrain === 'beltD'
            ? [0, 1]
            : null;
  if (belt) {
    const along = e.dx * belt[0] + e.dy * belt[1];
    speed *= along > 0 ? 1.8 : along < 0 ? 0.55 : 1;
  }
  return speed;
}

/** Cheapest way home if loose blocks may be crushed. */
function crushField(world: World): Float32Array {
  const dist = new Float32Array(CELLS).fill(Infinity);
  const done = new Uint8Array(CELLS);
  const cost = (cell: number): number => {
    const block = world.blocks[cell];
    if (block) return block.h || block.v ? Infinity : 3;
    return solidAt(world, cell) ? Infinity : 1;
  };
  dist[world.layout.keep] = 0;
  for (;;) {
    let best = -1;
    for (let i = 0; i < CELLS; i++) {
      if (
        !done[i] &&
        dist[i] < Infinity &&
        (best < 0 || dist[i] < dist[best])
      ) {
        best = i;
      }
    }
    if (best < 0) return dist;
    done[best] = 1;
    const step = cost(best);
    for (const [dx, dy] of HEADINGS) {
      const c = colOf(best) + dx;
      const r = rowOf(best) + dy;
      if (!inside(c, r)) continue;
      const n = cellAt(c, r);
      if (cost(n) < Infinity && dist[best] + step < dist[n]) {
        dist[n] = dist[best] + step;
      }
    }
  }
}

function rollerStep(world: World, e: Enemy): number {
  const dist = crushField(world);
  let best = e.cell;
  let value = Infinity;
  const headings = [[e.dx, e.dy] as const, ...HEADINGS];
  for (const [dx, dy] of headings) {
    const c = colOf(e.cell) + dx;
    const r = rowOf(e.cell) + dy;
    if ((!dx && !dy) || !inside(c, r)) continue;
    const n = cellAt(c, r);
    const block = world.blocks[n];
    const step = block ? 3 : 1;
    if (dist[n] + step < value) {
      value = dist[n] + step;
      best = n;
    }
  }
  return best;
}

function crush(world: World, e: Enemy, cell: number): void {
  const tower = world.towers.find(t => t.cell === cell);
  if (tower) {
    world.cogs += Math.round(tower.spent * 0.5);
    world.towers = world.towers.filter(t => t !== tower);
  }
  world.blocks[cell] = null;
  e.charges--;
  refreshField(world);
  world.events.push({
    t: 'crush',
    x: colOf(cell) + 0.5,
    y: rowOf(cell) + 0.5,
  });
}

/** A way through one loose block that saves at least `gain` steps. */
function shortcut(world: World, e: Enemy, gain: number): number {
  let best = -1;
  let value = world.field[e.cell] - gain;
  for (const [dx, dy] of HEADINGS) {
    const c = colOf(e.cell) + dx * 2;
    const r = rowOf(e.cell) + dy * 2;
    if (!inside(c, r)) continue;
    const block = world.blocks[cellAt(c - dx, r - dy)];
    if (!block || block.h || block.v) continue;
    const far = cellAt(c, r);
    if (world.field[far] >= 0 && world.field[far] <= value) {
      value = world.field[far];
      best = far;
    }
  }
  return best;
}

function setHeading(e: Enemy, next: number): void {
  const dx = Math.sign(colOf(next) - colOf(e.cell));
  const dy = Math.sign(rowOf(next) - rowOf(e.cell));
  e.straight = dx === e.dx && dy === e.dy ? e.straight + 1 : 0;
  e.dx = dx;
  e.dy = dy;
  e.next = next;
}

function arrive(world: World, e: Enemy): void {
  e.cell = e.next;
  e.t = 0;
  if (e.cell === world.layout.keep) {
    e.x = colOf(e.cell) + 0.5;
    e.y = rowOf(e.cell) + 0.5;
    leak(world, e);
    return;
  }
  if (e.kind === 'roller' && e.charges > 0) {
    const next = rollerStep(world, e);
    if (world.blocks[next]) crush(world, e, next);
    setHeading(e, next);
    return;
  }
  // Gummed feet neither dig nor spring.
  const free = e.glueT <= 0;
  const digs = free && e.kind === 'mole' && e.charges > 0;
  const hops = free && e.kind === 'frog' && e.timer <= 0;
  if (digs || hops) {
    const far = shortcut(world, e, digs ? 4 : 3);
    if (far >= 0) {
      e.fromX = colOf(e.cell) + 0.5;
      e.fromY = rowOf(e.cell) + 0.5;
      e.dx = Math.sign(colOf(far) - colOf(e.cell));
      e.dy = Math.sign(rowOf(far) - rowOf(e.cell));
      e.straight = 0;
      e.next = far;
      if (digs) {
        e.charges--;
        e.under = UNDER_TIME;
        world.events.push({ t: 'burrow', x: e.fromX, y: e.fromY });
      } else {
        e.timer = 5;
        e.leap = LEAP_TIME;
        world.events.push({ t: 'hop', x: e.fromX, y: e.fromY });
      }
      return;
    }
  }
  let next = downhill(world.field, e.cell, e.dx, e.dy);
  if (next === e.cell) {
    // Walled in by a ruler or a crush: squeeze toward the nearest open step.
    next = world.layout.keep;
  }
  setHeading(e, next);
}

function walk(world: World, e: Enemy, dt: number): void {
  if (e.under > 0 || e.leap > 0) {
    const total = e.under > 0 ? UNDER_TIME : LEAP_TIME;
    const left = (e.under > 0 ? e.under : e.leap) - dt;
    if (e.under > 0) e.under = Math.max(0, left);
    else e.leap = Math.max(0, left);
    const k = 1 - Math.max(0, left) / total;
    e.x = e.fromX + (colOf(e.next) + 0.5 - e.fromX) * k;
    e.y = e.fromY + (rowOf(e.next) + 0.5 - e.fromY) * k;
    if (left <= 0) arrive(world, e);
    return;
  }
  let move = speedOf(world, e) * dt;
  while (move > 0 && e.alive && e.under <= 0 && e.leap <= 0) {
    if (e.next === e.cell) {
      arrive(world, e);
      if (e.next === e.cell) break;
    }
    const remain = 1 - e.t;
    if (move < remain) {
      e.t += move;
      move = 0;
    } else {
      move -= remain;
      arrive(world, e);
    }
  }
  if (!e.alive || e.under > 0 || e.leap > 0) return;
  const fx = colOf(e.cell) + 0.5;
  const fy = rowOf(e.cell) + 0.5;
  e.x = fx + (colOf(e.next) + 0.5 - fx) * e.t;
  e.y = fy + (rowOf(e.next) + 0.5 - fy) * e.t;
}

export function flightLength(world: World, e: Enemy): number {
  const k = world.layout.keep;
  return Math.hypot(colOf(k) + 0.5 - e.startX, rowOf(k) + 0.5 - e.startY) || 1;
}

function fly(
  world: World,
  e: Enemy,
  dt: number,
  fans: readonly number[]
): void {
  let speed = speedOf(world, e);
  if (
    fans.some(
      f => Math.hypot(colOf(f) + 0.5 - e.x, rowOf(f) + 0.5 - e.y) <= 2.2
    )
  ) {
    speed *= 0.5;
  }
  const length = flightLength(world, e);
  e.flight += (speed * dt) / length;
  const k = Math.min(1, e.flight);
  const gx = colOf(world.layout.keep) + 0.5;
  const gy = rowOf(world.layout.keep) + 0.5;
  const px = e.x;
  const py = e.y;
  e.x = e.startX + (gx - e.startX) * k;
  e.y = e.startY + (gy - e.startY) * k;
  if (e.kind === 'dragon') {
    const sway = Math.sin(k * Math.PI * 3) * 3;
    e.x += (-(gy - e.startY) / length) * sway;
    e.y += ((gx - e.startX) / length) * sway;
  }
  const moved = Math.hypot(e.x - px, e.y - py);
  if (moved > 1e-4) {
    e.dx = (e.x - px) / moved;
    e.dy = (e.y - py) / moved;
  }
  if (e.flight >= 1) leak(world, e);
}

/** Squares still to travel; the smaller, the more urgent. */
export function distanceLeft(world: World, e: Enemy): number {
  if (isFlying(e)) return (1 - e.flight) * flightLength(world, e);
  return world.field[e.next] + (1 - e.t);
}

// ---- What the toys do ---------------------------------------------------

function abilities(world: World, e: Enemy, dt: number): void {
  switch (e.kind) {
    case 'frog':
      e.timer -= dt;
      break;
    case 'drummer':
      for (const o of world.enemies) {
        if (o !== e && o.alive && near(e, o, 2.2)) o.hasteT = 0.25;
      }
      break;
    case 'oilcan': {
      const heal = 9 * hpScale(world, 'oilcan') * dt;
      for (const o of world.enemies) {
        if (!o.alive || o.hp >= o.maxHp || !near(e, o, 1.6)) continue;
        o.hp = Math.min(
          o.maxHp,
          o.hp + (ENEMIES[o.kind].boss ? heal * 0.5 : heal)
        );
      }
      e.timer -= dt;
      if (e.timer <= 0) {
        e.timer = 0.8;
        world.events.push({ t: 'heal', x: e.x, y: e.y });
      }
      break;
    }
    case 'crab':
      for (const t of world.towers) {
        if (towerNear(t, e, 1.3)) t.stun = Math.max(t.stun, 0.15);
      }
      break;
    case 'tick': {
      e.timer += dt;
      const limit = e.phase === 0 ? 8 : e.phase === 1 ? 2.6 : 3;
      if (e.timer >= limit) {
        e.timer = 0;
        e.phase = (e.phase + 1) % 3;
        if (e.phase === 1) {
          world.events.push({ t: 'wind', x: e.x, y: e.y });
          for (let i = 0; i < 4; i++) {
            spawnBeside(world, 'mouse', e, i * 0.22);
          }
        }
      }
      break;
    }
    case 'musicbox':
      e.timer += dt;
      if (e.timer >= 9) {
        e.timer = 0;
        world.events.push({ t: 'tune', x: e.x, y: e.y });
        for (const t of world.towers) {
          if (towerNear(t, e, 2.6)) t.stun = Math.max(t.stun, 3);
        }
      }
      if (e.phase === 0 && e.hp < e.maxHp * 0.5) {
        e.phase = 1;
        for (let i = 0; i < 3; i++) spawnBeside(world, 'dancer', e, i * 0.3);
      }
      break;
    case 'dragon':
      e.timer += dt;
      if (e.timer >= 6 && e.flight < 0.85) {
        e.timer = 0;
        for (let i = 0; i < 2; i++) {
          const dart = newEnemy(world, 'plane', e.cell);
          dart.startX = dart.x = e.x + (i ? 0.7 : -0.7);
          dart.startY = dart.y = e.y + (i ? -0.5 : 0.5);
          world.enemies.push(dart);
        }
      }
      break;
    case 'clockmaker': {
      const share = e.hp / e.maxHp;
      if (e.phase === 0 && share < 0.66) {
        e.phase = 1;
        e.shield = 30;
        world.events.push({ t: 'wind', x: e.x, y: e.y });
      } else if (e.phase === 1 && share < 0.33) {
        e.phase = 2;
        e.shield = 0;
        e.timer = 6;
        world.events.push({ t: 'wind', x: e.x, y: e.y });
      }
      if (e.phase === 2) {
        e.timer += dt;
        if (e.timer >= 6) {
          e.timer = 0;
          spawnBeside(world, 'mole', e, 0.2);
          spawnBeside(world, 'mole', e, 0.6);
        }
      }
      break;
    }
    default:
      break;
  }
}

const near = (a: Enemy, b: Enemy, r: number): boolean =>
  (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= r * r;

const towerNear = (t: Tower, e: Enemy, r: number): boolean =>
  (colOf(t.cell) + 0.5 - e.x) ** 2 + (rowOf(t.cell) + 0.5 - e.y) ** 2 <= r * r;

interface Ground {
  fans: number[];
  /** Cells the hot mug scalds. */
  scald: Set<number>;
}

const groundCache = new WeakMap<World['layout'], Ground>();

function groundOf(world: World): Ground {
  let ground = groundCache.get(world.layout);
  if (!ground) {
    const of = (t: string) =>
      world.layout.terrain.flatMap((v, i) => (v === t ? [i] : []));
    ground = { fans: of('fan'), scald: neighbours(of('mug')) };
    groundCache.set(world.layout, ground);
  }
  return ground;
}

function decay(e: Enemy, dt: number): void {
  e.hurt += dt;
  if (e.slowT > 0) e.slowT -= dt;
  else e.slow = 0;
  if (e.glueT > 0) e.glueT -= dt;
  if (e.freezeT > 0) e.freezeT -= dt;
  if (e.stunT > 0) e.stunT -= dt;
  if (e.wetT > 0) e.wetT -= dt;
  if (e.hasteT > 0) e.hasteT -= dt;
  if (e.markT > 0) e.markT -= dt;
  else {
    e.mark = 0;
    e.bull = false;
  }
}

// ---- Bastions -----------------------------------------------------------

interface Aura {
  version: number;
  cells: Map<number, Set<number>>;
}

const auraCache = new WeakMap<World, Aura>();

function beside(world: World, id: number): Set<number> {
  let aura = auraCache.get(world);
  if (!aura || aura.version !== world.version) {
    aura = { version: world.version, cells: new Map() };
    auraCache.set(world, aura);
  }
  let cells = aura.cells.get(id);
  if (!cells) {
    const own = world.blocks.flatMap((b, i) =>
      b && (b.h === id || b.v === id) ? [i] : []
    );
    cells = neighbours(own);
    aura.cells.set(id, cells);
  }
  return cells;
}

function bastions(world: World, dt: number): void {
  const walkers = world.enemies.filter(
    e => e.alive && !isFlying(e) && e.under <= 0
  );
  for (const b of world.bastions) {
    const crest: Crest = b.crest;
    if (crest !== 'tacks' && crest !== 'bell' && crest !== 'varnish') continue;
    const cells = beside(world, b.id);
    const here = walkers.filter(e =>
      cells.has(Math.floor(e.y) * COLS + Math.floor(e.x))
    );
    if (crest === 'varnish') {
      for (const e of here) {
        e.slow = Math.max(e.slow, 0.3);
        e.slowT = Math.max(e.slowT, 0.2);
      }
      continue;
    }
    b.timer -= dt;
    if (b.timer > 0 || !here.length) continue;
    if (crest === 'tacks') {
      b.timer = 0.5;
      const bite = 4 + world.wave * 0.8;
      for (const e of here) harm(world, e, { amount: bite, soft: true });
    } else {
      b.timer = 7;
      for (const e of here) {
        e.stunT = Math.max(e.stunT, ENEMIES[e.kind].boss ? 0.3 : 1);
      }
      world.events.push({ t: 'bell', x: here[0].x, y: here[0].y });
    }
  }
}

// ---- Towers -------------------------------------------------------------

export function canSee(
  e: Enemy,
  tower: Tower,
  stats: Effective,
  range = stats.range
): boolean {
  if (!e.alive) return false;
  const def = ENEMIES[e.kind];
  if (def.flying && !stats.air) return false;
  if (e.under > 0 && !stats.under) return false;
  const dx = e.x - (colOf(tower.cell) + 0.5);
  const dy = e.y - (rowOf(tower.cell) + 0.5);
  const d = Math.hypot(dx, dy);
  const reveals = stats.lookout || tower.kind === 'chalk';
  if (e.kind === 'bunny' && e.markT <= 0 && !reveals && d > 1.6) {
    return false;
  }
  // Toys still in the doorway are not fair game.
  if (e.x < 0 || e.x > COLS) return false;
  return d <= range + def.size * 0.5;
}

function pick(world: World, tower: Tower, stats: Effective): Enemy | null {
  let best: Enemy | null = null;
  let score = Infinity;
  for (const e of world.enemies) {
    if (!canSee(e, tower, stats)) continue;
    let s: number;
    if (tower.mode === 'strong') {
      s = -(e.hp + e.shield * 20) + distanceLeft(world, e) * 0.01;
    } else if (tower.mode === 'weak') {
      s = e.hp + distanceLeft(world, e) * 0.01;
    } else if (tower.mode === 'close') {
      s =
        (e.x - colOf(tower.cell) - 0.5) ** 2 +
        (e.y - rowOf(tower.cell) - 0.5) ** 2;
    } else {
      s = distanceLeft(world, e);
    }
    // Chalk spreads itself about rather than marking the same toy twice.
    if (tower.kind === 'chalk' && e.markT > 1) s += 1e6;
    if (s < score) {
      score = s;
      best = e;
    }
  }
  return best;
}

function payload(tower: Tower, stats: Effective): Payload {
  const nth = stats.stunEvery ?? stats.freezeEvery;
  const special = !!nth && tower.shots % nth === 0;
  return {
    damage: stats.damage,
    pierce: stats.pierce ?? 0,
    splash: stats.splash ?? 0,
    slow: stats.slow ?? 0,
    slowTime: stats.slowTime ?? 0,
    dot: stats.dot ?? 0,
    mark: stats.mark ?? 0,
    bull: !!stats.bull,
    freeze: special && stats.freezeEvery ? 1.2 : 0,
    stun: special && stats.stun ? stats.stun : 0,
    under: !!stats.under,
  };
}

const SHOT_SPEED: Partial<Record<Tower['kind'], number>> = {
  pegger: 14,
  chalk: 12,
  longbow: 20,
};

function fire(
  world: World,
  tower: Tower,
  stats: Effective,
  target: Enemy
): void {
  const x = colOf(tower.cell) + 0.5;
  const y = rowOf(tower.cell) + 0.5;
  tower.shots++;
  tower.recoil = 1;
  tower.angle = Math.atan2(target.y - y, target.x - x);
  const load = payload(tower, stats);
  world.events.push({
    t: 'shot',
    kind: tower.kind,
    branch: tower.branch,
    x,
    y,
  });
  const shot = (tx: number, ty: number, lob: boolean): Shot => ({
    kind: tower.kind,
    tower: tower.id,
    load,
    x,
    y,
    tx,
    ty,
    target: target.id,
    t: 0,
    dur: lob ? LOB_TIME : 0,
    lob,
    alive: true,
  });

  if (tower.kind === 'mallet' || tower.kind === 'glue') {
    const lead =
      target.under > 0 || target.leap > 0
        ? 0
        : speedOf(world, target) * LOB_TIME;
    const tx = target.x + target.dx * lead;
    const ty = target.y + target.dy * lead;
    if (stats.bomblets) {
      for (let i = 0; i < stats.bomblets; i++) {
        const a = (i / stats.bomblets) * Math.PI * 2 + tower.shots;
        const r = i === 0 ? 0 : 0.75;
        world.shots.push(
          shot(tx + Math.cos(a) * r, ty + Math.sin(a) * r, true)
        );
      }
    } else {
      world.shots.push(shot(tx, ty, true));
    }
    return;
  }

  if (tower.kind === 'dynamo') {
    zap(world, tower, stats, target, load);
    return;
  }

  if (stats.line) {
    const len = stats.range + 0.8;
    const ux = Math.cos(tower.angle);
    const uy = Math.sin(tower.angle);
    for (const e of world.enemies) {
      if (!e.alive || (e.under > 0 && !stats.under)) continue;
      const along = (e.x - x) * ux + (e.y - y) * uy;
      const across = Math.abs((e.x - x) * uy - (e.y - y) * ux);
      if (along < 0 || along > len) continue;
      if (across > 0.3 + ENEMIES[e.kind].size * 0.5) continue;
      strike(world, tower, e, load, stats.mint);
    }
    world.events.push({
      t: 'beam',
      x,
      y,
      tx: x + ux * len,
      ty: y + uy * len,
    });
    return;
  }

  world.shots.push(shot(target.x, target.y, false));
}

/** A single direct hit, with the longbow's eye for chalk. */
function strike(
  world: World,
  tower: Tower | undefined,
  e: Enemy,
  load: Payload,
  mint: boolean
): void {
  let amount = load.damage;
  const bow = tower?.kind === 'longbow';
  if (bow && e.markT > 0) amount *= e.bull ? BOW_BULL : BOW_MARKED;
  harm(world, e, { amount, pierce: load.pierce, tower, mint });
  if (
    tower &&
    e.alive &&
    bow &&
    tower.branch === 'b' &&
    tower.level === 3 &&
    e.markT > 0 &&
    !ENEMIES[e.kind].boss &&
    e.hp < e.maxHp * 0.2
  ) {
    kill(world, e, { amount: e.hp, tower, mint });
  }
}

function zap(
  world: World,
  tower: Tower,
  stats: Effective,
  first: Enemy,
  load: Payload
): void {
  const points = [colOf(tower.cell) + 0.5, rowOf(tower.cell) + 0.5];
  const hit = new Set<number>();
  let at: Enemy | null = first;
  let amount = load.damage;
  for (let i = 0; i < (stats.chain ?? 1) && at; i++) {
    hit.add(at.id);
    points.push(at.x, at.y);
    const from: Enemy = at;
    if (load.stun) {
      from.stunT = Math.max(
        from.stunT,
        ENEMIES[from.kind].boss ? load.stun * 0.3 : load.stun
      );
    }
    harm(world, from, {
      amount: amount * (from.wetT > 0 ? 1.7 : 1),
      tower,
      mint: stats.mint,
    });
    amount *= CHAIN_FALLOFF;
    at = null;
    let best = CHAIN_JUMP * CHAIN_JUMP;
    for (const e of world.enemies) {
      if (!e.alive || hit.has(e.id) || e.under > 0) continue;
      const d = (e.x - from.x) ** 2 + (e.y - from.y) ** 2;
      if (d < best) {
        best = d;
        at = e;
      }
    }
  }
  world.events.push({ t: 'zap', points });
}

function land(world: World, shot: Shot, towers: Map<number, Tower>): void {
  const { load } = shot;
  const tower = towers.get(shot.tower);
  const mint = !!tower && effectiveStats(world, tower).mint;
  if (!shot.lob) {
    const e = world.enemies.find(o => o.id === shot.target && o.alive);
    if (!e) return;
    if (shot.kind === 'chalk') {
      const hits = load.splash
        ? world.enemies.filter(o => o.alive && near(e, o, load.splash))
        : [e];
      for (const o of hits) {
        o.markT = 4;
        o.mark = Math.max(o.mark, load.mark);
        o.bull = o.bull || load.bull;
        harm(world, o, { amount: load.damage, tower, mint });
      }
    } else {
      strike(world, tower, e, load, mint);
    }
    world.events.push({ t: 'hit', kind: shot.kind, x: e.x, y: e.y });
    return;
  }
  for (const e of world.enemies) {
    if (!e.alive || isFlying(e)) continue;
    if (e.under > 0 && !load.under) continue;
    const r = load.splash + ENEMIES[e.kind].size * 0.5;
    if ((e.x - shot.tx) ** 2 + (e.y - shot.ty) ** 2 > r * r) continue;
    const boss = !!ENEMIES[e.kind].boss;
    if (load.slow) {
      e.slow = Math.max(e.slow, boss ? load.slow * 0.6 : load.slow);
      e.slowT = Math.max(e.slowT, load.slowTime);
      e.glueT = e.slowT;
    }
    if (load.dot) {
      e.dot = Math.max(e.dot, load.dot);
      e.dotT = load.slowTime;
    }
    if (load.freeze) {
      e.freezeT = Math.max(e.freezeT, boss ? 0.4 : load.freeze);
    }
    if (load.stun) {
      e.stunT = Math.max(e.stunT, boss ? load.stun * 0.3 : load.stun);
    }
    harm(world, e, {
      amount: load.damage,
      pierce: load.pierce,
      splash: true,
      tower,
      mint,
    });
  }
  world.events.push({
    t: 'splash',
    kind: shot.kind,
    x: shot.tx,
    y: shot.ty,
    r: load.splash,
  });
}

function moveShots(world: World, dt: number): void {
  if (!world.shots.length) return;
  const towers = new Map(world.towers.map(t => [t.id, t]));
  for (const shot of world.shots) {
    if (shot.lob) {
      shot.t += dt;
      if (shot.t >= shot.dur) {
        shot.alive = false;
        land(world, shot, towers);
      }
      continue;
    }
    const e = world.enemies.find(o => o.id === shot.target && o.alive);
    if (e) {
      shot.tx = e.x;
      shot.ty = e.y;
    }
    const step = (SHOT_SPEED[shot.kind] ?? 12) * dt;
    const d = Math.hypot(shot.tx - shot.x, shot.ty - shot.y);
    if (d <= step + 0.05) {
      shot.alive = false;
      land(world, shot, towers);
    } else {
      shot.x += ((shot.tx - shot.x) / d) * step;
      shot.y += ((shot.ty - shot.y) / d) * step;
    }
  }
  world.shots = world.shots.filter(s => s.alive);
}

// ---- The step -----------------------------------------------------------

function cleared(world: World): void {
  const map = mapOf(world);
  const bonus = WAVE_BONUS + world.wave * WAVE_BONUS_STEP;
  world.cogs += bonus;
  world.shots = [];
  world.enemies = [];
  world.events.push({ t: 'cleared', wave: world.wave, bonus });
  for (const tower of world.towers) tower.stun = 0;
  if (!world.endless && world.wave >= map.waves.length - 1) {
    world.phase = 'won';
    return;
  }
  world.wave++;
  world.phase = 'build';
  world.lays = laysFor(world, world.wave);
  world.hammers = world.blueprints.has('claw') ? 1 : 0;
  refillHand(world);
  refreshField(world);
}

export function stepBattle(world: World, dt: number): void {
  if (world.phase !== 'wave') return;
  world.time += dt;
  while (world.queue.length && world.queue[0].at <= world.time) {
    const spawn = world.queue.shift()!;
    enter(world, spawn.kind, spawn.entry);
  }

  const ground = groundOf(world);
  bastions(world, dt);

  const scalding = 6 + world.wave * 1.6;
  // Indexed: abilities can add toys while this runs.
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.alive) continue;
    decay(e, dt);
    if (e.dotT > 0) {
      e.dotT -= dt;
      harm(world, e, { amount: e.dot * dt, soft: true });
      if (!e.alive) continue;
    } else {
      e.dot = 0;
    }
    abilities(world, e, dt);
    if (isFlying(e)) {
      fly(world, e, dt, ground.fans);
      continue;
    }
    walk(world, e, dt);
    if (!e.alive || e.under > 0) continue;
    const here = Math.floor(e.y) * COLS + Math.floor(e.x);
    if (world.layout.terrain[here] === 'ink') e.wetT = 2;
    if (ground.scald.has(here)) {
      harm(world, e, { amount: scalding * dt, soft: true });
    }
  }

  for (const tower of world.towers) {
    tower.recoil = Math.max(0, tower.recoil - dt * 6);
    if (tower.stun > 0) {
      tower.stun -= dt;
      continue;
    }
    tower.cooldown -= dt;
    if (tower.cooldown > 0) continue;
    const stats = effectiveStats(world, tower);
    const target = pick(world, tower, stats);
    if (!target) {
      tower.cooldown = 0.05;
      continue;
    }
    tower.cooldown += 1 / stats.rate;
    if (tower.cooldown < 0) tower.cooldown = 1 / stats.rate;
    fire(world, tower, stats, target);
  }

  moveShots(world, dt);
  world.enemies = world.enemies.filter(e => e.alive);

  if (world.keepHp <= 0) {
    world.phase = 'lost';
    return;
  }
  if (!world.queue.length && !world.enemies.length) cleared(world);
}
