// Each boss is its own silhouette. Weak points glow and pulse when they can be
// hurt, and sit dark and shuttered when they cannot.

import { DEATH_TIME, ENTER_TIME } from '../sim/bosses';
import { partOf } from '../sim/bosses/shared';
import type { Boss, BossPart, World } from '../sim/types';
import { light } from './cache';
import { BONE, DANGER, EMBER, FOE, FOE_HOT, INK, SODIUM, STEEL } from './palette';

type Ctx = CanvasRenderingContext2D;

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

/** Ink shape with a crimson edge. */
function plate(ctx: Ctx, points: number[], edge = FOE, fill = INK, width = 2): void {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = edge;
  ctx.lineWidth = width * 2;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

const block = (ctx: Ctx, x: number, y: number, w: number, h: number, edge = FOE, fill = INK) =>
  plate(ctx, [x, y, x + w, y, x + w, y + h, x, y + h], edge, fill);

const rivetRow = (ctx: Ctx, x0: number, x1: number, y: number) => {
  for (let x = x0; x <= x1; x += 14) circle(ctx, x, y, 1.7, '#5a3530');
};

/** The one thing to shoot: a lit lens with a reticle when open. */
function weak(ctx: Ctx, part: BossPart, r: number, t: number): void {
  const { x, y } = part;
  if (part.open) {
    const pulse = 0.5 + Math.sin(t * 9) * 0.5;
    light(ctx, x, y, r * 2.6, SODIUM, 0.55 + pulse * 0.35);
    circle(ctx, x, y, r, part.flash > 0 ? BONE : EMBER);
    circle(ctx, x, y, r * 0.5, BONE);
    // Corner brackets: a shape cue that does not rely on colour.
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 2;
    const g = r + 7 + pulse * 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(x + sx * g, y + sy * (g - 7));
      ctx.lineTo(x + sx * g, y + sy * g);
      ctx.lineTo(x + sx * (g - 7), y + sy * g);
      ctx.stroke();
    }
  } else {
    circle(ctx, x, y, r, '#2a1512');
    for (let i = -1; i <= 1; i++) seg(ctx, x - r + 3, y + i * (r * 0.45), x + r - 3, y + i * (r * 0.45), 2.4, '#5a3530');
  }
}

function crane(ctx: Ctx, b: Boss, t: number): void {
  const top = b.floorY - 392;
  const m = partOf(b, 'magnet');
  seg(ctx, b.x0, top, b.x1, top, 12, INK);
  seg(ctx, b.x0, top + 7, b.x1, top + 7, 2, FOE);
  const tx = b.state === 'swing' ? (b.x0 + b.x1) / 2 : m.x;
  block(ctx, tx - 46, top - 10, 92, 30);
  circle(ctx, tx - 28, top - 12, 8, STEEL);
  circle(ctx, tx + 28, top - 12, 8, STEEL);
  circle(ctx, tx, top + 6, 5, FOE_HOT);
  for (const off of [-9, 9]) seg(ctx, tx + off, top + 18, m.x + off * 1.6, m.y - 26, 3, INK);
  plate(ctx, [m.x - 22, m.y - 30, m.x + 22, m.y - 30, m.x + 34, m.y - 4, m.x + 36, m.y + 16, m.x - 36, m.y + 16, m.x - 34, m.y - 4]);
  for (let x = m.x - 34; x < m.x + 30; x += 16) {
    seg(ctx, x, m.y + 22, x + 8, m.y + 14, 5, SODIUM);
  }
  block(ctx, m.x - 34, m.y + 14, 68, 9, FOE, '#241012');
  weak(ctx, { ...m, y: m.y - 8 }, 11, t);
}

