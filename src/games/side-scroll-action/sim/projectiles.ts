import { VIEW_W } from '../core/constants';
import type { StageDef } from '../content/stageTypes';
import { RUNNERS } from '../meta/runners';
import { damageTarget, hurtPlayer, targets } from './combat';
import { bodyRect, overlaps, platforms, walls } from './physics';
import { meleeBox } from './player';
import { addZone, emit } from './util';
import type { Bullet, Rect, World } from './types';

const bulletRect = (b: Bullet): Rect => ({
  x: b.x - b.r,
  y: b.y - b.r,
  w: b.r * 2,
  h: b.r * 2,
});

function solidAt(stage: StageDef, world: World, rect: Rect): Rect | null {
  for (const s of stage.solids) if (overlaps(rect, s)) return s;
  for (const s of walls(stage, world)) if (overlaps(rect, s)) return s;
  return null;
}

function explode(world: World, b: Bullet): void {
  emit(world, 'explode', b.x, b.y, b.kind, 0);
  if (!b.friendly) {
    addZone(world, 'shock', b.x - 34, b.y - 40, 68, 52, 0, 0.12);
  }
}

/** Turns a shot around: a parried bullet now hunts its senders. */
function reflect(world: World, b: Bullet): void {
  const p = world.player;
  const speed = Math.max(520, Math.hypot(b.vx, b.vy) * 1.6);
  let best: { x: number; y: number } | null = null;
  let bestD = 620;
  for (const t of targets(world)) {
    if (!t.vulnerable) continue;
    const d = Math.hypot(t.x - b.x, t.y - b.y);
    if (d < bestD) {
      best = t;
      bestD = d;
    }
  }
  const dx = best ? best.x - b.x : p.facing;
  const dy = best ? best.y - b.y : 0;
  const len = Math.hypot(dx, dy) || 1;
  b.vx = (dx / len) * speed;
  b.vy = (dy / len) * speed;
  b.friendly = true;
  b.gravity = 0;
  b.dmg = 6;
  b.life = 1.4;
  b.hits = [];
  world.stats.reflects++;
  emit(world, 'reflect', b.x, b.y);
}

export function updateBullets(
  stage: StageDef,
  world: World,
  dt: number
): void {
  const p = world.player;
  const swing = meleeBox(world);
  const body = bodyRect(p);
  const hostiles = targets(world);

  for (const b of world.bullets) {
    if (b.life <= 0) continue;
    b.life -= dt;
    b.vy += b.gravity * dt;

    if (b.returning && b.kind === 'disc' && b.life < 1.15) {
      const dx = p.x - b.x;
      const dy = p.y - p.h / 2 - b.y;
      const d = Math.hypot(dx, dy) || 1;
      b.vx += (dx / d) * 2600 * dt;
      b.vy += (dy / d) * 2600 * dt;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 720) {
        b.vx *= 720 / speed;
        b.vy *= 720 / speed;
      }
      if (d < 24) b.life = 0;
    }

    const prevX = b.x;
    const prevY = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    const wall = solidAt(stage, world, bulletRect(b));
    if (wall) {
      if (b.kind === 'disc' && b.bounces > 0) {
        const fromSide =
          prevX + b.r <= wall.x || prevX - b.r >= wall.x + wall.w;
        if (fromSide) b.vx = -b.vx;
        else b.vy = -b.vy;
        b.x = prevX;
        b.y = prevY;
        b.bounces--;
        b.hits = [];
        emit(world, 'clank', b.x, b.y, 'disc');
      } else if (b.kind === 'disc' && b.returning) {
        b.returning = true;
      } else {
        if (b.kind === 'bomb' || b.kind === 'slag') explode(world, b);
        else if (b.kind !== 'flame') emit(world, 'clank', b.x, b.y, 'spark');
        b.life = 0;
        continue;
      }
    }
    // Lobbed things burst on ledges too.
    if ((b.kind === 'slag' || b.kind === 'bomb') && b.vy > 0) {
      for (const s of platforms(stage, world)) {
        if (b.x > s.x && b.x < s.x + s.w && prevY + b.r <= s.y && b.y + b.r > s.y) {
          explode(world, b);
          b.life = 0;
          break;
        }
      }
      if (b.life <= 0) continue;
    }

    if (b.friendly) {
      const rect = bulletRect(b);
      for (const t of hostiles) {
        if (t.enemy && t.enemy.hp <= 0) continue;
        if (b.hits.includes(t.id)) continue;
        if (
          !overlaps(rect, { x: t.x - t.w / 2, y: t.y - t.h / 2, w: t.w, h: t.h })
        ) {
          continue;
        }
        b.hits.push(t.id);
        const kind =
          b.kind === 'lance' ? 'lance' : b.kind === 'disc' ? 'disc' : b.kind === 'parry' ? 'reflect' : 'bullet';
        const landed = damageTarget(world, t, b.dmg, {
          fromX: prevX,
          kind,
          burn: b.burn,
          stun: b.stun,
        });
        if (landed) world.stats.hits++;
        // Armour and closed plating stop everything but a passing lance.
        if (!landed && b.kind !== 'lance') {
          if (b.kind === 'disc' && b.bounces > 0) {
            b.vx = -b.vx;
            b.bounces--;
          } else {
            b.life = 0;
          }
          break;
        }
        if (b.pierce <= 0) {
          b.life = 0;
          break;
        }
        b.pierce--;
      }
      continue;
    }

    if (b.dmg <= 0) continue;
    const rect = bulletRect(b);
    // Melee meets the shot before the shot meets the body.
    if (swing && b.kind !== 'flame' && b.kind !== 'slag' && overlaps(rect, swing)) {
      const heavy = RUNNERS[world.loadout.runner].id === 'holt';
      if (b.kind === 'parry' || (heavy && b.kind === 'orb')) {
        reflect(world, b);
        continue;
      }
      if (b.kind === 'orb') {
        b.life = 0;
        emit(world, 'clank', b.x, b.y, 'spark');
        continue;
      }
    }
    // Slightly forgiving: enemy shots use a smaller body than the sprite.
    const core = {
      x: body.x + 3,
      y: body.y + 4,
      w: body.w - 6,
      h: body.h - 6,
    };
    if (overlaps(rect, core)) {
      if (p.dashT > 0) {
        if (!b.hits.includes(-1)) {
          b.hits.push(-1);
          world.stats.dashThroughs++;
        }
      } else if (hurtPlayer(world, b.dmg, prevX, 'shot')) {
        if (b.kind !== 'flame') b.life = 0;
      }
    }
  }

  const left = world.cam.x - 260;
  const right = world.cam.x + VIEW_W + 260;
  world.bullets = world.bullets.filter(
    b => b.life > 0 && b.x > left && b.x < right && b.y < stage.height + 100 && b.y > -500
  );
}

export function updateZones(world: World, dt: number): void {
  const body = bodyRect(world.player);
  const core = { x: body.x + 3, y: body.y + 3, w: body.w - 6, h: body.h - 4 };
  for (const z of world.zones) {
    if (z.warn > 0) {
      z.warn -= dt;
      if (z.warn <= 0) emit(world, 'slam', z.x + z.w / 2, z.y + z.h, z.kind, z.w);
      continue;
    }
    z.live -= dt;
    z.x += z.vx * dt;
    z.y += z.vy * dt;
    if (z.dmg > 0 && overlaps(core, z)) {
      hurtPlayer(world, z.dmg, z.x + z.w / 2, 'blast');
    }
  }
  world.zones = world.zones.filter(z => z.warn > 0 || z.live > 0);
}
