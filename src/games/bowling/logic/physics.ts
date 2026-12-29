// Ball and pins. Lane coordinates in inches: x across (right positive), z down
// the lane from the foul line. Fixed step, no randomness inside.

import { BALLS, type BallId } from '../content/balls';
import { POST_R, type Post } from '../content/tricks';
import { HEAD_Z, LANE_HALF, type OilLane } from './oil';

export const STEP = 1 / 480;
export const BALL_R = 4.25;
export const PIN_R = 2.38;
export const PIN_H = 15;
const PIN_MASS = 3.5;
const KICKBACK = 27;
const PIT_Z = 767;
export const GUTTER_X = 25.4;
/** Lateral bite of a fully spun house ball on dry wood, in/s². */
const HOOK_ACCEL = 23;
const HOOK_BUDGET = 1.1;
/** Pin action. Exported so tuning runs can sweep it. */
export const TUNE = {
  /** A knock slower than this only rocks a pin. */
  tip: 30,
  pinBounce: 1.35,
  ballBounce: 1.5,
  slide: 260,
  wall: 0.2,
  /** Weight the ball brings to a collision, so it drives through. */
  drive: 1,
  /** How far a falling pin's side reaches, as a share of its width. */
  reach: 0.9,
};

export const SPEED_MIN = 235;
export const SPEED_MAX = 372;
/** Release speed for a meter reading of 0..1, for a given ball. */
export const releaseSpeed = (power: number, ball: BallId): number =>
  (SPEED_MIN + (SPEED_MAX - SPEED_MIN) * Math.max(0, Math.min(1, power))) * BALLS[ball].pace;
export const mph = (inchesPerSecond: number): number => inchesPerSecond / 17.6;
/** Aim spot: the row of arrows 15 feet down the lane. */
export const ARROW_Z = 180;

export interface Throw {
  /** Where the ball leaves the hand. */
  stance: number;
  /** Where it should cross the arrows. */
  target: number;
  /** -5 (bends right) .. 5 (bends left). */
  hook: number;
  power: number;
}

export interface Ball {
  id: BallId;
  x: number;
  z: number;
  vx: number;
  vz: number;
  spin: number;
  /** Hook still to be spent. */
  bite: number;
  gutter: boolean;
  done: boolean;
  /** Distance rolled, for the spinning markings. */
  travel: number;
}

export type PinStatus = 'standing' | 'falling' | 'down' | 'gone';

export interface Pin {
  number: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  status: PinStatus;
  /** 0 upright .. PI/2 flat. */
  tilt: number;
  tiltRate: number;
  /** Direction the pin lies in, on the deck. */
  dir: number;
  /** Spin about the vertical once down. */
  yaw: number;
  /** Rocking after a soft knock, seconds left. */
  wobble: number;
}

export type HitKind = 'ball-pin' | 'pin-pin' | 'gutter' | 'wall' | 'rock' | 'post';

export interface Hit {
  kind: HitKind;
  x: number;
  z: number;
  power: number;
}

/** Spot for pin 1..10. */
export function pinSpot(number: number): { x: number; z: number } {
  const rows = [[1], [2, 3], [4, 5, 6], [7, 8, 9, 10]];
  for (let r = 0; r < rows.length; r++) {
    const i = rows[r].indexOf(number);
    if (i >= 0) return { x: (i - r / 2) * 12, z: HEAD_Z + r * 10.392 };
  }
  throw new Error(`No pin ${number}`);
}

export const ALL_PINS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Fresh pins on their spots; `jitter` is the pinsetter's small imprecision. */
export function rack(numbers: readonly number[], jitter?: () => number): Pin[] {
  return numbers.map(number => {
    const spot = pinSpot(number);
    const j = jitter ? () => (jitter() - 0.5) * 0.3 : () => 0;
    return {
      number,
      x: spot.x + j(),
      z: spot.z + j(),
      vx: 0,
      vz: 0,
      status: 'standing',
      tilt: 0,
      tiltRate: 0,
      dir: 0,
      yaw: 0,
      wobble: 0,
    };
  });
}

export function launch(t: Throw, id: BallId): Ball {
  const speed = releaseSpeed(t.power, id);
  const dx = t.target - t.stance;
  const d = Math.hypot(dx, ARROW_Z);
  return {
    id,
    x: t.stance,
    z: 0,
    vx: (speed * dx) / d,
    vz: (speed * ARROW_Z) / d,
    spin: Math.max(-5, Math.min(5, t.hook)) / 5,
    bite: HOOK_BUDGET * BALLS[id].skid,
    gutter: false,
    done: false,
    travel: 0,
  };
}