function shunter(ctx: Ctx, b: Boss, t: number): void {
  const F = b.floorY;
  const f = b.facing;
  const rattle = b.state === 'rev' || b.state === 'double' || b.state === 'rev2' ? Math.sin(t * 70) * 2.4 : 0;
  ctx.save();
  ctx.translate(b.x + rattle, F);
  ctx.scale(f, 1);
  // Cab, boiler, stack, cowcatcher, facing right.
  block(ctx, -92, -118, 58, 96);
  block(ctx, -98, -126, 72, 12);
  ctx.fillStyle = '#6e1e22';
  ctx.fillRect(-82, -106, 34, 24);
  circle(ctx, -65, -94, 5, FOE_HOT);
  plate(ctx, [-36, -94, 66, -94, 82, -80, 82, -40, -36, -40]);
  for (const x of [-12, 16, 44]) seg(ctx, x, -92, x, -42, 4, '#3a1c12');
  rivetRow(ctx, -30, 72, -86);
  plate(ctx, [30, -94, 34, -124, 56, -124, 60, -94]);
  block(ctx, 26, -134, 38, 10);
  block(ctx, -94, -40, 178, 14);
  plate(ctx, [80, -36, 108, -4, 66, -4, 60, -30]);
  for (let i = 0; i < 4; i++) seg(ctx, 66 + i * 11, -28 + i * 4, 70 + i * 11, -6, 2.4, STEEL);
  const spin = b.x * f * 0.06;
  for (const [x, r] of [[-66, 19], [-18, 19], [34, 19]]) {
    circle(ctx, x, -r, r + 2, FOE);
    circle(ctx, x, -r, r, INK);
    for (let i = 0; i < 3; i++) {
      const a = spin + (i * Math.PI) / 3;
      seg(ctx, x - Math.cos(a) * (r - 4), -r - Math.sin(a) * (r - 4), x + Math.cos(a) * (r - 4), -r + Math.sin(a) * (r - 4), 2.2, '#8a4a3a');
    }
  }
  seg(ctx, -66 + Math.cos(spin) * 9, -19 + Math.sin(spin) * 9, 34 + Math.cos(spin) * 9, -19 + Math.sin(spin) * 9, 5, STEEL);
  block(ctx, 80, -68, 24, 44);
  ctx.restore();

  const fire = partOf(b, 'firebox');
  weak(ctx, fire, 15, t);
  if (fire.open) {
    for (let i = 0; i < 6; i++) {
      const k = (t * 2 + i / 6) % 1;
      circle(ctx, fire.x + f * k * 34, fire.y + Math.sin(i * 9) * 14 - k * 10, 3 * (1 - k), SODIUM);
    }
  }
  const lamp = partOf(b, 'lamp');
  block(ctx, lamp.x - 14, lamp.y - 12, 28, 24);
  seg(ctx, lamp.x, lamp.y + 12, lamp.x - f * 6, F - 94, 6, INK);
  weak(ctx, lamp, 10, t);
  if (rattle) light(ctx, lamp.x + f * 16, lamp.y, 60, FOE, 0.8);
  // Stack smoke.
  for (let i = 0; i < 6; i++) {
    const k = (t * (rattle ? 2.6 : 0.9) + i / 6) % 1;
    ctx.globalAlpha = 0.5 * (1 - k);
    circle(ctx, b.x + f * (45 - k * 60), F - 140 - k * 90, 8 + k * 18, '#3a1f1c');
  }
  ctx.globalAlpha = 1;
}

function gunship(ctx: Ctx, b: Boss, t: number): void {
  const m = partOf(b, 'body');
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.scale(b.facing, 1);
  const rotor = Math.abs(Math.cos(t * 26)) * 78 + 12;
  seg(ctx, -rotor, -42, rotor, -42, 3, FOE);
  seg(ctx, 0, -42, 0, -20, 6, INK);
  plate(ctx, [-30, -22, 24, -24, 56, -6, 52, 10, 20, 22, -26, 16, -40, 0]);
  plate(ctx, [-36, -10, -84, -16, -86, -8, -36, 6]);
  plate(ctx, [-80, -16, -96, -38, -76, -14]);
  const tail = Math.abs(Math.sin(t * 30)) * 18;
  seg(ctx, -92, -14 - tail, -92, -14 + tail, 2.4, STEEL);
  plate(ctx, [18, -18, 36, -12, 44, -2, 18, -2], FOE, '#6e1e22', 1);
  block(ctx, 26, 14, 34, 7);
  seg(ctx, -16, 20, -24, 32, 3, INK);
  seg(ctx, 14, 22, 20, 32, 3, INK);
  seg(ctx, -34, 32, 30, 32, 3, FOE);
  ctx.restore();
  weak(ctx, { ...m, x: m.x - b.facing * 6, y: m.y + 2 }, 11, t);
}

