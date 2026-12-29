// Enemy craft: how a squad flies in and what each pilot does once there.
import { ELITE, ENEMIES, VIEW } from '../data/constants';
import type { Squad } from '../data/stages';
import { aimAt, fan, foeShot } from './patterns';
import type { Enemy, EnemyKind } from './types';
import type { World } from './world';

const DOWN = Math.PI / 2;
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

export function makeEnemy(
  w: World,
  kind: EnemyKind,
  x: number,
  y: number,
  squad: number,
  delay = 0,
  dir: -1 | 1 = 1
): Enemy {
  const config = ENEMIES[kind];
  const eliteOk = kind !== 'mine' && kind !== 'drone' && kind !== 'freighter';
  const elite =
    eliteOk && w.rng() < ELITE.chance + (w.stage - 1) * ELITE.perStage;
  const base = config.hp + Math.floor((w.stage - 1) * 0.3 * config.hp);
  const hp = Math.floor(base * (elite ? ELITE.hp : 1));
  const enemy: Enemy = {
    id: w.nextId(),
    kind,
    x,
    y,
    vx: 0,
    vy: config.speed,
    hp,
    maxHp: hp,
    r: config.r * (elite ? ELITE.size : 1),
    value: Math.floor(config.value * (elite ? ELITE.value : 1)),
    elite,
    shield: elite && kind === 'tanker' ? 3 : 0,
    shieldClock: 3,
    squad,
    t: 0,
    delay,
    flash: 0,
    mode: 0,
    clock: 0.8 + w.rng() * 1.4,
    volleys: 0,
    baseX: x,
    angle: 0,
    aimX: x,
    aimY: y,
    telegraph: 0,
    dir,
  };
  w.enemies.push(enemy);
  return enemy;
}

export function spawnSquad(w: World, squad: Squad): void {
  const id = w.nextId();
  const { kind, count, form } = squad;
  w.squads.set(id, { size: count, killed: 0 });
  const centre = 190 + w.rng() * 420;

  if (form === 'hulk') {
    w.hulk = { x: 400, y: -150, t: 0 };
    for (let i = 0; i < count; i++) {
      const turret = makeEnemy(w, 'turret', 400, -150, id);
      // Offsets on the wreck: two forward, two aft.
      turret.baseX = [-120, 120, -62, 62][i % 4];
      turret.aimY = [26, 26, -34, -34][i % 4];
      turret.clock = 1.6 + i * 0.5;
      turret.x = 400 + turret.baseX;
    }
    return;
  }

  for (let i = 0; i < count; i++) {
    let x = centre;
    let y = -30;
    let delay = 0;
    let dir: -1 | 1 = 1;
    const mid = i - (count - 1) / 2;

    switch (form) {
      case 'line':
        x = ((i + 1) / (count + 1)) * VIEW.w;
        delay = i * 0.08;
        break;
      case 'v':
        x = clamp(centre, 250, 550) + mid * 56;
        delay = Math.abs(mid) * 0.18;
        break;
      case 'arc':
        x = 400 + Math.sin(mid / Math.max(1, count / 2)) * 290;
        delay = Math.abs(mid) * 0.14;
        break;
      case 'column':
        x = centre;
        delay = i * 0.3;
        break;
      case 'random':
        x = 50 + w.rng() * 700;
        delay = i * 0.22;
        break;
      case 'pincer':
        dir = i % 2 === 0 ? 1 : -1;
        x = dir === 1 ? -30 : VIEW.w + 30;
        y = 60 + Math.floor(i / 2) * 34;
        delay = Math.floor(i / 2) * 0.28;
        break;
      case 'sweep':
        dir = w.rng() < 0.5 ? 1 : -1;
        x = dir === 1 ? -40 : VIEW.w + 40;
        y = 110;
        break;
    }

    const enemy = makeEnemy(w, kind, x, y, id, delay, dir);
    if (form === 'pincer') enemy.mode = 10;
  }
}

/** Fly in from the side, curving down, until inside the play area. */
function flyIn(e: Enemy, dt: number): void {
  e.x += e.dir * 210 * dt;
  e.y += 55 * dt;
  const inside = e.dir === 1 ? e.x > 90 + e.y * 0.6 : e.x < 710 - e.y * 0.6;
  if (inside) {
    e.mode = 0;
    e.baseX = e.x;
    e.t = 0;
  }
}

function updateBasic(w: World, e: Enemy, dt: number): void {
  const speed = ENEMIES.basic.speed;
  // Entry is fast, then they settle to cruising speed.
  const push = e.y < 70 ? 2.1 : 1;
  e.y += speed * push * dt;
  // Past a third of the screen a scout banks toward the player.
  if (e.y > 190 && e.mode === 0) e.mode = w.rng() < 0.4 ? 2 : 1;
  if (e.mode === 2) {
    e.vx += clamp(w.player.x - e.x, -1, 1) * 260 * dt;
    e.vx = clamp(e.vx, -130, 130);
    e.y += 45 * dt;
  }
  e.x += e.vx * dt;
  e.clock -= dt * w.aggression;
  if (w.stage > 1 && e.clock <= 0) {
    e.clock = 3 + w.rng() * 2;
    if (e.y > 40 && e.y < 300) {
      foeShot(w, e.x, e.y + e.r, aimAt(w, e.x, e.y), 170, 'dart');
      w.emit({ type: 'enemyFire', x: e.x, heavy: false });
    }
  }
}

