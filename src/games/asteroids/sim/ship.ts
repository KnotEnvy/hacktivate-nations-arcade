// Flying: thrust with no friction, the guns, and the panic warp.
import {
  GUN,
  HUD_CORNERS,
  MINE,
  SHIP,
  VIEW,
  WARP,
  WELL,
} from '../data/constants';
import { threatFor } from '../data/threat';
import { pull } from './hazards';
import { limit, wrap } from './space';
import type { Controls, Ship } from './types';
import type { World } from './world';

export const freshShip = (): Ship => ({
  x: VIEW.w / 2,
  y: VIEW.h / 2,
  vx: 0,
  vy: 0,
  angle: -Math.PI / 2,
  thrusting: false,
  braking: false,
  invulnerable: SHIP.invulnerable,
  shield: 0,
  rapid: 0,
  spread: 0,
  warpClock: 0,
  fireClock: 0,
  deflectorClock: 0,
  alive: true,
});

/** The drive runs hotter on every lap. */
export const warpCooldown = (w: World): number =>
  threatFor(w.wave).warpCooldown - w.upgrades.cooler * 1.2;

export function updateShip(w: World, dt: number, c: Controls): void {
  const p = w.ship;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.shield = Math.max(0, p.shield - dt);
  p.rapid = Math.max(0, p.rapid - dt);
  p.spread = Math.max(0, p.spread - dt);
  p.warpClock = Math.max(0, p.warpClock - dt);
  p.deflectorClock = Math.max(0, p.deflectorClock - dt);
  p.fireClock = Math.max(0, p.fireClock - dt);

  const burner = 1 + w.upgrades.burner * 0.25;
  p.angle += ((c.right ? 1 : 0) - (c.left ? 1 : 0)) * SHIP.turn * burner * dt;
  p.thrusting = c.thrust;
  if (c.thrust) {
    p.vx += Math.cos(p.angle) * SHIP.thrust * burner * dt;
    p.vy += Math.sin(p.angle) * SHIP.thrust * burner * dt;
  }
  p.braking = c.brake && w.upgrades.retro > 0 && !c.thrust;
  if (p.braking) {
    const speed = Math.hypot(p.vx, p.vy);
    const next = Math.max(0, speed - SHIP.brake * dt);
    const k = speed ? next / speed : 0;
    p.vx *= k;
    p.vy *= k;
  }
  // no drag: only thrust, braking and gravity change the drift
  pull(w, p, dt, 1);
  limit(p, SHIP.maxSpeed);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  wrap(p, SHIP.radius);

  if (c.warp && p.warpClock <= 0) warp(w);
  if (c.fire && p.fireClock <= 0 && !w.jammed) fire(w);
}

function launch(w: World, angle: number, side: number): void {
  const p = w.ship;
  const u = w.upgrades;
  const nose = 16;
  w.shots.push({
    id: w.nextId(),
    x: p.x + Math.cos(angle) * nose - Math.sin(angle) * side,
    y: p.y + Math.sin(angle) * nose + Math.cos(angle) * side,
    vx: Math.cos(angle) * GUN.speed + p.vx * GUN.inherit,
    vy: Math.sin(angle) * GUN.speed + p.vy * GUN.inherit,
    life: GUN.life + u.glass * 0.22,
    damage: 1 + u.slugs,
    pierce: u.pierce,
    hit: [],
  });
}

function fire(w: World): void {
  const p = w.ship;
  const base = p.rapid > 0 ? GUN.rapidInterval : GUN.interval;
  p.fireClock = base / (1 + w.upgrades.coils * 0.18);
  if (w.shots.length > 90) return;
  const fan = p.spread > 0 ? [-0.3, -0.15, 0, 0.15, 0.3] : [0];
  for (const offset of fan) {
    if (w.upgrades.twin) {
      launch(w, p.angle + offset, -6);
      launch(w, p.angle + offset, 6);
    } else launch(w, p.angle + offset, 0);
  }
  if (w.upgrades.tail) launch(w, p.angle + Math.PI, 0);
  w.emit({ type: 'fire' });
}

/** Distance from a point to the nearest thing that can hurt, rim to rim. */
export function clearance(w: World, x: number, y: number): number {
  let best = Infinity;
  const check = (ox: number, oy: number, r: number) => {
    best = Math.min(best, Math.hypot(ox - x, oy - y) - r);
  };
  for (const r of w.rocks) check(r.x + r.vx * 0.4, r.y + r.vy * 0.4, r.r);
  for (const s of w.saucers) check(s.x, s.y, s.r + 20);
  for (const s of w.foeShots) check(s.x + s.vx * 0.3, s.y + s.vy * 0.3, 6);
  for (const m of w.mines) check(m.x, m.y, MINE.blast);
  for (const i of w.incoming) check(i.left ? 0 : VIEW.w, i.y, 90);
  if (w.mothership) check(w.mothership.x, w.mothership.y, 130);
  if (w.well) check(w.well.x, w.well.y, WELL.core + 90);
  return best;
}

export const underHud = (x: number, y: number): boolean =>
  HUD_CORNERS.some(([l, t, r, b]) => x > l && x < r && y > t && y < b);

export function warp(w: World): void {
  const p = w.ship;
  const from = { x: p.x, y: p.y };
  let to = from;
  let room = -Infinity;
  // Spots under a readout are drawn again, within reason
  for (
    let i = 0, draws = 0;
    i < WARP.tries && draws < WARP.tries * 3;
    draws++
  ) {
    const spot = {
      x: 50 + w.rng() * (VIEW.w - 100),
      y: 50 + w.rng() * (VIEW.h - 100),
    };
    if (underHud(spot.x, spot.y)) continue;
    i++;
    const space = clearance(w, spot.x, spot.y);
    if (space > room) {
      room = space;
      to = spot;
    }
  }
  p.x = to.x;
  p.y = to.y;
  // the jump sheds momentum
  p.vx = 0;
  p.vy = 0;
  p.warpClock = warpCooldown(w);
  p.invulnerable = Math.max(p.invulnerable, WARP.grace);
  w.emit({ type: 'warp', from, to });
}
