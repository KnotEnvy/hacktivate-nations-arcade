// Scripted players used by the tests. They drive the real simulation through the
// same intents a person produces, and look ahead by copying the world.

import { STEP } from '../core/constants';
import { STAGES } from '../content';
import { RUNNERS } from '../meta/runners';
import { moverPos } from '../sim/physics';
import { createWorld, stepWorld } from '../sim/world';
import { targets } from '../sim/combat';
import {
  idleIntent,
  type DifficultyId,
  type Intent,
  type Loadout,
  type RunnerId,
  type StageId,
  type World,
} from '../sim/types';

export const testLoadout = (runner: RunnerId): Loadout => ({
  runner,
  rivetMod: null,
  secondary: null,
  secondaryMod: null,
  mods: {},
  plating: 0,
  radiator: 0,
  dashCoil: 0,
  magnet: 0,
  punch: 0,
  spare: 0,
});

/** A plain-data deep copy (keeps Infinity, which JSON would lose). */
export function clone<T>(value: T): T {
  if (Array.isArray(value)) return value.map(clone) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key in value) out[key] = clone((value as Record<string, unknown>)[key]);
    return out as T;
  }
  return value;
}

const EDGES = ['jumpPressed', 'dashPressed', 'meleePressed', 'swapPressed'] as const;

/** Holds one intent for `steps`; button edges land on the first step only. */
export function hold(world: World, intent: Intent, steps: number): void {
  const held = { ...intent };
  for (let i = 0; i < steps; i++) {
    stepWorld(world, held, STEP);
    world.events.length = 0;
    if (i === 0) for (const key of EDGES) held[key] = false;
  }
}

const act = (patch: Partial<Intent>): Intent => ({ ...idleIntent(), ...patch });

const TRAVEL: Intent[] = [
  act({ moveX: 1 }),
  act({ moveX: 1, jumpHeld: true }),
  act({ moveX: 1, jumpPressed: true, jumpHeld: true }),
  act({ moveX: 1, dashPressed: true }),
  act({ moveX: 1, dashPressed: true, jumpHeld: true }),
  act({}),
  act({ jumpHeld: true }),
  act({ jumpPressed: true, jumpHeld: true }),
  act({ aimY: 1 }),
  act({ moveX: -1 }),
  act({ moveX: -1, jumpPressed: true, jumpHeld: true }),
  act({ moveX: -1, jumpHeld: true }),
  act({ aimY: 1, jumpPressed: true, jumpHeld: true }),
];

export interface Route {
  reached: boolean;
  furthest: number;
  seconds: number;
  nodes: number;
}

export interface Waypoint {
  intent: Intent;
  x: number;
  y: number;
  onGround: boolean;
  groundId: string | null;
}

interface Trail extends Waypoint {
  prev: Trail | null;
}

interface Node {
  world: World;
  priority: number;
  trail: Trail | null;
}

/** Binary heap on priority, smallest first. */
function push(heap: Node[], node: Node): void {
  heap.push(node);
  let i = heap.length - 1;
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (heap[up].priority <= node.priority) break;
    heap[i] = heap[up];
    i = up;
  }
  heap[i] = node;
}

function pop(heap: Node[]): Node {
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length) {
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= heap.length) break;
      if (child + 1 < heap.length && heap[child + 1].priority < heap[child].priority) child++;
      if (heap[child].priority >= last.priority) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = last;
  }
  return top;
}

export interface Search extends Route {
  /** The inputs found, and where each one should leave the runner. */
  path: Waypoint[];
}

export interface SearchOptions {
  maxNodes: number;
  /** Steps each input is held. */
  hold: number;
  /** Whether the jump button is down at the start. */
  jumpDown?: boolean;
}

/**
 * Best-first search over inputs on terrain and hazards only, for a way from the
 * world as it stands to a spot, without being touched or falling.
 */