export function stepBall(ball: Ball, oil: OilLane, hits: Hit[], posts: readonly Post[] = []): void {
  if (ball.done) return;
  const dt = STEP;
  if (!ball.gutter && ball.z < PIT_Z) {
    const spec = BALLS[ball.id];
    const slick = oil.at(ball.x, ball.z);
    const grip = spec.grip + (1 - slick) * (1 - spec.grip);
    if (ball.bite > 0 && ball.z < HEAD_Z - 6) {
      ball.vx -= ball.spin * spec.hook * HOOK_ACCEL * grip * dt;
      ball.bite -= grip * dt;
    }
    ball.vz -= (3 + grip * 17) * dt;
  }
  ball.x += ball.vx * dt;
  ball.z += ball.vz * dt;
  ball.travel += Math.hypot(ball.vx, ball.vz) * dt;
  if (!ball.gutter) bouncePosts(ball, posts, hits);
  if (!ball.gutter && ball.z < HEAD_Z - 4 && Math.abs(ball.x) > LANE_HALF) {
    ball.gutter = true;
    ball.x = Math.sign(ball.x) * GUTTER_X;
    ball.vx = 0;
    hits.push({ kind: 'gutter', x: ball.x, z: ball.z, power: ball.vz });
  }
  // Past the deck the gutter carries nothing back onto it.
  if (!ball.gutter && ball.z >= HEAD_Z - 4 && Math.abs(ball.x) > KICKBACK - BALL_R) {
    ball.x = Math.sign(ball.x) * (KICKBACK - BALL_R);
    ball.vx *= -0.2;
  }
  if (ball.z > PIT_Z + 8 || ball.vz < 20) ball.done = true;
}

function bouncePosts(ball: Ball, posts: readonly Post[], hits: Hit[]): void {
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dz = ball.z - post.z;
    const reach = BALL_R + POST_R;
    const d2 = dx * dx + dz * dz;
    if (d2 >= reach * reach || d2 === 0) continue;
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const nz = dz / d;
    ball.x = post.x + nx * reach;
    ball.z = post.z + nz * reach;
    const closing = ball.vx * nx + ball.vz * nz;
    if (closing < 0) {
      ball.vx -= 1.5 * closing * nx;
      ball.vz -= 1.5 * closing * nz;
      hits.push({ kind: 'post', x: ball.x, z: ball.z, power: -closing });
    }
  }
}

// ---------------------------------------------------------------- pins ----

export const isDown = (pin: Pin): boolean => pin.status !== 'standing';

const lieLength = (pin: Pin): number => (pin.status === 'standing' ? 0 : PIN_H * Math.sin(pin.tilt));

/** Closest point on a pin's footprint to (x, z), as a fraction along it. */
function nearest(pin: Pin, x: number, z: number): { x: number; z: number; k: number } {
  const len = lieLength(pin);
  if (len < 0.01) return { x: pin.x, z: pin.z, k: 0 };
  const ux = Math.cos(pin.dir);
  const uz = Math.sin(pin.dir);
  const k = Math.max(0, Math.min(1, ((x - pin.x) * ux + (z - pin.z) * uz) / len));
  return { x: pin.x + ux * len * k, z: pin.z + uz * len * k, k };
}

/** Knock a standing pin over in the direction it was pushed. */
function topple(pin: Pin, speed: number): void {
  if (pin.status !== 'standing') return;
  const v = Math.hypot(pin.vx, pin.vz);
  if (speed >= TUNE.tip) {
    pin.status = 'falling';
    pin.dir = v > 0 ? Math.atan2(pin.vz, pin.vx) : Math.PI / 2;
    pin.tilt = 0.08;
    pin.tiltRate = Math.min(14, speed / 9);
  } else if (speed > 1.5) {
    pin.wobble = Math.min(1.1, speed / 7);
  }
}

