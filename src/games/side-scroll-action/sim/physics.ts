import {
  CORNER_NUDGE,
  DASH_STEP_UP,
  STEP_UP,
} from '../core/constants';
import type { Ledge, Solid, StageDef } from '../content/stageTypes';
import type { Rect, World } from './types';

/** Seconds a crumbling ledge holds after the first footfall, then stays gone. */
export const CRUMBLE_HOLD = 0.7;
export const CRUMBLE_GONE = 3;

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Box for a body whose position is the middle of its feet. */
export const bodyRect = (b: {
  x: number;
  y: number;
  w: number;
  h: number;
}): Rect => ({ x: b.x - b.w / 2, y: b.y - b.h, w: b.w, h: b.h });

export const moverPos = (
  m: { x: number; y: number; dx: number; dy: number; period: number; phase: number },
  time: number
): { x: number; y: number } => {
  const s = Math.sin((time / m.period + m.phase) * Math.PI * 2);
  return { x: m.x + m.dx * s, y: m.y + m.dy * s };
};

export const crumbleGone = (world: World, id: string): boolean => {
  const c = world.crumbles.find(entry => entry.id === id);
  return Boolean(c && c.t >= CRUMBLE_HOLD);
};

export interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
}

/** Every one-way surface as it stands right now. */
export function platforms(stage: StageDef, world: World): Platform[] {
  const out: Platform[] = [];
  for (const l of stage.ledges as Ledge[]) {
    if (l.crumbles && crumbleGone(world, l.id)) continue;
    out.push(l);
  }
  for (const m of stage.movers) {
    const p = moverPos(m, world.time);
    out.push({ id: m.id, x: p.x, y: p.y, w: m.w });
  }
  return out;
}

/** Arena gates act as walls while a boss is alive. */
export function walls(stage: StageDef, world: World): Rect[] {
  if (!world.lock) return [];
  return [
    { x: world.lock.x0 - 40, y: -400, w: 40, h: stage.height + 800 },
    { x: world.lock.x1, y: -400, w: 40, h: stage.height + 800 },
  ];
}

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  onGround: boolean;
  groundId: string | null;
}

export interface MoveOptions {
  /** One-way surface to fall through. */
  ignore: string | null;
  dashing: boolean;
}

export interface MoveResult {
  landed: boolean;
  hitWall: boolean;
  hitHead: boolean;
  /** The solid landed on, for belts. */
  solid: Solid | null;
}

const blocking = (
  stage: StageDef,
  world: World,
  rect: Rect
): Rect | null => {
  for (const s of stage.solids) if (overlaps(rect, s)) return s;
  for (const s of walls(stage, world)) if (overlaps(rect, s)) return s;
  return null;
};

export const isClear = (stage: StageDef, world: World, rect: Rect): boolean =>
  blocking(stage, world, rect) === null;

/**
 * Moves a body by its velocity: walls stop it, small lips are stepped up, head
 * corners are slid past, and one-way surfaces only catch from above.
 */
export function moveBody(
  stage: StageDef,
  world: World,
  body: Body,
  dt: number,
  options: MoveOptions
): MoveResult {
  const result: MoveResult = {
    landed: false,
    hitWall: false,
    hitHead: false,
    solid: null,
  };

  // Horizontal.
  body.x += body.vx * dt;
  let rect = bodyRect(body);
  let hit = blocking(stage, world, rect);
  if (hit) {
    const lip = body.y - hit.y;
    const allow = options.dashing ? DASH_STEP_UP : STEP_UP;
    const raised = { ...rect, y: hit.y - body.h - 0.01 };
    if (
      lip > 0 &&
      lip <= allow &&
      (body.onGround || body.vy >= 0 || options.dashing) &&
      !blocking(stage, world, raised)
    ) {
      body.y = hit.y;
    } else {
      body.x = body.vx > 0 ? hit.x - body.w / 2 : hit.x + hit.w + body.w / 2;
      body.vx = 0;
      result.hitWall = true;
    }
  }

  // Vertical.
  const prevY = body.y;
  body.y += body.vy * dt;
  body.onGround = false;
  const previousGround = body.groundId;
  body.groundId = null;
  rect = bodyRect(body);
  hit = blocking(stage, world, rect);

  if (hit && body.vy < 0) {
    // Corner correction: slide around a lip we only clipped.
    const overLeft = rect.x + rect.w - hit.x;
    const overRight = hit.x + hit.w - rect.x;
    if (overLeft > 0 && overLeft <= CORNER_NUDGE) {
      const moved = { ...rect, x: rect.x - overLeft - 0.01 };
      if (!blocking(stage, world, moved)) {
        body.x -= overLeft + 0.01;
        hit = null;
      }
    } else if (overRight > 0 && overRight <= CORNER_NUDGE) {
      const moved = { ...rect, x: rect.x + overRight + 0.01 };
      if (!blocking(stage, world, moved)) {
        body.x += overRight + 0.01;
        hit = null;
      }
    }
    if (hit) {
      body.y = hit.y + hit.h + body.h;
      body.vy = 0;
      result.hitHead = true;
    }
  } else if (hit) {
    body.y = hit.y;
    body.vy = 0;
    body.onGround = true;
    result.landed = true;
    result.solid = hit as Solid;
  }

  if (!body.onGround && body.vy >= 0) {
    const left = body.x - body.w / 2;
    const right = body.x + body.w / 2;
    for (const p of platforms(stage, world)) {
      if (p.id === options.ignore) continue;
      if (right <= p.x || left >= p.x + p.w) continue;
      // A rising platform may have moved up into the feet this step.
      const slack = previousGround === p.id ? 8 : 0.5;
      if (prevY <= p.y + slack && body.y >= p.y) {
        body.y = p.y;
        body.vy = 0;
        body.onGround = true;
        body.groundId = p.id;
        result.landed = true;
        break;
      }
    }
  }
  return result;
}

/** How far a ride carried its passenger during the last step. */
export function moverDelta(
  stage: StageDef,
  id: string,
  time: number,
  dt: number
): { x: number; y: number } | null {
  const m = stage.movers.find(entry => entry.id === id);
  if (!m) return null;
  const a = moverPos(m, time - dt);
  const b = moverPos(m, time);
  return { x: b.x - a.x, y: b.y - a.y };
}
