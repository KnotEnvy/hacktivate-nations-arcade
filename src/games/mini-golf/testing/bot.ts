// A putting bot: searches angle, power and waiting time with the real physics.

import {
  BALL_R,
  RAIL_R,
  STEP,
  compileCourse,
  newBall,
  rollOut,
  stepBall,
  surfaceAt,
  type Course,
  type SimEvent,
} from '../logic/physics';
import type { Hole, Vec } from '../logic/types';

export interface Shot {
  /** Degrees. */
  angle: number;
  /** 0..100. */
  power: number;
  /** Seconds waited after the previous ball came to rest. */
  wait: number;
}

const CELL = 10;

/** Walking distance to the cup, around rails: how the bot judges a lie. */
export function distanceField(course: Course): (p: Vec) => number {
  const w = 80;
  const h = 60;
  const blocked = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = i * CELL + 5;
      const y = j * CELL + 5;
      const hit = course.walls.some(wall => {
        const dx = wall.b.x - wall.a.x;
        const dy = wall.b.y - wall.a.y;
        const k = Math.max(0, Math.min(1, ((x - wall.a.x) * dx + (y - wall.a.y) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(x - wall.a.x - dx * k, y - wall.a.y - dy * k) < wall.r + BALL_R - 3;
      });
      if (hit || surfaceAt(course.hole, x, y) === 'water') blocked[j * w + i] = 1;
    }
  }
  const dist = new Float64Array(w * h).fill(1e9);
  const at = (p: Vec) => Math.floor(p.y / CELL) * w + Math.floor(p.x / CELL);
  const queue = [at(course.hole.cup)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    const cx = c % w;
    const cy = (c - cx) / w;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const nx = cx + ox;
      const ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      const d = dist[c] + (ox && oy ? 1.414 : 1) * CELL;
      if (!blocked[n] && d < dist[n]) {
        dist[n] = d;
        queue.push(n);
      }
    }
  }
  return p => dist[at(p)] ?? 1e9;
}

interface Node {
  at: Vec;
  t: number;
  shots: Shot[];
  cost: number;
}

/** Lets the clock run while the ball waits on the felt. Null if it gets knocked. */
function idle(course: Course, at: Vec, from: number, seconds: number): number | null {
  const ball = newBall(at);
  const events: SimEvent[] = [];
  let t = from;
  const end = from + seconds;
  while (t < end - STEP / 2) {
    stepBall(course, ball, t, events);
    t += STEP;
    if (!ball.rest) return null;
  }
  return t;
}

export interface SolveOptions {
  maxStrokes: number;
  beam?: number;
  angleStep?: number;
  powerStep?: number;
  waits?: number[];
}

export function solve(hole: Hole, options: SolveOptions): Shot[] | null {
  const course = compileCourse(hole);
  const toCup = distanceField(course);
  const { maxStrokes, beam = 5, angleStep = 3, powerStep = 4 } = options;
  const moving = (hole.mechanisms?.length ?? 0) > 0;
  const waits = options.waits ?? (moving ? [0.5, 1.3, 2.1, 2.9] : [0.5]);
  let frontier: Node[] = [{ at: hole.tee, t: 0, shots: [], cost: toCup(hole.tee) }];
  for (let stroke = 1; stroke <= maxStrokes; stroke++) {
    const found: Node[] = [];
    for (const node of frontier) {
      for (const wait of waits) {
        const t0 = idle(course, node.at, node.t, wait);
        if (t0 === null) continue;
        for (let angle = 0; angle < 360; angle += angleStep) {
          for (let power = 8; power <= 100; power += powerStep) {
            const roll = rollOut(course, node.at, (angle * Math.PI) / 180, power / 100, t0);
            const shot = { angle, power, wait };
            if (roll.ball.sunk) return [...node.shots, shot];
            if (roll.events.some(e => e.kind === 'water')) continue;
            const at = { x: roll.ball.x, y: roll.ball.y };
            const cost = toCup(at) + (surfaceAt(hole, at.x, at.y) === 'sand' ? 60 : 0);
            found.push({ at, t: roll.time, shots: [...node.shots, shot], cost });
          }
        }
      }
    }
    found.sort((a, b) => a.cost - b.cost);
    const next: Node[] = [];
    for (const node of found) {
      if (next.every(n => Math.hypot(n.at.x - node.at.x, n.at.y - node.at.y) > 40)) next.push(node);
      if (next.length >= beam) break;
    }
    frontier = next;
  }
  return null;
}

/** Replays a solution; returns strokes taken to hole out, or null. */
export function replay(hole: Hole, shots: Shot[]): number | null {
  const course = compileCourse(hole);
  let at = hole.tee;
  let t = 0;
  for (let i = 0; i < shots.length; i++) {
    const t0 = idle(course, at, t, shots[i].wait);
    if (t0 === null) return null;
    const roll = rollOut(course, at, (shots[i].angle * Math.PI) / 180, shots[i].power / 100, t0);
    if (roll.ball.sunk) return i + 1;
    if (roll.events.some(e => e.kind === 'water')) return null;
    at = { x: roll.ball.x, y: roll.ball.y };
    t = roll.time;
  }
  return null;
}

export const RAIL = RAIL_R;
