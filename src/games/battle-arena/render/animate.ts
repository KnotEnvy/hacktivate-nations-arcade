// Turns a fighter's state into a pose, a facing and a height off the floor.

import { getPlayerSettings } from '@/lib/playerSettings';
import { KITS } from '../content/fighters';
import { startupOf } from '../sim/fighter';
import { angleDiff, clamp, easeInOut, easeOut, lerp } from '../sim/math';
import type { Fighter } from '../sim/types';
import {
  blend,
  CHEST,
  copyPose,
  FL,
  FR,
  HEAD,
  HIP,
  HL,
  HR,
  pose,
  tumble,
  WL,
  WR,
  type Pose,
} from './pose';
import { POSES } from './poses';

export interface Stance {
  face: number;
  /** Height off the floor. */
  lift: number;
  /** How far the chain weight or a lunge extends the right weapon. */
  extend: number;
  lying: boolean;
}

const HURT = pose({
  hip: [-2, 0, 19],
  chest: [-9, 0, 33],
  head: [-13, 0, 47],
  hr: [-5, 20, 34],
  hl: [-5, -20, 34],
  fr: [8, 8, 2],
  fl: [-6, -9, 2],
  wr: [-0.3, 0.8, 0.5],
  wl: [-0.3, -0.8, 0.5],
});
const LYING = pose({
  hip: [-3, 0, 5],
  chest: [-18, 0, 5],
  head: [-33, 0, 7],
  hr: [-20, 21, 3],
  hl: [-23, -19, 3],
  fr: [18, 9, 3],
  fl: [13, -11, 7],
  wr: [0.2, 0.98, 0],
  wl: [0.2, -0.98, 0],
});
const TUCK = pose({
  hip: [-2, 0, 15],
  chest: [5, 0, 24],
  head: [11, 0, 30],
  hr: [10, 9, 16],
  hl: [10, -9, 16],
  fr: [6, 6, 7],
  fl: [2, -6, 7],
  wr: [-0.7, 0.3, 0.6],
  wl: [-0.7, -0.3, 0.6],
});

function add(p: Pose, at: number, f: number, r: number, z: number): void {
  p[at] += f;
  p[at + 1] += r;
  p[at + 2] += z;
}

function walk(out: Pose, f: Fighter, phase: number, time: number): void {
  const set = POSES[f.kind];
  copyPose(out, set.idle);
  const speed = Math.hypot(f.vx, f.vy);
  if (speed < 24) {
    const breath = Math.sin(time * 3 + f.id * 1.7);
    add(out, CHEST, 0, 0, breath * 0.8);
    add(out, HEAD, 0, 0, breath * 1.1);
    add(out, HR, 0, 0, breath * 0.9);
    add(out, HL, 0, 0, breath * 0.9);
    return;
  }
  // Stride along the direction of travel, even while strafing.
  const rel = angleDiff(Math.atan2(f.vy, f.vx), f.face);
  const along = Math.cos(rel);
  const across = Math.sin(rel);
  const swing = Math.sin(phase) * 13;
  const rise = Math.cos(phase);
  add(out, FR, along * swing, across * swing * 0.6, Math.max(0, rise) * 8);
  add(out, FL, -along * swing, -across * swing * 0.6, Math.max(0, -rise) * 8);
  const bob = Math.abs(rise) * 1.8;
  add(out, HIP, 0, 0, bob - 1);
  add(out, CHEST, along * 5, across * 3, bob - 1);
  add(out, HEAD, along * 7, across * 4, bob - 1);
  const arms = f.kind === 'brugg' || f.kind === 'oryx' ? 1.5 : 6;
  add(out, HR, -along * Math.sin(phase) * arms, 0, bob * 0.6);
  add(out, HL, along * Math.sin(phase) * arms, 0, bob * 0.6);
}

