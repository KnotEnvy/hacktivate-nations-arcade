// Momentum, edges and stops. A skater glides where the blades point, carves
// turns by rolling the velocity toward the heading, and throws snow to reverse.

import {
  approachAngle,
  boardContact,
  clamp,
  CY,
  GOAL_DEPTH,
  GOAL_HALF,
  GOAL_LINE,
  RINK_W,
  SKATER_R,
  wrapAngle,
} from './rink';
import type { Command, Skater } from './types';

export const BASE_SPEED = 182;
export const SPRINT_FACTOR = 1.32;
const ACCEL = 410;
const BRAKE = 520;
const GLIDE_DRAG = 0.55;

export interface Legs {
  /** Cruising top speed. */
  max: number;
  /** Multiplies turning and edge grip. */
  agility: number;
}

export interface SkateResult {
  /** A hockey stop threw snow this step. */
  spray: boolean;
}

const result: SkateResult = { spray: false };

export function skate(
  s: Skater,
  cmd: Command,
  legs: Legs,
  carrying: boolean,
  dt: number
): SkateResult {
  result.spray = false;
  s.braking = Math.max(0, s.braking - dt);
  let speed = Math.hypot(s.vx, s.vy);
  const mag = Math.min(1, Math.hypot(cmd.mx, cmd.my));
  const steering = s.stun <= 0 && s.checking <= 0 && mag > 0.15;
  s.sprinting = steering && cmd.sprint && s.stamina > 4;

  let cap = legs.max * (s.sprinting ? SPRINT_FACTOR : 1);
  if (carrying) cap *= 0.93;
  if (s.charge >= 0) cap *= 0.72;

  if (s.stun > 0) {
    const k = Math.exp(-2.4 * dt);
    s.vx *= k;
    s.vy *= k;
  } else if (steering) {
    const dx = cmd.mx / Math.hypot(cmd.mx, cmd.my);
    const dy = cmd.my / Math.hypot(cmd.mx, cmd.my);
    const want = Math.atan2(dy, dx);
    const against = speed > 0 ? (s.vx * dx + s.vy * dy) / speed : 1;

    if (speed > 85 && against < -0.45) {
      // Hockey stop: blades across the line of travel.
      const next = Math.max(0, speed - BRAKE * legs.agility * dt);
      s.vx *= next / speed;
      s.vy *= next / speed;
      speed = next;
      s.heading = approachAngle(s.heading, want, 16 * dt);
      if (s.braking <= 0) result.spray = true;
      s.braking = 0.12;
    } else {
      const pace = clamp(speed / legs.max, 0, 1);
      const turn = (12 - 6.6 * pace) * legs.agility;
      s.heading = approachAngle(s.heading, want, turn * dt);
      if (speed > 3) {
        let course = Math.atan2(s.vy, s.vx);
        const slip = wrapAngle(s.heading - course);
        course = approachAngle(
          course,
          s.heading,
          (6.2 - 2.2 * pace) * legs.agility * dt
        );
        // Carving hard bleeds a little speed.
        speed *= 1 - Math.min(1, Math.abs(slip)) * 0.3 * dt;
        s.vx = Math.cos(course) * speed;
        s.vy = Math.sin(course) * speed;
      }
      const hx = Math.cos(s.heading);
      const hy = Math.sin(s.heading);
      if (hx * dx + hy * dy > 0.15) {
        const along = Math.max(0, s.vx * hx + s.vy * hy);
        const push =
          ACCEL *
          (s.sprinting ? 1.2 : 1) *
          Math.max(0, 1 - (along / cap) ** 2) *
          mag;
        s.vx += hx * push * dt;
        s.vy += hy * push * dt;
      }
    }
  } else if (s.checking <= 0) {
    const k = Math.exp(-(speed < 25 ? 3 : GLIDE_DRAG) * dt);
    s.vx *= k;
    s.vy *= k;
  }

  speed = Math.hypot(s.vx, s.vy);
  const limit = s.checking > 0 ? cap * 1.55 : cap;
  if (speed > limit) {
    const next = Math.max(limit, speed - 240 * dt);
    s.vx *= next / speed;
    s.vy *= next / speed;
    speed = next;
  }

  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.stride += dt * (steering ? 3 + speed * 0.028 : speed * 0.006);
  keepOnIce(s);
  return result;
}

/** Boards and nets are solid to skaters. */
export function keepOnIce(s: Skater): void {
  const contact = boardContact(s.x, s.y, SKATER_R);
  if (contact) {
    s.x = contact.x;
    s.y = contact.y;
    const into = s.vx * contact.nx + s.vy * contact.ny;
    if (into < 0) {
      s.vx -= into * contact.nx * 1.15;
      s.vy -= into * contact.ny * 1.15;
    }
  }
  const pad = SKATER_R - 4;
  for (const [x0, x1] of [
    [GOAL_LINE - GOAL_DEPTH, GOAL_LINE],
    [RINK_W - GOAL_LINE, RINK_W - GOAL_LINE + GOAL_DEPTH],
  ]) {
    const left = x0 - pad;
    const right = x1 + pad;
    const top = CY - GOAL_HALF - pad;
    const bottom = CY + GOAL_HALF + pad;
    if (s.x <= left || s.x >= right || s.y <= top || s.y >= bottom) continue;
    const exits = [s.x - left, right - s.x, s.y - top, bottom - s.y];
    const nearest = Math.min(...exits);
    if (nearest === exits[0]) {
      s.x = left;
      s.vx = Math.min(0, s.vx);
    } else if (nearest === exits[1]) {
      s.x = right;
      s.vx = Math.max(0, s.vx);
    } else if (nearest === exits[2]) {
      s.y = top;
      s.vy = Math.min(0, s.vy);
    } else {
      s.y = bottom;
      s.vy = Math.max(0, s.vy);
    }
  }
}
