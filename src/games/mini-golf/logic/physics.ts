// The putting simulation. Pure and fixed-step, so a solver, the tests and the
// game all see exactly the same roll.

import type { Hole, Mechanism, Rect, Surface, Vec, Wall } from './types';

export const STEP = 1 / 240;
export const BALL_R = 8;
export const CUP_R = 13;
export const RAIL_R = 7;
export const MAX_SPEED = 720;
/** Faster than this and a dead-centre ball hops the cup. */
export const CAPTURE_SPEED = 215;
const ROLL = 80;
const DRAG = 0.7;
const STOP_SPEED = 5;
const RESTITUTION = 0.72;
const MAX_ROLL_TIME = 22;
const TUNNEL_TIME = 0.5;

const SURFACE_FRICTION: Record<Surface, number> = {
  water: 1,
  sand: 4.5,
  ice: 0.3,
};

export type SimEventKind =
  | 'wall'
  | 'bumper'
  | 'mechanism'
  | 'water'
  | 'sand'
  | 'jump'
  | 'land'
  | 'lip'
  | 'hop'
  | 'sink'
  | 'tunnelIn'
  | 'tunnelOut'
  | 'rest';

export interface SimEvent {
  kind: SimEventKind;
  x: number;
  y: number;
  /** Impact speed, for sound and shake. */
  power: number;
  index?: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rest: boolean;
  sunk: boolean;
  /** Seconds of flight left, and the length of this hop. */
  air: number;
  airTime: number;
  /** Seconds left inside a pipe; -1 when not in one. */
  pipe: number;
  pipeIndex: number;
  pipeSpeed: number;
  overCup: boolean;
  inSand: boolean;
  rolled: number;
  still: number;
  /** Total distance travelled, for the ball's rolling markings. */
  travel: number;
}

export interface Course {
  hole: Hole;
  walls: Wall[];
}

export function compileCourse(hole: Hole): Course {
  const walls: Wall[] = [...(hole.walls ?? [])];
  for (const green of hole.greens) {
    for (let i = 0; i < green.length; i++) {
      walls.push({ a: green[i], b: green[(i + 1) % green.length], r: RAIL_R });
    }
  }
  return { hole, walls };
}

export function newBall(at: Vec): Ball {
  return {
    x: at.x,
    y: at.y,
    vx: 0,
    vy: 0,
    rest: true,
    sunk: false,
    air: 0,
    airTime: 0,
    pipe: -1,
    pipeIndex: 0,
    pipeSpeed: 0,
    overCup: false,
    inSand: false,
    rolled: 0,
    still: 0,
    travel: 0,
  };
}

/** How far a ball struck at `speed` runs on flat felt. */
export function flatReach(speed: number): number {
  return speed / DRAG - (ROLL / (DRAG * DRAG)) * Math.log1p((DRAG * speed) / ROLL);
}

const MAX_REACH = flatReach(MAX_SPEED);

/**
 * Power is distance, not speed: half power runs half as far on the flat, so a
 * player can judge it.
 */
