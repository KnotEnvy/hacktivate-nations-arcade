// What hits what, and what that is worth.
import {
  BONUS,
  DROP_CHANCE,
  ELITE,
  SHIP,
  TIMERS,
  VIEW,
} from '../data/constants';
import { bossHealth, coreArmoured, partX, partY } from './bosses';
import { collect, hurtPlayer } from './player';
import type { BossPart, Enemy, PickupKind, Shot } from './types';
import type { World } from './world';

export const bombDamage = { enemy: 10, boss: 40 } as const;

/** Weapon crates lean toward the gun already mounted. */
export function randomPickup(w: World): PickupKind {
  const p = w.player;
  // A battered ship finds repair crates far more often.
  if (p.hull <= 2 && w.rng() < 0.4) return 'heal';
  const roll = w.rng();
  if (roll < 0.4) {
    if (w.rng() < 0.6) return p.path;
    return (['spread', 'lance', 'swarm'] as const)[Math.floor(w.rng() * 3)];
  }
  if (roll < 0.52) return 'wingman';
  if (roll < 0.62) return 'shield';
  if (roll < 0.72) return 'rapid';
  if (roll < 0.8) return 'speed';
  if (roll < 0.9) return 'bomb';
  return 'heal';
}

export function dropPickup(
  w: World,
  x: number,
  y: number,
  kind: PickupKind = randomPickup(w)
): void {
  w.items.push({
    x: Math.max(30, Math.min(VIEW.w - 30, x)),
    y: Math.max(20, y),
    kind,
    t: 0,
  });
}

export function damageEnemy(
  w: World,
  e: Enemy,
  damage: number,
  bomb = false
): void {
  if (e.hp <= 0) return;
  if (e.shield > 0 && !bomb) {
    e.shield--;
    e.flash = 0.12;
    w.emit({ type: 'hit', x: e.x, y: e.y + e.r, armoured: true });
    return;
  }
  e.hp -= damage;
  e.flash = 0.09;
  if (e.hp <= 0) killEnemy(w, e);
}

function killEnemy(w: World, e: Enemy): void {
  w.combo++;
  w.comboClock = TIMERS.combo;
  w.maxCombo = Math.max(w.maxCombo, w.combo);
  w.stats.maxCombo = Math.max(w.stats.maxCombo, w.combo);
  w.stats.kills++;
  w.totals.kills++;

  const multiplier = Math.min(1 + (w.combo - 1) * 0.1, 3);
  const points = Math.floor(e.value * multiplier);
  w.addScore(points);
  w.coins += e.elite ? 5 : 1;

  w.emit({
    type: 'kill',
    x: e.x,
    y: e.y,
    r: e.r,
    elite: e.elite,
    kind: e.kind,
  });
  w.emit({
    type: 'popup',
    x: e.x,
    y: e.y,
    text: `+${points}`,
    tone: e.elite ? 'elite' : w.combo > 4 ? 'combo' : 'score',
  });

  if (e.kind === 'freighter') dropPickup(w, e.x, e.y);
  else if (w.rng() < (e.elite ? ELITE.dropChance : DROP_CHANCE)) {
    dropPickup(w, e.x, e.y);
  }

  const squad = w.squads.get(e.squad);
  if (squad) {
    squad.killed++;
    if (squad.killed === squad.size && squad.size > 1) {
      const bonus = BONUS.groupScore * squad.size;
      w.addScore(bonus);
      w.coins += BONUS.groupPickups;
      w.stats.groupClears++;
      w.emit({ type: 'groupClear', x: e.x, y: e.y, bonus });
      if (squad.size >= BONUS.groupDropSize) dropPickup(w, e.x, e.y);
    }
  }
}

export function damageBoss(w: World, part: BossPart, damage: number): void {
  const b = w.boss;
  if (!b || part.hp <= 0 || w.phase !== 'boss') return;
  const armoured = part === b.core && coreArmoured(b);
  part.hp -= armoured ? damage * 0.25 : damage;
  part.flash = 0.08;
  if (part.hp <= 0 && part !== b.core) {
    w.addScore(1500);
    w.coins += 5;
    const x = partX(b, part);
    const y = partY(b, part);
    w.emit({ type: 'partDown', x, y });
    w.emit({ type: 'popup', x, y, text: '+1500', tone: 'elite' });
    dropPickup(w, x, y);
  }
  // The flagship goes down with its core, whatever guns are left.
  if (b.core.hp <= 0 || bossHealth(b) <= 0) w.killBoss();
}

function touches(s: Shot, x: number, y: number, r: number): boolean {
  const dx = s.x - x;
  const dy = s.y - y;
  const reach = r + s.r;
  return dx * dx + dy * dy < reach * reach;
}