function updateSine(w: World, e: Enemy, dt: number): void {
  const push = e.y < 60 ? 2.2 : 1;
  e.y += ENEMIES.sine.speed * push * dt;
  const amp = e.elite ? 130 : 90;
  const x = clamp(e.baseX, amp + 20, VIEW.w - amp - 20);
  e.vx = Math.cos(e.t * (e.elite ? 3.4 : 2.6)) * amp;
  e.x = x + Math.sin(e.t * (e.elite ? 3.4 : 2.6)) * amp;
  e.clock -= dt * w.aggression;
  if (e.clock <= 0) {
    e.clock = e.elite ? 1.6 : 2.6;
    if (e.y > 40 && e.y < 340) {
      foeShot(w, e.x, e.y + e.r, DOWN, 190, 'dart');
      w.emit({ type: 'enemyFire', x: e.x, heavy: false });
    }
  }
}

/** Takes station, paints the player, fires three bursts, then leaves. */
function updateShooter(w: World, e: Enemy, dt: number): void {
  const station = 90 + (e.id % 3) * 46;
  if (e.volleys >= 3) {
    e.y -= 120 * dt;
    e.x += e.dir * 60 * dt;
    return;
  }
  e.y += (station - e.y) * Math.min(1, dt * 2.4);
  e.vx = clamp(w.player.x - e.x, -55, 55);
  e.x = clamp(e.x + e.vx * dt, 40, VIEW.w - 40);
  if (Math.abs(station - e.y) > 30) return;
  e.clock -= dt * w.aggression;
  e.telegraph = e.clock < 0.55 ? 1 - e.clock / 0.55 : 0;
  if (e.clock <= 0) {
    e.clock = 2.3;
    e.volleys++;
    e.telegraph = 0;
    const a = aimAt(w, e.x, e.y + e.r);
    fan(w, e.x, e.y + e.r, a, 3, 0.28, 210, 'dart');
    if (e.elite) fan(w, e.x, e.y + e.r, DOWN, 2, 1.5, 150);
    w.emit({ type: 'enemyFire', x: e.x, heavy: false });
  }
}

/** Hovers, shows where it will go, then goes exactly there. */
function updateDiver(w: World, e: Enemy, dt: number): void {
  if (e.mode === 0) {
    e.y += (120 - e.y) * Math.min(1, dt * 3);
    if (e.y > 100) {
      e.mode = 1;
      e.clock = e.elite ? 0.75 : 0.95;
    }
    return;
  }
  if (e.mode === 1) {
    e.clock -= dt * w.aggression;
    e.telegraph = clamp(1 - e.clock / 0.95, 0, 1);
    // The mark follows the player, then locks for the last third.
    if (e.clock > 0.32) {
      e.aimX = w.player.x;
      e.aimY = w.player.y;
    }
    e.angle = Math.atan2(e.aimY - e.y, e.aimX - e.x) - DOWN;
    if (e.clock <= 0) {
      const a = Math.atan2(e.aimY - e.y, e.aimX - e.x);
      const speed = ENEMIES.diver.speed * (e.elite ? 1.2 : 1);
      e.vx = Math.cos(a) * speed;
      e.vy = Math.sin(a) * speed;
      e.mode = 2;
      e.telegraph = 0;
      w.emit({ type: 'enemyFire', x: e.x, heavy: true });
    }
    return;
  }
  e.x += e.vx * dt;
  e.y += e.vy * dt;
}

function updateSpinner(w: World, e: Enemy, dt: number): void {
  e.angle += dt * 2.4;
  const push = e.y < 80 ? 4 : 1;
  e.y += ENEMIES.spinner.speed * push * dt;
  const x = clamp(e.baseX, 90, VIEW.w - 90);
  e.x = x + Math.cos(e.t * 1.2) * 60;
  e.clock -= dt * w.aggression;
  if (e.clock <= 0 && e.y > 70 && e.y < 420) {
    e.clock = e.elite ? 1.1 : 1.5;
    const arms = e.elite ? 8 : 4;
    for (let i = 0; i < arms; i++) {
      foeShot(w, e.x, e.y, e.angle * 0.5 + (i / arms) * Math.PI * 2, 125);
    }
    w.emit({ type: 'enemyFire', x: e.x, heavy: false });
  }
}

