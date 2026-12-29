// How the car handles: weight in the steering, a drift that stores a turbo and
// a nitro tank filled by driving boldly.

import type { Surface } from '../content/stages';
import { CENTRIFUGAL, DRIFT_TIERS, MAX_HP, SPEED, TURBO_SPEED, TURBO_TIME } from './tuning';
import type { DriveInput } from './types';

export interface Player {
  z: number;
  x: number;
  vx: number;
  speed: number;
  drifting: -1 | 0 | 1;
  charge: number;
  turbo: number;
  tier: number;
  nitro: number;
  boosting: boolean;
  hp: number;
  invuln: number;
  /** Seconds left sliding on ice or spinning on a slick. */
  slip: number;
  spin: number;
}

export const freshPlayer = (z = 0): Player => ({
  z,
  x: 0.25,
  vx: 0,
  speed: 180,
  drifting: 0,
  charge: 0,
  turbo: 0,
  tier: 0,
  nitro: 0.5,
  boosting: false,
  hp: MAX_HP,
  invuln: 0,
  slip: 0,
  spin: 0,
});

export interface DriveResult {
  turbo: number;
  boosted: boolean;
}

export const driftTier = (charge: number): number => DRIFT_TIERS.filter(t => charge >= t).length;

export function drive(p: Player, input: DriveInput, curve: number, surface: Surface, dt: number): DriveResult {
  const out: DriveResult = { turbo: 0, boosted: false };
  p.invuln = Math.max(0, p.invuln - dt);
  p.slip = Math.max(0, p.slip - dt);
  p.spin = Math.max(0, p.spin - dt);
  p.turbo = Math.max(0, p.turbo - dt);
  const steer = p.spin > 0 ? 0 : input.steer;

  if (!p.drifting && input.drift && steer !== 0 && p.speed > 220) {
    p.drifting = steer;
    p.charge = 0;
  }
  if (p.drifting) {
    p.charge += dt * (1 + Math.min(1, Math.abs(curve) * 30));
    p.nitro = Math.min(1, p.nitro + dt * 0.07);
    if (!input.drift || p.speed < 200) {
      const tier = driftTier(p.charge);
      if (tier) {
        p.tier = tier;
        p.turbo = TURBO_TIME[tier];
        out.turbo = tier;
      }
      p.drifting = 0;
      p.charge = 0;
    }
  }

  if (input.boost && !p.boosting && p.nitro >= 0.3) {
    p.boosting = true;
    out.boosted = true;
  }
  if (p.boosting) {
    p.nitro = Math.max(0, p.nitro - dt * 0.33);
    if (p.nitro === 0 || input.brake) p.boosting = false;
  }

  const offroad = Math.abs(p.x) > 1;
  let target = input.throttle ? SPEED.throttle : SPEED.cruise;
  if (input.brake) target = SPEED.brake;
  else if (p.drifting) target -= 15;
  if (p.turbo > 0 && !input.brake) target = Math.max(target, TURBO_SPEED[p.tier]);
  if (p.boosting) target = SPEED.nitro;
  if (offroad && !p.boosting) target = Math.min(target, SPEED.shoulder);
  const rate =
    target > p.speed ? (p.boosting ? 520 : p.turbo > 0 ? 420 : 150) : input.brake || offroad ? 340 : 200;
  p.speed = target > p.speed ? Math.min(target, p.speed + rate * dt) : Math.max(target, p.speed - rate * dt);

  const grip = p.slip > 0 ? 2.2 : surface === 'ice' ? 5 : surface === 'water' ? 5.5 : 10;
  const wanted = p.drifting ? steer * 2.2 + p.drifting * 0.35 : steer * 1.8;
  p.vx += (wanted - p.vx) * Math.min(1, (p.drifting ? Math.min(grip, 5) : grip) * dt);
  const pace = p.speed / 400;
  p.x += (p.vx - curve * CENTRIFUGAL * pace * pace * (p.drifting ? 0.45 : 1)) * dt;
  if (p.spin > 0) p.x += Math.sin(p.spin * 14) * 0.6 * dt;
  return out;
}
