import type { BulletKind, Bullet, SimEventType, World, Zone, ZoneKind } from './types';

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

export const approach = (v: number, target: number, step: number): number =>
  v < target ? Math.min(target, v + step) : Math.max(target, v - step);

/** Seeded random kept inside the world so a copied world replays identically. */
export function random(world: World): number {
  world.rng = (world.rng + 0x6d2b79f5) >>> 0;
  const a = world.rng;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function emit(
  world: World,
  type: SimEventType,
  x: number,
  y: number,
  tag = '',
  value = 0,
  x2 = 0,
  y2 = 0
): void {
  if (world.events.length < 200) {
    world.events.push({ type, x, y, tag, value, x2, y2 });
  }
}

export function addBullet(
  world: World,
  init: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    kind: BulletKind;
    friendly?: boolean;
  } & Partial<Bullet>
): Bullet {
  const bullet: Bullet = {
    r: 5,
    dmg: 1,
    friendly: false,
    life: 4,
    gravity: 0,
    pierce: 0,
    bounces: 0,
    hits: [],
    burn: false,
    stun: 0,
    returning: false,
    ...init,
    id: world.nextId++,
  };
  world.bullets.push(bullet);
  return bullet;
}

export function addZone(
  world: World,
  kind: ZoneKind,
  x: number,
  y: number,
  w: number,
  h: number,
  warn: number,
  live: number,
  extra: Partial<Zone> = {}
): Zone {
  const zone: Zone = {
    kind,
    x,
    y,
    w,
    h,
    vx: 0,
    vy: 0,
    warn,
    warnTotal: warn,
    live,
    liveTotal: live,
    dmg: 1,
    ...extra,
    id: world.nextId++,
  };
  world.zones.push(zone);
  emit(world, 'telegraph', x + w / 2, y + h / 2, kind, warn);
  return zone;
}
