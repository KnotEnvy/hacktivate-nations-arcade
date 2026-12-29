// Where a target is at a given moment. Pure, so a shot with travel time can
// ask where the target will be when it arrives.

import type { Pose, Rail, Spinner, Target } from './types';

const POPUP_RISE = 0.14;

export interface Movers {
  rails: Rail[];
  spinners: Spinner[];
  /** The drill time the rails and spinners currently describe. */
  now: number;
}

export function poseOf(target: Target, movers: Movers, time: number): Pose {
  const pose: Pose = {
    x: 0,
    y: 0,
    tilt: 0,
    up: 1,
    visible: !target.gone && time >= target.born && time < target.dies,
  };
  const m = target.motion;
  const age = time - target.born;
  switch (m.type) {
    case 'fixed':
      pose.x = m.x;
      pose.y = m.y;
      break;
    case 'rail': {
      const rail = movers.rails[m.rail];
      const dist =
        rail.travelled + Math.abs(rail.speed) * (time - movers.now) - m.d0;
      pose.x = m.x0 + Math.sign(rail.speed) * dist;
      pose.y = m.y;
      pose.visible &&= pose.x > -40 && pose.x < 840;
      break;
    }
    case 'popup': {
      const left = target.dies - time;
      pose.up = Math.max(0, Math.min(1, age / POPUP_RISE, left / POPUP_RISE));
      pose.x = m.x;
      pose.y = m.y + (1 - pose.up) * m.rise;
      pose.visible &&= pose.up > 0.45;
      break;
    }
    case 'swing': {
      const a = m.amp * Math.sin((time / m.period) * Math.PI * 2 + m.phase);
      pose.tilt = -a;
      pose.x = m.px + Math.sin(a) * m.len;
      pose.y = m.py + Math.cos(a) * m.len;
      break;
    }
    case 'arc':
      pose.x = m.x0 + m.vx * age;
      pose.y = m.y0 + m.vy * age + 0.5 * m.g * age * age;
      pose.tilt = age * 7 * Math.sign(m.vx || 1);
      pose.visible &&= pose.y < 500 && pose.x > -30 && pose.x < 830;
      break;
    case 'orbit': {
      const s = movers.spinners[m.spinner];
      const a = s.angle + s.omega * (time - movers.now) + m.a0;
      pose.x = s.cx + Math.cos(a) * m.r;
      pose.y = s.cy + Math.sin(a) * m.r;
      break;
    }
    case 'drift': {
      const a = (time / m.period) * Math.PI * 2 + m.phase;
      pose.x = m.x + Math.sin(a) * m.ax;
      pose.y = m.y + Math.sin(a * 2) * m.ay;
      pose.tilt = Math.cos(a) * 0.15;
      break;
    }
  }
  if (target.shutter) {
    const s = target.shutter;
    const t = (((time + s.phase) % s.period) + s.period) % s.period;
    // `up` doubles as the shutter opening, 0 closed to 1 open.
    pose.up = Math.max(0, Math.min(1, t / 0.15, (s.open - t) / 0.15));
    pose.visible &&= t < s.open;
  }
  return pose;
}

/** Half-width and half-height of the part of a target that can be struck. */
export function extents(target: Target): { rx: number; ry: number } {
  const r = target.r;
  switch (target.kind) {
    case 'bottle':
      return { rx: r * 0.68, ry: r * 1.25 };
    case 'duck':
      return { rx: r * 1.18, ry: r * 0.95 };
    case 'clay':
      return { rx: r * 1.25, ry: r * 0.8 };
    case 'rope':
      return { rx: r * 0.7, ry: r * 1.05 };
    default:
      return { rx: r, ry: r };
  }
}
