// The two playable characters, their weapons and their melee swings.

import { RUNNERS } from '../meta/runners';
import { MELEE_ACTIVE } from '../sim/player';
import type { Player, RunnerId, WeaponId } from '../sim/types';
import { light } from './cache';
import { ALLY, BONE, INK, STEEL } from './palette';
import {
  basePose,
  HEAVY_BUILD,
  LEAN_BUILD,
  paintBody,
  rimmed,
  shape,
  paintFrontArm,
  shoulderOf,
  type Pose,
} from './rig';

type Ctx = CanvasRenderingContext2D;

export const ACCENT: Record<RunnerId, string> = { juno: ALLY, holt: '#a6ff9a' };

/** Drawn larger than the body that collides, so near misses read as misses. */
export const PRESENCE = 1.2;

/** The weapon drawn along +x from the grip. */
export function drawGun(ctx: Ctx, id: WeaponId, rim: string | null, accent: string, heat: number): void {
  const body = (grow: number) => {
    const bar = (x: number, y: number, w: number, h: number) =>
      ctx.fillRect(x - grow, y - grow, w + grow * 2, h + grow * 2);
    switch (id) {
      case 'rivet':
        bar(-5, -3, 18, 6);
        bar(13, -1.8, 10, 3.6);
        bar(-10, -2, 6, 7);
        bar(2, 3, 4, 6);
        break;
      case 'scatter':
        bar(-6, -4, 16, 8);
        bar(10, -4.5, 12, 3.4);
        bar(10, 1, 12, 3.4);
        bar(-11, -2, 6, 8);
        break;
      case 'arc':
        bar(-6, -3.5, 14, 7);
        for (const x of [9, 14, 19]) bar(x, -5.5, 2.4, 11);
        bar(8, -1.2, 16, 2.4);
        bar(-10, -2, 5, 8);
        break;
      case 'lance':
        bar(-9, -4, 20, 8);
        bar(11, -2.4, 19, 4.8);
        bar(28, -4, 3, 8);
        bar(-12, -7, 10, 4);
        break;
      case 'disc':
        bar(-6, -3, 14, 6);
        ctx.beginPath();
        ctx.arc(12, 0, 8 + grow, 0, Math.PI * 2);
        ctx.fill();
        bar(-10, -2, 5, 8);
        break;
    }
  };
  rimmed(ctx, rim, INK, grow => body(grow * 0.8));
  // Heat shows on the barrel itself.
  ctx.fillStyle = heat > 0.75 ? '#ff5a2a' : heat > 0.45 ? '#ffb25c' : accent;
  switch (id) {
    case 'rivet':
      ctx.fillRect(-1, -1, 9, 2);
      break;
    case 'scatter':
      ctx.fillRect(-3, -1, 10, 2);
      break;
    case 'arc':
      for (const x of [9.6, 14.6, 19.6]) ctx.fillRect(x, -4, 1.2, 8);
      break;
    case 'lance':
      ctx.fillRect(-4, -1, 14, 2);
      ctx.fillRect(14, -1, 12, 2);
      break;
    case 'disc':
      ctx.beginPath();
      ctx.arc(12, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
}

function junoExtras(pose: Pose, p: Player, t: number) {
  const { head, chest, hip } = pose;
  const flow = Math.min(1, Math.abs(p.vx) / 260);
  const lift = p.vy < 0 ? -0.3 : p.vy > 200 ? -1 : 0;
  return {
    behind: (ctx: Ctx, grow: number) => {
      // Satchel on the hip and short jacket tail.
      shape(ctx, [hip.x - 10, hip.y - 7, hip.x - 2, hip.y - 9, hip.x - 2, hip.y + 2, hip.x - 11, hip.y + 1], grow);
      shape(ctx, [chest.x - 4, chest.y + 2, hip.x - 7 - flow * 8, hip.y + 4 + lift * 6, hip.x + 3, hip.y], grow);
    },
    front: (ctx: Ctx, grow: number) => {
      // Swept hair.
      shape(ctx, [head.x + 4, head.y - 6, head.x - 2, head.y - 8.5, head.x - 9 - flow * 4, head.y - 2 + Math.sin(t * 14) * flow, head.x - 3, head.y + 1], grow);
    },
  };
}

/** A long scarf that trails behind and tells which way Juno is moving. */
function scarf(ctx: Ctx, pose: Pose, p: Player, t: number): void {
  const { chest, head } = pose;
  const flow = Math.min(1, Math.abs(p.vx) / 240);
  const rise = Math.max(-1, Math.min(1, p.vy / 500));
  const length = 16 + flow * 20;
  const x0 = (chest.x + head.x) / 2 - 2;
  const y0 = (chest.y + head.y) / 2 + 2;
  const wave = Math.sin(t * 13) * (1.5 + flow * 3);
  const x1 = x0 - length * (0.35 + flow * 0.65);
  const y1 = y0 + (1 - flow) * 14 - rise * 14 + wave;
  ctx.strokeStyle = ACCENT.juno;
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x0 + 4, y0);
  ctx.quadraticCurveTo(x0 - length * 0.4, y0 - 3 - wave, x1, y1);
  ctx.stroke();
}

function holtExtras(pose: Pose) {
  const { head, chest, hip } = pose;
  return {
    behind: (ctx: Ctx, grow: number) => {
      // The boiler on his back, with its stack.
      const bx = chest.x - 13;
      const by = chest.y + 2;
      shape(ctx, [bx - 7, by - 8, bx - 4, by - 12, bx + 4, by - 12, bx + 7, by - 8, bx + 7, by + 11, bx + 3, by + 14, bx - 4, by + 14, bx - 7, by + 11], grow);
      shape(ctx, [bx - 5, by - 12, bx - 5, by - 19, bx - 7, by - 19, bx - 7, by - 22, bx + 1, by - 22, bx + 1, by - 19, bx - 1, by - 19, bx - 1, by - 12], grow);
      // Heavy coat skirt.
      shape(ctx, [hip.x - 9, hip.y - 4, hip.x + 8, hip.y - 3, hip.x + 10, hip.y + 8, hip.x - 13, hip.y + 9], grow);
    },
    front: (ctx: Ctx, grow: number) => {
      // Brakeman's cap with a brim.
      shape(ctx, [head.x - 8, head.y - 3, head.x - 6, head.y - 10, head.x + 6, head.y - 10, head.x + 7, head.y - 4, head.x + 12, head.y - 3, head.x + 12, head.y - 1], grow);
    },
  };
}

export interface RunnerView {
  runner: RunnerId;
  weapon: WeaponId;
  heat: number;
  t: number;
}

/** Full pose for the player this frame, aim included. */
export function runnerPose(p: Player, view: RunnerView): { pose: Pose; angle: number } {
  const pose = basePose({
    t: view.t,
    runPhase: p.runPhase,
    speed: p.vx,
    grounded: p.onGround,
    vy: p.vy,
    land: p.landT / 0.15,
    crouch: p.crouching,
    dash: p.dashT > 0,
    hurt: p.hurtT > 0.05,
    hover: p.hovering,
  });
  // Aim in figure space, which always faces right.
  const ax = p.aimX * p.facing;
  const angle = Math.atan2(p.aimY, ax);
  const s = shoulderOf(pose, true);
  const kick = p.recoil < 0.08 ? (1 - p.recoil / 0.08) * 3 : 0;
  const reach = 13 - kick;
  pose.handF = { x: s.x + Math.cos(angle) * reach, y: s.y + Math.sin(angle) * reach + 2 };
  pose.handB = { x: s.x + Math.cos(angle) * (reach - 7), y: s.y + Math.sin(angle) * (reach - 7) + 4 };
  if (p.hurtT > 0.05 && p.dashT <= 0) {
    // Arms fly up and the muzzle goes wild.
    pose.handF = { x: s.x + 9, y: s.y - 14 };
    pose.handB = { x: s.x - 12, y: s.y - 9 };
    return { pose, angle: -1.9 };
  }
  if (p.meleeT > 0) {
    const k = 1 - p.meleeT / MELEE_ACTIVE;
    const swing = p.aimY < -0.9 ? -2.9 + k * 2.6 : -2.2 + k * 3;
    pose.handF = { x: s.x + Math.cos(swing) * 17, y: s.y + Math.sin(swing) * 17 };
    pose.chest = { x: pose.chest.x + 3, y: pose.chest.y };
  }
  return { pose, angle };
}

export function drawRunner(ctx: Ctx, p: Player, view: RunnerView, rim: string | null): void {
  const def = RUNNERS[view.runner];
  const build = view.runner === 'holt' ? HEAVY_BUILD : LEAN_BUILD;
  const accent = ACCENT[view.runner];
  const { pose, angle } = runnerPose(p, view);

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.facing * build.scale * PRESENCE, build.scale * PRESENCE);
  if (p.dead) {
    // Thrown back, spinning down to the deck.
    const k = Math.min(1, p.deadT * 1.7);
    ctx.translate(0, -20);
    ctx.rotate(-k * 1.55);
    ctx.translate(0, 20 - k * 6);
  }

  const extras = view.runner === 'holt' ? holtExtras(pose) : junoExtras(pose, p, view.t);
  if (view.runner === 'juno' && !p.dead) scarf(ctx, pose, p, view.t);
  paintBody(ctx, pose, build, { rim, ...extras });

  // Face and kit accents.
  const { head, chest, hip } = pose;
  if (view.runner === 'juno') {
    ctx.fillStyle = accent;
    ctx.fillRect(head.x + 0.5, head.y - 2.5, 7, 3.2);
    ctx.fillStyle = BONE;
    ctx.fillRect(head.x + 4.5, head.y - 2, 2, 1.6);
    ctx.fillStyle = '#c9622f';
    ctx.fillRect(hip.x - 5, hip.y - 3, 10, 2.6);
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(head.x + 2, head.y - 1.5, 5, 2.6);
    // Furnace porthole and the bands round the tank.
    ctx.beginPath();
    ctx.arc(chest.x - 13, chest.y + 3, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = STEEL;
    ctx.fillRect(chest.x - 20, chest.y - 5, 13, 1.6);
    ctx.fillRect(chest.x - 20, chest.y + 10, 13, 1.6);
    ctx.fillRect(hip.x - 8, hip.y - 3, 16, 3);
    ctx.fillRect(chest.x + 2, chest.y - 2, 3, 3);
    ctx.fillRect(chest.x + 3, chest.y + 4, 3, 3);
  }
  // Belt line separating coat and legs.
  ctx.strokeStyle = 'rgba(255,241,220,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(chest.x - 4, chest.y + 1);
  ctx.lineTo(chest.x + 5, chest.y + 4);
  ctx.stroke();

  if (p.meleeT <= 0 && !p.dead) {
    ctx.save();
    ctx.translate(pose.handF.x, pose.handF.y);
    ctx.rotate(angle);
    drawGun(ctx, view.weapon, rim, accent, view.heat);
    if (p.recoil < 0.05) {
      const tip = view.weapon === 'lance' ? 34 : 26;
      light(ctx, tip, 0, 24, ALLY, 0.9);
      ctx.fillStyle = BONE;
      ctx.beginPath();
      ctx.moveTo(tip - 3, 0);
      ctx.lineTo(tip + 3, -5);
      ctx.lineTo(tip + 14, 0);
      ctx.lineTo(tip + 3, 5);
      ctx.fill();
    }
    ctx.restore();
  }
  paintFrontArm(ctx, pose, build, p.dead ? null : rim);

  if (p.meleeT > 0) {
    const k = 1 - p.meleeT / MELEE_ACTIVE;
    const s = shoulderOf(pose, true);
    const up = p.aimY < -0.9;
    const from = up ? -2.9 : -2.2;
    const to = from + k * (up ? 2.6 : 3);
    const radius = (def.meleeReach - 8) / build.scale;
    // The swept crescent.
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.75 * (1 - k * 0.6);
    ctx.beginPath();
    ctx.arc(s.x, s.y, radius, Math.max(from, to - 1.7), to);
    ctx.arc(s.x, s.y, radius * 0.55, to, Math.max(from, to - 1.7), true);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    const tip = { x: s.x + Math.cos(to) * radius, y: s.y + Math.sin(to) * radius };
    ctx.strokeStyle = INK;
    ctx.lineWidth = view.runner === 'holt' ? 4 : 3;
    ctx.beginPath();
    ctx.moveTo(pose.handF.x, pose.handF.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    if (view.runner === 'holt') {
      ctx.save();
      ctx.translate(tip.x, tip.y);
      ctx.rotate(to);
      ctx.fillStyle = INK;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.fillRect(-7, -9, 14, 18);
      ctx.strokeRect(-7, -9, 14, 18);
      ctx.restore();
    } else {
      ctx.strokeStyle = BONE;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
}
