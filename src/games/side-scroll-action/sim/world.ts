import { RESPAWN_DELAY, STEP, VIEW_H, VIEW_W } from '../core/constants';
import { STAGES } from '../content';
import type { StageDef } from '../content/stageTypes';
import { DIFFICULTIES } from '../meta/runners';
import { createBoss, FINAL_BOSSES, updateBoss } from './bosses';
import { addScore, hurtPlayer } from './combat';
import { createEnemy, updateEnemies } from './enemies';
import { hazardAt } from './hazards';
import { bodyRect, CRUMBLE_GONE, CRUMBLE_HOLD, overlaps } from './physics';
import {
  createPlayer,
  maxHealth,
  returnToSafety,
  updatePlayer,
} from './player';
import { updateBullets, updateZones } from './projectiles';
import { clamp, emit } from './util';
import { newSlot } from './weapons';
import type {
  DifficultyId,
  Intent,
  Loadout,
  ModeId,
  Pickup,
  StageId,
  World,
} from './types';

export interface WorldOptions {
  stage: StageId;
  difficulty: DifficultyId;
  mode: ModeId;
  loadout: Loadout;
  assists?: { autoFire: boolean; extraHealth: boolean };
  seed?: number;
  peaceful?: boolean;
  /** Start at this arena with everything before it behind (boss rush). */
  arena?: number;
  /** Carry health into the world (boss rush). */
  hp?: number;
}

export function createWorld(options: WorldOptions): World {
  const stage = STAGES[options.stage];
  const assists = options.assists ?? { autoFire: false, extraHealth: false };
  const difficulty = DIFFICULTIES[options.difficulty];
  const maxHp = maxHealth(options.loadout, options.difficulty, assists.extraHealth);
  const arena = options.arena === undefined ? null : stage.arenas[options.arena];
  // Just inside the gate, so the fight starts with footing under the runner.
  const start = arena ? { x: arena.x0 + 90, y: arena.floorY } : stage.spawn;
  const player = createPlayer(options.loadout, start.x, start.y, maxHp);
  if (options.hp !== undefined) player.hp = clamp(options.hp, 1, maxHp);

  const world: World = {
    stage: options.stage,
    difficulty: options.difficulty,
    mode: options.mode,
    loadout: options.loadout,
    assists,
    peaceful: options.peaceful ?? false,
    time: 0,
    rng: (options.seed ?? 1) >>> 0,
    nextId: 1,
    player,
    enemies: [],
    bullets: [],
    zones: [],
    pickups: [],
    crumbles: [],
    boss: null,
    cam: { x: 0, y: 0 },
    lock: null,
    done: [],
    timers: {},
    checkpoint: 0,
    lives:
      options.mode === 'campaign'
        ? difficulty.lives + options.loadout.spare
        : 0,
    score: 0,
    combo: 0,
    comboT: 0,
    stats: {
      kills: 0,
      shots: 0,
      hits: 0,
      damageTaken: 0,
      deaths: 0,
      reflects: 0,
      dashThroughs: 0,
      bosses: 0,
      flawlessBosses: 0,
      maxCombo: 0,
      tags: 0,
      scrap: 0,
    },
    bossDamageTaken: 0,
    lastHit: 'body',
    banked: 0,
    scrapBanked: 0,
    status: 'playing',
    statusT: 0,
    events: [],
  };

  if (arena) {
    stage.groups.forEach((g, i) => {
      if (g.at < arena.x1) world.done.push(`group:${i}`);
    });
    for (const a of stage.arenas) {
      if (a !== arena) world.done.push(`arena:${a.key}`);
    }
  }
  placePickups(stage, world, arena ? arena.x0 : 0);
  snapCamera(stage, world);
  return world;
}

function placePickups(stage: StageDef, world: World, from: number): void {
  stage.pickups.forEach((p, i) => {
    const key = `pickup:${i}`;
    if (p.x < from || world.done.includes(key)) return;
    world.pickups.push({
      id: world.nextId++,
      x: p.x,
      y: p.y,
      vy: 0,
      kind: p.kind,
      weapon: p.weapon ?? null,
      value: 1,
      key,
      life: Infinity,
      floorY: p.y,
    });
  });
}

const cameraGoal = (stage: StageDef, world: World) => {
  const p = world.player;
  // Keep at least 40% of the screen behind the runner: nothing sneaks up.
  const lead = p.facing > 0 ? 0.4 : 0.6;
  let x = clamp(p.x - VIEW_W * lead, 0, stage.width - VIEW_W);
  if (world.lock) {
    x = clamp(x, world.lock.x0, world.lock.x1 - VIEW_W);
  }
  return x;
};

function snapCamera(stage: StageDef, world: World): void {
  world.cam.x = cameraGoal(stage, world);
  world.cam.y = clamp(world.player.y - VIEW_H * 0.74, 0, stage.height - VIEW_H);
}