export function search(
  start: World,
  to: { x: number; y: number | null; near?: number; ride?: string },
  { maxNodes, hold: held, jumpDown = false }: SearchOptions
): Search {
  const stage = STAGES[start.stage];
  const root = clone(start);
  Object.assign(root, { peaceful: true, enemies: [], bullets: [], zones: [], boss: null, lock: null, pickups: [], events: [] });
  root.player.invuln = 0;
  const taken = root.stats.damageTaken;
  // Only places with something that moves need time in the search key.
  const timed = [
    ...stage.movers.map(m => [m.x - m.dx - 260, m.x + m.w + m.dx + 120]),
    ...stage.hazards
      .filter(h => h.kind !== 'rising' && h.kind !== 'slag')
      .map(h => [(h.zone0 ?? h.x) - 220, (h.zone1 ?? h.x + h.w) + 60]),
    ...stage.winds.map(w => [w.x0 - 60, w.x1 + 60]),
  ];
  // A ride is wherever it has got to by then.
  const ride = stage.movers.find(m => m.id === to.ride);
  const estimate = (p: { x: number; y: number }, at = start.time) => {
    if (ride) {
      const spot = moverPos(ride, at);
      return Math.abs(spot.x + ride.w / 2 - p.x) + Math.abs(spot.y - p.y) * 1.4;
    }
    return Math.abs(to.x - p.x) + (to.y === null ? 0 : Math.abs(to.y - p.y) * 1.4);
  };
  const heap: Node[] = [{ world: root, priority: 0, trail: null }];
  const seen = new Set<string>();
  let furthest = root.player.x;
  let best: { distance: number; trail: Trail | null } = { distance: estimate(root.player), trail: null };
  let nodes = 0;
  const unroll = (trail: Trail | null): Waypoint[] => {
    const path: Waypoint[] = [];
    for (let t = trail; t; t = t.prev) path.push(t);
    return path.reverse();
  };

  while (heap.length && nodes < maxNodes) {
    const node = pop(heap);
    const down = node.trail ? node.trail.intent.jumpHeld : jumpDown;
    for (const intent of TRAVEL) {
      // A button cannot be held without first being pressed.
      if (intent.jumpHeld && !intent.jumpPressed && !down) continue;
      const next = clone(node.world);
      hold(next, intent, held);
      nodes++;
      const p = next.player;
      if (p.dead || next.stats.damageTaken > taken) continue;
      const key = [
        Math.round(p.x / 18),
        Math.round(p.y / 18),
        Math.sign(Math.round(p.vx / 60)),
        Math.round(p.vy / 160),
        p.onGround ? 1 : 0,
        p.airDash ? 1 : 0,
        p.airJumps,
        p.dashCd > 0 ? 1 : 0,
        intent.jumpHeld ? 1 : 0,
        timed.some(([a, b]) => p.x > a && p.x < b) ? Math.floor(next.time * 3) % 20 : 0,
        next.crumbles.map(c => `${c.id}${Math.floor(c.t * 2)}`).join(''),
      ].join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      furthest = Math.max(furthest, p.x);
      const trail: Trail = { intent, x: p.x, y: p.y, onGround: p.onGround, groundId: p.groundId, prev: node.trail };
      const arrived = ride
        ? p.onGround && p.groundId === ride.id
        : (to.near === undefined ? p.x >= to.x - 8 : Math.abs(p.x - to.x) <= to.near) &&
          (to.y === null || (p.onGround && Math.abs(p.y - to.y) < 6));
      if (arrived) {
        return { reached: true, furthest: p.x, seconds: next.time - start.time, nodes, path: unroll(trail) };
      }
      const left = estimate(p, next.time);
      if (p.onGround && left < best.distance) best = { distance: left, trail };
      // Footing is worth more than distance covered while falling.
      push(heap, {
        world: next,
        trail,
        priority: left / 110 + (next.time - start.time) * 0.45 + (p.onGround ? 0 : 1.6),
      });
    }
  }
  return { reached: false, furthest, seconds: 0, nodes, path: unroll(best.trail) };
}

/**
 * Searches for a way through a stage's geometry and hazards without ever being
 * hit or falling. Proves there is no gap, wall or trap with no answer.
 */
export function solveLeg(
  stageId: StageId,
  runner: RunnerId,
  from: { x: number; y: number },
  to: { x: number; y: number | null },
  maxNodes = 60_000
): Search {
  const root = createWorld({
    stage: stageId,
    difficulty: 'standard',
    mode: 'campaign',
    loadout: testLoadout(runner),
    peaceful: true,
  });
  Object.assign(root.player, { x: from.x, y: from.y, safeX: from.x, safeY: from.y });
  root.cam.x = Math.max(0, from.x - 320);
  return search(root, to, { maxNodes, hold: 16 });
}

/**
 * Crosses a whole stage leg by leg, checkpoint to checkpoint, so every respawn
 * point is proved to lead onward.
 */
export function solveStage(stageId: StageId, runner: RunnerId): Search {
  const stage = STAGES[stageId];
  const stops = [...stage.checkpoints, { x: stage.width - 120, y: null }];
  let seconds = 0;
  let nodes = 0;
  const path: Waypoint[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const leg = solveLeg(stageId, runner, stops[i] as { x: number; y: number }, stops[i + 1]);
    seconds += leg.seconds;
    nodes += leg.nodes;
    path.push(...leg.path);
    if (!leg.reached) return { reached: false, furthest: leg.furthest, seconds, nodes, path };
  }
  return { reached: true, furthest: stops[stops.length - 1].x, seconds, nodes, path };
}

export interface Fight {
  won: boolean;
  seconds: number;
  damage: number;
  bossLeft: number;
  phase: number;
  deaths: number;
}

/** The most useful thing to shoot: an open part, preferring the closest. */
function aimPoint(world: World): { x: number; y: number; w: number; h: number } | null {
  let best: { x: number; y: number; w: number; h: number } | null = null;
  let score = Infinity;
  for (const t of targets(world)) {
    if (!t.vulnerable) continue;
    const d = Math.hypot(t.x - world.player.x, t.y - world.player.y) - (t.part ? 120 : 0);
    if (d < score) {
      best = t;
      score = d;
    }
  }
  return best;
}