function warden(ctx: Ctx, b: Boss, t: number): void {
  const F = b.floorY;
  const x = b.x1 - 164;
  plate(ctx, [x, F, x, F - 176, x + 26, F - 204, x + 156, F - 204, x + 156, F]);
  for (let y = F - 176; y < F - 10; y += 38) {
    seg(ctx, x + 8, y, x + 156, y, 2, '#3a1c12');
    rivetRow(ctx, x + 14, x + 150, y + 8);
  }
  block(ctx, x + 60, F - 238, 50, 34);
  for (let i = 0; i < 5; i++) {
    const k = (t * 0.8 + i / 5) % 1;
    ctx.globalAlpha = 0.45 * (1 - k);
    circle(ctx, x + 85 + k * 30, F - 250 - k * 70, 9 + k * 16, '#3a1f1c');
  }
  ctx.globalAlpha = 1;
  // Slit eyes high up.
  ctx.fillStyle = FOE_HOT;
  ctx.fillRect(x + 40, F - 188, 22, 6);
  ctx.fillRect(x + 76, F - 188, 22, 6);
  light(ctx, x + 70, F - 185, 50, FOE, 0.5);
  for (const name of ['turretTop', 'turretLow']) {
    const gun = partOf(b, name);
    if (gun.dead) {
      plate(ctx, [gun.x - 12, gun.y - 12, gun.x + 24, gun.y - 6, gun.x + 24, gun.y + 12, gun.x - 4, gun.y + 8], '#5a3530');
      circle(ctx, gun.x + 8, gun.y - 16 - ((t * 20) % 14), 5, '#3a1f1c');
      continue;
    }
    block(ctx, gun.x - 10, gun.y - 16, 38, 32);
    block(ctx, gun.x - 36, gun.y - 6, 28, 12);
    weak(ctx, { ...gun, x: gun.x + 8 }, 9, t);
  }
  const core = partOf(b, 'core');
  block(ctx, core.x - 22, core.y - 30, 44, 60, FOE, '#1b0b0c');
  weak(ctx, core, 17, t);
}

function ladle(ctx: Ctx, b: Boss, t: number): void {
  const rail = b.floorY - 330;
  const m = partOf(b, 'pot');
  seg(ctx, b.x0, rail, b.x1, rail, 12, INK);
  seg(ctx, b.x0, rail + 7, b.x1, rail + 7, 2, FOE);
  block(ctx, m.x - 34, rail - 8, 68, 24);
  seg(ctx, m.x - 16, rail + 16, m.x - 40, m.y - 26, 4, INK);
  seg(ctx, m.x + 16, rail + 16, m.x + 40, m.y - 26, 4, INK);
  const tip = b.state === 'pour' ? Math.sin(t * 24) * 0.05 : 0;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(tip);
  plate(ctx, [-48, -26, 48, -26, 34, 30, -34, 30]);
  block(ctx, -54, -32, 108, 10);
  circle(ctx, -46, -16, 7, STEEL);
  circle(ctx, 46, -16, 7, STEEL);
  light(ctx, 0, -32, 56, SODIUM, 0.8);
  for (let x = -40; x < 40; x += 16) circle(ctx, x + 8, -33 - Math.abs(Math.sin(t * 6 + x)) * 4, 4, SODIUM);
  ctx.restore();
  weak(ctx, { ...m, y: m.y + 4 }, 13, t);
}