export function speedForPower(power: number): number {
  const wanted = Math.max(0, Math.min(1, power)) * MAX_REACH;
  let lo = 0;
  let hi = MAX_SPEED;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (flatReach(mid) < wanted) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function strike(ball: Ball, angle: number, power: number): void {
  const speed = speedForPower(power);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.rest = false;
  ball.rolled = 0;
  ball.still = 0;
}

export function inPolygon(x: number, y: number, poly: readonly Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

const inRect = (x: number, y: number, r: Rect): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** What the ground at a point is, bridges winning over water. */
export function surfaceAt(hole: Hole, x: number, y: number): Surface | null {
  if (hole.bridges?.some(b => inRect(x, y, b))) return null;
  for (const patch of hole.patches ?? []) {
    if (inPolygon(x, y, patch.poly)) return patch.kind;
  }
  return null;
}

/** The pull of the ground at a point, in px/s². */
export function slopeAt(hole: Hole, x: number, y: number, out: Vec): Vec {
  out.x = 0;
  out.y = 0;
  for (const s of hole.slopes ?? []) {
    if (s.kind === 'ramp') {
      if (inRect(x, y, s.rect)) {
        out.x += s.gx;
        out.y += s.gy;
      }
    } else {
      const dx = x - s.x;
      const dy = y - s.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < s.r) {
        const pull = (s.push * Math.sin((Math.PI * d) / s.r)) / d;
        out.x += dx * pull;
        out.y += dy * pull;
      }
    }
  }
  return out;
}

// ------------------------------------------------------ moving parts ----

const frac = (v: number): number => v - Math.floor(v);

export function sliderAt(m: Extract<Mechanism, { kind: 'slider' }>, t: number): Vec {
  const k = 0.5 - 0.5 * Math.cos(Math.PI * 2 * (t / m.period + (m.phase ?? 0)));
  return {
    x: m.from.x + (m.to.x - m.from.x) * k,
    y: m.from.y + (m.to.y - m.from.y) * k,
  };
}

/** 0 = shut, 1 = wide open. Ramps over a short edge for the drawing. */
export function doorOpening(m: Extract<Mechanism, { kind: 'door' }>, t: number): number {
  const u = frac(t / m.period + (m.phase ?? 0));
  const edge = 0.06;
  if (u < m.open) return Math.min(1, u / edge, (m.open - u) / edge);
  return 0;
}

export const doorIsShut = (m: Extract<Mechanism, { kind: 'door' }>, t: number): boolean =>
  frac(t / m.period + (m.phase ?? 0)) >= m.open;

export function pendulumAt(m: Extract<Mechanism, { kind: 'pendulum' }>, t: number): Vec {
  const a = m.angle + m.swing * Math.sin(Math.PI * 2 * (t / m.period + (m.phase ?? 0)));
  return { x: m.x + Math.cos(a) * m.length, y: m.y + Math.sin(a) * m.length };
}

export const paddleAngle = (
  m: Extract<Mechanism, { kind: 'paddle' }>,
  arm: number,
  t: number
): number => (m.phase ?? 0) + m.speed * t + (arm * Math.PI * 2) / m.arms;

export const TRAIN_CAR_R = 13;
export const TRAIN_SPACING = 31;

export function trackLength(track: readonly Vec[]): number {
  let total = 0;
  for (let i = 0; i < track.length; i++) {
    const a = track[i];
    const b = track[(i + 1) % track.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

/** A point and heading `distance` along a closed track. */
export function trackPoint(
  track: readonly Vec[],
  total: number,
  distance: number
): { x: number; y: number; angle: number } {
  let left = ((distance % total) + total) % total;
  for (let i = 0; i < track.length; i++) {
    const a = track[i];
    const b = track[(i + 1) % track.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len || i === track.length - 1) {
      const k = len > 0 ? left / len : 0;
      return {
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * k,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
    left -= len;
  }
  return { x: track[0].x, y: track[0].y, angle: 0 };
}

const trackLengths = new WeakMap<readonly Vec[], number>();
const lengthOf = (track: readonly Vec[]): number => {
  let v = trackLengths.get(track);
  if (v === undefined) {
    v = trackLength(track);
    trackLengths.set(track, v);
  }
  return v;
};

export function trainCar(
  m: Extract<Mechanism, { kind: 'train' }>,
  car: number,
  t: number
): { x: number; y: number; angle: number } {
  return trackPoint(
    m.track,
    lengthOf(m.track),
    (m.phase ?? 0) + m.speed * t - car * TRAIN_SPACING
  );
}

// ----------------------------------------------------------- contact ----

/**
 * Pushes the ball out of a disc at (px,py) of radius `reach` moving at
 * (sx,sy), and reflects the closing speed. Returns the impact speed.
 */
function bounce(
  ball: Ball,
  px: number,
  py: number,
  reach: number,
  sx: number,
  sy: number,
  restitution: number
): number {
  const dx = ball.x - px;
  const dy = ball.y - py;
  const d2 = dx * dx + dy * dy;
  if (d2 >= reach * reach) return -1;
  const d = Math.sqrt(d2) || 0.001;
  const nx = dx / d;
  const ny = dy / d;
  ball.x = px + nx * reach;
  ball.y = py + ny * reach;
  const closing = (ball.vx - sx) * nx + (ball.vy - sy) * ny;
  if (closing >= 0) return 0;
  ball.vx -= (1 + restitution) * closing * nx;
  ball.vy -= (1 + restitution) * closing * ny;
  return -closing;
}

function closestOnSegment(x: number, y: number, a: Vec, b: Vec, out: Vec): Vec {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2)) : 0;
  out.x = a.x + dx * k;
  out.y = a.y + dy * k;
  return out;
}

const scratch: Vec = { x: 0, y: 0 };
const gravity: Vec = { x: 0, y: 0 };
const tip: Vec = { x: 0, y: 0 };

type Emit = (kind: SimEventKind, power: number, index?: number) => void;

function hitMechanisms(course: Course, ball: Ball, t: number, dt: number, emit: Emit): boolean {
  let onDisc = false;
  const list = course.hole.mechanisms ?? [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    let hit = -1;
    if (m.kind === 'paddle') {
      for (let arm = 0; arm < m.arms; arm++) {
        const a = paddleAngle(m, arm, t);
        tip.x = m.x + Math.cos(a) * m.length;
        tip.y = m.y + Math.sin(a) * m.length;
        const p = closestOnSegment(ball.x, ball.y, m, tip, scratch);
        const along = Math.hypot(p.x - m.x, p.y - m.y);
        hit = Math.max(
          hit,
          bounce(
            ball,
            p.x,
            p.y,
            BALL_R + 5,
            -Math.sin(a) * m.speed * along,
            Math.cos(a) * m.speed * along,
            0.6
          )
        );
      }
    } else if (m.kind === 'slider') {
      const c = sliderAt(m, t);
      const next = sliderAt(m, t + dt);
      const px = Math.max(c.x - m.w / 2, Math.min(c.x + m.w / 2, ball.x));
      const py = Math.max(c.y - m.h / 2, Math.min(c.y + m.h / 2, ball.y));
      const sx = (next.x - c.x) / dt;
      const sy = (next.y - c.y) / dt;
      if (px === ball.x && py === ball.y) {
        // Swallowed by the moving face: leave along the shortest way out.
        const left = ball.x - (c.x - m.w / 2);
        const top = ball.y - (c.y - m.h / 2);
        const wx = Math.min(left, m.w - left);
        const wy = Math.min(top, m.h - top);
        if (wx < wy) ball.x = c.x + (left < m.w / 2 ? -1 : 1) * (m.w / 2 + BALL_R);
        else ball.y = c.y + (top < m.h / 2 ? -1 : 1) * (m.h / 2 + BALL_R);
        ball.vx = sx;
        ball.vy = sy;
        hit = Math.hypot(sx, sy);
      } else {
        hit = bounce(ball, px, py, BALL_R, sx, sy, 0.65);
      }
    } else if (m.kind === 'door') {
      if (doorIsShut(m, t)) {
        const p = closestOnSegment(ball.x, ball.y, m.a, m.b, scratch);
        hit = bounce(ball, p.x, p.y, BALL_R + 5, 0, 0, 0.6);
      }
    } else if (m.kind === 'pendulum') {
      const c = pendulumAt(m, t);
      const next = pendulumAt(m, t + dt);
      hit = bounce(ball, c.x, c.y, BALL_R + m.r, (next.x - c.x) / dt, (next.y - c.y) / dt, 0.7);
    } else if (m.kind === 'train') {
      for (let car = 0; car < m.cars; car++) {
        const c = trainCar(m, car, t);
        hit = Math.max(
          hit,
          bounce(
            ball,
            c.x,
            c.y,
            BALL_R + TRAIN_CAR_R,
            Math.cos(c.angle) * m.speed,
            Math.sin(c.angle) * m.speed,
            0.6
          )
        );
      }
    } else {
      const dx = ball.x - m.x;
      const dy = ball.y - m.y;
      const d = Math.hypot(dx, dy);
      if (d < m.r) {
        onDisc = true;
        const grip = Math.min(1, 2.4 * dt);
        ball.vx += (-dy * m.speed - ball.vx) * grip;
        ball.vy += (dx * m.speed - ball.vy) * grip;
        // A slow outward creep, so nothing rides the disc for ever.
        const out = d > 2 ? 55 / d : 30;
        ball.vx += (d > 2 ? dx * out : out) * dt;
        ball.vy += (d > 2 ? dy * out : 0) * dt;
        ball.rest = false;
      }
    }
    if (hit >= 0) {
      ball.rest = false;
      if (hit > 30) emit('mechanism', hit, i);
    }
  }
  return onDisc;
}

/**
 * Advances the ball by one fixed step at hole time `t`. Events are appended to
 * `events`. A resting ball still gets knocked about by moving parts.
 */
export function stepBall(course: Course, ball: Ball, t: number, events: SimEvent[]): void {
  const dt = STEP;
  if (ball.sunk) return;
  const { hole } = course;
  const emit: Emit = (kind, power, index) =>
    events.push({ kind, x: ball.x, y: ball.y, power, index });

  if (ball.pipe >= 0) {
    ball.pipe -= dt;
    if (ball.pipe <= 0) {
      const pipe = hole.tunnels![ball.pipeIndex];
      const speed = Math.max(
        pipe.minSpeed ?? 150,
        Math.min(pipe.maxSpeed ?? 420, ball.pipeSpeed * 0.85)
      );
      ball.pipe = -1;
      ball.x = pipe.out.x + Math.cos(pipe.angle) * 4;
      ball.y = pipe.out.y + Math.sin(pipe.angle) * 4;
      ball.vx = Math.cos(pipe.angle) * speed;
      ball.vy = Math.sin(pipe.angle) * speed;
      emit('tunnelOut', speed, ball.pipeIndex);
    }
    return;
  }

  if (ball.rest) {
    if (ball.air <= 0) hitMechanisms(course, ball, t, dt, emit);
    return;
  }

  ball.rolled += dt;
  const startX = ball.x;
  const startY = ball.y;
  const flying = ball.air > 0;
  let decel = ROLL;
  let pull = 0;

  if (flying) {
    ball.air -= dt;
    if (ball.air <= 0) {
      ball.air = 0;
      ball.vx *= 0.86;
      ball.vy *= 0.86;
      emit('land', Math.hypot(ball.vx, ball.vy));
    }
  } else {
    const surface = surfaceAt(hole, ball.x, ball.y);
    let drag = DRAG;
    if (surface) {
      decel *= SURFACE_FRICTION[surface];
      if (surface === 'sand') drag *= 3.5;
    }
    if (surface === 'sand' && !ball.inSand) emit('sand', Math.hypot(ball.vx, ball.vy));
    ball.inSand = surface === 'sand';

    slopeAt(hole, ball.x, ball.y, gravity);
    // Sand holds a ball even on a hill.
    if (ball.inSand) {
      gravity.x *= 0.4;
      gravity.y *= 0.4;
    }
    pull = Math.hypot(gravity.x, gravity.y);
    ball.vx += gravity.x * dt;
    ball.vy += gravity.y * dt;

    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      const slowed = Math.max(0, speed - (decel + drag * speed) * dt);
      ball.vx *= slowed / speed;
      ball.vy *= slowed / speed;
    }
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  for (const wall of course.walls) {
    if (flying && wall.low) continue;
    const reach = BALL_R + wall.r;
    // Cheap reject before the projection.
    if (
      ball.x < Math.min(wall.a.x, wall.b.x) - reach ||
      ball.x > Math.max(wall.a.x, wall.b.x) + reach ||
      ball.y < Math.min(wall.a.y, wall.b.y) - reach ||
      ball.y > Math.max(wall.a.y, wall.b.y) + reach
    ) {
      continue;
    }
    const p = closestOnSegment(ball.x, ball.y, wall.a, wall.b, scratch);
    const hit = bounce(ball, p.x, p.y, reach, 0, 0, RESTITUTION);
    if (hit > 25) emit('wall', hit);
  }

  const bumpers = hole.bumpers;
  if (bumpers && !flying) {
    for (let i = 0; i < bumpers.length; i++) {
      const b = bumpers[i];
      const hit = bounce(ball, b.x, b.y, BALL_R + b.r, 0, 0, 0.82);
      if (hit > 0 && b.kick) {
        const speed = Math.hypot(ball.vx, ball.vy);
        const wanted = Math.min(430, Math.max(speed * 1.15, 230));
        if (speed > 0) {
          ball.vx *= wanted / speed;
          ball.vy *= wanted / speed;
        }
      }
      if (hit > 15) emit('bumper', hit, i);
    }
  }

  const onDisc = flying ? false : hitMechanisms(course, ball, t, dt, emit);

  if (ball.air <= 0) {
    if (!flying) {
      for (const jump of hole.jumps ?? []) {
        if (!inRect(ball.x, ball.y, jump.rect)) continue;
        const along = ball.vx * jump.dx + ball.vy * jump.dy;
        if (along >= jump.minSpeed) {
          ball.airTime = ball.air = Math.max(0.28, Math.min(0.5, along / 1100));
          emit('jump', along);
        }
      }
    }
    if (ball.air <= 0) {
      const tunnels = hole.tunnels;
      if (tunnels) {
        for (let i = 0; i < tunnels.length; i++) {
          const mouth = tunnels[i].in;
          if (Math.hypot(ball.x - mouth.x, ball.y - mouth.y) < 15) {
            ball.pipe = TUNNEL_TIME;
            ball.pipeIndex = i;
            ball.pipeSpeed = Math.hypot(ball.vx, ball.vy);
            ball.x = mouth.x;
            ball.y = mouth.y;
            emit('tunnelIn', ball.pipeSpeed, i);
            return;
          }
        }
      }
      if (surfaceAt(hole, ball.x, ball.y) === 'water') {
        ball.rest = true;
        const speed = Math.hypot(ball.vx, ball.vy);
        ball.vx = ball.vy = 0;
        emit('water', speed);
        return;
      }
    }
  }

  if (ball.air <= 0 && cupPull(course, ball, dt, emit)) return;

  ball.travel += Math.hypot(ball.x - startX, ball.y - startY);
  const speed = Math.hypot(ball.vx, ball.vy);
  ball.still = speed < 12 ? ball.still + dt : 0;
  const settled =
    ball.air <= 0 && !onDisc && speed < STOP_SPEED && pull <= decel;
  // A ball trembling against a rail on a hill has stopped as far as anyone cares.
  if (settled || ball.still > 0.6 || ball.rolled > MAX_ROLL_TIME) {
    ball.vx = ball.vy = 0;
    ball.rest = true;
    emit('rest', 0);
  }
}

function cupPull(course: Course, ball: Ball, dt: number, emit: Emit): boolean {
  const cup = course.hole.cup;
  const dx = cup.x - ball.x;
  const dy = cup.y - ball.y;
  const d = Math.hypot(dx, dy);
  const speed = Math.hypot(ball.vx, ball.vy);
  if (d >= CUP_R) {
    ball.overCup = false;
    // A ball hanging on the lip topples in.
    if (d < CUP_R + 4 && speed < 40) {
      ball.vx += (dx / d) * 260 * dt;
      ball.vy += (dy / d) * 260 * dt;
    }
    return false;
  }
  const off = d / CUP_R;
  if (speed <= CAPTURE_SPEED * (1 - off * off * 0.55)) {
    ball.sunk = true;
    ball.rest = true;
    ball.vx = ball.vy = 0;
    emit('sink', speed);
    return true;
  }
  if (!ball.overCup) {
    ball.overCup = true;
    if (off > 0.38) {
      // Lip out: the rim swings the ball round and takes some pace off it.
      const side = Math.sign(ball.vx * dy - ball.vy * dx) || 1;
      const turn = side * Math.min(1.1, 0.35 + off) * Math.min(1, (CAPTURE_SPEED * 1.4) / speed);
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const vx = ball.vx * c - ball.vy * s;
      ball.vy = (ball.vx * s + ball.vy * c) * 0.74;
      ball.vx = vx * 0.74;
      emit('lip', speed);
    } else {
      ball.vx *= 0.86;
      ball.vy *= 0.86;
      ball.airTime = ball.air = 0.1;
      emit('hop', speed);
    }
  }
  return false;
}

/** What a boost pad will do to a putt. */
export interface JumpForecast {
  /** `slow` crosses the pad without leaving it; `splash` ends in the water. */
  kind: 'lands' | 'splash' | 'slow';
  /** Where the ball leaves the pad, or crosses it. */
  from: Vec;
  /** Where the flight comes down, or where it goes in. */
  to: Vec;
}

/**
 * Rolls a copy of the putt far enough to say what the pad does to it, and no
 * further: the rest of the roll stays the player's to judge. Null when the putt
 * never reaches a pad.
 */
export function forecastJump(
  course: Course,
  from: Vec,
  angle: number,
  power: number,
  t0: number
): JumpForecast | null {
  const jumps = course.hole.jumps;
  if (!jumps?.length) return null;
  const ball = newBall(from);
  const events: SimEvent[] = [];
  let t = t0;
  let slow: Vec | null = null;
  let takeoff: Vec | null = null;
  let landing: Vec | null = null;
  strike(ball, angle, power);
  while (!ball.rest && !ball.sunk) {
    stepBall(course, ball, t, events);
    t += STEP;
    for (const e of events) {
      if (e.kind === 'jump') takeoff ??= { x: e.x, y: e.y };
      else if (e.kind === 'land' && takeoff) landing ??= { x: e.x, y: e.y };
      else if (e.kind === 'water') {
        if (takeoff)
          return { kind: 'splash', from: takeoff, to: { x: e.x, y: e.y } };
        return slow && { kind: 'slow', from: slow, to: slow };
      }
    }
    events.length = 0;
    if (!takeoff && ball.air <= 0) {
      const over = jumps.some(
        j =>
          inRect(ball.x, ball.y, j.rect) && ball.vx * j.dx + ball.vy * j.dy > 0
      );
      if (over) slow ??= { x: ball.x, y: ball.y };
    }
  }
  if (takeoff && landing) return { kind: 'lands', from: takeoff, to: landing };
  return slow && { kind: 'slow', from: slow, to: slow };
}

export interface RollResult {
  ball: Ball;
  time: number;
  events: SimEvent[];
}

/** Rolls a struck ball until it stops, sinks or drowns. For bots and tests. */
export function rollOut(course: Course, from: Vec, angle: number, power: number, t0: number): RollResult {
  const ball = newBall(from);
  const events: SimEvent[] = [];
  let t = t0;
  strike(ball, angle, power);
  while (!ball.rest && !ball.sunk) {
    stepBall(course, ball, t, events);
    t += STEP;
  }
  return { ball, time: t, events };
}