function updateTanker(w: World, e: Enemy, dt: number): void {
  const push = e.y < 50 ? 2.6 : 1;
  e.y += ENEMIES.tanker.speed * push * dt;
  if (e.elite && e.shield < 3) {
    e.shieldClock -= dt;
    if (e.shieldClock <= 0) {
      e.shield++;
      e.shieldClock = 3;
    }
  }
  e.clock -= dt * w.aggression;
  e.telegraph = e.clock < 0.5 && e.y > 60 ? 1 - e.clock / 0.5 : 0;
  if (e.clock <= 0 && e.y > 60 && e.y < 420) {
    e.clock = e.elite ? 1.8 : 2.4;
    e.telegraph = 0;
    fan(w, e.x, e.y + e.r * 0.8, DOWN, e.elite ? 5 : 3, 1.1, 170, 'heavy');
    w.emit({ type: 'enemyFire', x: e.x, heavy: true });
  }
}

function updateMine(w: World, e: Enemy, dt: number): void {
  e.y += ENEMIES.mine.speed * (e.y < 40 ? 3 : 1) * dt;
  e.x = clamp(e.x + Math.sin(e.t * 1.4 + e.id) * 26 * dt, 20, VIEW.w - 20);
  e.angle += dt;
  const near = Math.hypot(w.player.x - e.x, w.player.y - e.y) < 110;
  if (near && e.mode === 0) {
    e.mode = 1;
    e.clock = 0.8;
  }
  if (e.mode === 1) {
    e.clock -= dt * w.aggression;
    e.telegraph = 1 - e.clock / 0.8;
    if (e.clock <= 0) {
      for (let i = 0; i < 8; i++) {
        foeShot(w, e.x, e.y, (i / 8) * Math.PI * 2 + e.angle, 150);
      }
      w.emit({ type: 'blast', x: e.x, y: e.y, r: 34 });
      e.hp = 0;
    }
  }
}

function updateTurret(w: World, e: Enemy, dt: number): void {
  const hulk = w.hulk;
  if (!hulk) {
    e.y += 200 * dt;
    return;
  }
  e.x = hulk.x + e.baseX;
  e.y = hulk.y + e.aimY;
  e.angle = aimAt(w, e.x, e.y) - DOWN;
  e.clock -= dt * w.aggression;
  const awake = e.y > 40 && e.y < 420;
  e.telegraph = awake && e.clock < 0.5 ? 1 - e.clock / 0.5 : 0;
  if (awake && e.clock <= 0) {
    e.clock = e.elite ? 1.7 : 2.4;
    e.telegraph = 0;
    fan(w, e.x, e.y, aimAt(w, e.x, e.y), 2, 0.14, 190, 'dart');
    w.emit({ type: 'enemyFire', x: e.x, heavy: false });
  }
}

export function updateEnemies(w: World, dt: number): void {
  if (w.hulk) {
    const h = w.hulk;
    h.t += dt;
    // It drifts in, hangs long enough to be fought, then slides away.
    const speed = h.y < 170 ? 85 : h.t < 14 ? 4 : 75;
    h.y += speed * dt;
    if (h.y > VIEW.h + 160) w.hulk = null;
  }

  for (let i = w.enemies.length - 1; i >= 0; i--) {
    const e = w.enemies[i];
    if (e.delay > 0) {
      e.delay -= dt;
      continue;
    }
    e.t += dt;
    if (e.flash > 0) e.flash -= dt;

    if (e.mode === 10) flyIn(e, dt);
    else {
      switch (e.kind) {
        case 'basic':
          updateBasic(w, e, dt);
          break;
        case 'sine':
          updateSine(w, e, dt);
          break;
        case 'shooter':
          updateShooter(w, e, dt);
          break;
        case 'diver':
          updateDiver(w, e, dt);
          break;
        case 'spinner':
          updateSpinner(w, e, dt);
          break;
        case 'tanker':
          updateTanker(w, e, dt);
          break;
        case 'freighter':
          e.x += e.dir * ENEMIES.freighter.speed * dt;
          e.y += Math.sin(e.t * 1.5) * 14 * dt;
          break;
        case 'mine':
          updateMine(w, e, dt);
          break;
        case 'turret':
          updateTurret(w, e, dt);
          break;
        case 'drone': {
          const a = aimAt(w, e.x, e.y);
          // Homes while high up, then commits and flies out of the screen.
          if (e.y < 300 && e.t < 3.5) {
            e.vx += Math.cos(a) * 240 * dt;
            e.vx = clamp(e.vx, -110, 110);
          }
          e.x += e.vx * dt;
          e.y += ENEMIES.drone.speed * dt;
          break;
        }
      }
    }

    const gone =
      e.y > VIEW.h + 60 ||
      (e.y < -90 && e.t > 2 && e.kind !== 'turret') ||
      (e.x < -90 && e.t > 1) ||
      (e.x > VIEW.w + 90 && e.t > 1);
    if (e.hp <= 0 || gone) w.enemies.splice(i, 1);
  }
}
