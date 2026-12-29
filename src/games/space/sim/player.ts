// The player's ship: handling, the three weapon paths, wingmen and bombs.
import { GUNS, SHIP, TIMERS, VIEW, BONUS } from '../data/constants';
import { bombDamage, damageBoss, damageEnemy } from './combat';
import type { Controls, PickupKind, Player, Shot, WeaponPath } from './types';
import type { World } from './world';

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

export const freshPlayer = (w: World): Player => {
  const maxHull = SHIP.startHull + w.upgrades.maxHp;
  return {
    x: SHIP.startX,
    y: SHIP.startY,
    vx: 0,
    vy: 0,
    hull: maxHull,
    maxHull,
    bombs: SHIP.startBombs + w.upgrades.startingBombs,
    path: 'spread',
    level: 1 + w.upgrades.startingWeapon,
    invulnerable: 0,
    shield: 0,
    rapid: 0,
    speed: 0,
    fireClock: 0,
    volley: 0,
    bank: 0,
  };
};

export function movePlayer(w: World, dt: number, c: Controls): void {
  const p = w.player;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.shield = Math.max(0, p.shield - dt);
  p.rapid = Math.max(0, p.rapid - dt);
  p.speed = Math.max(0, p.speed - dt);

  let ax = (c.right ? 1 : 0) - (c.left ? 1 : 0);
  let ay = (c.down ? 1 : 0) - (c.up ? 1 : 0);
  if (ax && ay) {
    ax *= Math.SQRT1_2;
    ay *= Math.SQRT1_2;
  }
  const boosted = p.speed > 0;
  const bonus = 1 + w.upgrades.moveSpeed * 0.1;
  const accel = SHIP.accel * (boosted ? 1.5 : 1) * bonus;
  const drag = Math.max(0, 1 - SHIP.drag * (boosted ? 0.7 : 1) * dt);
  p.vx = (p.vx + ax * accel * dt) * drag;
  p.vy = (p.vy + ay * accel * dt) * drag;
  const max = (boosted ? SHIP.boostMaxSpeed : SHIP.maxSpeed) * bonus;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > max) {
    p.vx *= max / speed;
    p.vy *= max / speed;
  }

  const m = SHIP.margin;
  p.x = clamp(p.x + p.vx * dt + c.dragX, m, VIEW.w - m);
  p.y = clamp(p.y + p.vy * dt + c.dragY, 60, VIEW.h - m);
  const lean = clamp(p.vx / 260 + (dt > 0 ? c.dragX / dt / 500 : 0), -1, 1);
  p.bank += (lean - p.bank) * Math.min(1, dt * 12);

  for (const wing of w.wingmen) {
    const k = Math.min(1, dt * 11);
    wing.x += (p.x + wing.side * 48 - wing.x) * k;
    wing.y += (p.y + 22 - wing.y) * k;
  }
}

const bolt = (
  x: number,
  y: number,
  angle: number,
  damage: number,
  extra: Partial<Shot> = {}
): Shot => ({
  x,
  y,
  vx: Math.sin(angle) * GUNS.speed,
  vy: -Math.cos(angle) * GUNS.speed,
  damage,
  r: 4,
  pierce: false,
  kind: 'bolt',
  life: 2,
  hit: [],
  ...extra,
});

/** Scatter: wide cover. The original five-step ladder. */
function spreadVolley(p: Player, x: number, y: number): Shot[] {
  const out = [bolt(x, y, 0, p.level >= 2 ? 2 : 1, { pierce: p.level >= 4 })];
  if (p.level >= 2)
    out.push(bolt(x - 13, y + 10, 0, 1), bolt(x + 13, y + 10, 0, 1));
  if (p.level >= 3) out.push(bolt(x - 8, y, -0.3, 1), bolt(x + 8, y, 0.3, 1));
  if (p.level >= 5) {
    out.push(
      bolt(x - 15, y + 34, -2.6, 1, { r: 3 }),
      bolt(x + 15, y + 34, 2.6, 1, { r: 3 })
    );
  }
  return out;
}