/** Impulse along (nx,nz), from the point on body A, into pin B and back. */
function collidePins(a: Pin, b: Pin, hits: Hit[]): void {
  // Sample points along A against B's footprint.
  const lenA = lieLength(a);
  const samples = lenA > 3 ? 4 : 1;
  for (let s = 0; s < samples; s++) {
    const k = samples === 1 ? 0 : s / (samples - 1);
    const ax = a.x + Math.cos(a.dir) * lenA * k;
    const az = a.z + Math.sin(a.dir) * lenA * k;
    const p = nearest(b, ax, az);
    const dx = p.x - ax;
    const dz = p.z - az;
    const d2 = dx * dx + dz * dz;
    const reach = PIN_R * 2 * (lenA > 3 || p.k > 0 ? TUNE.reach : 1);
    if (d2 >= reach * reach || d2 === 0) continue;
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const nz = dz / d;
    const push = (reach - d) / 2;
    a.x -= nx * push;
    a.z -= nz * push;
    b.x += nx * push;
    b.z += nz * push;
    // Lever arms about each pin's middle, for spin.
    const lenB = lieLength(b);
    const armA = (k - 0.4) * lenA;
    const armB = (p.k - 0.4) * lenB;
    const vax = a.vx - Math.sin(a.dir) * a.yaw * armA;
    const vaz = a.vz + Math.cos(a.dir) * a.yaw * armA;
    const vbx = b.vx - Math.sin(b.dir) * b.yaw * armB;
    const vbz = b.vz + Math.cos(b.dir) * b.yaw * armB;
    const closing = (vax - vbx) * nx + (vaz - vbz) * nz;
    if (closing <= 0) continue;
    const j = (TUNE.pinBounce * closing) / (2 / PIN_MASS);
    a.vx -= (j * nx) / PIN_MASS;
    a.vz -= (j * nz) / PIN_MASS;
    b.vx += (j * nx) / PIN_MASS;
    b.vz += (j * nz) / PIN_MASS;
    const inertia = (PIN_MASS * PIN_H * PIN_H) / 12;
    if (lenA > 1) a.yaw -= (armA * (Math.cos(a.dir) * nz - Math.sin(a.dir) * nx) * j) / inertia;
    if (lenB > 1) b.yaw += (armB * (Math.cos(b.dir) * nz - Math.sin(b.dir) * nx) * j) / inertia;
    const speed = j / PIN_MASS;
    topple(a, speed);
    topple(b, speed);
    if (speed > 14) hits.push({ kind: 'pin-pin', x: p.x, z: p.z, power: speed });
  }
}

function collideBall(ball: Ball, pin: Pin, hits: Hit[]): void {
  if (ball.gutter || ball.done) return;
  const p = nearest(pin, ball.x, ball.z);
  const dx = p.x - ball.x;
  const dz = p.z - ball.z;
  const reach = BALL_R + PIN_R;
  const d2 = dx * dx + dz * dz;
  if (d2 >= reach * reach || d2 === 0) return;
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const nz = dz / d;
  pin.x += nx * (reach - d);
  pin.z += nz * (reach - d);
  const closing = (ball.vx - pin.vx) * nx + (ball.vz - pin.vz) * nz;
  if (closing <= 0) return;
  const mass = BALLS[ball.id].pounds * TUNE.drive;
  const j = (TUNE.ballBounce * closing) / (1 / mass + 1 / PIN_MASS);
  ball.vx -= (j * nx) / mass;
  ball.vz -= (j * nz) / mass;
  pin.vx += (j * nx) / PIN_MASS;
  pin.vz += (j * nz) / PIN_MASS;
  const len = lieLength(pin);
  if (len > 1) {
    const arm = (p.k - 0.4) * len;
    pin.yaw += (arm * (Math.cos(pin.dir) * nz - Math.sin(pin.dir) * nx) * j) / ((PIN_MASS * PIN_H * PIN_H) / 12);
  }
  const speed = j / PIN_MASS;
  topple(pin, speed);
  if (speed > 6) hits.push({ kind: 'ball-pin', x: p.x, z: p.z, power: speed });
}