function updateCamera(stage: StageDef, world: World, dt: number): void {
  const p = world.player;
  if (p.dead) return;
  const goal = cameraGoal(stage, world);
  const ease = 1 - Math.exp(-(world.lock ? 3.2 : 6) * dt);
  // Never slower than the runner, so a dash cannot outpace the view.
  world.cam.x += (goal - world.cam.x) * ease;
  world.cam.x = clamp(world.cam.x, p.x - VIEW_W * 0.68, p.x - VIEW_W * 0.32);
  world.cam.x = clamp(world.cam.x, 0, stage.width - VIEW_W);

  const screenY = p.y - world.cam.y;
  let goalY = world.cam.y;
  if (p.onGround) goalY = p.y - VIEW_H * 0.74;
  else if (screenY < VIEW_H * 0.34) goalY = p.y - VIEW_H * 0.34;
  else if (screenY > VIEW_H * 0.8) goalY = p.y - VIEW_H * 0.8;
  if (p.aimY > 0.6 && !p.onGround) goalY += 60;
  goalY = clamp(goalY, 0, stage.height - VIEW_H);
  world.cam.y += (goalY - world.cam.y) * (1 - Math.exp(-7 * dt));
}

function updatePickups(world: World, dt: number): void {
  const p = world.player;
  const magnet = 1 + world.loadout.magnet * 0.9;
  for (const item of world.pickups) {
    if (item.key === '') {
      item.life -= dt;
      item.vy += 700 * dt;
      item.y = Math.min(item.floorY, item.y + item.vy * dt);
      if (item.y >= item.floorY) item.vy = 0;
    }
    if (p.dead) continue;
    const dx = p.x - item.x;
    const dy = p.y - p.h / 2 - item.y;
    const d = Math.hypot(dx, dy);
    if (item.kind === 'scrap' && d < 90 * magnet) {
      item.x += (dx / (d || 1)) * 520 * dt;
      item.y += (dy / (d || 1)) * 520 * dt;
      item.floorY = Math.max(item.floorY, item.y);
    }
    if (Math.abs(dx) < 20 * magnet && Math.abs(dy) < 34 * magnet) collect(world, item);
  }
  world.pickups = world.pickups.filter(item => item.life > 0);
}

function collect(world: World, item: Pickup): void {
  const p = world.player;
  switch (item.kind) {
    case 'health':
      if (p.hp >= p.maxHp) {
        // Full plates: worth points instead, and authored ones wait for later.
        if (item.key) return;
        addScore(world, 100);
      } else {
        p.hp++;
      }
      break;
    case 'scrap':
      world.stats.scrap += item.value;
      break;
    case 'tag':
      world.stats.tags++;
      world.stats.scrap += 6;
      addScore(world, 500);
      break;
    case 'weapon': {
      if (!item.weapon) return;
      const mod = world.loadout.mods[item.weapon] ?? null;
      if (p.slots[1]?.id !== item.weapon) p.slots[1] = newSlot(item.weapon, mod);
      else p.slots[1].heat = 0;
      p.active = 1;
      break;
    }
  }
  if (item.key) world.done.push(item.key);
  item.life = 0;
  emit(world, 'pickup', item.x, item.y, item.kind, item.value);
}

function director(stage: StageDef, world: World): void {
  const p = world.player;
  if (p.dead || world.peaceful) return;

  stage.groups.forEach((group, i) => {
    const key = `group:${i}`;
    if (p.x < group.at || world.done.includes(key)) return;
    world.done.push(key);
    for (const foe of group.foes) createEnemy(world, foe.type, foe.x, foe.y, key);
  });

  stage.checkpoints.forEach((cp, i) => {
    if (i > world.checkpoint && p.x >= cp.x && !world.boss && !world.lock) {
      world.checkpoint = i;
      world.banked = world.score;
      emit(world, 'checkpoint', cp.x, cp.y);
    }
  });

  for (const h of stage.hazards) {
    if (h.kind === 'rising' && world.timers[h.key] === undefined && p.x >= (h.triggerX ?? 0)) {
      world.timers[h.key] = world.time;
      emit(world, 'warning', p.x, p.y, 'rise');
    }
  }

  for (const arena of stage.arenas) {
    const key = `arena:${arena.key}`;
    if (world.done.includes(key) || world.boss) continue;
    if (p.x >= arena.x0 + 70 && p.x < arena.x1) {
      world.lock = { x0: arena.x0, x1: arena.x1 };
      world.enemies = [];
      world.bullets = world.bullets.filter(b => b.friendly);
      createBoss(world, arena);
      world.timers[key] = world.time;
    }
  }
}