/** Lance: narrow, heavy and goes straight through. */
function lanceVolley(p: Player, x: number, y: number): Shot[] {
  const lance = (dx: number, damage: number, dy = 0): Shot =>
    bolt(x + dx, y + dy, 0, damage, {
      kind: 'lance',
      pierce: true,
      r: 6,
      vy: -GUNS.speed * 1.25,
    });
  if (p.level === 1) return [lance(0, 2)];
  if (p.level === 2) return [lance(0, 3)];
  if (p.level === 3) return [lance(-10, 2), lance(10, 2)];
  if (p.level === 4) return [lance(0, 4), lance(-22, 1, 16), lance(22, 1, 16)];
  return [lance(0, 4), lance(-18, 3, 10), lance(18, 3, 10)];
}

/** Swarm: lighter guns plus missiles that find their own way. */
function swarmVolley(p: Player, x: number, y: number): Shot[] {
  const out =
    p.level >= 2
      ? [bolt(x - 7, y, 0, 1), bolt(x + 7, y, 0, 1)]
      : [bolt(x, y, 0, 1)];
  const every = p.level >= 4 ? 2 : p.level >= 2 ? 3 : 4;
  if (p.volley % every === 0) {
    const sides = p.level >= 3 ? [-1, 1] : [p.volley % (every * 2) ? 1 : -1];
    for (const side of sides) {
      out.push(
        bolt(x + side * 18, y + 18, side * (p.level >= 5 ? 1.1 : 0.7), 2, {
          kind: 'missile',
          r: 5,
          life: 1.6,
        })
      );
    }
  }
  return out;
}

const VOLLEYS: Record<WeaponPath, typeof spreadVolley> = {
  spread: spreadVolley,
  lance: lanceVolley,
  swarm: swarmVolley,
};

export function fireGuns(w: World, dt: number, c: Controls): void {
  const p = w.player;
  p.fireClock -= dt;
  if (p.fireClock > 0 || !(c.fire || p.rapid > 0)) return;
  const bonus = 1 + w.upgrades.fireRate * 0.1;
  const interval = p.rapid > 0 ? GUNS.rapidInterval : GUNS.interval;
  p.fireClock = (interval * (p.path === 'lance' ? 1.4 : 1)) / bonus;
  p.volley++;
  const volley = VOLLEYS[p.path](p, p.x, p.y - 28);
  for (const wing of w.wingmen) {
    if (p.volley % 2 === 0) {
      volley.push(bolt(wing.x, wing.y - 12, 0, 1, { kind: 'escort', r: 3 }));
    }
  }
  w.shots.push(...volley);
  w.emit({ type: 'fire', path: p.path });
}

/** Missiles bend toward the nearest thing worth hitting. */
function seek(w: World, s: Shot, dt: number): void {
  let best = Infinity;
  let tx = s.x;
  let ty = s.y - 100;
  const consider = (x: number, y: number) => {
    const d = (x - s.x) ** 2 + (y - s.y) ** 2;
    if (d < best && y > 0) {
      best = d;
      tx = x;
      ty = y;
    }
  };
  for (const e of w.enemies) if (e.delay <= 0) consider(e.x, e.y);
  const b = w.boss;
  if (b?.entered) {
    const open = b.parts.filter(p => p.hp > 0);
    if (!open.length) consider(b.x, b.y);
    for (const p of open) consider(b.x + p.dx, b.y + p.dy);
  }
  const want = Math.atan2(ty - s.y, tx - s.x);
  const have = Math.atan2(s.vy, s.vx);
  const turn = clamp(
    Math.atan2(Math.sin(want - have), Math.cos(want - have)),
    -6 * dt,
    6 * dt
  );
  const speed = Math.min(560, Math.hypot(s.vx, s.vy) * (1 + dt));
  s.vx = Math.cos(have + turn) * speed;
  s.vy = Math.sin(have + turn) * speed;
}

export function moveShots(w: World, dt: number): void {
  for (let i = w.shots.length - 1; i >= 0; i--) {
    const s = w.shots[i];
    if (s.kind === 'missile') seek(w, s, dt);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (
      s.life <= 0 ||
      s.y < -30 ||
      s.y > VIEW.h + 30 ||
      s.x < -30 ||
      s.x > VIEW.w + 30
    ) {
      w.shots.splice(i, 1);
    }
  }
}