function crucible(ctx: Ctx, b: Boss, t: number): void {
  const F = b.floorY;
  const x = b.x1 - 108;
  const head = partOf(b, 'head');
  const chest = partOf(b, 'chest');
  const fist = partOf(b, 'fist');
  const breathe = Math.sin(t * 2) * 3;
  // Shoulders and hull.
  plate(ctx, [x - 80, F, x - 96, F - 150 + breathe, x - 62, F - 196 + breathe, x + 60, F - 206 + breathe, x + 100, F - 160 + breathe, x + 96, F]);
  plate(ctx, [x - 110, F - 160 + breathe, x - 84, F - 212 + breathe, x - 40, F - 190 + breathe, x - 62, F - 146 + breathe]);
  plate(ctx, [x + 52, F - 208 + breathe, x + 96, F - 224 + breathe, x + 108, F - 156 + breathe, x + 66, F - 150]);
  for (const dx of [-30, 40, 84]) block(ctx, x + dx, F - 250, 20, 56);
  for (let i = 0; i < 6; i++) {
    const k = (t * 0.9 + i / 6) % 1;
    ctx.globalAlpha = 0.5 * (1 - k);
    circle(ctx, x - 20 + (i % 3) * 56, F - 260 - k * 80, 8 + k * 20, '#3a140c');
  }
  ctx.globalAlpha = 1;
  // Head with a furnace grin.
  plate(ctx, [head.x - 34, head.y + 26, head.x - 38, head.y - 14, head.x - 18, head.y - 32, head.x + 24, head.y - 30, head.x + 34, head.y + 22]);
  ctx.fillStyle = FOE_HOT;
  ctx.fillRect(head.x - 28, head.y - 16, 16, 6);
  ctx.fillRect(head.x - 2, head.y - 16, 16, 6);
  const gape = b.state === 'spit' ? 12 : 5;
  light(ctx, head.x - 8, head.y + 10, 34, EMBER, 0.9);
  ctx.fillStyle = SODIUM;
  ctx.fillRect(head.x - 28, head.y + 8, 40, gape);
  for (let i = 1; i < 4; i++) seg(ctx, head.x - 28 + i * 10, head.y + 8, head.x - 28 + i * 10, head.y + 8 + gape, 3, INK);
  weak(ctx, { ...head, x: head.x + 2, y: head.y - 1 }, 9, t);
  // Chest hatch.
  block(ctx, chest.x - 30, chest.y - 40, 60, 80, FOE, '#1b0806');
  if (chest.open) {
    block(ctx, chest.x - 52, chest.y - 40, 16, 80);
  } else {
    seg(ctx, chest.x, chest.y - 36, chest.x, chest.y + 36, 3, '#5a3530');
  }
  weak(ctx, chest, 18, t);
  // Arm and fist: raised while idle, planted after a slam.
  const planted = b.state === 'fist' && fist.x > 0;
  const fx = planted ? fist.x : x - 130;
  const fy = planted ? fist.y : F - 180 + breathe * 2;
  const elbow = { x: (fx + x - 70) / 2, y: Math.min(fy, F - 160) - 60 };
  seg(ctx, x - 66, F - 168, elbow.x, elbow.y, 30, FOE);
  seg(ctx, x - 66, F - 168, elbow.x, elbow.y, 25, INK);
  seg(ctx, elbow.x, elbow.y, fx, fy - 20, 26, FOE);
  seg(ctx, elbow.x, elbow.y, fx, fy - 20, 21, INK);
  plate(ctx, [fx - 38, fy - 30, fx + 36, fy - 30, fx + 40, fy + 22, fx + 24, fy + 34, fx - 30, fy + 34, fx - 40, fy + 16]);
  for (let i = -2; i <= 1; i++) seg(ctx, fx + i * 16 + 8, fy + 16, fx + i * 16 + 8, fy + 34, 2.4, FOE);
  if (planted) weak(ctx, fist, 13, t);
}

function talons(ctx: Ctx, b: Boss, t: number): void {
  const a = partOf(b, 'a');
  const c = partOf(b, 'b');
  if (b.state === 'link' && !a.dead && !c.dead && b.t > 0.6) {
    seg(ctx, a.x, a.y, c.x, c.y, 2 + Math.abs(Math.sin(t * 41)) * 2, FOE);
  }
  for (const d of [a, c]) {
    if (d.dead) continue;
    const rotor = Math.abs(Math.cos(t * 30 + d.id)) * 36 + 6;
    seg(ctx, d.x - rotor, d.y - 30, d.x + rotor, d.y - 30, 3, FOE);
    seg(ctx, d.x, d.y - 30, d.x, d.y - 18, 4, INK);
    plate(ctx, [d.x - 30, d.y - 14, d.x - 12, d.y - 22, d.x + 14, d.y - 22, d.x + 30, d.y - 12, d.x + 16, d.y + 8, d.x - 16, d.y + 8]);
    const snap = d.solid ? 2 : 8 + Math.sin(t * 5 + d.id) * 3;
    for (const s of [-1, 1]) {
      seg(ctx, d.x + s * 14, d.y + 6, d.x + s * (16 + snap), d.y + 20, 5, FOE);
      seg(ctx, d.x + s * (16 + snap), d.y + 20, d.x + s * snap, d.y + 30, 4, FOE);
      seg(ctx, d.x + s * 14, d.y + 6, d.x + s * (16 + snap), d.y + 20, 2.4, INK);
    }
    weak(ctx, { ...d, y: d.y - 6 }, 10, t);
    const w = 44;
    ctx.fillStyle = INK;
    ctx.fillRect(d.x - w / 2 - 1, d.y - 43, w + 2, 6);
    ctx.fillStyle = DANGER;
    ctx.fillRect(d.x - w / 2, d.y - 42, w * Math.max(0, d.hp / d.maxHp), 4);
  }
}

