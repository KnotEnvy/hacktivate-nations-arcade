// Each boss is its own silhouette. Weak points glow and pulse when they can be
// hurt, and sit dark and shuttered when they cannot.

import { idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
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
    circle(ctx, x, y, r, part.flash > 0 && getPlayerSettings().flashes ? BONE : EMBER);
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

/** Structure behind the fight: dimmer than anything that can hurt. */
const FAR = '#6e2a24';
const FAR_FILL = '#231011';

/** A braced steel member between two heights or two ends. */
function truss(ctx: Ctx, x: number, y: number, w: number, h: number, edge: string, fill: string): void {
  block(ctx, x, y, w, h, edge, fill);
  const upright = h > w;
  const span = upright ? h : w;
  const depth = upright ? w : h;
  for (let at = 0, flip = false; at < span - 4; at += depth, flip = !flip) {
    const next = Math.min(span, at + depth);
    const [a, b] = flip ? [depth, 0] : [0, depth];
    if (upright) seg(ctx, x + a, y + at, x + b, y + next, 3, edge);
    else seg(ctx, x + at, y + a, x + next, y + b, 3, edge);
  }
}

function wheel(ctx: Ctx, x: number, y: number, r: number, spin: number, edge = FOE): void {
  circle(ctx, x, y, r + 2, edge);
  circle(ctx, x, y, r, INK);
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI) / 3;
    seg(ctx, x - Math.cos(a) * (r - 2), y - Math.sin(a) * (r - 2), x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2), 2.2, '#8a4a3a');
  }
  circle(ctx, x, y, r * 0.28, STEEL);
}

function cog(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  for (let i = 0; i < 10; i++) {
    const a = spin + (i * Math.PI) / 5;
    seg(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5), 6, '#8a4a3a');
  }
  wheel(ctx, x, y, r, spin, '#8a4a3a');
}