/** Clears an arena once its boss is gone, and decides whether the stage is won. */
function closeArena(stage: StageDef, world: World): void {
  if (!world.lock || world.boss) return;
  const arena = stage.arenas.find(a => a.x0 === world.lock!.x0)!;
  world.done.push(`arena:${arena.key}`);
  world.lock = null;
  world.banked = world.score;
  if (world.mode === 'rush' || FINAL_BOSSES.includes(arena.boss)) {
    world.status = 'cleared';
    world.statusT = 0;
    world.player.invuln = 5;
    emit(world, 'clear', world.player.x, world.player.y);
  } else {
    world.checkpoint = stage.checkpoints.reduce(
      (best, cp, i) => (cp.x <= world.player.x ? Math.max(best, i) : best),
      world.checkpoint
    );
  }
}

function respawn(stage: StageDef, world: World): void {
  const cp = stage.checkpoints[world.checkpoint];
  const old = world.player;
  const player = createPlayer(world.loadout, cp.x, cp.y, old.maxHp);
  player.slots = [
    newSlot(old.slots[0].id, old.slots[0].mod),
    old.slots[1] ? newSlot(old.slots[1].id, old.slots[1].mod) : null,
  ];
  player.active = old.active;
  player.invuln = 1.6;
  world.player = player;
  world.enemies = [];
  world.bullets = [];
  world.zones = [];
  world.boss = null;
  world.lock = null;
  world.combo = 0;
  // Foes ahead come back, so their points are taken back too.
  world.score = world.banked;
  world.timers = {};
  world.crumbles = [];
  world.done = world.done.filter(key => {
    const [kind, index] = key.split(':');
    // Anything ahead of the checkpoint comes back; anything beaten stays beaten.
    return kind !== 'group' || stage.groups[Number(index)].at < cp.x;
  });
  world.pickups = [];
  placePickups(stage, world, 0);
  snapCamera(stage, world);
  emit(world, 'respawn', player.x, player.y);
}

function updateHazards(stage: StageDef, world: World): void {
  const p = world.player;
  if (p.dead || p.dashT > 0) return;
  const r = bodyRect(p);
  const core = { x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 4 };
  const hazard = hazardAt(stage, world, core, overlaps);
  if (!hazard) return;
  const pit = hazard.kind === 'slag' || hazard.kind === 'rising';
  if (world.peaceful) {
    if (pit || p.invuln <= 0) {
      world.stats.damageTaken++;
      p.invuln = 1;
    }
    return;
  }
  if (pit) {
    p.invuln = 0;
    if (hazard.kind === 'rising') {
      // The climb restarts from the foot of the shaft.
      hurtPlayer(world, 1, p.x, 'rising');
      if (!p.dead) {
        const cp = stage.checkpoints[world.checkpoint];
        p.safeX = cp.x;
        p.safeY = cp.y;
        delete world.timers[hazard.key];
        returnToSafety(world);
      }
    } else {
      hurtPlayer(world, 1, p.x - p.facing, 'hazard');
      if (!p.dead) returnToSafety(world);
    }
    p.invuln = 1.4;
  } else {
    hurtPlayer(world, 1, hazard.x + hazard.w / 2, 'hazard');
  }
}

function updateCrumbles(stage: StageDef, world: World, dt: number): void {
  const p = world.player;
  if (p.onGround && p.groundId) {
    const ledge = stage.ledges.find(l => l.id === p.groundId);
    if (ledge?.crumbles && !world.crumbles.some(c => c.id === ledge.id)) {
      world.crumbles.push({ id: ledge.id, t: 0 });
      emit(world, 'crumble', ledge.x + ledge.w / 2, ledge.y);
    }
  }
  for (const c of world.crumbles) c.t += dt;
  world.crumbles = world.crumbles.filter(c => c.t < CRUMBLE_HOLD + CRUMBLE_GONE);
}

/** Advances the run by one fixed step. */
export function stepWorld(world: World, intent: Intent, dt = STEP): void {
  if (world.status === 'over') return;
  const stage = STAGES[world.stage];
  world.time += dt;
  if (world.status === 'cleared') world.statusT += dt;

  if (world.comboT > 0) {
    world.comboT -= dt;
    if (world.comboT <= 0) world.combo = 0;
  }

  updatePlayer(stage, world, intent, dt);
  updateCrumbles(stage, world, dt);
  director(stage, world);
  if (!world.peaceful) {
    updateEnemies(stage, world, dt);
    updateBoss(stage, world, dt);
    closeArena(stage, world);
  }
  updateBullets(stage, world, dt);
  updateZones(world, dt);
  updateHazards(stage, world);
  updatePickups(world, dt);
  updateCamera(stage, world, dt);

  const p = world.player;
  if (p.dead && p.deadT > RESPAWN_DELAY) {
    if (world.lives > 0) {
      world.lives--;
      respawn(stage, world);
    } else {
      world.status = 'over';
      emit(world, 'over', p.x, p.y);
    }
  }
}
