// The free puck: friction, boards, posts, the outside of the net, and the goal
// line. Skaters and goalies are handled by the caller between substeps.

import {
  boardContact,
  clamp,
  CY,
  GOAL_DEPTH,
  GOAL_HALF,
  GOAL_LINE,
  other,
  POST_R,
  PUCK_R,
  RINK_W,
  type Side,
} from './rink';
import type { MatchEvent, Puck } from './types';

const SUBSTEP = 4;

/** Which way is "into the net" along x for the goal `side` defends. */
const netward = (side: Side): 1 | -1 => (side === 0 ? -1 : 1);
const goalLineX = (side: Side): number =>
  side === 0 ? GOAL_LINE : RINK_W - GOAL_LINE;

export function puckFriction(puck: Puck, dt: number): void {
  const speed = Math.hypot(puck.vx, puck.vy);
  if (speed <= 0) return;
  const next = Math.max(0, speed - (0.3 * speed + 22) * dt);
  puck.vx *= next / speed;
  puck.vy *= next / speed;
}

/**
 * Move the puck for `dt`. `contact` runs after each substep and returns true if
 * something else took over the puck. Returns the side that scored, or null.
 */
export function movePuck(
  puck: Puck,
  dt: number,
  events: MatchEvent[],
  contact: (px: number, py: number) => boolean
): Side | null {
  puckFriction(puck, dt);
  const speed = Math.hypot(puck.vx, puck.vy);
  const steps = Math.max(1, Math.ceil((speed * dt) / SUBSTEP));
  const h = dt / steps;

  for (let i = 0; i < steps; i++) {
    const px = puck.x;
    const py = puck.y;
    puck.x += puck.vx * h;
    puck.y += puck.vy * h;

    if (contact(px, py)) return null;

    const scorer = goalFrame(puck, px, py, events);
    if (scorer !== null) return scorer;

    bounceBoards(puck, events);
  }
  return null;
}

export function bounceBoards(puck: Puck, events: MatchEvent[]): void {
  const hit = boardContact(puck.x, puck.y, PUCK_R);
  if (!hit) return;
  puck.x = hit.x;
  puck.y = hit.y;
  const into = puck.vx * hit.nx + puck.vy * hit.ny;
  if (into >= 0) return;
  const tx = puck.vx - into * hit.nx;
  const ty = puck.vy - into * hit.ny;
  puck.vx = tx * 0.93 - into * hit.nx * 0.68;
  puck.vy = ty * 0.93 - into * hit.ny * 0.68;
  if (into < -90) {
    events.push({ type: 'board', x: puck.x, y: puck.y, speed: -into });
  }
}

/** Posts, the net's outside walls and the line between the posts. */
function goalFrame(
  puck: Puck,
  px: number,
  py: number,
  events: MatchEvent[]
): Side | null {
  for (const side of [0, 1] as const) {
    const gx = goalLineX(side);
    const back = netward(side);
    if (Math.abs(puck.x - gx) > GOAL_DEPTH + 16) continue;

    for (const postY of [CY - GOAL_HALF, CY + GOAL_HALF]) {
      const dx = puck.x - gx;
      const dy = puck.y - postY;
      const d = Math.hypot(dx, dy);
      if (d >= POST_R + PUCK_R || d === 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      puck.x = gx + nx * (POST_R + PUCK_R);
      puck.y = postY + ny * (POST_R + PUCK_R);
      const into = puck.vx * nx + puck.vy * ny;
      if (into < 0) {
        puck.vx = (puck.vx - 2 * into * nx) * 0.62;
        puck.vy = (puck.vy - 2 * into * ny) * 0.62;
        if (-into > 90) events.push({ type: 'post', x: puck.x, y: puck.y });
      }
      return null;
    }

    const before = (px - gx) * back;
    const after = (puck.x - gx) * back;
    if (before < 0 && after >= 0) {
      const t = -before / (after - before);
      const crossY = py + (puck.y - py) * t;
      if (Math.abs(crossY - CY) < GOAL_HALF - POST_R) return other(side);
    }

    // The sides and back of the net from outside.
    const halfW = GOAL_HALF + PUCK_R;
    if (after > 0 && after < GOAL_DEPTH + PUCK_R) {
      if (Math.abs(puck.y - CY) < halfW) {
        if (Math.abs(py - CY) >= halfW) {
          puck.y = CY + Math.sign(py - CY) * halfW;
          puck.vy *= -0.45;
          puck.vx *= 0.7;
        } else {
          puck.x = gx + back * (GOAL_DEPTH + PUCK_R);
          puck.vx *= -0.45;
          puck.vy *= 0.7;
        }
      }
    }
  }
  return null;
}

/** A scored puck settles in the back of the net. */
export function restInNet(puck: Puck, scorer: Side, dt: number): void {
  const side = other(scorer);
  const gx = goalLineX(side);
  const back = netward(side);
  const k = Math.exp(-7 * dt);
  puck.vx *= k;
  puck.vy *= k;
  puck.x += puck.vx * dt;
  puck.y += puck.vy * dt;
  const depth = clamp((puck.x - gx) * back, PUCK_R, GOAL_DEPTH - PUCK_R);
  puck.x = gx + back * depth;
  puck.y = clamp(
    puck.y,
    CY - GOAL_HALF + PUCK_R + 1,
    CY + GOAL_HALF - PUCK_R - 1
  );
}