/** Returns true if the shot is used up. */
function landShot(w: World, s: Shot): boolean {
  const crit =
    w.upgrades.critChance > 0 && w.rng() < w.upgrades.critChance * 0.05;
  const damage = crit ? s.damage * 2 : s.damage;

  for (const e of w.enemies) {
    if (e.delay > 0 || e.hp <= 0 || s.hit.includes(e.id)) continue;
    if (!touches(s, e.x, e.y, e.r)) continue;
    w.emit({ type: 'hit', x: s.x, y: s.y, armoured: e.shield > 0 });
    damageEnemy(w, e, damage);
    if (!s.pierce) return true;
    s.hit.push(e.id);
  }

  const b = w.boss;
  if (!b?.entered) return false;
  for (const part of [...b.parts, b.core]) {
    if (part.hp <= 0 || s.hit.includes(part.id)) continue;
    if (!touches(s, partX(b, part), partY(b, part), part.r)) continue;
    w.emit({
      type: 'hit',
      x: s.x,
      y: s.y,
      armoured: part === b.core && coreArmoured(b),
    });
    damageBoss(w, part, damage);
    if (!s.pierce) return true;
    s.hit.push(part.id);
  }
  return false;
}

export function resolveCollisions(w: World, dt: number): void {
  for (let i = w.shots.length - 1; i >= 0; i--) {
    if (landShot(w, w.shots[i])) w.shots.splice(i, 1);
  }
  for (let i = w.enemies.length - 1; i >= 0; i--) {
    if (w.enemies[i].hp <= 0) w.enemies.splice(i, 1);
  }

  const p = w.player;
  for (let i = w.foeShots.length - 1; i >= 0; i--) {
    const s = w.foeShots[i];
    // Dying mid-loop empties the sky.
    if (!s) continue;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.t += dt;
    if (s.y < -30 || s.y > VIEW.h + 30 || s.x < -30 || s.x > VIEW.w + 30) {
      w.foeShots.splice(i, 1);
      continue;
    }
    const wing = w.wingmen.findIndex(
      o => (o.x - s.x) ** 2 + (o.y - s.y) ** 2 < (11 + s.r) ** 2
    );
    if (wing >= 0) {
      const lost = w.wingmen.splice(wing, 1)[0];
      w.foeShots.splice(i, 1);
      w.emit({ type: 'wingLost', x: lost.x, y: lost.y });
      continue;
    }
    const reach = SHIP.hitRadius + s.r * 0.8;
    if (
      p.invulnerable <= 0 &&
      (s.x - p.x) ** 2 + (s.y - p.y) ** 2 < reach ** 2
    ) {
      w.foeShots.splice(i, 1);
      hurtPlayer(w);
    }
  }

  if (p.invulnerable <= 0) {
    for (const e of w.enemies) {
      if (e.delay > 0) continue;
      const reach = SHIP.bodyRadius + e.r * 0.8;
      if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < reach ** 2) {
        // Ramming hurts both.
        damageEnemy(w, e, 6);
        hurtPlayer(w);
        break;
      }
    }
  }
  const b = w.boss;
  if (b?.entered && p.invulnerable <= 0) {
    for (const part of [b.core, ...b.parts]) {
      if (part.hp <= 0) continue;
      const reach = SHIP.bodyRadius + part.r * 0.85;
      const dx = partX(b, part) - p.x;
      const dy = partY(b, part) - p.y;
      if (dx * dx + dy * dy < reach * reach) {
        hurtPlayer(w);
        break;
      }
    }
  }

  for (let i = w.hazards.length - 1; i >= 0; i--) {
    const h = w.hazards[i];
    if (h.warn > 0) {
      h.warn -= dt;
      if (h.warn <= 0) w.emit({ type: 'strike', x: h.x });
      continue;
    }
    h.live -= dt;
    if (
      Math.abs(p.x - h.x) < h.width / 2 - 4 + SHIP.hitRadius &&
      p.y > h.fromY
    ) {
      hurtPlayer(w);
    }
    if (h.live <= 0) w.hazards.splice(i, 1);
  }

  const reach = 30 + w.upgrades.coinMagnet * 20;
  for (let i = w.items.length - 1; i >= 0; i--) {
    const item = w.items[i];
    item.t += dt;
    item.y += 62 * dt;
    item.x += Math.sin(item.t * 2.2) * 22 * dt;
    const dx = p.x - item.x;
    const dy = p.y - item.y;
    const d = Math.hypot(dx, dy);
    if (d < reach * 2.4 && d > 0) {
      const pull = 260 * (1 - d / (reach * 2.4));
      item.x += (dx / d) * pull * dt;
      item.y += (dy / d) * pull * dt;
    }
    if (d < reach) {
      w.items.splice(i, 1);
      collect(w, item.kind, item.x, item.y);
    } else if (item.y > VIEW.h + 30) {
      w.items.splice(i, 1);
    }
  }
}
