// What a skater can do with a stick and a shoulder: carry, pass, shoot,
// catch, block, tip, poke and check.

import {
  attackDir,
  boardContact,
  clamp,
  CX,
  CY,
  dist,
  GOAL_HALF,
  other,
  PUCK_R,
  segmentDistance,
  SKATER_R,
  targetGoalX,
  wrapAngle,
  type Side,
} from './rink';
import type { Command, Match, PenaltyReason, Skater } from './types';

export const CHARGE_TIME = 0.7;
export const POKE_REACH = SKATER_R + 20;

/** Multiplies puck speeds when the slow-puck assist is on. */
export const puckPace = (m: Match): number =>
  m.config.assists.slowPuck ? 0.82 : 1;

/** True for skaters the computer controls on the far side of a person. */
const isRival = (m: Match, s: Skater): boolean =>
  !m.config.human || s.side === 1;

export function bladePoint(s: Skater): { x: number; y: number } {
  const hx = Math.cos(s.heading);
  const hy = Math.sin(s.heading);
  const hand = s.deking > 0 ? -s.hand : s.hand;
  return {
    x: s.x + hx * (SKATER_R + 8) - hy * hand * 6,
    y: s.y + hy * (SKATER_R + 8) + hx * hand * 6,
  };
}

/** Keep the carried puck on the stick, with a little stickhandling. */
export function carryPuck(m: Match, dt: number): void {
  const { puck } = m;
  const s = m.skaters[puck.owner];
  const blade = bladePoint(s);
  const speed = Math.hypot(s.vx, s.vy);
  const wiggle = Math.sin(s.stride * 5.2) * clamp(speed / 120, 0, 1) * 4;
  const tx = blade.x - Math.sin(s.heading) * wiggle;
  const ty = blade.y + Math.cos(s.heading) * wiggle;
  const k = Math.min(1, dt * 26);
  puck.x += (tx - puck.x) * k;
  puck.y += (ty - puck.y) * k;
  puck.vx = s.vx;
  puck.vy = s.vy;
  const hit = boardContact(puck.x, puck.y, PUCK_R);
  if (hit) {
    puck.x = hit.x;
    puck.y = hit.y;
  }
}

export function addTouch(m: Match, s: Skater): void {
  const { puck } = m;
  if (puck.lastSide !== s.side) {
    puck.touches.length = 0;
    puck.lastSide = s.side;
  }
  if (puck.touches[0] !== s.id) puck.touches.unshift(s.id);
  if (puck.touches.length > 3) puck.touches.length = 3;
}

export function gainPuck(m: Match, s: Skater): void {
  const { puck } = m;
  puck.owner = s.id;
  puck.keeper = -1;
  puck.shot = null;
  puck.passTo = -1;
  addTouch(m, s);
  // The computer takes a beat before doing anything with it.
  s.plan.patience = 0.12 + m.rng() * 0.2;
  m.events.push({ type: 'pickup', x: puck.x, y: puck.y, skater: s.id });
}

export function looseFrom(
  m: Match,
  s: Skater,
  vx: number,
  vy: number,
  lockout = 0.28
): void {
  const { puck } = m;
  puck.owner = -1;
  puck.vx = vx;
  puck.vy = vy;
  puck.shot = null;
  puck.passTo = -1;
  s.noPickup = lockout;
  s.charge = -1;
}

// ---- Passing -----------------------------------------------------------------

/** 0 (blocked) to 1 (clear) for a straight puck path. */
export function laneClear(
  m: Match,
  side: Side,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  let worst = 1;
  for (const o of m.skaters) {
    if (o.side === side || !o.active) continue;
    const d = segmentDistance(o.x, o.y, ax, ay, bx, by);
    worst = Math.min(worst, clamp((d - 12) / 34, 0, 1));
  }
  return worst;
}

const nearestOpponent = (m: Match, s: Skater): number => {
  let best = 999;
  for (const o of m.skaters) {
    if (o.side !== s.side && o.active) {
      best = Math.min(best, dist(o.x, o.y, s.x, s.y));
    }
  }
  return best;
};