/** Alternate links, seen face on and edge on. */
function chain(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string): void {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const ux = (x1 - x0) / (length || 1);
  const uy = (y1 - y0) / (length || 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  for (let at = 0, i = 0; at < length; at += 9, i++) {
    ctx.beginPath();
    ctx.ellipse(x0 + ux * (at + 5), y0 + uy * (at + 5), 6.5, i % 2 ? 1.6 : 4, Math.atan2(uy, ux), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function puffs(ctx: Ctx, x: number, y: number, t: number, color: string): void {
  for (let i = 0; i < 4; i++) {
    // Wrapped upward: callers offset the clock, sometimes below zero.
    const k = (((t * 0.8 + i / 4) % 1) + 1) % 1;
    ctx.globalAlpha = 0.55 * (1 - k);
    circle(ctx, x + k * 26, y - k * 46, 6 + k * 13, color);
  }
  ctx.globalAlpha = 1;
}

/** One finger of the grab: knuckle, hydraulic ram and hooked tip. */
function talon(ctx: Ctx, x: number, y: number, side: number, spread: number): void {
  const kx = x + side * (48 + spread);
  const ky = y + 6;
  const tx = x + side * (26 + spread);
  const ty = y + 38;
  seg(ctx, x + side * 30, y - 16, kx, ky, 13, FOE);
  seg(ctx, x + side * 30, y - 16, kx, ky, 9, INK);
  seg(ctx, x + side * 16, y - 26, kx - side * 4, ky - 8, 5, STEEL);
  plate(ctx, [kx - side * 7, ky - 2, kx + side * 6, ky + 2, tx + side * 10, ty - 8, tx - side * 8, ty + 2, tx + side * 1, ty - 14]);
  circle(ctx, kx, ky, 6, STEEL);
  circle(ctx, kx, ky, 2.4, INK);
}

function crane(ctx: Ctx, b: Boss, t: number): void {
  const F = b.floorY;
  const top = F - 392;
  const m = partOf(b, 'magnet');
  const mid = (b.x0 + b.x1) / 2;
  const tx = b.state === 'swing' ? mid : m.x;
  const busy = b.state === 'stuck' || b.state === 'windup';

  // Legs at either side and the bridge they carry.
  for (const x of [b.x0 + 6, b.x1 - 38]) truss(ctx, x, top + 10, 32, F - top - 10, FAR, FAR_FILL);
  truss(ctx, b.x0, top - 22, b.x1 - b.x0, 32, FOE, INK);
  rivetRow(ctx, b.x0 + 8, b.x1 - 8, top - 18);
  // Spare tackle hanging from the bridge, never quite still.
  [b.x0 + 110, mid + 190, b.x1 - 96].forEach((x, i) => {
    const sway = Math.sin(t * 1.7 + i * 2) * 9 + (busy ? Math.sin(t * 19 + i) * 3 : 0);
    const low = top + 74 + i * 18;
    chain(ctx, x, top + 10, x + sway, low, FAR);
    ctx.strokeStyle = FAR;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x + sway, low + 9, 8, -Math.PI / 2, Math.PI * 0.9);
    ctx.stroke();
  });

  // The engine house that rides the bridge.
  const lean = Math.sign(m.x - tx) * 5;
  block(ctx, tx - 92, top - 54, 30, 34, FOE, '#241012');
  plate(ctx, [tx - 66, top - 22, tx - 66, top - 66, tx - 40, top - 84, tx + 44, top - 84, tx + 66, top - 62, tx + 66, top - 22]);
  block(ctx, tx + 26, top - 104, 14, 22);
  puffs(ctx, tx + 33, top - 108, t * (busy ? 2.2 : 1), '#3a1f1c');
  ctx.fillStyle = '#2a0e10';
  ctx.fillRect(tx - 46 + lean, top - 70, 66, 17);
  for (const dx of [-36, -6]) {
    ctx.fillStyle = FOE_HOT;
    ctx.fillRect(tx + dx + lean * 2, top - 66, 16, 8);
  }
  light(ctx, tx - 14 + lean, top - 62, 44, FOE, 0.55);
  cog(ctx, tx + 46, top - 40, 13, tx * 0.05 + t * (busy ? 5 : 1.4));
  for (const off of [-46, 46]) wheel(ctx, tx + off, top - 20, 11, tx * 0.09);
  rivetRow(ctx, tx - 58, tx + 24, top - 34);

  // Drums under the bridge pay out as the head travels.
  const bow = Math.sin(t * 3) * 4 + (b.state === 'swing' ? Math.cos(b.t * 2.05) * 30 : 0);
  for (const off of [-24, 24]) {
    wheel(ctx, tx + off, top + 24, 12, (m.y + m.x) * 0.07 * Math.sign(off));
    ctx.strokeStyle = FOE;
    for (const [width, color] of [[6, FOE], [3, INK]] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(tx + off, top + 24);
      ctx.quadraticCurveTo((tx + m.x) / 2 + off + bow, (top + m.y) / 2, m.x + off, m.y - 26);
      ctx.stroke();
    }
  }

  // The head: a coil housing with a grab either side.
  const spread = b.state === 'stuck' ? -12 : b.state === 'mark' || b.state === 'drop' ? 12 : Math.sin(t * 4) * 3;
  talon(ctx, m.x, m.y, -1, spread);
  talon(ctx, m.x, m.y, 1, spread);
  plate(ctx, [m.x - 26, m.y - 32, m.x + 26, m.y - 32, m.x + 38, m.y - 6, m.x + 36, m.y + 16, m.x - 36, m.y + 16, m.x - 38, m.y - 6]);
  for (const y of [-24, -14]) seg(ctx, m.x - 29, m.y + y, m.x + 29, m.y + y, 3, '#5a2a24');
  rivetRow(ctx, m.x - 28, m.x + 28, m.y + 8);
  block(ctx, m.x - 34, m.y + 14, 68, 10, FOE, '#241012');
  for (let x = m.x - 30; x < m.x + 24; x += 14) seg(ctx, x, m.y + 22, x + 7, m.y + 16, 5, SODIUM);
  if (b.state === 'track' || b.state === 'mark') {
    // The coil is live: arcs crawl under it.
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const x = m.x - 28 + ((t * 90 + i * 23) % 56);
      ctx.beginPath();
      ctx.moveTo(x, m.y + 25);
      ctx.lineTo(x + 5, m.y + 31 + Math.sin(t * 40 + i) * 3);
      ctx.lineTo(x - 2, m.y + 37);
      ctx.stroke();
    }
  }
  if (b.state === 'stuck') {
    for (let i = 0; i < 8; i++) {
      const k = (t * 2.4 + i / 8) % 1;
      const side = i % 2 ? 1 : -1;
      circle(ctx, m.x + side * (30 + k * 44), F - 4 - Math.sin(k * Math.PI) * 24, 2.6 * (1 - k), SODIUM);
    }
  }
  weak(ctx, { ...m, y: m.y - 6 }, 13, t);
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
  // Steam dome with a rocking valve, and a sand box behind it.
  plate(ctx, [-4, -94, -2, -108, 6, -114, 14, -108, 16, -94]);
  seg(ctx, 6, -114, 6 + Math.sin(t * 7) * 4, -123, 3, STEEL);
  circle(ctx, 6 + Math.sin(t * 7) * 4, -124, 3, FOE);
  block(ctx, -30, -106, 18, 12);
  rivetRow(ctx, -88, -38, -66);
  // Fire grate under the cab window.
  for (let i = 0; i < 4; i++) {
    seg(ctx, -82 + i * 10, -60, -82 + i * 10, -46, 4, SODIUM);
    seg(ctx, -82 + i * 10, -46 - Math.abs(Math.sin(t * 9 + i * 2)) * 9, -82 + i * 10, -46, 4, FOE_HOT);
  }
  // Rear coupling, swinging loose.
  chain(ctx, -96, -34, -114 - Math.sin(t * 3) * 4, -20 + Math.sin(t * 3) * 6, STEEL);
  block(ctx, -94, -40, 178, 14);
  rivetRow(ctx, -86, 76, -33);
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
  // Cylinder and piston rod driving the front wheel.
  seg(ctx, 34 + Math.cos(spin) * 9, -19 + Math.sin(spin) * 9, 62 + Math.cos(spin) * 7, -27, 4, STEEL);
  block(ctx, 62 + Math.cos(spin) * 7, -36, 24, 18);
  if (rattle) for (const x of [-42, 62]) puffs(ctx, x, -14, t * 3 + x, '#7a4a44');
  block(ctx, 80, -68, 24, 44);
  for (const y of [-58, -46, -34]) seg(ctx, 84, y, 100, y, 3, '#5a3530');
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

/** A muzzle gathering itself: the sign that rounds are about to leave it. */
function windUp(ctx: Ctx, x: number, y: number, since: number): void {
  const k = Math.min(1, since * 1.6);
  light(ctx, x, y, 22 + 26 * k, FOE_HOT, 0.45 + 0.4 * k);
  circle(ctx, x, y, 2.5 + 5 * k, FOE_HOT);
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 26 - 16 * k, since * 9, since * 9 + Math.PI * 1.4);
  ctx.stroke();
}

function gunship(ctx: Ctx, b: Boss, t: number): void {
  const m = partOf(b, 'body');
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.scale(b.facing, 1);
  // A searchlight that hunts below the hull.
  const sweep = Math.sin(t * 1.3) * 46;
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = BONE;
  ctx.beginPath();
  ctx.moveTo(34, 18);
  ctx.lineTo(sweep + 34, 170);
  ctx.lineTo(sweep + 96, 170);
  ctx.fill();
  ctx.globalAlpha = 1;
  puffs(ctx, -44, -6, -t * 1.7, '#3a1f1c');
  const rotor = Math.abs(Math.cos(t * 26)) * 78 + 12;
  ctx.globalAlpha = 0.22;
  seg(ctx, -90, -42, 90, -42, 8, FOE);
  ctx.globalAlpha = 1;
  seg(ctx, -rotor, -42, rotor, -42, 3, FOE);
  seg(ctx, 0, -42, 0, -20, 6, INK);
  wheel(ctx, 0, -40, 7, t * 18, STEEL);
  plate(ctx, [-30, -22, 24, -24, 56, -6, 52, 10, 20, 22, -26, 16, -40, 0]);
  plate(ctx, [-36, -10, -84, -16, -86, -8, -36, 6]);
  plate(ctx, [-80, -16, -96, -38, -76, -14]);
  const tail = Math.abs(Math.sin(t * 30)) * 18;
  seg(ctx, -92, -14 - tail, -92, -14 + tail, 2.4, STEEL);
  plate(ctx, [18, -18, 36, -12, 44, -2, 18, -2], FOE, '#6e1e22', 1);
  block(ctx, 26, 14, 34, 7);
  for (const x of [-22, -6, 10]) seg(ctx, x, -16, x, 14, 2, '#5a2a24');
  rivetRow(ctx, -28, 40, 6);
  wheel(ctx, -8, 24, 9, t * 6, '#8a4a3a');
  seg(ctx, -16, 20, -24, 32, 3, INK);
  seg(ctx, 14, 22, 20, 32, 3, INK);
  seg(ctx, -34, 32, 30, 32, 3, FOE);
  ctx.restore();
  weak(ctx, { ...m, x: m.x - b.facing * 6, y: m.y + 2 }, 11, t);
  if (b.state === 'strafe' && b.count === 0) windUp(ctx, m.x, m.y + 20, b.t);
}

function warden(ctx: Ctx, b: Boss, t: number): void {
  const F = b.floorY;
  const x = b.x1 - 164;
  plate(ctx, [x, F, x, F - 176, x + 26, F - 204, x + 156, F - 204, x + 156, F]);
  for (let y = F - 176; y < F - 10; y += 38) {
    seg(ctx, x + 8, y, x + 156, y, 2, '#3a1c12');
    rivetRow(ctx, x + 14, x + 150, y + 8);
  }
  // Works seen through the plating: flywheel, pistons, furnace slits and pipes.
  block(ctx, x + 88, F - 146, 62, 62, '#5a2a24', '#1b0b0c');
  cog(ctx, x + 119, F - 115, 20, t * (1 + b.phase * 0.8));
  for (let i = 0; i < 3; i++) {
    const drop = Math.abs(Math.sin(t * 3.2 + i * 1.1)) * 14;
    block(ctx, x + 92 + i * 20, F - 72, 12, 40, '#5a2a24', '#160a0b');
    seg(ctx, x + 98 + i * 20, F - 68, x + 98 + i * 20, F - 56 + drop, 4, STEEL);
  }
  ctx.fillStyle = SODIUM;
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = 0.45 + Math.sin(t * 5 + i) * 0.25;
    ctx.fillRect(x + 92 + i * 12, F - 22, 6, 12);
  }
  ctx.globalAlpha = 1;
  seg(ctx, x + 140, F - 204, x + 140, F - 158, 8, '#5a2a24');
  seg(ctx, x + 112, F - 160, x + 144, F - 160, 8, '#5a2a24');
  puffs(ctx, x + 138, F - 214, t * 1.6, '#7a4a44');
  block(ctx, x + 60, F - 238, 50, 34);
  seg(ctx, x + 70, F - 228, x + 100, F - 228, 4, '#5a2a24');
  seg(ctx, x + 70, F - 218, x + 100, F - 218, 4, '#5a2a24');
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
  if (b.count === 0 && (b.state === 'burstTop' || b.state === 'burstLow')) {
    const gun = partOf(b, b.state === 'burstTop' ? 'turretTop' : 'turretLow');
    windUp(ctx, gun.x - 30, gun.y, b.t);
  }
  if (b.count === 0 && b.state === 'spray') windUp(ctx, core.x - 30, core.y, b.t);
}

function ladle(ctx: Ctx, b: Boss, t: number): void {
  const F = b.floorY;
  const rail = F - 330;
  const m = partOf(b, 'pot');
  const mid = (b.x0 + b.x1) / 2;

  // Runway: columns at the sides carrying a twin girder.
  for (const x of [b.x0 + 6, b.x1 - 36]) truss(ctx, x, rail, 30, F - rail, FAR, FAR_FILL);
  truss(ctx, b.x0, rail - 30, b.x1 - b.x0, 26, FOE, INK);
  seg(ctx, b.x0, rail - 40, b.x1, rail - 40, 7, FAR);
  rivetRow(ctx, b.x0 + 8, b.x1 - 8, rail - 26);
  [mid - 260, mid + 250].forEach((x, i) => {
    const sway = Math.sin(t * 1.5 + i * 3) * 8;
    chain(ctx, x, rail - 4, x + sway, rail + 86, FAR);
    block(ctx, x + sway - 9, rail + 86, 18, 22, FAR, FAR_FILL);
  });

  // Carriage with its winch and watching lamp.
  block(ctx, m.x - 66, rail - 46, 132, 50);
  block(ctx, m.x - 40, rail - 70, 54, 24);
  puffs(ctx, m.x + 40, rail - 54, t, '#3a140c');
  block(ctx, m.x + 32, rail - 60, 16, 14);
  ctx.fillStyle = FOE_HOT;
  ctx.fillRect(m.x - 30, rail - 63, 34, 9);
  light(ctx, m.x - 13, rail - 58, 36, FOE, 0.6);
  for (const off of [-48, 48]) wheel(ctx, m.x + off, rail - 4, 12, m.x * 0.085);
  cog(ctx, m.x, rail - 20, 14, (m.y + m.x) * 0.06);
  rivetRow(ctx, m.x - 56, m.x + 56, rail - 38);

  // Lean: toward the pour, a shudder before it, a slosh after a spill.
  const pouring = b.state === 'pour';
  const tip =
    pouring
      ? Math.sign(b.aim || 1) * Math.min(0.26, b.t * 0.4)
      : b.state === 'spill'
        ? Math.sin(t * 17) * 0.11
        : b.state === 'aim'
          ? Math.sin(t * 46) * 0.035 * Math.min(1, b.t * 2)
          : Math.sin(t * 1.9) * 0.045;

  // Chains down to the bail that cradles the pot.
  for (const side of [-1, 1]) {
    chain(ctx, m.x + side * 26, rail + 6, m.x + side * 70, m.y - 46, '#a0462f');
    seg(ctx, m.x + side * 70, m.y - 48, m.x + side * 62, m.y - 6, 14, FOE);
    seg(ctx, m.x + side * 70, m.y - 48, m.x + side * 62, m.y - 6, 9, INK);
  }

  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(tip);
  // The crown of molten iron, never level.
  ctx.fillStyle = EMBER;
  ctx.beginPath();
  ctx.moveTo(-50, -28);
  for (let x = -50; x <= 50; x += 10) ctx.lineTo(x, -38 - Math.sin(t * 7 + x * 0.14) * 5 - (x > -30 && x < 30 ? 3 : 0));
  ctx.lineTo(50, -28);
  ctx.closePath();
  ctx.fill();
  light(ctx, 0, -36, 74, SODIUM, 0.75);
  plate(ctx, [-56, -28, 56, -28, 46, 28, 30, 40, -30, 40, -46, 28]);
  block(ctx, -62, -34, 124, 11);
  // Riveted hoops and a lining that has worn thin in places.
  for (const y of [-12, 24]) {
    seg(ctx, -52 + (y + 28) * 0.18, y, 52 - (y + 28) * 0.18, y, 8, '#3a1c12');
    rivetRow(ctx, -40, 40, y);
  }
  for (const [x, y] of [[-34, 6], [31, 12]]) seg(ctx, x, y, x + 9, y + 9, 2.5, SODIUM);
  // Brow slits and a grated mouth.
  ctx.fillStyle = FOE_HOT;
  ctx.fillRect(-36, -5, 17, 6);
  ctx.fillRect(19, -5, 17, 6);
  ctx.fillStyle = SODIUM;
  ctx.fillRect(-20, 28, 40, 8);
  for (let x = -14; x < 20; x += 8) seg(ctx, x, 27, x, 37, 3, INK);
  for (const side of [-1, 1]) {
    wheel(ctx, side * 60, -12, 9, tip * 8, '#a0462f');
    block(ctx, side * 56 - 8, 4, 16, 22, FOE, '#241012');
  }
  ctx.restore();

  // Drips off the lip.
  for (let i = 0; i < 3; i++) {
    const k = (t * 1.3 + i / 3) % 1;
    const side = i % 2 ? 1 : -1;
    circle(ctx, m.x + side * (50 + i * 3), m.y - 24 + k * k * 74, 3.4 * (1 - k * 0.6), SODIUM);
  }
  weak(ctx, { ...m, y: m.y + 8 }, 14, t);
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
  for (const dx of [-30, 40, 84]) {
    block(ctx, x + dx, F - 250, 20, 56);
    block(ctx, x + dx - 4, F - 256, 28, 9);
    seg(ctx, x + dx + 2, F - 226, x + dx + 18, F - 226, 4, '#5a2a24');
    light(ctx, x + dx + 10, F - 254, 16, EMBER, 0.45 + Math.sin(t * 6 + dx) * 0.2);
  }
  // Works behind the plating: meshed cogs, steam pipes, a gauge and the grate.
  const heat = 0.35 + b.phase * 0.18;
  cog(ctx, x + 46, F - 94, 27, t * (0.7 + b.phase * 0.5));
  cog(ctx, x + 72, F - 140, 13, -t * (1.45 + b.phase));
  for (const [x0, y0, x1, y1] of [[78, -196, 78, -168], [78, -168, 92, -154], [92, -154, 92, -58], [-44, -176, 20, -176]]) {
    seg(ctx, x + x0, F + y0, x + x1, F + y1, 9, '#5a2a24');
    circle(ctx, x + x1, F + y1, 7, '#6e2a24');
  }
  circle(ctx, x + 14, F - 142, 16, '#8a4a3a');
  circle(ctx, x + 14, F - 142, 12, INK);
  const needle = -2.4 + heat * 2.4 + Math.sin(t * 17) * 0.12;
  seg(ctx, x + 14, F - 142, x + 14 + Math.cos(needle) * 11, F - 142 + Math.sin(needle) * 11, 2.4, BONE);
  block(ctx, x - 20, F - 52, 108, 40, '#6e2a24', '#160806');
  for (let i = 0; i < 8; i++) {
    ctx.globalAlpha = Math.min(1, heat + Math.sin(t * 8 + i * 1.7) * 0.25);
    ctx.fillStyle = SODIUM;
    ctx.fillRect(x - 12 + i * 12, F - 46, 6, 28);
  }
  ctx.globalAlpha = 1;
  light(ctx, x + 34, F - 32, 70, EMBER, heat);
  rivetRow(ctx, x - 70, x + 90, F - 10);
  rivetRow(ctx, x - 56, x + 62, F - 186 + breathe);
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
  seg(ctx, x - 40, F - 120, (elbow.x + fx) / 2, (elbow.y + fy - 20) / 2, 7, STEEL);
  wheel(ctx, x - 66, F - 168, 17, t * 0.6, '#8a4a3a');
  wheel(ctx, elbow.x, elbow.y, 13, fx * 0.04, '#8a4a3a');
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
    wheel(ctx, d.x, d.y - 31, 4, t * 22, STEEL);
    rivetRow(ctx, d.x - 14, d.x + 14, d.y + 2);
    if (Math.sin(t * 8 + d.id) > 0) circle(ctx, d.x + 24, d.y - 12, 2.6, BONE);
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
  const flap = Math.sin(t * 1.1) * 7;
  plate(ctx, [x + 190, y - 50, x + 258, y - 78 + flap, x + 248, y - 20 + flap, x + 204, y - 12]);
  // Seams, patches and a painted jaw so the envelope reads as a skin over a frame.
  for (const [ry, shade] of [[20, '#4a2028'], [40, '#321820']] as const) {
    ctx.strokeStyle = shade;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 30, 214, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const [px, py] of [[-150, -52], [104, -18], [52, -64]]) block(ctx, x + px, y + py, 30, 18, '#5a2a24', '#1b0b0c');
  for (let i = 0; i < 6; i++) {
    plate(ctx, [x - 196 + i * 17, y - 22, x - 188 + i * 17, y - 4 - (i % 2) * 4, x - 180 + i * 17, y - 22], FOE, '#6e1e22', 1.5);
  }
  ctx.fillStyle = FOE_HOT;
  ctx.fillRect(x - 176, y - 48, 30, 7);
  light(ctx, x - 161, y - 45, 30, FOE, 0.6);
  // Engine pods with turning screws.
  for (const side of [-1, 1]) {
    const ex = x + side * 196;
    seg(ctx, x + side * 160, y + 20, ex, y + 34, 7, '#6e2a24');
    block(ctx, ex - 18, y + 26, 36, 20);
    const blade = Math.abs(Math.cos(t * 24 + side)) * 26 + 4;
    seg(ctx, ex + side * 22, y + 36 - blade, ex + side * 22, y + 36 + blade, 3, STEEL);
    circle(ctx, ex + side * 22, y + 36, 4, FOE);
    puffs(ctx, ex - 22, y + 30, t * 1.4 + side, '#5a2a30');
  }
  for (const dx of [-150, -40, 40, 150]) seg(ctx, x + dx * 1.1, y + 6, x + dx * 0.9, y + 48, 2, '#5a2a24');
  // Gondola.
  for (const dx of [-90, 90]) seg(ctx, x + dx, y + 20, x + dx * 0.8, y + 48, 4, INK);
  plate(ctx, [x - 178, y + 46, x + 178, y + 46, x + 150, y + 76, x - 150, y + 76]);
  for (let dx = -130; dx <= 130; dx += 34) {
    ctx.fillStyle = Math.abs(dx) < 40 ? FOE_HOT : SODIUM;
    ctx.fillRect(x + dx - 5, y + 53, 10, 9);
  }
  rivetRow(ctx, x - 140, x + 144, y + 69);
  cog(ctx, x - 62, y + 80, 9, t * 1.8);
  cog(ctx, x + 62, y + 80, 9, -t * 1.8);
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
  const shaking = getPlayerSettings().screenShake > 0;
  if (b.state === 'shift' && shaking) ctx.translate(Math.sin(world.time * 80) * 4, 0);
  if (b.dying > 0) {
    ctx.translate(shaking ? Math.sin(world.time * 90) * 5 : 0, (DEATH_TIME - b.dying) * 26);
    ctx.globalAlpha = Math.min(1, b.dying / (DEATH_TIME * 0.6));
  }
  // Sways and pulses are decoration; the boss's moves come from its state.
  ART[b.id](ctx, b, idleTime(world.time));
  ctx.restore();
}
