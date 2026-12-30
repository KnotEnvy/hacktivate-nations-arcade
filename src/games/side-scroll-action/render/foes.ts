// Enemy figures. Every one shares the crimson edge and carries one shape that
// says what it does: a shield, a tank, a sight line, a rotor.

import { blink, idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Enemy, World } from '../sim/types';
import { light } from './cache';
import { BONE, DANGER, FOE, FOE_HOT, INK, SODIUM, STEEL } from './palette';
import {
  basePose,
  HEAVY_BUILD,
  LEAN_BUILD,
  paintBody,
  paintFrontArm,
  shoulderOf,
  type Build,
  type Pose,
} from './rig';

type Ctx = CanvasRenderingContext2D;

const MEND = '#8dff7a';

const circle = (ctx: Ctx, x: number, y: number, r: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const seg = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, color: string) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
};

const shape = (ctx: Ctx, points: number[], fill: string, edge: string | null, edgeWidth = 1.8) => {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = edgeWidth * 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.fillStyle = fill;
  ctx.fill();
};

/** Aimed sight line in world space: faint while tracking, solid once locked. */
function sightLine(ctx: Ctx, x: number, y: number, angle: number, locked: boolean, t: number): void {
  const len = 620;
  ctx.save();
  // Locked is wider and solid as well as blinking.
  ctx.strokeStyle = locked && blink(Math.floor(t * 16) % 2, 0) === 0 ? BONE : FOE;
  ctx.lineWidth = locked ? 2.5 : 1.4;
  ctx.globalAlpha = locked ? 0.95 : 0.7;
  if (!locked) ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

interface Humanoid {
  build: Build;
  pose: Pose;
  behind?: (ctx: Ctx, grow: number) => void;
  front?: (ctx: Ctx, grow: number) => void;
  details: (ctx: Ctx) => void;
}

const filled = (ctx: Ctx, points: number[], grow: number) => {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fill();
  if (grow > 0) {
    ctx.lineWidth = grow;
    ctx.stroke();
  }
};

function humanoid(e: Enemy, t: number): Humanoid | null {
  const pose = basePose({
    t: t + e.id,
    runPhase: ((e.x + e.id * 13) / 66) % 1,
    speed: e.vx,
    grounded: e.onGround || e.type !== 'hopper',
    vy: e.vy,
    land: 0,
    crouch: e.state === 'coil',
    dash: false,
    hurt: e.stun > 0,
    hover: false,
  });
  const s = () => shoulderOf(pose, true);
  const eyes = (ctx: Ctx, color = FOE_HOT) => {
    ctx.fillStyle = color;
    ctx.fillRect(pose.head.x + 1.5, pose.head.y - 2, 5.5, 2.6);
  };

  switch (e.type) {
    case 'scrapper': {
      // Hunched, ragged, wrench raised high on the wind-up.
      pose.chest = { x: pose.chest.x + 4, y: pose.chest.y + 2 };
      pose.head = { x: pose.head.x + 7, y: pose.head.y + 4 };
      const wind = e.state === 'wind';
      const swing = e.state === 'swing';
      const sh = s();
      pose.handF = wind ? { x: sh.x - 6, y: sh.y - 16 } : swing ? { x: sh.x + 17, y: sh.y + 6 } : { x: sh.x + 9, y: sh.y + 11 };
      pose.handB = { x: sh.x - 2, y: sh.y + 14 };
      return {
        build: LEAN_BUILD,
        pose,
        behind: (ctx, g) => filled(ctx, [pose.chest.x - 6, pose.chest.y - 3, pose.hip.x - 13, pose.hip.y + 7, pose.hip.x - 6, pose.hip.y - 1, pose.hip.x - 6, pose.hip.y + 9, pose.hip.x + 2, pose.hip.y], g),
        details: ctx => {
          eyes(ctx);
          const tip = wind ? { x: -14, y: -13 } : swing ? { x: 17, y: 8 } : { x: 13, y: 7 };
          seg(ctx, pose.handF.x, pose.handF.y, pose.handF.x + tip.x, pose.handF.y + tip.y, 5, FOE);
          seg(ctx, pose.handF.x, pose.handF.y, pose.handF.x + tip.x, pose.handF.y + tip.y, 2.6, INK);
          circle(ctx, pose.handF.x + tip.x, pose.handF.y + tip.y, 4, wind ? BONE : STEEL);
          if (swing && e.t < 0.14) {
            ctx.strokeStyle = BONE;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(sh.x, sh.y, 30, -1.4, 0.7);
            ctx.stroke();
          }
        },
      };
    }
    case 'picket': {
      // Long coat, tin helmet, rifle along the sight line.
      const ax = Math.cos(e.aim) * e.facing;
      const angle = e.state === 'aim' ? Math.atan2(Math.sin(e.aim), ax) : 0.45;
      const sh = s();
      pose.handF = { x: sh.x + Math.cos(angle) * 13, y: sh.y + Math.sin(angle) * 13 };
      pose.handB = { x: sh.x + Math.cos(angle) * 5, y: sh.y + Math.sin(angle) * 5 + 3 };
      return {
        build: LEAN_BUILD,
        pose,
        behind: (ctx, g) => filled(ctx, [pose.chest.x - 5, pose.chest.y, pose.chest.x + 5, pose.chest.y, pose.hip.x + 7, pose.hip.y + 13, pose.hip.x - 11, pose.hip.y + 14], g),
        front: (ctx, g) => filled(ctx, [pose.head.x - 11, pose.head.y - 1, pose.head.x - 6, pose.head.y - 5, pose.head.x - 4, pose.head.y - 10, pose.head.x + 5, pose.head.y - 10, pose.head.x + 7, pose.head.y - 5, pose.head.x + 12, pose.head.y - 1], g),
        details: ctx => {
          eyes(ctx);
          ctx.save();
          ctx.translate(pose.handF.x, pose.handF.y);
          ctx.rotate(angle);
          shape(ctx, [-12, -2.5, 8, -2.5, 8, -1.2, 22, -1.2, 22, 1.4, 6, 1.4, 6, 3, -12, 3], INK, FOE, 1);
          if (e.state === 'aim') circle(ctx, 23, 0, 2 + e.t * 3, FOE);
          ctx.restore();
          seg(ctx, pose.hip.x - 6, pose.hip.y - 2, pose.hip.x + 6, pose.hip.y - 3, 2.4, FOE);
        },
      };
    }
    case 'bulwark': {
      const sh = s();
      pose.handF = { x: sh.x + 14, y: sh.y + 6 };
      pose.handB = { x: sh.x - 4, y: sh.y + 16 };
      const broken = e.shieldT > 0;
      const thrust = e.state === 'bash' ? 9 : e.state === 'brace' ? -4 : 0;
      return {
        build: HEAVY_BUILD,
        pose,
        front: (ctx, g) => filled(ctx, [pose.head.x - 8, pose.head.y + 2, pose.head.x - 7, pose.head.y - 8, pose.head.x + 6, pose.head.y - 9, pose.head.x + 9, pose.head.y + 2], g),
        details: ctx => {
          eyes(ctx);
          const x = 17 + thrust;
          if (!broken) {
            shape(ctx, [x, -50, x + 9, -46, x + 9, -6, x + 4, 0, x - 3, -4, x - 3, -47], '#2b1a1c', FOE);
            for (const y of [-42, -28, -14]) {
              circle(ctx, x + 1, y, 1.8, STEEL);
              circle(ctx, x + 6, y, 1.8, STEEL);
            }
            seg(ctx, x + 3, -36, x + 3, -20, 2.4, FOE);
          } else {
            shape(ctx, [x, -30, x + 8, -34, x + 3, -22, x + 7, -8, x - 2, -2], '#2b1a1c', FOE);
          }
        },
      };
    }
    case 'lobber': {
      const wind = e.state === 'wind';
      const sh = s();
      pose.handF = wind ? { x: sh.x - 12, y: sh.y - 12 } : { x: sh.x + 8, y: sh.y + 10 };
      pose.handB = { x: sh.x - 6, y: sh.y + 12 };
      return {
        build: HEAVY_BUILD,
        pose,
        behind: (ctx, g) => {
          ctx.beginPath();
          ctx.arc(pose.chest.x - 13, pose.chest.y + 4, 10 + g / 2, 0, Math.PI * 2);
          ctx.fill();
        },
        front: (ctx, g) => filled(ctx, [pose.head.x - 7, pose.head.y - 4, pose.head.x, pose.head.y - 12, pose.head.x + 7, pose.head.y - 4], g),
        details: ctx => {
          eyes(ctx);
          circle(ctx, pose.chest.x - 13, pose.chest.y + 4, 3.4, FOE);
          if (wind) {
            circle(ctx, pose.handF.x, pose.handF.y - 3, 6.5, FOE);
            circle(ctx, pose.handF.x, pose.handF.y - 3, 4.5, INK);
            circle(ctx, pose.handF.x + 3, pose.handF.y - 9, 2, SODIUM);
          }
          seg(ctx, pose.hip.x - 8, pose.hip.y - 2, pose.hip.x + 8, pose.hip.y - 2, 2.4, FOE);
        },
      };
    }
    case 'lamplighter': {
      pose.chest = { x: pose.chest.x, y: pose.chest.y - 4 };
      pose.head = { x: pose.head.x, y: pose.head.y - 6 };
      pose.hip = { x: pose.hip.x, y: pose.hip.y - 3 };
      const active = e.state !== 'idle';
      const ax = Math.cos(e.aim) * e.facing;
      const angle = active ? Math.atan2(Math.sin(e.aim), ax) : 1;
      const sh = s();
      pose.handF = { x: sh.x + Math.cos(angle) * 12, y: sh.y + Math.sin(angle) * 12 };
      pose.handB = { x: sh.x + Math.cos(angle) * 4, y: sh.y + Math.sin(angle) * 4 + 3 };
      return {
        build: { ...LEAN_BUILD, thigh: 15, shin: 15, shoulder: 11, leg: 5.4, arm: 4.4 },
        pose,
        behind: (ctx, g) => filled(ctx, [pose.chest.x - 4, pose.chest.y, pose.hip.x - 12, pose.hip.y + 18, pose.hip.x - 3, pose.hip.y + 4], g),
        front: (ctx, g) => filled(ctx, [pose.head.x - 9, pose.head.y - 4, pose.head.x - 5, pose.head.y - 5, pose.head.x - 4, pose.head.y - 19, pose.head.x + 5, pose.head.y - 19, pose.head.x + 6, pose.head.y - 5, pose.head.x + 10, pose.head.y - 4], g),
        details: ctx => {
          eyes(ctx, BONE);
          seg(ctx, pose.head.x - 4.5, pose.head.y - 8, pose.head.x + 5.5, pose.head.y - 8, 2.5, FOE);
          ctx.save();
          ctx.translate(pose.handF.x, pose.handF.y);
          ctx.rotate(angle);
          shape(ctx, [-14, -2, 30, -1.4, 30, 1.4, -14, 3], INK, FOE, 1);
          circle(ctx, 6, -5, 3, BONE);
          light(ctx, 6, -5, active ? 20 : 10, FOE, 0.9);
          ctx.restore();
        },
      };
    }
    case 'stoker': {
      const sh = s();
      pose.handF = { x: sh.x + 15, y: sh.y + 5 };
      pose.handB = { x: sh.x + 5, y: sh.y + 9 };
      const flare = e.state === 'wind' || e.state === 'burn';
      return {
        build: { ...HEAVY_BUILD, scale: 1.16 },
        pose,
        behind: (ctx, g) => {
          ctx.beginPath();
          ctx.ellipse(pose.chest.x - 16, pose.chest.y + 5, 11 + g / 2, 16 + g / 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(pose.chest.x - 22 - g / 2, pose.chest.y - 20 - g / 2, 6 + g, 12);
        },
        front: (ctx, g) => filled(ctx, [pose.head.x - 8, pose.head.y + 5, pose.head.x - 8, pose.head.y - 7, pose.head.x + 6, pose.head.y - 8, pose.head.x + 9, pose.head.y + 5], g),
        details: ctx => {
          // The tank glows: that is where to hit it.
          light(ctx, pose.chest.x - 16, pose.chest.y + 5, 24, SODIUM, 0.75);
          shape(ctx, [pose.chest.x - 21, pose.chest.y + 1, pose.chest.x - 11, pose.chest.y + 1, pose.chest.x - 11, pose.chest.y + 10, pose.chest.x - 21, pose.chest.y + 10], SODIUM, null);
          eyes(ctx, SODIUM);
          shape(ctx, [pose.handF.x - 10, pose.handF.y - 3, pose.handF.x + 12, pose.handF.y - 3, pose.handF.x + 15, pose.handF.y - 6, pose.handF.x + 15, pose.handF.y + 5, pose.handF.x + 12, pose.handF.y + 2, pose.handF.x - 10, pose.handF.y + 3], INK, FOE, 1);
          if (flare) {
            light(ctx, pose.handF.x + 18, pose.handF.y, e.state === 'burn' ? 30 : 12 + e.t * 20, SODIUM, 1);
            circle(ctx, pose.handF.x + 18, pose.handF.y, 3, BONE);
          }
        },
      };
    }
    case 'hopper': {
      const sh = s();
      pose.handF = { x: sh.x + 6, y: sh.y + (e.state === 'leap' ? -10 : 10) };
      pose.handB = { x: sh.x - 8, y: sh.y + (e.state === 'leap' ? -8 : 12) };
      return {
        build: { ...LEAN_BUILD, leg: 4, scale: 0.95 },
        pose,
        front: (ctx, g) => {
          filled(ctx, [pose.head.x - 6, pose.head.y - 3, pose.head.x - 11, pose.head.y - 14, pose.head.x - 1, pose.head.y - 7], g);
          filled(ctx, [pose.head.x + 1, pose.head.y - 7, pose.head.x + 6, pose.head.y - 16, pose.head.x + 7, pose.head.y - 3], g);
        },
        details: ctx => {
          eyes(ctx);
          // Spring shins.
          for (const foot of [pose.footB, pose.footF]) {
            ctx.strokeStyle = FOE;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            const top = { x: (pose.hip.x + foot.x) / 2 + 4, y: (pose.hip.y + foot.y) / 2 };
            ctx.moveTo(top.x, top.y);
            for (let i = 1; i <= 6; i++) {
              const k = i / 6;
              ctx.lineTo(top.x + (foot.x - top.x) * k + (i % 2 ? 5 : -5), top.y + (foot.y - top.y) * k);
            }
            ctx.stroke();
          }
        },
      };
    }
    default:
      return null;
  }
}

/** Drones, guns and beasts. Drawn around the feet point, facing right. */
function machine(ctx: Ctx, e: Enemy, t: number, rim: string): void {
  const spin = t * 34 + e.id;
  switch (e.type) {
    case 'gnat': {
      const rotor = Math.abs(Math.cos(spin)) * 17 + 3;
      seg(ctx, -rotor, -24, rotor, -24, 2, rim);
      seg(ctx, 0, -24, 0, -17, 2.5, INK);
      shape(ctx, [-13, -14, -4, -20, 8, -18, 14, -10, 6, -2, -8, -4], INK, rim);
      circle(ctx, 6, -11, e.state === 'mark' ? 5 : 3.6, e.state === 'mark' && Math.floor(t * 18) % 2 ? BONE : FOE_HOT);
      seg(ctx, -12, -8, -21, -3, 2.5, rim);
      if (e.state === 'mark') light(ctx, 6, -11, 24, FOE, 0.9);
      break;
    }
    case 'mender': {
      const rotor = Math.abs(Math.cos(spin)) * 18 + 3;
      seg(ctx, -rotor, -33, rotor, -33, 2, MEND);
      seg(ctx, 0, -33, 0, -26, 2.5, INK);
      shape(ctx, [-12, -26, 12, -26, 16, -14, 8, -2, -8, -2, -16, -14], INK, rim);
      // A drawn cross: it repairs.
      ctx.fillStyle = MEND;
      ctx.fillRect(-2.5, -21, 5, 13);
      ctx.fillRect(-6.5, -17, 13, 5);
      seg(ctx, 14, -10, 21, 0, 2.5, rim);
      seg(ctx, -14, -10, -21, 0, 2.5, rim);
      if (e.state === 'mend') light(ctx, 0, -15, 40, MEND, 0.8);
      break;
    }
    case 'turret': {
      ctx.save();
      ctx.scale(e.facing, 1);
      seg(ctx, 0, -28, 0, -56, 7, INK);
      shape(ctx, [-13, -30, 13, -30, 13, -26, -13, -26], INK, rim);
      ctx.translate(0, -15);
      ctx.rotate(e.aim);
      shape(ctx, [4, -4, 27, -3, 27, 3, 4, 4], INK, rim);
      ctx.restore();
      circle(ctx, 0, -15, 13.8, rim);
      circle(ctx, 0, -15, 12, INK);
      const charging = e.state === 'charge';
      circle(ctx, 0, -15, charging ? 4 + e.t * 7 : 3.5, charging && blink(Math.floor(t * 20) % 2, 1) ? BONE : FOE_HOT);
      if (charging) light(ctx, 0, -15, 30, FOE, 0.9);
      break;
    }
    case 'tick': {
      const step = Math.sin(spin * 0.7) * 3;
      for (const [x, s] of [[-7, 1], [-2, -1], [3, 1], [8, -1]]) seg(ctx, x * 0.5, -7, x + step * s, 0, 2, rim);
      circle(ctx, 0, -8, 9, rim);
      circle(ctx, 0, -8, 7.4, INK);
      const armed = e.state === 'arm';
      circle(ctx, 2, -10, armed ? 4.5 : 2.6, armed && Math.floor(t * 22) % 2 ? BONE : FOE_HOT);
      if (armed) light(ctx, 0, -8, 28, FOE, 1);
      break;
    }
    case 'gyro': {
      const rotor = Math.abs(Math.cos(spin * 0.8)) * 30 + 4;
      seg(ctx, -rotor, -32, rotor, -32, 2.4, rim);
      seg(ctx, 0, -32, 0, -22, 3, INK);
      shape(ctx, [-26, -20, -6, -24, 16, -22, 25, -12, 14, -5, -10, -6, -26, -16], INK, rim);
      shape(ctx, [-24, -19, -34, -28, -31, -15], INK, rim);
      circle(ctx, 14, -15, 4, FOE_HOT);
      circle(ctx, -2, -4, 5, INK);
      circle(ctx, -2, -3, 2, SODIUM);
      break;
    }
    case 'ramhound': {
      const dazed = e.state === 'dazed';
      const paw = e.state === 'paw';
      const gallop = e.state === 'charge' ? Math.sin(spin) * 8 : 0;
      const drop = paw ? 4 : dazed ? 7 : 0;
      for (const [x, s] of [[-18, 1], [-10, -1], [10, -1], [18, 1]]) {
        const lift = paw && x === 18 ? Math.abs(Math.sin(t * 18)) * 7 : 0;
        seg(ctx, x, -15 + drop, x + gallop * s, -lift, 6.4, rim);
        seg(ctx, x, -15 + drop, x + gallop * s, -lift, 3.6, INK);
      }
      shape(ctx, [-25, -27 + drop, 8, -32 + drop, 17, -22 + drop, 4, -11 + drop, -22, -12 + drop], INK, rim);
      shape(ctx, [12, -30 + drop, 27, -26 + drop, 31, -13 + drop, 17, -9 + drop, 9, -18 + drop], INK, rim);
      shape(ctx, [25, -27 + drop, 36, -36 + drop, 31, -20 + drop], STEEL, rim, 1);
      circle(ctx, 22, -20 + drop, 3, dazed ? STEEL : FOE_HOT);
      seg(ctx, -25, -26 + drop, -33, -33 + drop, 3, rim);
      if (dazed) {
        for (let i = 0; i < 3; i++) {
          const a = t * 6 + i * 2.1;
          circle(ctx, 18 + Math.cos(a) * 12, -40 + Math.sin(a) * 4, 2.2, BONE);
        }
      }
      break;
    }
    case 'cart': {
      shape(ctx, [-25, -32, 25, -32, 18, -10, -18, -10], INK, rim);
      for (let x = -18; x <= 18; x += 9) seg(ctx, x, -29, x * 0.82, -13, 2, '#3a1c12');
      shape(ctx, [-20, -32, -10, -40, 0, -34, 10, -42, 20, -32], INK, rim, 1);
      for (const x of [-13, 13]) {
        circle(ctx, x, -7, 8.4, rim);
        circle(ctx, x, -7, 6.8, INK);
        seg(ctx, x - Math.cos(spin) * 6, -7 - Math.sin(spin) * 6, x + Math.cos(spin) * 6, -7 + Math.sin(spin) * 6, 1.6, STEEL);
      }
      circle(ctx, 0, -20, 3.4, FOE_HOT);
      break;
    }
    default:
      break;
  }
}

export function drawFoes(ctx: Ctx, world: World, contrast: boolean): void {
  const t = idleTime(world.time);
  const { flashes } = getPlayerSettings();
  const rim = contrast ? '#ff8ab0' : FOE;
  for (const e of world.enemies) {
    if (e.x < world.cam.x - 80 || e.x > world.cam.x + 880) continue;
    // Sight lines are drawn in world space, under the figure that owns them.
    if (e.type === 'picket' && e.state === 'aim') {
      sightLine(ctx, e.x + Math.cos(e.aim) * 22, e.y - 34 + Math.sin(e.aim) * 22, e.aim, e.t > 0.42, t);
    }
    if (e.type === 'lamplighter' && (e.state === 'track' || e.state === 'lock')) {
      sightLine(ctx, e.x + Math.cos(e.aim) * 26, e.y - 44 + Math.sin(e.aim) * 26, e.aim, e.state === 'lock', t);
    }

    const struck = flashes && e.flash > 0;
    const edge = struck ? BONE : rim;
    const fill = struck ? BONE : INK;
    ctx.save();
    ctx.translate(e.x, e.y);
    const h = humanoid(e, t);
    if (h) {
      ctx.scale(e.facing * h.build.scale * 1.12, h.build.scale * 1.12);
      paintBody(ctx, h.pose, h.build, { rim: edge, fill, behind: h.behind, front: h.front });
      paintFrontArm(ctx, h.pose, h.build, edge, fill);
      if (!struck) h.details(ctx);
    } else {
      // Turrets aim in world angles, so they are not mirrored.
      if (e.type !== 'turret') ctx.scale(e.facing, 1);
      machine(ctx, e, t, edge);
      if (struck) {
        ctx.globalAlpha = 0.6;
        circle(ctx, 0, -e.h / 2, Math.min(e.w, e.h) * 0.5, BONE);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();

    if (e.stun > 0) {
      for (let i = 0; i < 3; i++) {
        const a = t * 7 + i * 2.1;
        circle(ctx, e.x + Math.cos(a) * 11, e.y - e.h - 12 + Math.sin(a) * 3, 2, BONE);
      }
    }
    if (e.burn > 0) {
      for (let i = 0; i < 3; i++) {
        const k = (t * 2.3 + i / 3) % 1;
        circle(ctx, e.x + Math.sin(i * 4 + t * 8) * e.w * 0.3, e.y - e.h * k, 3.5 * (1 - k), SODIUM);
      }
    }
    // Tougher foes show what is left of them once hurt.
    if (e.maxHp >= 6 && e.hp < e.maxHp) {
      const w = Math.min(40, e.w + 6);
      ctx.fillStyle = INK;
      ctx.fillRect(e.x - w / 2 - 1, e.y - e.h - 13, w + 2, 6);
      ctx.fillStyle = DANGER;
      ctx.fillRect(e.x - w / 2, e.y - e.h - 12, w * Math.max(0, e.hp / e.maxHp), 4);
    }
  }
}
