// Goalies play the angle, read a shot after a beat, then throw a pad or glove
// across. They can be beaten by speed, by moving the puck across and by
// traffic, never by a shot straight at them.

import {
  attackDir,
  clamp,
  CY,
  dist,
  GOAL_HALF,
  other,
  ownGoalX,
  PUCK_R,
  segmentDistance,
  type Side,
} from './rink';
import type { Goalie, Match } from './types';

export const GOALIE_R = 7.5;
const BODY_HALF = 9.5;
const STRETCH = 13;
/** Goals a goalie lets in before the backup takes over, fresh and sharp. */
export const PULLED_AFTER = 5;

export interface GoalieSkill {
  delay: number;
  speed: number;
  /** 0 to 1: chance to hold rather than give a rebound. */
  control: number;
}

export function goalieSkill(m: Match, side: Side): GoalieSkill {
  const team = m.teams[side];
  const g = team.team.goalie;
  // Difficulty only tunes the computer's goalie; yours plays at Pro.
  const computer = side === 1 || !m.config.human;
  const d = m.tuning;
  const coached = team.boost.goalie;
  const backup = m.score[other(side)] >= PULLED_AFTER;
  const delay =
    (computer ? d.goalieDelay : 0.16) + (3.5 - g.ref) * 0.03 - coached * 0.014;
  const speed =
    (computer ? d.goalieSpeed : 1) * (1 + (g.pos - 3.5) * 0.09) +
    coached * 0.04;
  return {
    delay: backup ? Math.min(delay, 0.12) : delay,
    speed: backup ? Math.max(speed, 1.08) : speed,
    control: clamp(
      0.12 + g.reb * 0.11 + coached * 0.04 + (computer ? m.surge * 0.2 : 0),
      0,
      0.85
    ),
  };
}

export function makeGoalie(side: Side): Goalie {
  return {
    side,
    x: ownGoalX(side) + attackDir(side) * 18,
    y: CY,
    vy: 0,
    reach: 0,
    reading: 0,
    targetY: CY,
    holding: 0,
  };
}

const SCREEN_DELAY = 0.07;

/** A body between the puck and the keeper, close enough to hide it. */
export function screened(m: Match, g: Goalie, shooter: number): boolean {
  const { puck } = m;
  return m.skaters.some(
    s =>
      s.active &&
      s.id !== shooter &&
      dist(s.x, s.y, g.x, g.y) < 48 &&
      (s.x - g.x) * attackDir(g.side) > 8 &&
      segmentDistance(s.x, s.y, puck.x, puck.y, g.x, g.y) < 17
  );
}

export function stepGoalie(m: Match, g: Goalie, dt: number): void {
  const { puck } = m;
  const skill = goalieSkill(m, g.side);
  const goalX = ownGoalX(g.side);
  const out = attackDir(g.side);
  const rel = (puck.x - goalX) * out;
  const away = Math.hypot(puck.x - goalX, puck.y - CY);

  const depth = rel < 0 ? 10 : clamp(15 + away * 0.07, 18, 36);
  const wantX = goalX + out * depth;
  g.x += clamp(wantX - g.x, -60 * dt, 60 * dt);

  let target =
    rel < 4
      ? CY + Math.sign(puck.y - CY || 1) * (GOAL_HALF - 13)
      : CY + ((puck.y - CY) * depth * 1.1) / Math.max(depth, rel);
  let top = 104 * skill.speed;
  let reach = 0;

  const shot = puck.shot;
  if (shot && puck.owner < 0 && puck.vx * out < -60) {
    const late =
      (shot.oneTimer ? 0.08 : 0) +
      (screened(m, g, shot.shooter) ? SCREEN_DELAY : 0);
    if (shot.age >= skill.delay + late) {
      const t = (g.x - puck.x) / puck.vx;
      if (t > 0 && t < 1.2) {
        target = puck.y + puck.vy * t;
        top = 190 * skill.speed;
        const gap = target - g.y;
        if (Math.abs(gap) > 7) reach = clamp(gap / 16, -1, 1);
      }
    } else {
      // Not read yet: holding the old angle.
      target = g.targetY;
    }
  }

  g.targetY = clamp(target, CY - GOAL_HALF + 8, CY + GOAL_HALF - 8);
  const gap = g.targetY - g.y;
  const wantV = clamp(gap * 14, -top, top);
  g.vy += clamp(wantV - g.vy, -1500 * dt, 1500 * dt);
  g.y += g.vy * dt;
  g.reach += clamp(
    reach - g.reach,
    -9 * skill.speed * dt,
    9 * skill.speed * dt
  );
}

export function goalieHalves(g: Goalie): { up: number; down: number } {
  return {
    up: BODY_HALF + Math.max(0, -g.reach) * STRETCH,
    down: BODY_HALF + Math.max(0, g.reach) * STRETCH,
  };
}

/** True if a puck at (x, y) is on the goalie's body or pads. */
export function goalieCovers(g: Goalie, x: number, y: number): boolean {
  const { up, down } = goalieHalves(g);
  return (
    segmentDistance(x, y, g.x, g.y - up, g.x, g.y + down) < GOALIE_R + PUCK_R
  );
}

/** Resolve a puck that has reached the goalie: held, or kicked out. */
export function goalieSave(m: Match, g: Goalie): void {
  const { puck } = m;
  const skill = goalieSkill(m, g.side);
  const speed = Math.hypot(puck.vx, puck.vy);
  const out = attackDir(g.side);
  const hold =
    speed < 90 ||
    m.rng() < clamp(skill.control - Math.max(0, speed - 430) / 800, 0.08, 0.85);

  if (puck.shot && !puck.shot.counted) {
    puck.shot.counted = true;
    m.stats[puck.shot.side].shots++;
    m.stats[g.side].saves++;
  }
  m.events.push({
    type: 'save',
    x: puck.x,
    y: puck.y,
    side: g.side,
    held: hold,
  });

  puck.shot = null;
  puck.passTo = -1;
  if (hold) {
    puck.keeper = g.side;
    puck.vx = puck.vy = 0;
    g.holding = 0.75;
    return;
  }
  const kick = Math.max(100, speed * (0.24 + m.rng() * 0.2));
  const spread = clamp((puck.y - g.y) / 14, -1, 1) + (m.rng() - 0.5) * 1.5;
  const angle = clamp(spread, -1.25, 1.25);
  puck.vx = out * Math.cos(angle) * kick;
  puck.vy = Math.sin(angle) * kick;
  puck.x = g.x + out * (GOALIE_R + PUCK_R + 1);
}
