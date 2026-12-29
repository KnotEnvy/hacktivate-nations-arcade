import { COMBO_WINDOW, HURT_INVULN } from '../core/constants';
import { DIFFICULTIES } from '../meta/runners';
import { FOES } from './foeStats';
import { emit, random } from './util';
import type { BossPart, Enemy, Rect, World, HitCause } from './types';

export type DamageKind =
  | 'bullet'
  | 'lance'
  | 'disc'
  | 'arc'
  | 'melee'
  | 'ram'
  | 'burn'
  | 'blast'
  | 'reflect';

export interface Hit {
  fromX: number;
  kind: DamageKind;
  stun?: number;
  burn?: boolean;
}

/** Anything the player's weapons can touch. */
export interface Target {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  vulnerable: boolean;
  enemy: Enemy | null;
  part: BossPart | null;
}

export const partRect = (p: BossPart): Rect => ({
  x: p.x - p.w / 2,
  y: p.y - p.h / 2,
  w: p.w,
  h: p.h,
});

export function targets(world: World): Target[] {
  const out: Target[] = [];
  for (const e of world.enemies) {
    if (e.hp <= 0 || !e.awake) continue;
    out.push({
      id: e.id,
      x: e.x,
      y: e.y - e.h / 2,
      w: e.w,
      h: e.h,
      vulnerable: true,
      enemy: e,
      part: null,
    });
  }
  const boss = world.boss;
  if (boss && boss.dying <= 0 && boss.state !== 'enter') {
    for (const part of boss.parts) {
      if (part.dead) continue;
      out.push({
        id: part.id,
        x: part.x,
        y: part.y,
        w: part.w,
        h: part.h,
        vulnerable: part.open,
        enemy: null,
        part,
      });
    }
  }
  return out;
}

export const comboMultiplier = (combo: number): number =>
  1 + Math.min(3, Math.floor(combo / 4) * 0.5);

export function addScore(world: World, base: number): number {
  const gained = Math.round(
    base * comboMultiplier(world.combo) * DIFFICULTIES[world.difficulty].scoreScale
  );
  world.score += gained;
  return gained;
}

export function dropPickup(
  world: World,
  x: number,
  y: number,
  kind: 'health' | 'scrap',
  value: number
): void {
  world.pickups.push({
    id: world.nextId++,
    x,
    y,
    vy: -260,
    kind,
    weapon: null,
    value,
    key: '',
    life: 9,
    floorY: y + 40,
  });
}

function killEnemy(world: World, e: Enemy): void {
  const info = FOES[e.type];
  e.hp = 0;
  world.stats.kills++;
  world.combo++;
  world.comboT = COMBO_WINDOW;
  world.stats.maxCombo = Math.max(world.stats.maxCombo, world.combo);
  const gained = addScore(world, info.score);
  emit(world, 'kill', e.x, e.y - e.h / 2, e.type, gained);
  if (info.scrap > 0) {
    dropPickup(world, e.x, e.y - e.h / 2, 'scrap', info.scrap);
  }
  if (random(world) < 0.04 && world.player.hp < world.player.maxHp) {
    dropPickup(world, e.x, e.y - e.h / 2, 'health', 1);
  }
}

/** A raised shield turns away anything from the front but heavy blows. */
const shielded = (e: Enemy, hit: Hit): boolean => {
  if (e.type !== 'bulwark' || e.shieldT > 0) return false;
  if (hit.kind === 'lance' || hit.kind === 'blast' || hit.kind === 'burn') return false;
  if (hit.kind === 'ram' || hit.kind === 'reflect') return false;
  return Math.sign(hit.fromX - e.x || 1) === e.facing;
};

export function damageEnemy(
  world: World,
  e: Enemy,
  amount: number,
  hit: Hit
): boolean {
  if (e.hp <= 0) return false;
  if (shielded(e, hit)) {
    if (hit.kind === 'melee' && world.loadout.runner === 'holt') {
      e.shieldT = 4;
      e.stun = Math.max(e.stun, 0.8);
      emit(world, 'clank', e.x + e.facing * 16, e.y - e.h / 2, 'break');
    } else {
      emit(world, 'clank', e.x + e.facing * 16, e.y - e.h / 2);
    }
    return false;
  }
  // A stoker's tank is on its back.
  let dealt = amount;
  if (
    e.type === 'stoker' &&
    hit.kind !== 'burn' &&
    Math.sign(hit.fromX - e.x || 1) !== e.facing
  ) {
    dealt *= 2.5;
  }
  e.hp -= dealt;
  e.flash = 0.09;
  e.awake = true;
  if (hit.stun && e.type !== 'turret') e.stun = Math.max(e.stun, hit.stun);
  if (hit.burn) e.burn = 1.6;
  if (hit.kind !== 'burn') emit(world, 'hit', e.x, e.y - e.h / 2, e.type, dealt);
  if (e.hp <= 0) killEnemy(world, e);
  return true;
}

export function damagePart(
  world: World,
  part: BossPart,
  amount: number,
  hit: Hit
): boolean {
  const boss = world.boss;
  if (!boss || boss.dying > 0 || part.dead) return false;
  if (!part.open) {
    if (hit.kind !== 'burn') emit(world, 'clank', part.x, part.y);
    return false;
  }
  part.flash = 0.08;
  boss.flash = 0.08;
  let dealt = amount;
  if (part.maxHp > 0) {
    dealt = Math.min(part.hp, amount);
    part.hp -= dealt;
    if (part.hp <= 0) {
      part.dead = true;
      part.open = false;
      part.solid = false;
      emit(world, 'explode', part.x, part.y, 'part', 1);
      addScore(world, 250);
    }
  }
  boss.hp = Math.max(0, boss.hp - dealt);
  if (hit.kind !== 'burn') emit(world, 'hit', part.x, part.y, 'boss', dealt);
  return true;
}

export function damageTarget(
  world: World,
  t: Target,
  amount: number,
  hit: Hit
): boolean {
  if (t.enemy) return damageEnemy(world, t.enemy, amount, hit);
  if (t.part) return damagePart(world, t.part, amount, hit);
  return false;
}

/**
 * One blow to the player. Dashing and the flicker after a hit both protect.
 */
export function hurtPlayer(
  world: World,
  amount: number,
  fromX: number,
  cause: HitCause = 'body'
): boolean {
  const p = world.player;
  if (p.dead || p.invuln > 0 || world.peaceful || world.status !== 'playing') {
    return false;
  }
  world.lastHit = cause;
  p.hp -= amount;
  p.invuln = HURT_INVULN;
  p.hurtT = 0.22;
  p.hovering = false;
  const away = p.x >= fromX ? 1 : -1;
  p.vx = away * 130;
  p.vy = Math.min(p.vy, -250);
  p.jumping = false;
  world.combo = 0;
  world.comboT = 0;
  world.stats.damageTaken += amount;
  if (world.boss) world.bossDamageTaken += amount;
  emit(world, 'hurt', p.x, p.y - p.h / 2, '', away);
  if (p.hp <= 0) killPlayer(world);
  return true;
}

export function killPlayer(world: World): void {
  const p = world.player;
  if (p.dead) return;
  p.dead = true;
  p.hp = 0;
  p.deadT = 0;
  p.dashT = 0;
  p.meleeT = 0;
  p.vy = -330;
  p.vx = -p.facing * 90;
  world.stats.deaths++;
  emit(world, 'death', p.x, p.y - p.h / 2);
}