function movePin(pin: Pin, hits: Hit[]): void {
  const dt = STEP;
  if (pin.status === 'gone') return;
  if (pin.wobble > 0) pin.wobble = Math.max(0, pin.wobble - dt);
  if (pin.status === 'falling') {
    pin.tiltRate += 34 * Math.sin(pin.tilt + 0.1) * dt;
    pin.tilt += pin.tiltRate * dt;
    if (pin.tilt >= Math.PI / 2) {
      pin.tilt = Math.PI / 2;
      pin.status = 'down';
      if (pin.tiltRate > 3) hits.push({ kind: 'rock', x: pin.x, z: pin.z, power: pin.tiltRate * 4 });
    }
  }
  const speed = Math.hypot(pin.vx, pin.vz);
  if (speed > 0) {
    const friction = pin.status === 'standing' ? 190 : pin.status === 'falling' ? 40 : TUNE.slide;
    const slowed = Math.max(0, speed - friction * dt);
    pin.vx *= slowed / speed;
    pin.vz *= slowed / speed;
  }
  pin.x += pin.vx * dt;
  pin.z += pin.vz * dt;
  if (pin.yaw) {
    pin.dir += pin.yaw * dt;
    pin.yaw *= Math.exp(-2.2 * dt);
  }
  // Side boards throw pins back across the deck.
  const reach = KICKBACK - PIN_R;
  if (Math.abs(pin.x) > reach) {
    pin.x = Math.sign(pin.x) * reach;
    if (pin.vx * Math.sign(pin.x) > 0) {
      if (Math.abs(pin.vx) > 30) hits.push({ kind: 'wall', x: pin.x, z: pin.z, power: Math.abs(pin.vx) });
      pin.vx *= -TUNE.wall;
      pin.yaw *= -0.6;
    }
  }
  // A pin shoved off the deck into the gutter has fallen.
  if (pin.status === 'standing' && Math.abs(pin.x) > LANE_HALF + 1.5) topple(pin, TUNE.tip);
  if (pin.z > PIT_Z || pin.z < 660) {
    pin.status = 'gone';
    pin.vx = pin.vz = 0;
  }
}

export function stepPins(ball: Ball | null, pins: Pin[], hits: Hit[]): void {
  for (const pin of pins) movePin(pin, hits);
  if (ball && ball.z > 690) {
    for (const pin of pins) if (pin.status !== 'gone') collideBall(ball, pin, hits);
  }
  for (let i = 0; i < pins.length; i++) {
    const a = pins[i];
    if (a.status === 'gone') continue;
    for (let j = i + 1; j < pins.length; j++) {
      const b = pins[j];
      if (b.status === 'gone') continue;
      const moving = a.vx || a.vz || a.yaw || b.vx || b.vz || b.yaw || a.status === 'falling' || b.status === 'falling';
      if (!moving) continue;
      if (Math.abs(a.x - b.x) > PIN_H * 2 || Math.abs(a.z - b.z) > PIN_H * 2) continue;
      // Let the longer footprint be sampled against the other.
      if (lieLength(a) >= lieLength(b)) collidePins(a, b, hits);
      else collidePins(b, a, hits);
    }
  }
}

export const pinsSettled = (pins: readonly Pin[]): boolean =>
  pins.every(p => p.status === 'gone' || (p.status !== 'falling' && Math.hypot(p.vx, p.vz) < 2 && Math.abs(p.yaw) < 0.6));

/** A ball on its way: stepped by the game, and by `simulate` to the same end. */
export interface Delivery {
  ball: Ball;
  pins: Pin[];
  time: number;
  /** Seconds since the ball left play. */
  after: number;
  over: boolean;
}

export const deliver = (t: Throw, id: BallId, pins: Pin[]): Delivery => ({
  ball: launch(t, id),
  pins,
  time: 0,
  after: 0,
  over: false,
});

/** One fixed step. Appends what was struck to `hits`. */
export function stepDelivery(d: Delivery, oil: OilLane, posts: readonly Post[], hits: Hit[]): void {
  if (d.over) return;
  stepBall(d.ball, oil, hits, posts);
  stepPins(d.ball, d.pins, hits);
  d.time += STEP;
  if (d.ball.done) {
    d.after += STEP;
    if ((d.after > 0.2 && pinsSettled(d.pins)) || d.after > 2.5) d.over = true;
  }
  if (d.time >= 9) d.over = true;
}

export interface ShotResult {
  /** Numbers of the pins knocked over. */
  felled: number[];
  standing: number[];
  gutter: boolean;
  ball: Ball;
}

export const deliveryResult = (d: Delivery): ShotResult => ({
  felled: d.pins.filter(isDown).map(p => p.number),
  standing: d.pins.filter(p => !isDown(p)).map(p => p.number),
  gutter: d.ball.gutter,
  ball: d.ball,
});

/** Rolls a ball at a rack to the end. For bots and tests. */
export function simulate(
  t: Throw,
  id: BallId,
  pins: Pin[],
  oil: OilLane,
  posts: readonly Post[] = []
): ShotResult {
  const d = deliver(t, id, pins);
  const hits: Hit[] = [];
  while (!d.over) {
    stepDelivery(d, oil, posts, hits);
    hits.length = 0;
  }
  return deliveryResult(d);
}