function attackPose(out: Pose, f: Fighter): number {
  const set = POSES[f.kind];
  const m = f.move!;
  const keys = set.moves[m.as ?? m.id] ?? set.moves[KITS[f.kind].heavy.id];
  const [windup, strike] = keys;
  const startup = startupOf(f, m);
  const after = f.t - startup;
  if (after < 0) {
    // Anticipation: ease into the coil, then tremble while telegraphing.
    const k = easeOut(clamp(f.t / (startup * 0.7), 0, 1));
    blend(out, set.idle, windup, k);
    if (startup > 0.2) add(out, HR, Math.sin(f.t * 60) * 0.7, 0, 0);
    return 0;
  }
  if (after < m.active) {
    const k = easeOut(clamp(after / 0.045, 0, 1));
    blend(out, windup, strike, k);
    return k;
  }
  const rest = Math.max(0.01, f.dur - startup - m.active);
  const k = clamp((after - m.active) / rest, 0, 1);
  blend(out, strike, set.idle, easeInOut(clamp((k - 0.35) / 0.65, 0, 1)));
  return Math.max(0, 1 - k * 2.2);
}

function scriptPose(out: Pose, f: Fighter, stance: Stance): void {
  const set = POSES[f.kind];
  const s = f.script!;
  const t = f.t;
  const moves = set.moves;
  if (f.boss) {
    const next = s.strikes.find(k => t < k.at + k.dur);
    const heavy = moves[KITS[f.kind].heavy.id];
    if (next && t < next.at) {
      blend(
        out,
        set.idle,
        heavy[0],
        easeOut(clamp((t * 4) / s.duration, 0, 1))
      );
      stance.face = f.face;
      if (s.motion === 'charge') add(out, HIP, 0, 0, -5);
    } else {
      blend(out, heavy[0], heavy[1], 0.9);
    }
    if (s.motion === 'blink') {
      blend(out, set.idle, moves[KITS[f.kind].lights[0].id][1], (t * 5) % 1);
    }
    return;
  }
  switch (s.as ?? s.id) {
    case 'sunwheel':
      blend(out, set.idle, moves.backhand[1], clamp(t / 0.15, 0, 1));
      if (t > 0.12 && t < 0.72) stance.face = f.face + (t - 0.12) * 21;
      break;
    case 'quake': {
      const air = clamp((t - 0.2) / 0.5, 0, 1);
      stance.lift = Math.sin(air * Math.PI) * 78;
      if (t < 0.66) blend(out, set.idle, moves.slam[0], clamp(t / 0.2, 0, 1));
      else
        blend(
          out,
          moves.slam[0],
          moves.slam[1],
          clamp((t - 0.66) / 0.05, 0, 1)
        );
      break;
    }
    case 'scatterwind': {
      const beat = Math.floor(t * 5.5) % 2;
      blend(out, moves.crosscut[0], moves.crosscut[1], (t * 5.5) % 1);
      if (beat) stance.face = f.face + 0.7;
      break;
    }
    case 'monsoon':
      blend(out, set.idle, moves.trip[1], clamp(t / 0.15, 0, 1));
      if (t > 0.12 && t < 1.1) stance.face = f.face + (t - 0.12) * 16;
      stance.lift =
        t > 0.8 && t < 1.05 ? Math.sin(((t - 0.8) / 0.25) * Math.PI) * 24 : 0;
      break;
    case 'maelstrom':
      blend(out, set.idle, moves.drop[0], clamp(t / 0.2, 0, 1));
      if (t > 0.18 && t < 1.7) {
        const a = t * 13;
        out[WR] = Math.cos(a);
        out[WR + 1] = Math.sin(a);
        out[WR + 2] = -0.12;
        stance.extend = t > 1.5 ? 100 : 84;
      }
      break;
    default: {
      // Thunderdrum: a rush, alternating fists, one great beat.
      if (t < 0.42) blend(out, set.idle, moves.palm[1], clamp(t / 0.12, 0, 1));
      else if (t < 0.95) {
        const k = (t - 0.42) * 9;
        const m = Math.floor(k) % 2 ? moves['jab-lead'] : moves['jab-cross'];
        blend(out, m[0], m[1], easeOut(k % 1));
      } else
        blend(
          out,
          moves.riser[0],
          moves.riser[1],
          clamp((t - 0.95) / 0.08, 0, 1)
        );
    }
  }
}