/** The team-mate a pass in this direction is meant for. */
export function pickReceiver(
  m: Match,
  from: Skater,
  dx: number,
  dy: number
): Skater | null {
  const len = Math.hypot(dx, dy) || 1;
  let best: Skater | null = null;
  let bestScore = -Infinity;
  for (const s of m.skaters) {
    if (s.side !== from.side || s === from || !s.active || s.stun > 0) continue;
    const vx = s.x - from.x;
    const vy = s.y - from.y;
    const d = Math.hypot(vx, vy) || 1;
    const align = (vx * dx + vy * dy) / (d * len);
    const score =
      align * 2.6 +
      laneClear(m, from.side, from.x, from.y, s.x, s.y) * 1.1 +
      Math.min(nearestOpponent(m, s), 120) * 0.004 -
      d * 0.0014;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

export const passSpeed = (m: Match, s: Skater, d: number): number =>
  (clamp(330 + d * 0.45, 350, 500) +
    s.profile.ratings.pas * 14 +
    m.teams[s.side].boost.passing * 16) *
  puckPace(m);

/** Where to aim so the puck meets a skating receiver. */
export function leadPoint(
  x: number,
  y: number,
  to: Skater,
  speed: number
): { x: number; y: number } {
  let tx = to.x;
  let ty = to.y;
  for (let i = 0; i < 4; i++) {
    const t = Math.min(1.4, dist(x, y, tx, ty) / (speed * 0.86));
    tx = to.x + to.vx * t * 0.9 + Math.cos(to.heading) * 12;
    ty = to.y + to.vy * t * 0.9 + Math.sin(to.heading) * 12;
    const hit = boardContact(tx, ty, SKATER_R);
    if (hit) {
      tx = hit.x;
      ty = hit.y;
    }
  }
  return { x: tx, y: ty };
}

export function pass(
  m: Match,
  s: Skater,
  dirX: number,
  dirY: number,
  target?: Skater
): void {
  const { puck } = m;
  if (puck.owner !== s.id) return;
  const steering = Math.hypot(dirX, dirY) > 0.2;
  const dx = steering ? dirX : Math.cos(s.heading);
  const dy = steering ? dirY : Math.sin(s.heading);
  const mate = target ?? pickReceiver(m, s, dx, dy);
  const assisted = !!target || isRival(m, s) || m.config.assists.passAim;

  let angle = Math.atan2(dy, dx);
  let speed = passSpeed(m, s, 200);
  let meant = -1;
  if (mate) {
    speed = passSpeed(m, s, dist(puck.x, puck.y, mate.x, mate.y));
    const at = leadPoint(puck.x, puck.y, mate, speed);
    const to = Math.atan2(at.y - puck.y, at.x - puck.x);
    const off = wrapAngle(to - angle);
    if (assisted) {
      angle = to;
      meant = mate.id;
    } else if (Math.abs(off) < 0.42) {
      // Aimed by hand: a small nudge toward the man.
      angle += off * 0.5;
      meant = mate.id;
    }
  }
  const scatter =
    (5.2 - s.profile.ratings.pas) *
    0.011 *
    (isRival(m, s) ? m.tuning.error : 1);
  angle += (m.rng() + m.rng() - 1) * scatter;

  looseFrom(m, s, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.3);
  puck.passTo = meant;
  m.events.push({
    type: 'pass',
    x: puck.x,
    y: puck.y,
    to: meant,
    side: s.side,
  });
}

// ---- Shooting ------------------------------------------------------------------

/** True where a shot is aimed at the net instead of along the heading. */
export function inShootingZone(s: Skater): boolean {
  const out = attackDir(s.side);
  return (s.x - CX) * out > -90 && (targetGoalX(s.side) - s.x) * out > 6;
}

/** The y on the goal line a shot is going for. */
export function shotTargetY(m: Match, s: Skater, aimY: number): number {
  const goalie = m.goalies[other(s.side)];
  const corner = GOAL_HALF - 13;
  if (Math.abs(aimY) > 0.4) return CY + Math.sign(aimY) * corner;
  const open = goalie.y > CY ? CY - corner : CY + corner;
  const helped = isRival(m, s) || m.config.assists.shotAim;
  return helped ? open : CY + (open - CY) * 0.45;
}

export function shoot(
  m: Match,
  s: Skater,
  power: number,
  dirX: number,
  dirY: number,
  oneTimer = false
): void {
  const { puck } = m;
  if (puck.owner !== s.id) return;
  const rival = isRival(m, s);
  const steering = Math.hypot(dirX, dirY) > 0.2;
  const dx = steering ? dirX : Math.cos(s.heading);
  const dy = steering ? dirY : Math.sin(s.heading);
  const gx = targetGoalX(s.side);

  let angle = Math.atan2(dy, dx);
  const toGoal = Math.atan2(CY - puck.y, gx - puck.x);
  // A shot is at the net unless the stick is clearly pointed away from it.
  if (inShootingZone(s) && Math.abs(wrapAngle(toGoal - angle)) < 1.9) {
    const y = shotTargetY(m, s, steering ? dirY / Math.hypot(dirX, dirY) : 0);
    angle = Math.atan2(y - puck.y, gx - puck.x);
  }
  const sht =
    s.profile.ratings.sht +
    m.teams[s.side].boost.shooting * 0.35 +
    (rival ? m.surge * 1.2 : 0);
  let scatter =
    0.016 +
    Math.max(0, 5 - sht) * 0.012 +
    (Math.hypot(s.vx, s.vy) / 300) * 0.012 +
    (oneTimer ? 0.01 : 0);
  if (rival) scatter *= m.tuning.error;
  else if (m.config.assists.shotAim) scatter *= 0.7;
  angle += (m.rng() + m.rng() - 1) * scatter;

  const speed =
    (360 + power * 270 + sht * 15) * puckPace(m) * (oneTimer ? 1.08 : 1);
  s.heading = angle;
  looseFrom(m, s, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.35);
  puck.shot = {
    shooter: s.id,
    side: s.side,
    power,
    oneTimer,
    age: 0,
    counted: false,
  };
  m.events.push({
    type: 'shot',
    x: puck.x,
    y: puck.y,
    power,
    oneTimer,
    side: s.side,
  });
}

/** Shot power from how long it was held. */
export const chargePower = (m: Match, s: Skater, held: number): number => {
  const time = CHARGE_TIME - m.teams[s.side].boost.shooting * 0.06;
  return clamp(0.3 + (held / time) * 0.7, 0.3, 1);
};

// ---- Loose puck against bodies ---------------------------------------------------

/**
 * A skater meeting a loose puck: a catch, a block or a tip. Returns true if the
 * puck changed hands or direction.
 */
export function skaterContact(m: Match): Skater | null | 'deflected' {
  const { puck } = m;
  const speed = Math.hypot(puck.vx, puck.vy);
  let best: Skater | null = null;
  let bestD = Infinity;
  for (const s of m.skaters) {
    if (!s.active) continue;
    const dBody = dist(s.x, s.y, puck.x, puck.y);
    if (dBody > 44) continue;
    const blade = bladePoint(s);
    const meant = puck.passTo === s.id;
    const dBlade = dist(blade.x, blade.y, puck.x, puck.y);
    const reach = meant ? 21 : 12;
    if (dBlade > reach && dBody > SKATER_R + PUCK_R) continue;
    const d = Math.min(dBlade, dBody);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  if (!best) return null;
  const s = best;
  const dBody = dist(s.x, s.y, puck.x, puck.y);
  const onBody = dBody < SKATER_R + PUCK_R;
  const shot = puck.shot;

  if (s.noPickup > 0 || s.stun > 0) {
    if (!onBody || speed < 130 || (shot && shot.shooter === s.id)) return null;
    deflect(m, s);
    return 'deflected';
  }

  // A shot passing a team-mate in front of the net can be tipped.
  if (
    shot &&
    shot.side === s.side &&
    shot.shooter !== s.id &&
    speed > 280 &&
    Math.abs(targetGoalX(s.side) - s.x) < 130
  ) {
    s.noPickup = 0.35;
    if (m.rng() < 0.45) {
      const angle = Math.atan2(puck.vy, puck.vx) + (m.rng() - 0.5) * 0.7;
      puck.vx = Math.cos(angle) * speed * 0.88;
      puck.vy = Math.sin(angle) * speed * 0.88;
      shot.shooter = s.id;
      shot.age = 0.02;
      addTouch(m, s);
      m.events.push({ type: 'tip', x: puck.x, y: puck.y });
      return 'deflected';
    }
    return null;
  }

  const hands = s.profile.ratings.hnd + m.teams[s.side].boost.passing * 0.3;
  const limit =
    puck.passTo === s.id
      ? 640
      : (shot ? 190 : 300) * (0.78 + hands * 0.075) * puckPace(m);
  const relative = Math.hypot(puck.vx - s.vx, puck.vy - s.vy);
  if (relative <= limit) return s;
  if (onBody) {
    deflect(m, s);
    return 'deflected';
  }
  return null;
}

function deflect(m: Match, s: Skater): void {
  const { puck } = m;
  const d = dist(s.x, s.y, puck.x, puck.y) || 1;
  const nx = (puck.x - s.x) / d;
  const ny = (puck.y - s.y) / d;
  const into = puck.vx * nx + puck.vy * ny;
  if (into >= 0) return;
  const e = 0.3 + m.rng() * 0.2;
  puck.vx = (puck.vx - (1 + e) * into * nx) * 0.62 + (m.rng() - 0.5) * 60;
  puck.vy = (puck.vy - (1 + e) * into * ny) * 0.62 + (m.rng() - 0.5) * 60;
  puck.x = s.x + nx * (SKATER_R + PUCK_R + 0.5);
  puck.y = s.y + ny * (SKATER_R + PUCK_R + 0.5);
  if (puck.shot && puck.shot.side !== s.side) {
    m.events.push({ type: 'block', x: puck.x, y: puck.y });
  }
  puck.shot = null;
  puck.passTo = -1;
  addTouch(m, s);
  s.noPickup = 0.12;
}

// ---- Poke and check ------------------------------------------------------------

export function startPoke(s: Skater, cmd: Command): void {
  if (s.pokeCooldown > 0 || s.stun > 0 || s.checking > 0) return;
  if (Math.hypot(cmd.mx, cmd.my) > 0.3) {
    s.heading = Math.atan2(cmd.my, cmd.mx);
  }
  s.poking = 0.2;
  s.pokeCooldown = 0.6;
}

export function startCheck(s: Skater, cmd: Command): void {
  if (s.checkCooldown > 0 || s.stun > 0) return;
  const steering = Math.hypot(cmd.mx, cmd.my) > 0.3;
  if (steering) s.heading = Math.atan2(cmd.my, cmd.mx);
  const kick = s.stamina > 8 ? 150 : 80;
  s.vx += Math.cos(s.heading) * kick;
  s.vy += Math.sin(s.heading) * kick;
  s.checking = 0.26;
  s.checkCooldown = 1;
  s.stamina = Math.max(0, s.stamina - 5);
}

export type Foul = { skater: Skater; reason: PenaltyReason } | null;

/** How often a marginal play is whistled. */
const calls = (m: Match, s: Skater): number =>
  isRival(m, s) ? m.tuning.aggression * 0.3 + 0.7 : 1;

export function resolvePoke(m: Match, s: Skater): Foul {
  const { puck } = m;
  const tipX = s.x + Math.cos(s.heading) * POKE_REACH;
  const tipY = s.y + Math.sin(s.heading) * POKE_REACH;
  if (puck.keeper >= 0) return null;
  if (segmentDistance(puck.x, puck.y, s.x, s.y, tipX, tipY) > 13) return null;

  const carrier = puck.owner >= 0 ? m.skaters[puck.owner] : null;
  if (carrier && carrier.side === s.side) return null;
  s.poking = 0;
  const knock = (): { vx: number; vy: number } => {
    const a = s.heading + (m.rng() - 0.5) * 1.6;
    return { vx: Math.cos(a) * 170, vy: Math.sin(a) * 170 };
  };
  if (!carrier) {
    const v = knock();
    puck.vx = v.vx;
    puck.vy = v.vy;
    puck.shot = null;
    puck.passTo = -1;
    addTouch(m, s);
    return null;
  }
  const chance =
    0.5 +
    (s.profile.ratings.str - carrier.profile.ratings.hnd) * 0.08 +
    m.teams[s.side].boost.checking * 0.06 -
    (carrier.deking > 0 ? 0.45 : 0) -
    // Roused, they protect it.
    (isRival(m, carrier) ? m.surge * 0.22 : 0);
  const won = m.rng() < chance;
  m.events.push({ type: 'poke', x: puck.x, y: puck.y, won });
  if (won) {
    const v = knock();
    looseFrom(m, carrier, v.vx + s.vx * 0.3, v.vy + s.vy * 0.3, 0.45);
    addTouch(m, s);
    return null;
  }
  const fromBehind =
    Math.cos(carrier.heading) * Math.cos(s.heading) +
      Math.sin(carrier.heading) * Math.sin(s.heading) >
    0.55;
  return fromBehind && m.rng() < 0.16 * calls(m, s)
    ? { skater: s, reason: 'Tripping' }
    : null;
}

export function resolveCheck(m: Match, s: Skater): Foul {
  const { puck } = m;
  for (const v of m.skaters) {
    if (v.side === s.side || !v.active || v.stun > 0.1) continue;
    const d = dist(s.x, s.y, v.x, v.y);
    if (d > SKATER_R * 2 + 4) continue;
    const nx = (v.x - s.x) / (d || 1);
    const ny = (v.y - s.y) / (d || 1);
    const closing = (s.vx - v.vx) * nx + (s.vy - v.vy) * ny;
    if (closing < 20) continue;

    const force =
      (closing / 230) *
      (0.6 +
        s.profile.ratings.str * 0.13 +
        m.teams[s.side].boost.checking * 0.09);
    const braced =
      0.45 + v.profile.ratings.str * 0.1 + (isRival(m, v) ? m.surge * 0.2 : 0);
    const hadPuck = puck.owner === v.id;
    const near = hadPuck || dist(puck.x, puck.y, v.x, v.y) < 62;
    const fromBehind =
      Math.cos(v.heading) * nx + Math.sin(v.heading) * ny > 0.55;
    const nearBoards = !!boardContact(v.x, v.y, SKATER_R + 16);

    v.stun = clamp(0.3 + (force - braced) * 0.7, 0.16, 0.95);
    v.charge = -1;
    v.vx = s.vx * 0.65 + nx * 90 * force;
    v.vy = s.vy * 0.65 + ny * 90 * force;
    s.vx *= 0.4;
    s.vy *= 0.4;
    s.checking = 0;
    if (hadPuck) {
      looseFrom(
        m,
        v,
        v.vx * 0.9 + (m.rng() - 0.5) * 120,
        v.vy * 0.9 + (m.rng() - 0.5) * 120,
        0.7
      );
    }
    m.stats[s.side].hits++;
    m.events.push({
      type: 'check',
      x: (s.x + v.x) / 2,
      y: (s.y + v.y) / 2,
      power: clamp(force, 0, 1.4),
      hitter: s.id,
    });
    if (!near && m.rng() < 0.6 * calls(m, s)) {
      return { skater: s, reason: 'Interference' };
    }
    if (fromBehind && nearBoards && m.rng() < 0.5 * calls(m, s)) {
      return { skater: s, reason: 'Boarding' };
    }
    if (force > 1.05 && !hadPuck && m.rng() < 0.3 * calls(m, s)) {
      return { skater: s, reason: 'Slashing' };
    }
    return null;
  }
  return null;
}
