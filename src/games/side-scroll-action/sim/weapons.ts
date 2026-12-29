import { RUNNERS } from '../meta/runners';
import { addBullet, emit } from './util';
import { damageTarget, targets, type Target } from './combat';
import type { ModId, Player, WeaponId, WeaponSlot, World } from './types';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  short: string;
  blurb: string;
  cooldown: number;
  heat: number;
  /** Heat shed per second once the trigger rests. */
  cool: number;
  damage: number;
  speed: number;
  mods: [ModDef, ModDef];
}

export interface ModDef {
  id: ModId;
  name: string;
  blurb: string;
  cost: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  rivet: {
    id: 'rivet',
    name: 'Rivet Rifle',
    short: 'RIVET',
    blurb: 'Steady, accurate, runs cool.',
    cooldown: 0.11,
    heat: 0.016,
    cool: 0.8,
    damage: 1,
    speed: 920,
    mods: [
      { id: 'twin', name: 'Twin Feed', blurb: 'Two lanes of rivets. Runs hotter.', cost: 120 },
      { id: 'tracer', name: 'Hard Tips', blurb: 'Rivets punch through one body.', cost: 90 },
    ],
  },
  scatter: {
    id: 'scatter',
    name: 'Steam Scatter',
    short: 'SCATTER',
    blurb: 'Six-pellet blast. Brutal up close.',
    cooldown: 0.5,
    heat: 0.095,
    cool: 0.75,
    damage: 1.2,
    speed: 760,
    mods: [
      { id: 'choke', name: 'Choke', blurb: 'Tighter spread, longer reach.', cost: 100 },
      { id: 'slag', name: 'Slag Shot', blurb: 'Pellets set foes burning.', cost: 130 },
    ],
  },
  arc: {
    id: 'arc',
    name: 'Arc Coil',
    short: 'ARC',
    blurb: 'Seeks a target and leaps to more.',
    cooldown: 0.17,
    heat: 0.038,
    cool: 0.7,
    damage: 1.8,
    speed: 0,
    mods: [
      { id: 'forked', name: 'Forked Head', blurb: 'Leaps to two more targets.', cost: 130 },
      { id: 'grounded', name: 'Earth Pin', blurb: 'Zaps stun what they touch.', cost: 110 },
    ],
  },
  lance: {
    id: 'lance',
    name: 'Thermal Lance',
    short: 'LANCE',
    blurb: 'A slow bolt that pierces armour.',
    cooldown: 0.66,
    heat: 0.165,
    cool: 0.72,
    damage: 10,
    speed: 1500,
    mods: [
      { id: 'overbore', name: 'Overbore', blurb: 'Wider bolt, more damage.', cost: 140 },
      { id: 'coolant', name: 'Coolant Jacket', blurb: 'A third less heat.', cost: 120 },
    ],
  },
  disc: {
    id: 'disc',
    name: 'Saw Launcher',
    short: 'SAW',
    blurb: 'Discs that ricochet round cover.',
    cooldown: 0.38,
    heat: 0.07,
    cool: 0.75,
    damage: 3.2,
    speed: 640,
    mods: [
      { id: 'return', name: 'Homing Hub', blurb: 'Discs swing back to you.', cost: 110 },
      { id: 'teeth', name: 'Carbide Teeth', blurb: 'More bounces, more bite.', cost: 130 },
    ],
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

export const newSlot = (id: WeaponId, mod: ModId | null): WeaponSlot => ({
  id,
  mod,
  heat: 0,
  overheated: false,
  cooldown: 0,
  sinceShot: 9,
});

export function coolSlot(slot: WeaponSlot, dt: number): void {
  slot.cooldown = Math.max(0, slot.cooldown - dt);
  slot.sinceShot += dt;
  if (slot.sinceShot < 0.16 && !slot.overheated) return;
  const rate = WEAPONS[slot.id].cool * (slot.overheated ? 1.15 : 1);
  slot.heat = Math.max(0, slot.heat - rate * dt);
  if (slot.overheated && slot.heat <= 0.25) slot.overheated = false;
}

export const heatPerShot = (world: World, slot: WeaponSlot): number => {
  let heat = WEAPONS[slot.id].heat;
  if (slot.mod === 'twin') heat *= 1.45;
  if (slot.mod === 'coolant') heat *= 0.66;
  return (
    heat *
    RUNNERS[world.loadout.runner].heatScale *
    (1 - 0.11 * world.loadout.radiator)
  );
};

export const muzzle = (p: Player): { x: number; y: number } => {
  const chest = p.y - (p.crouching ? 18 : p.h * 0.66);
  return { x: p.x + p.aimX * 26, y: chest + p.aimY * 24 };
};

const spread = (
  ax: number,
  ay: number,
  radians: number
): { x: number; y: number } => {
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return { x: ax * c - ay * s, y: ax * s + ay * c };
};

const ARC_RANGE = 270;

/** What an arc leaps to: the nearest thing in front, then its neighbours. */
function fireArc(world: World, slot: WeaponSlot, damage: number): void {
  const p = world.player;
  const from = muzzle(p);
  const all = targets(world).filter(t => t.vulnerable);
  const hit: number[] = [];
  let origin = from;
  const jumps = slot.mod === 'forked' ? 5 : 3;
  for (let i = 0; i < jumps; i++) {
    let best: Target | null = null;
    let bestD = i === 0 ? ARC_RANGE : 170;
    for (const t of all) {
      if (hit.includes(t.id)) continue;
      const dx = t.x - origin.x;
      const dy = t.y - origin.y;
      const d = Math.hypot(dx, dy) - Math.min(t.w, t.h) / 2;
      if (d >= bestD) continue;
      // The first leap has to be roughly where the coil is pointed.
      if (i === 0 && d > 40) {
        const dot = (dx * p.aimX + dy * p.aimY) / (Math.hypot(dx, dy) || 1);
        if (dot < 0.42) continue;
      }
      best = t;
      bestD = d;
    }
    if (!best) break;
    hit.push(best.id);
    emit(world, 'arc', origin.x, origin.y, '', i, best.x, best.y);
    damageTarget(world, best, i === 0 ? damage : damage * 0.7, {
      fromX: p.x,
      kind: 'arc',
      stun: slot.mod === 'grounded' ? 0.35 : 0,
    });
    origin = { x: best.x, y: best.y };
  }
  if (hit.length === 0) {
    emit(
      world,
      'arc',
      from.x,
      from.y,
      '',
      0,
      from.x + p.aimX * 90,
      from.y + p.aimY * 90
    );
  } else {
    world.stats.hits++;
  }
}

/** Fires the held weapon if it is ready. Returns true when a shot left. */
export function fireWeapon(world: World): boolean {
  const p = world.player;
  const slot = p.slots[p.active] ?? p.slots[0];
  if (slot.overheated || slot.cooldown > 0) return false;
  const def = WEAPONS[slot.id];
  const from = muzzle(p);
  const punch = 1 + 0.12 * world.loadout.punch;
  const damage = def.damage * punch;
  const base = { friendly: true, x: from.x, y: from.y };
  const shoot = (
    dir: { x: number; y: number },
    extra: Partial<Parameters<typeof addBullet>[1]> & { kind: 'rivet' | 'pellet' | 'lance' | 'disc' },
    speed = def.speed
  ) =>
    addBullet(world, {
      ...base,
      vx: dir.x * speed,
      vy: dir.y * speed,
      dmg: damage,
      ...extra,
    });
  const aim = { x: p.aimX, y: p.aimY };

  switch (slot.id) {
    case 'rivet': {
      const pierce = slot.mod === 'tracer' ? 1 : 0;
      if (slot.mod === 'twin') {
        for (const side of [-5, 5]) {
          shoot(aim, {
            kind: 'rivet',
            r: 4,
            life: 0.62,
            pierce,
            x: from.x - p.aimY * side,
            y: from.y + p.aimX * side,
            dmg: damage * 0.75,
          });
        }
      } else {
        shoot(aim, { kind: 'rivet', r: 4, life: 0.62, pierce });
      }
      break;
    }
    case 'scatter': {
      const choke = slot.mod === 'choke';
      const arc = choke ? 0.09 : 0.19;
      for (let i = 0; i < 6; i++) {
        const offset = (i - 2.5) * (arc / 2.5);
        shoot(
          spread(aim.x, aim.y, offset),
          {
            kind: 'pellet',
            r: 4,
            life: choke ? 0.45 : 0.33,
            burn: slot.mod === 'slag',
          },
          def.speed * (i % 2 === 0 ? 1 : 0.9)
        );
      }
      break;
    }
    case 'arc':
      fireArc(world, slot, damage);
      break;
    case 'lance': {
      const big = slot.mod === 'overbore';
      shoot(aim, {
        kind: 'lance',
        r: big ? 10 : 6,
        life: 0.55,
        pierce: 99,
        dmg: damage * (big ? 1.3 : 1),
      });
      break;
    }
    case 'disc': {
      const teeth = slot.mod === 'teeth';
      shoot(aim, {
        kind: 'disc',
        r: 9,
        life: 1.5,
        pierce: teeth ? 4 : 2,
        bounces: teeth ? 6 : 3,
        dmg: damage * (teeth ? 1.2 : 1),
        returning: slot.mod === 'return',
      });
      break;
    }
  }

  slot.cooldown = def.cooldown;
  slot.sinceShot = 0;
  slot.heat += heatPerShot(world, slot);
  p.recoil = 0;
  world.stats.shots++;
  emit(world, 'shot', from.x, from.y, slot.id, 0, p.aimX, p.aimY);
  if (slot.heat >= 1) {
    slot.heat = 1;
    slot.overheated = true;
    emit(world, 'overheat', p.x, p.y - p.h, slot.id);
  }
  return true;
}