export function animate(
  f: Fighter,
  phase: number,
  time: number,
  out: Pose,
  stance: Stance
): void {
  const set = POSES[f.kind];
  stance.face = f.face;
  stance.lift = 0;
  stance.extend = 0;
  stance.lying = false;

  switch (f.state) {
    case 'attack': {
      const k = attackPose(out, f);
      const m = f.move!;
      if (f.kind === 'juno') {
        const reach =
          m.shape.t === 'line'
            ? m.shape.len
            : m.shape.t === 'arc'
              ? m.shape.reach
              : m.shape.off;
        stance.extend = lerp(20, reach * 0.82, k);
      }
      break;
    }
    case 'charge': {
      const heavy = set.moves[KITS[f.kind].heavy.id];
      blend(out, set.idle, heavy[0], easeOut(clamp(f.t / 0.3, 0, 1)));
      const full = clamp(f.charge / Math.max(0.1, f.loadout.charge), 0, 1);
      add(out, HR, Math.sin(time * 70) * full * 1.6, 0, full * 3);
      break;
    }
    case 'dodge': {
      const k = clamp(f.t / f.dur, 0, 1);
      const forward = Math.cos(angleDiff(f.dodgeDir, f.face)) >= -0.2;
      blend(out, set.idle, TUCK, Math.sin(k * Math.PI) ** 0.4);
      tumble(out, (forward ? 1 : -1) * easeInOut(k) * Math.PI * 2, 20);
      stance.lift = Math.sin(k * Math.PI) * 9;
      break;
    }
    case 'parry':
    case 'guard':
      blend(out, set.idle, set.guard, easeOut(clamp(f.t / 0.05, 0, 1)));
      break;
    case 'hurt': {
      const k = clamp(f.t / f.dur, 0, 1);
      blend(out, set.idle, HURT, 1 - k * k);
      break;
    }
    case 'stagger': {
      blend(out, set.idle, HURT, 0.55);
      const sway = Math.sin(time * 9);
      add(out, CHEST, sway * 3, Math.cos(time * 9) * 5, -2);
      add(out, HEAD, sway * 5, Math.cos(time * 9) * 9, -4);
      add(out, HR, 0, 0, -9);
      add(out, HL, 0, 0, -9);
      break;
    }
    case 'down':
    case 'ko': {
      const k = clamp(f.t / 0.22, 0, 1);
      blend(out, HURT, LYING, easeOut(k));
      stance.lift = Math.sin(k * Math.PI) * 18;
      stance.lying = k > 0.6;
      break;
    }
    case 'getup': {
      const k = clamp(f.t / f.dur, 0, 1);
      if (k < 0.5) blend(out, LYING, TUCK, easeInOut(k * 2));
      else blend(out, TUCK, set.idle, easeInOut(k * 2 - 1));
      break;
    }
    case 'taunt': {
      const k = Math.sin(clamp(f.t / f.dur, 0, 1) * Math.PI) ** 0.3;
      blend(out, set.idle, set.victory, k);
      add(out, CHEST, -4 * k, 0, 0);
      stance.lift = Math.abs(Math.sin(f.t * 10)) * 5 * k;
      break;
    }
    case 'victory': {
      blend(out, set.idle, set.victory, easeOut(clamp(f.t / 0.35, 0, 1)));
      // The winner's hop is for show.
      stance.lift = getPlayerSettings().reducedMotion
        ? 0
        : Math.max(0, Math.sin(f.t * 6)) * 7;
      break;
    }
    case 'script':
      scriptPose(out, f, stance);
      break;
    default:
      walk(out, f, phase, time);
  }
}

export { CHEST, HEAD, HIP, HL, HR, FL, FR, WL, WR };
