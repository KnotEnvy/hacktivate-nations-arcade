// Three characters: the drifter wanders and sprays, the hunter leads its
// shots and jinks, the thief wants your power-ups.
import { DROP, SAUCERS, VIEW, type SaucerKind } from '../data/constants';
import { loopOf } from '../data/waves';
import { clamp, near } from './space';
import type { Saucer } from './types';
import type { World } from './world';

const VISIT_SECONDS = 15;

export function spawnSaucer(w: World, kind: SaucerKind): Saucer {
  const spec = SAUCERS[kind];
  const fromLeft = w.rng() < 0.5;
  const saucer: Saucer = {
    id: w.nextId(),
    kind,
    x: fromLeft ? -spec.r : VIEW.w + spec.r,
    y: 70 + w.rng() * (VIEW.h - 140),
    vx: (fromLeft ? 1 : -1) * spec.speed,
    vy: 0,
    r: spec.r,
    hp: spec.hp,
    clock: 1.4,
    turn: 1,
    telegraph: 0,
    flash: 0,
    t: 0,
    loot: null,
    dodge: 0,
  };
  w.saucers.push(saucer);
  w.emit({ type: 'saucerIn', kind });
  return saucer;
}

function shoot(w: World, x: number, y: number, angle: number): void {
  const speed = 200 + Math.min(w.wave, 40) * 5;
  w.foeShots.push({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life: 2.4,
  });
}

function reload(w: World, s: Saucer, every: number, dt: number): boolean {
  s.clock -= dt * (1 + loopOf(w.wave) * 0.4);
  const onScreen = s.x > 10 && s.x < VIEW.w - 10;
  s.telegraph = onScreen && s.clock < 0.6 ? 1 - Math.max(0, s.clock) / 0.6 : 0;
  if (s.clock > 0) return false;
  s.clock = every;
  return onScreen && w.ship.alive;
}

function drifter(w: World, s: Saucer, dt: number): void {
  s.turn -= dt;
  if (s.turn <= 0) {
    s.turn = 1.2 + w.rng() * 1.3;
    s.vy = (w.rng() - 0.5) * SAUCERS.drifter.speed * 1.4;
  }
  if (reload(w, s, 2.6, dt)) {
    const aim = Math.atan2(w.ship.y - s.y, w.ship.x - s.x);
    const off = (w.rng() - 0.5) * 0.9;
    for (const k of [-0.28, 0, 0.28]) shoot(w, s.x, s.y, aim + off + k);
    w.emit({ type: 'foeFire', x: s.x });
  }
}

function hunter(w: World, s: Saucer, dt: number): void {
  const p = w.ship;
  s.dodge = Math.max(0, s.dodge - dt);
  if (s.dodge === 0) {
    const threat = w.shots.find(
      b =>
        near(b.x, b.y, s.x, s.y, 90) &&
        (s.x - b.x) * b.vx + (s.y - b.y) * b.vy > 0
    );
    if (threat && w.rng() < 0.7) {
      s.dodge = 0.9;
      const side = (s.x - threat.x) * threat.vy - (s.y - threat.y) * threat.vx;
      s.vy = (side > 0 ? -1 : 1) * 190;
    } else {
      s.vy += (clamp(p.y - s.y, -90, 90) - s.vy) * Math.min(1, dt * 2);
    }
  }
  if (reload(w, s, 1.7, dt)) {
    // aim where the ship is heading, not where it is
    const lead = Math.hypot(p.x - s.x, p.y - s.y) / 260;
    const aim = Math.atan2(p.y + p.vy * lead - s.y, p.x + p.vx * lead - s.x);
    shoot(w, s.x, s.y, aim + (w.rng() - 0.5) * 0.14);
    w.emit({ type: 'foeFire', x: s.x });
  }
}

function thief(w: World, s: Saucer, dt: number): void {
  if (s.loot) {
    s.vx += ((s.x < VIEW.w / 2 ? -1 : 1) * 230 - s.vx) * Math.min(1, dt * 3);
    return;
  }
  let best = null;
  let bestDistance = Infinity;
  for (const d of w.drops) {
    const distance = Math.hypot(d.x - s.x, d.y - s.y);
    if (distance < bestDistance) {
      best = d;
      bestDistance = distance;
    }
  }
  if (!best) return;
  const a = Math.atan2(best.y - s.y, best.x - s.x);
  s.vx = Math.cos(a) * SAUCERS.thief.speed;
  s.vy = Math.sin(a) * SAUCERS.thief.speed;
  if (bestDistance < s.r + 8) {
    s.loot = best.kind;
    w.drops.splice(w.drops.indexOf(best), 1);
    w.emit({ type: 'stolen', x: s.x, y: s.y });
  }
}

const SCRIPTS = { drifter, hunter, thief };

export function updateSaucers(w: World, dt: number): void {
  for (let i = w.saucers.length - 1; i >= 0; i--) {
    const s = w.saucers[i];
    s.t += dt;
    s.flash = Math.max(0, s.flash - dt);
    const leaving = s.t > VISIT_SECONDS;
    if (leaving) {
      s.telegraph = 0;
      s.vx += (Math.sign(s.vx || 1) * 220 - s.vx) * Math.min(1, dt * 2);
    } else {
      SCRIPTS[s.kind](w, s, dt);
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.y < -s.r) s.y += VIEW.h + s.r * 2;
    if (s.y > VIEW.h + s.r) s.y -= VIEW.h + s.r * 2;
    const out = s.x < -s.r - 2 || s.x > VIEW.w + s.r + 2;
    if (!out) continue;
    if (leaving || s.loot) w.saucers.splice(i, 1);
    else {
      s.vx = Math.abs(s.vx) * (s.x < 0 ? 1 : -1);
      s.x = clamp(s.x, -s.r, VIEW.w + s.r);
    }
  }
}

export function damageSaucer(w: World, s: Saucer, damage: number): void {
  if (s.hp <= 0) return;
  s.hp -= damage;
  s.flash = 0.1;
  if (s.hp > 0) {
    w.emit({ type: 'hit', x: s.x, y: s.y });
    return;
  }
  const spec = SAUCERS[s.kind];
  w.saucers.splice(w.saucers.indexOf(s), 1);
  w.totals.saucers++;
  if (s.kind === 'hunter') w.totals.hunters++;
  w.kill(s.x, s.y, spec.score, spec.pickups);
  w.emit({ type: 'saucer', x: s.x, y: s.y, kind: s.kind });
  // what a thief carried comes back
  if (s.loot) w.drop(s.x, s.y, s.loot);
  else w.maybeDrop(s.x, s.y, DROP.saucer);
}