const CANDIDATES: Array<Partial<Intent>> = [
  { lockHeld: true },
  { moveX: 1 },
  { moveX: -1 },
  { aimY: 1 },
  { jumpPressed: true, jumpHeld: true },
  { jumpHeld: true },
  { moveX: 1, jumpPressed: true, jumpHeld: true },
  { moveX: -1, jumpPressed: true, jumpHeld: true },
  { moveX: 1, dashPressed: true },
  { moveX: -1, dashPressed: true },
  { moveX: 1, jumpHeld: true },
  { moveX: -1, jumpHeld: true },
];

/** Eight-way aim toward a point, expressed as the keys that produce it. */
function aimKeys(world: World, move: Intent): Intent {
  const out = { ...move };
  const goal = aimPoint(world);
  const p = world.player;
  out.fireHeld = true;
  if (!goal) return out;
  const dx = goal.x - p.x;
  const dy = goal.y - (p.y - p.h * 0.66);
  const side = dx >= 0 ? 1 : -1;
  const up = dy < -Math.abs(dx) * 0.4;
  const straight = -dy > Math.abs(dx) * 2.2;
  const ducking = move.aimY === 1;
  if (!ducking) {
    out.aimY = up ? -1 : 0;
    if (move.moveX === 0) {
      // Plant and turn: aim-lock moves the gun, not the feet.
      out.lockHeld = p.onGround && !move.jumpPressed;
      out.moveX = straight ? 0 : side;
      if (!out.lockHeld) out.moveX = 0;
    }
  }
  const reach = RUNNERS[world.loadout.runner].meleeReach;
  if (Math.abs(dx) < reach + goal.w / 2 && Math.abs(dy) < 50 && p.meleeCd <= 0) {
    out.meleePressed = true;
  }
  return out;
}

const nearestThreat = (world: World): number => {
  let near = 0;
  const p = world.player;
  for (const b of world.bullets) {
    if (b.friendly || b.dmg <= 0) continue;
    const d = Math.hypot(b.x - p.x, b.y - (p.y - p.h / 2));
    if (d < 90) near += (90 - d) / 90;
  }
  for (const z of world.zones) {
    if (z.dmg <= 0) continue;
    if (p.x + 12 > z.x && p.x - 12 < z.x + z.w && p.y > z.y && p.y - p.h < z.y + z.h) near += 1;
  }
  return near;
};

/** Picks the next few frames of play by trying each option on a copy. */
export function chooseIntent(world: World, horizon = 66): Intent {
  let best: Intent | null = null;
  let bestScore = -Infinity;
  const before = world.stats.damageTaken;
  const bossBefore = world.boss?.hp ?? 0;
  for (const patch of CANDIDATES) {
    const intent = aimKeys(world, act(patch));
    const trial = clone(world);
    hold(trial, intent, 12);
    const early = trial.stats.damageTaken - before;
    // Then carry on calmly to see where that leaves us.
    hold(trial, aimKeys(trial, act({})), horizon - 12);
    const taken = trial.stats.damageTaken - before;
    const dealt = bossBefore - (trial.boss?.hp ?? 0);
    const p = trial.player;
    const goal = aimPoint(trial);
    const gap = goal ? Math.abs(Math.abs(goal.x - p.x) - 190) : 0;
    const score =
      -taken * 900 -
      early * 600 -
      (p.dead ? 5000 : 0) +
      dealt * 14 -
      gap * 0.05 -
      nearestThreat(trial) * 25 -
      (patch.dashPressed ? 6 : 0) -
      (patch.jumpPressed ? 3 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = intent;
    }
  }
  return best!;
}

/** Plays one boss from the arena door until it dies, the runner dies or time runs out. */
export function fightBoss(
  stageId: StageId,
  arenaIndex: number,
  runner: RunnerId,
  difficulty: DifficultyId = 'standard',
  maxSeconds = 150,
  loadout: Partial<Loadout> = {}
): Fight {
  const arena = STAGES[stageId].arenas[arenaIndex];
  const world = createWorld({
    stage: stageId,
    difficulty,
    mode: 'rush',
    arena: arenaIndex,
    loadout: { ...testLoadout(runner), ...loadout },
  });
  world.cam.x = arena.x0;
  world.pickups = [];
  let started = false;
  let phase = 1;
  let left = 0;
  let intent = act({});
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 10) {
    if (world.boss) {
      started = true;
      phase = Math.max(phase, world.boss.phase);
      left = world.boss.hp;
      intent = world.boss.state === 'enter' ? aimKeys(world, act({})) : chooseIntent(world);
    }
    hold(world, intent, 10);
    if (world.player.dead) break;
    if (started && !world.boss) break;
  }
  return {
    won: started && !world.boss && !world.player.dead,
    seconds: Math.round(world.time * 10) / 10,
    damage: world.stats.damageTaken,
    bossLeft: world.boss ? Math.round(left) : 0,
    phase,
    deaths: world.stats.deaths,
  };
}