export function hurtPlayer(w: World): void {
  const p = w.player;
  if (p.invulnerable > 0 || w.phase === 'dying' || w.phase === 'over') return;
  if (p.shield > 0) {
    p.invulnerable = 0.25;
    w.emit({ type: 'shielded', x: p.x, y: p.y });
    return;
  }
  p.hull--;
  p.invulnerable = SHIP.invulnerable;
  w.stats.damageTaken++;
  w.breakCombo();
  if (p.level > 1 + w.upgrades.startingWeapon) p.level--;
  if (p.hull <= 0) w.die();
  else w.emit({ type: 'hurt', x: p.x, y: p.y });
}

export function collect(
  w: World,
  kind: PickupKind,
  x: number,
  y: number
): void {
  const p = w.player;
  w.stats.powerUps++;
  w.totals.powerUps++;
  w.addScore(BONUS.pickupScore);
  let note = '';
  switch (kind) {
    case 'spread':
    case 'lance':
    case 'swarm':
      // Same colour climbs the ladder; another swaps guns and keeps the level.
      if (p.path === kind) {
        if (p.level < GUNS.maxLevel) p.level++;
        else {
          w.addScore(BONUS.healOverflow);
          note = `MAX +${BONUS.healOverflow}`;
        }
      }
      p.path = kind;
      note ||= `${kind.toUpperCase()} ${p.level}`;
      break;
    case 'wingman': {
      const side = w.wingmen.some(o => o.side === -1) ? 1 : -1;
      if (w.wingmen.length < GUNS.maxWingmen) {
        w.wingmen.push({ side, x: p.x + side * 120, y: VIEW.h + 20 });
        w.totals.maxWingmen = Math.max(w.totals.maxWingmen, w.wingmen.length);
        note = 'WINGMAN';
      } else {
        w.addScore(BONUS.healOverflow);
        note = `+${BONUS.healOverflow}`;
      }
      break;
    }
    case 'speed':
      p.speed += TIMERS.speed;
      note = 'BOOSTERS';
      break;
    case 'rapid':
      p.rapid += TIMERS.rapid;
      note = 'RAPID FIRE';
      break;
    case 'shield':
      p.shield +=
        TIMERS.shield + w.upgrades.shieldDuration * TIMERS.shieldPerUpgrade;
      note = 'SHIELD';
      break;
    case 'bomb':
      p.bombs = Math.min(SHIP.maxBombs + w.upgrades.startingBombs, p.bombs + 1);
      note = '+1 BOMB';
      break;
    case 'heal':
      if (p.hull < p.maxHull) {
        p.hull++;
        note = 'HULL REPAIRED';
      } else {
        w.addScore(BONUS.healOverflow);
        note = `HULL FULL +${BONUS.healOverflow}`;
      }
      break;
  }
  w.emit({ type: 'pickup', kind, x, y });
  w.emit({ type: 'popup', x, y: y - 24, text: note, tone: 'good' });
}

/** Call in an air strike: clears the sky of bullets and hurts everything. */
export function dropBomb(w: World): void {
  const p = w.player;
  if (p.bombs <= 0) return;
  p.bombs--;
  p.invulnerable = Math.max(p.invulnerable, 1.5);
  w.foeShots.length = 0;
  w.hazards.length = 0;
  w.emit({ type: 'bomb', x: p.x, y: p.y });
  for (let i = w.enemies.length - 1; i >= 0; i--) {
    const e = w.enemies[i];
    if (e.delay > 0 || e.y < -20 || e.x < -20 || e.x > VIEW.w + 20) continue;
    damageEnemy(w, e, bombDamage.enemy, true);
  }
  const b = w.boss;
  if (b?.entered) {
    for (const part of b.parts) {
      if (part.hp > 0) damageBoss(w, part, bombDamage.boss);
    }
    damageBoss(w, b.core, bombDamage.boss);
  }
}
