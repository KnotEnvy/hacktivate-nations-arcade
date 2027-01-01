// Where a shot lands. The bullet passes the three depths in turn, drifting
// further the longer it has flown, and stops at the first thing in its way.

import { extents, poseOf, type Movers } from './pose';
import type { Depth, Pose, Precision, Screen, Target, Vec } from './types';

/** Screen pixels of drift per unit of wind at the near rail. */
const WIND_PX = 4;
const DEPTHS: readonly Depth[] = [1, 2, 3];
const WIND_BY_DEPTH: Record<Depth, number> = { 1: 1, 2: 3, 3: 5.8 };
const DROP_BY_DEPTH: Record<Depth, number> = { 1: 0, 2: 6, 3: 22 };

export interface Ballistics {
  wind: number;
  /** Rifle multipliers. */
  drift: number;
  drop: number;
  velocity: number;
  /** Whether this range is long enough for shot to fall. */
  falls: boolean;
  /** Extra hit radius of a spread load. */
  spread: number;
  pierce: number;
}

export const travelTime = (depth: Depth, velocity: number): number =>
  (0.055 * depth) / velocity;

export function impactAt(aim: Vec, depth: Depth, b: Ballistics): Vec {
  return {
    x: aim.x + b.wind * WIND_PX * WIND_BY_DEPTH[depth] * b.drift,
    y: aim.y + (b.falls ? DROP_BY_DEPTH[depth] * b.drop : 0),
  };
}

export interface Contact {
  target: Target;
  pose: Pose;
  x: number;
  y: number;
  /** 0 at the centre, 1 on the rim; above 1 only for spread. */
  off: number;
}

export interface ShotResult {
  contacts: Contact[];
  /** Where the shot ended: the last thing hit, or the back wall. */
  end: Vec;
  endDepth: Depth;
  blocked: boolean;
}

export const precisionFor = (off: number, bull: number): Precision =>
  off <= bull ? 'bull' : off <= 0.66 ? 'inner' : 'edge';

const inside = (s: Screen, p: Vec): boolean =>
  p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h;

export function traceShot(
  aim: Vec,
  time: number,
  targets: readonly Target[],
  screens: readonly Screen[],
  movers: Movers,
  b: Ballistics
): ShotResult {
  const contacts: Contact[] = [];
  let pierce = b.pierce;
  let end = impactAt(aim, 3, b);

  for (const depth of DEPTHS) {
    const p = impactAt(aim, depth, b);
    if (screens.some(s => s.depth === depth && inside(s, p))) {
      return { contacts, end: p, endDepth: depth, blocked: true };
    }
    const arrive = time + travelTime(depth, b.velocity);
    const spread = b.spread * (1 + 0.25 * (depth - 1));
    const found: Contact[] = [];
    for (const target of targets) {
      if (target.gone || target.depth !== depth) continue;
      const pose = poseOf(target, movers, arrive);
      if (!pose.visible) continue;
      const { rx, ry } = extents(target);
      const dx = p.x - pose.x;
      const dy = p.y - pose.y;
      const reach = (dx / (rx + spread)) ** 2 + (dy / (ry + spread)) ** 2;
      if (reach > 1) continue;
      found.push({
        target,
        pose,
        x: p.x,
        y: p.y,
        off: Math.hypot(dx / rx, dy / ry),
      });
    }
    if (!found.length) continue;
    found.sort((a, c) => a.off - c.off);
    if (b.spread > 0) {
      contacts.push(...found);
    } else {
      contacts.push(found[0]);
    }
    end = p;
    if (pierce <= 0)
      return { contacts, end: p, endDepth: depth, blocked: false };
    pierce -= 1;
  }
  return { contacts, end, endDepth: 3, blocked: false };
}

/**
 * The first target a ricochet leaving `from` along `angle` would strike.
 * Ricochets fly over barriers, so only targets are considered.
 */
export function traceRicochet(
  from: Vec,
  angle: number,
  time: number,
  targets: readonly Target[],
  movers: Movers,
  ignore: Target
): { contact: Contact | null; end: Vec } {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  let best: Contact | null = null;
  let bestAlong = Infinity;
  for (const target of targets) {
    if (target === ignore || target.gone || target.kind === 'deflector') {
      continue;
    }
    const pose = poseOf(target, movers, time + 0.08);
    if (!pose.visible) continue;
    const dx = pose.x - from.x;
    const dy = pose.y - from.y;
    const along = dx * ux + dy * uy;
    if (along < 12 || along >= bestAlong) continue;
    const across = Math.abs(dx * uy - dy * ux);
    const { rx, ry } = extents(target);
    const reach = Math.max(rx, ry);
    if (across > reach) continue;
    bestAlong = along;
    best = { target, pose, x: pose.x, y: pose.y, off: across / reach };
  }
  const length = best ? bestAlong : rayToEdge(from, ux, uy);
  return {
    contact: best,
    end: { x: from.x + ux * length, y: from.y + uy * length },
  };
}

function rayToEdge(from: Vec, ux: number, uy: number): number {
  const tx = ux > 0 ? (800 - from.x) / ux : ux < 0 ? -from.x / ux : Infinity;
  const ty = uy > 0 ? (600 - from.y) / uy : uy < 0 ? -from.y / uy : Infinity;
  return Math.min(tx, ty, 900);
}

/**
 * The way a bell throws a shot struck at `at`: on through its middle, settled
 * to the nearest eighth of a turn so it can be read and repeated.
 */
export const bellAngle = (bell: Vec, at: Vec): number =>
  Math.round(Math.atan2(bell.y - at.y, bell.x - at.x) / (Math.PI / 4)) *
  (Math.PI / 4);