function hookmaster(ctx: Ctx, b: Boss, t: number): void {
  const F = b.floorY;
  const x = b.x;
  const y = F - 310 + Math.sin(t * 1.6) * 3;
  // Envelope with ribs.
  ctx.beginPath();
  ctx.ellipse(x, y - 30, 224, 60, 0, 0, Math.PI * 2);
  ctx.strokeStyle = FOE;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fill();
  for (let i = -3; i <= 3; i++) {
    ctx.strokeStyle = '#4a2028';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x + i * 30, y - 30, Math.max(8, 60 - Math.abs(i) * 12), 57, 0, -Math.PI / 2, Math.PI / 2, i < 0);
    ctx.stroke();
  }
  plate(ctx, [x + 190, y - 50, x + 258, y - 78, x + 248, y - 20, x + 204, y - 12]);
  // Gondola.
  for (const dx of [-90, 90]) seg(ctx, x + dx, y + 20, x + dx * 0.8, y + 48, 4, INK);
  plate(ctx, [x - 178, y + 46, x + 178, y + 46, x + 150, y + 76, x - 150, y + 76]);
  for (let dx = -130; dx <= 130; dx += 34) {
    ctx.fillStyle = Math.abs(dx) < 40 ? FOE_HOT : SODIUM;
    ctx.fillRect(x + dx - 5, y + 53, 10, 9);
  }
  for (const name of ['gunL', 'gunR']) {
    const gun = partOf(b, name);
    if (gun.dead) {
      plate(ctx, [gun.x - 14, gun.y - 10, gun.x + 14, gun.y - 6, gun.x + 8, gun.y + 8], '#5a3530');
      circle(ctx, gun.x, gun.y - 14 - ((t * 24) % 18), 5, '#3a1f1c');
      continue;
    }
    block(ctx, gun.x - 24, gun.y - 18, 48, 34);
    block(ctx, gun.x - 5, gun.y + 14, 10, 14);
    weak(ctx, { ...gun, y: gun.y - 2 }, 11, t);
  }
  const core = partOf(b, 'core');
  block(ctx, core.x - 36, core.y - 20, 72, 44, FOE, '#1b0b12');
  weak(ctx, core, 16, t);
  // The hook on its chain.
  const hook = partOf(b, 'hook');
  const from = { x: x, y: y + 72 };
  const dx = hook.x - from.x;
  const dy = hook.y - from.y;
  const links = Math.max(2, Math.floor(Math.hypot(dx, dy) / 14));
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  for (let i = 0; i <= links; i++) {
    ctx.beginPath();
    ctx.ellipse(from.x + (dx * i) / links, from.y + (dy * i) / links, 4, 7, Math.atan2(dy, dx) + Math.PI / 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  for (const [w, color] of [[13, FOE], [9, INK]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(hook.x, hook.y - 20);
    ctx.lineTo(hook.x, hook.y + 4);
    ctx.arc(hook.x - 12, hook.y + 4, 12, 0, Math.PI);
    ctx.lineTo(hook.x - 24, hook.y - 8);
    ctx.stroke();
  }
  weak(ctx, { ...hook, y: hook.y - 2 }, 8, t);
}

const ART: Record<Boss['id'], (ctx: Ctx, b: Boss, t: number) => void> = {
  crane,
  shunter,
  gunship,
  warden,
  ladle,
  crucible,
  talons,
  hookmaster,
};

export function drawBoss(ctx: Ctx, world: World): void {
  const b = world.boss;
  if (!b) return;
  ctx.save();
  if (b.state === 'enter') {
    // Arrives from off-screen so the arena reads before the fight does.
    const k = 1 - Math.min(1, b.t / (ENTER_TIME * 0.8));
    const ease = k * k;
    const fromSide = b.id === 'shunter' || b.id === 'warden' || b.id === 'crucible';
    ctx.translate(fromSide ? ease * 320 : 0, fromSide ? 0 : -ease * 420);
  }
  if (b.state === 'shift') ctx.translate(Math.sin(world.time * 80) * 4, 0);
  if (b.dying > 0) {
    ctx.translate(Math.sin(world.time * 90) * 5, (DEATH_TIME - b.dying) * 26);
    ctx.globalAlpha = Math.min(1, b.dying / (DEATH_TIME * 0.6));
  }
  ART[b.id](ctx, b, world.time);
  ctx.restore();
}
