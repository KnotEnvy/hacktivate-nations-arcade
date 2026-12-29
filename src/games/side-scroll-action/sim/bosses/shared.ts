import type { StageDef } from '../../content/stageTypes';
import { DIFFICULTIES } from '../../meta/runners';
import { addBullet, addZone, emit } from '../util';
import type { Boss, BossId, BossPart, BulletKind, World } from '../types';

export interface BossSpec {
  id: BossId;
  name: string;
  hp: number;
  phases: number;
  /** Place the body and its parts inside the arena. */
  build(world: World, boss: Boss): void;
  /**
   * Runs every step while the boss is able to act. Parts start each step
   * closed, so open the ones that can be hurt right now.
   */
  update(stage: StageDef, world: World, boss: Boss, dt: number): void;
}

export const setState = (b: Boss, state: string): void => {
  b.state = state;
  b.t = 0;
  b.count = 0;
};

export function addPart(
  world: World,
  boss: Boss,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  hp = 0
): BossPart {
  const scaled = hp > 0 ? Math.round(hp * DIFFICULTIES[world.difficulty].bossHp) : 0;
  const part: BossPart = {
    id: world.nextId++,
    name,
    x,
    y,
    w,
    h,
    hp: scaled,
    maxHp: scaled,
    open: false,
    solid: false,
    dead: false,
    flash: 0,
  };
  boss.parts.push(part);
  return part;
}

export const partOf = (b: Boss, name: string): BossPart =>
  b.parts.find(p => p.name === name)!;

/** True once, as the state clock passes `at`. */
export const passed = (b: Boss, at: number, dt: number): boolean =>
  b.t >= at && b.t - dt < at;

export const patience = (world: World): number =>
  DIFFICULTIES[world.difficulty].patience;

export const speed = (world: World): number =>
  DIFFICULTIES[world.difficulty].bulletSpeed;

export function shoot(
  world: World,
  x: number,
  y: number,
  angle: number,
  velocity: number,
  kind: BulletKind = 'orb'
): void {
  const v = velocity * speed(world);
  addBullet(world, {
    x,
    y,
    vx: Math.cos(angle) * v,
    vy: Math.sin(angle) * v,
    kind,
    r: kind === 'parry' ? 8 : 7,
    life: 4,
  });
  emit(world, 'enemyShot', x, y, kind);
}

export const angleToPlayer = (world: World, x: number, y: number): number =>
  Math.atan2(world.player.y - world.player.h * 0.55 - y, world.player.x - x);

/** A shell with a ring on the deck where it will come down. */
export function lob(
  world: World,
  sx: number,
  sy: number,
  tx: number,
  floorY: number,
  flight: number
): void {
  const gravity = 900;
  addBullet(world, {
    x: sx,
    y: sy,
    vx: (tx - sx) / flight,
    vy: (floorY - 8 - sy - (gravity * flight * flight) / 2) / flight,
    gravity,
    kind: 'slag',
    r: 9,
    life: flight,
    dmg: 0,
  });
  addZone(world, 'mortar', tx - 38, floorY - 48, 76, 50, flight, 0.16);
  emit(world, 'enemyShot', sx, sy, 'slag');
}

export const attack = (b: Boss, rotations: string[][]): string => {
  const list = rotations[Math.min(rotations.length, b.phase) - 1];
  const next = list[b.step % list.length];
  b.step++;
  return next;
};
