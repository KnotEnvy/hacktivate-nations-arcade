import type { Arena, StageDef } from '../../content/stageTypes';
import { DIFFICULTIES } from '../../meta/runners';
import { addScore, hurtPlayer, partRect } from '../combat';
import { bodyRect, overlaps } from '../physics';
import { emit, random } from '../util';
import type { Boss, BossId, World } from '../types';
import { crucible, ladle } from './foundry';
import type { BossSpec } from './shared';
import { hookmaster, talons } from './skyhook';
import { gunship, warden } from './train';
import { crane, shunter } from './yard';

export const BOSSES: Record<BossId, BossSpec> = {
  crane,
  shunter,
  gunship,
  warden,
  ladle,
  crucible,
  talons,
  hookmaster,
};

export const BOSS_SCORE: Record<BossId, number> = {
  crane: 1500,
  shunter: 3000,
  gunship: 1800,
  warden: 3500,
  ladle: 2000,
  crucible: 4000,
  talons: 2200,
  hookmaster: 6000,
};

export const BOSS_SCRAP: Record<BossId, number> = {
  crane: 20,
  shunter: 45,
  gunship: 24,
  warden: 55,
  ladle: 28,
  crucible: 65,
  talons: 32,
  hookmaster: 90,
};

export const FINAL_BOSSES: BossId[] = ['shunter', 'warden', 'crucible', 'hookmaster'];

export function createBoss(world: World, arena: Arena): Boss {
  const spec = BOSSES[arena.boss];
  const hp = Math.round(spec.hp * DIFFICULTIES[world.difficulty].bossHp);
  const boss: Boss = {
    id: spec.id,
    x: (arena.x0 + arena.x1) / 2,
    y: arena.floorY - 200,
    vx: 0,
    vy: 0,
    hp,
    maxHp: hp,
    phase: 1,
    phases: spec.phases,
    state: 'enter',
    t: 0,
    step: 0,
    count: 0,
    aim: 0,
    facing: -1,
    flash: 0,
    dying: 0,
    parts: [],
    floorY: arena.floorY,
    x0: arena.x0,
    x1: arena.x1,
  };
  spec.build(world, boss);
  // Part health is what the bar counts for bosses made of separate machines.
  if (spec.id === 'talons') {
    boss.hp = boss.maxHp = boss.parts.reduce((sum, p) => sum + p.hp, 0);
  }
  world.boss = boss;
  world.bossDamageTaken = 0;
  emit(world, 'bossStart', boss.x, boss.y, spec.id);
  return boss;
}

export const ENTER_TIME = 1.8;
export const DEATH_TIME = 2.2;

const clearDanger = (world: World): void => {
  world.bullets = world.bullets.filter(b => b.friendly);
  world.zones = [];
};

export function updateBoss(stage: StageDef, world: World, dt: number): void {
  const b = world.boss;
  if (!b) return;
  b.flash = Math.max(0, b.flash - dt);
  for (const p of b.parts) {
    p.flash = Math.max(0, p.flash - dt);
    p.open = false;
    p.solid = false;
  }

  if (b.dying > 0) {
    b.dying -= dt;
    if (Math.floor(b.dying * 9) !== Math.floor((b.dying + dt) * 9)) {
      const live = b.parts.filter(p => !p.dead && p.x > 0);
      const p = live[Math.floor(random(world) * live.length)] ?? b.parts[0];
      emit(world, 'explode', p.x + (random(world) - 0.5) * p.w, p.y + (random(world) - 0.5) * p.h, 'boss', 1);
    }
    if (b.dying <= 0) {
      world.stats.bosses++;
      if (world.bossDamageTaken === 0) world.stats.flawlessBosses++;
      world.boss = null;
    }
    return;
  }

  if (b.hp <= 0) {
    b.dying = DEATH_TIME;
    clearDanger(world);
    world.enemies = [];
    addScore(world, BOSS_SCORE[b.id]);
    world.stats.scrap += BOSS_SCRAP[b.id];
    emit(world, 'bossDown', b.x, b.floorY - 120, b.id, BOSS_SCRAP[b.id]);
    return;
  }

  b.t += dt;
  const phase = Math.min(b.phases, 1 + Math.floor((1 - b.hp / b.maxHp) * b.phases + 1e-6));
  if (phase > b.phase && b.state !== 'enter') {
    b.phase = phase;
    b.state = 'shift';
    b.t = 0;
    b.count = 0;
    clearDanger(world);
    emit(world, 'bossPhase', b.x, b.floorY - 160, b.id, phase);
    // A health drop for surviving a phase.
    world.pickups.push({
      id: world.nextId++,
      x: b.x0 + 120 + random(world) * 300,
      y: b.floorY - 190,
      vy: 0,
      kind: 'health',
      weapon: null,
      value: 1,
      key: '',
      life: 14,
      floorY: b.floorY - 14,
    });
  }

  if (b.state === 'shift') {
    if (b.t > 1.3) {
      b.state = 'idle';
      b.t = 0;
      b.step = 0;
    }
    return;
  }
  if (b.state === 'enter') {
    if (b.t > ENTER_TIME) {
      b.state = 'idle';
      b.t = 0;
    }
    return;
  }

  BOSSES[b.id].update(stage, world, b, dt);

  const body = bodyRect(world.player);
  const core = { x: body.x + 3, y: body.y + 3, w: body.w - 6, h: body.h - 4 };
  for (const p of b.parts) {
    if (p.solid && !p.dead && overlaps(core, partRect(p))) {
      hurtPlayer(world, 1, p.x, 'boss');
    }
  }
}
