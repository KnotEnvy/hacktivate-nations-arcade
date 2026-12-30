// Bullets, pickups and telegraphed danger zones.
// Friendly fire is long cyan streaks; enemy fire is round with a dark ring;
// anything you can parry is a turning diamond.

import { getPlayerSettings } from '@/lib/playerSettings';
import { blink, idleTime } from '@/games/shared/fx/comfort';
import type { Bullet, Pickup, World, Zone } from '../sim/types';
import { light, makeSprite, stamp, type Sprite } from './cache';
import { AMBER, ALLY, BONE, DANGER, FOE, FOE_HOT, INK, PARRY, SODIUM } from './palette';
import { drawGun } from './runner';

type Ctx = CanvasRenderingContext2D;

const circle = (ctx: Ctx, x: number, y: number, r: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const gear = (ctx: Ctx, x: number, y: number, r: number, spin: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = spin + (i / 16) * Math.PI * 2;
    const rr = i % 2 ? r : r * 0.72;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.fill();
  circle(ctx, x, y, r * 0.3, INK);
};

export { gear };

const sprites: Record<string, Sprite | null> = {};

function orbSprite(): Sprite | null {
  return (sprites.orb ??= makeSprite(32, 32, ctx => {
    const g = ctx.createRadialGradient(16, 16, 4, 16, 16, 16);
    g.addColorStop(0, `${FOE_HOT}cc`);
    g.addColorStop(1, `${FOE_HOT}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    circle(ctx, 16, 16, 9, INK);
    circle(ctx, 16, 16, 7.2, FOE_HOT);
    circle(ctx, 16, 16, 3.2, BONE);
  }));
}

function streakSprite(): Sprite | null {
  return (sprites.streak ??= makeSprite(36, 16, ctx => {
    const g = ctx.createLinearGradient(0, 0, 36, 0);
    g.addColorStop(0, `${ALLY}00`);
    g.addColorStop(1, `${ALLY}ff`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(28, 3.5);
    ctx.lineTo(36, 8);
    ctx.lineTo(28, 12.5);
    ctx.fill();
    ctx.fillStyle = BONE;
    ctx.fillRect(20, 6.4, 13, 3.2);
  }));
}

function bullet(ctx: Ctx, b: Bullet, t: number): void {
  const angle = Math.atan2(b.vy, b.vx);
  switch (b.kind) {
    case 'rivet':
    case 'pellet':
    case 'lance': {
      if (!b.friendly) break;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(angle);
      if (b.kind === 'rivet') stamp(ctx, streakSprite(), -24, -5, 30, 10);
      else if (b.kind === 'pellet') stamp(ctx, streakSprite(), -12, -4, 17, 8);
      else {
        stamp(ctx, streakSprite(), -66, -b.r - 3, 76, (b.r + 3) * 2);
        light(ctx, 0, 0, b.r * 3.2, ALLY, 0.8);
      }
      ctx.restore();
      return;
    }
    case 'disc': {
      light(ctx, b.x, b.y, 18, ALLY, 0.6);
      gear(ctx, b.x, b.y, 11, t * 26, ALLY);
      return;
    }
    case 'parry': {
      ctx.save();
      ctx.translate(b.x, b.y);
      const color = b.friendly ? ALLY : PARRY;
      light(ctx, 0, 0, 20, color, 0.8);
      ctx.rotate(t * 7);
      ctx.fillStyle = color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      circle(ctx, 0, 0, 2.8, BONE);
      ctx.restore();
      // An open ring marks it as something your blade sends back.
      if (!b.friendly) {
        ctx.strokeStyle = BONE;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 13, t * 5, t * 5 + Math.PI * 1.4);
        ctx.stroke();
      }
      return;
    }
    case 'bomb':
    case 'slag': {
      const slag = b.kind === 'slag';
      light(ctx, b.x, b.y, slag ? 24 : 16, slag ? SODIUM : FOE, 0.8);
      circle(ctx, b.x, b.y, b.r + 2, INK);
      circle(ctx, b.x, b.y, b.r, slag ? SODIUM : FOE_HOT);
      circle(ctx, b.x, b.y, b.r * 0.4, Math.floor(t * 14) % 2 ? BONE : INK);
      return;
    }
    case 'flame': {
      const k = Math.max(0, b.life / 0.42);
      light(ctx, b.x, b.y, 12 + (1 - k) * 18, '#ff6a1f', 0.9 * k + 0.1);
      circle(ctx, b.x, b.y, 3 + k * 5, k > 0.5 ? BONE : SODIUM);
      return;
    }
    case 'beamshot': {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(angle);
      ctx.fillStyle = FOE_HOT;
      ctx.fillRect(-40, -3, 44, 6);
      ctx.fillStyle = BONE;
      ctx.fillRect(-16, -1.5, 20, 3);
      ctx.restore();
      stamp(ctx, orbSprite(), b.x - 12, b.y - 12, 24, 24);
      return;
    }
    default:
      break;
  }
  if (b.kind === 'orb' && b.friendly) {
    light(ctx, b.x, b.y, 16, ALLY, 1);
    circle(ctx, b.x, b.y, 6, BONE);
    return;
  }
  stamp(ctx, orbSprite(), b.x - 16, b.y - 16);
}

export function drawBullets(ctx: Ctx, world: World): void {
  for (const b of world.bullets) bullet(ctx, b, world.time);
}

function pickup(ctx: Ctx, item: Pickup, t: number): void {
  const bob = item.key ? Math.sin(idleTime(t) * 3 + item.id) * 4 : 0;
  const x = item.x;
  const y = item.y + bob;
  if (item.kind === 'scrap') {
    gear(ctx, x, y, 7.5, idleTime(t) * 4 + item.id, AMBER);
    return;
  }
  if (item.kind === 'health') {
    if (item.life < 3 && blink(Math.floor(t * 10) % 2, 0)) return;
    light(ctx, x, y, 26, '#5ef2b0', 0.6);
    ctx.fillStyle = INK;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.lineTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12);
    }
    ctx.fill();
    ctx.strokeStyle = '#5ef2b0';
    ctx.lineWidth = 2;
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#5ef2b0';
    ctx.fillRect(x - 2, y - 6, 4, 12);
    ctx.fillRect(x - 6, y - 2, 12, 4);
    return;
  }
  if (item.kind === 'tag') {
    light(ctx, x, y, 28, '#f0b429', 0.55);
    const wide = Math.abs(Math.cos(t * 2.4 + item.id)) * 9 + 2;
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.ellipse(x, y, wide, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    circle(ctx, x, y - 6, 2, INK);
    return;
  }
  if (item.weapon) {
    light(ctx, x, y, 36, ALLY, 0.45);
    ctx.fillStyle = INK;
    ctx.strokeStyle = ALLY;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 20);
    ctx.lineTo(x + 24, y);
    ctx.lineTo(x, y + 20);
    ctx.lineTo(x - 24, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(x - 6, y);
    ctx.scale(0.8, 0.8);
    drawGun(ctx, item.weapon, ALLY, ALLY, 0);
    ctx.restore();
  }
}

export function drawPickups(ctx: Ctx, world: World): void {
  for (const item of world.pickups) pickup(ctx, item, world.time);
}

function hazardBand(ctx: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = FOE;
  ctx.lineWidth = 4;
  const shift = (t * 40) % 20;
  for (let at = x - h + shift; at < x + w; at += 20) {
    ctx.beginPath();
    ctx.moveTo(at, y + h);
    ctx.lineTo(at + h, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Corner marks round a danger volume: enough to judge, without boxing it in. */
function brackets(ctx: Ctx, z: Zone, urgency: number): void {
  const arm = Math.min(16, z.w * 0.2, z.h * 0.4);
  ctx.strokeStyle = urgency > 0.7 ? BONE : FOE;
  ctx.lineWidth = 2 + urgency * 1.5;
  ctx.beginPath();
  for (const [x, dx] of [[z.x, 1], [z.x + z.w, -1]]) {
    for (const [y, dy] of [[z.y, 1], [z.y + z.h, -1]]) {
      ctx.moveTo(x + arm * dx, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + arm * dy);
    }
  }
  ctx.stroke();
}

/** Top and bottom of a lane that is about to be swept. */
function lanes(ctx: Ctx, z: Zone, urgency: number): void {
  ctx.strokeStyle = urgency > 0.7 ? BONE : FOE;
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 9]);
  ctx.beginPath();
  ctx.moveTo(z.x, z.y);
  ctx.lineTo(z.x + z.w, z.y);
  ctx.moveTo(z.x, z.y + z.h);
  ctx.lineTo(z.x + z.w, z.y + z.h);
  ctx.stroke();
  ctx.setLineDash([]);
}

function zone(ctx: Ctx, z: Zone, t: number): void {
  const warning = z.warn > 0;
  const urgency = warning ? 1 - z.warn / (z.warnTotal || 1) : 1;
  const fade = warning ? 0 : Math.max(0, z.live / (z.liveTotal || 1));
  const cx = z.x + z.w / 2;
  const floor = z.y + z.h;

  if (z.kind === 'sweep') {
    if (!warning) return;
    ctx.globalAlpha = 0.14 + urgency * 0.22;
    hazardBand(ctx, z.x, z.y, z.w, z.h, t);
    ctx.globalAlpha = 1;
    lanes(ctx, z, urgency);
    return;
  }

  if (warning) {
    if (z.kind === 'beam') {
      ctx.globalAlpha = 0.25 + urgency * 0.4;
      ctx.fillStyle = FOE;
      ctx.fillRect(z.x, z.y + z.h / 2 - 1 - urgency * 2, z.w, 2 + urgency * 4);
      ctx.globalAlpha = 1;
    } else {
      // Heat rising off the deck: densest where the blow will land.
      ctx.fillStyle = FOE;
      const bands = 4;
      for (let i = 0; i < bands; i++) {
        const h = (z.h * (bands - i)) / bands;
        ctx.globalAlpha = 0.04 + urgency * 0.07;
        ctx.fillRect(z.x, floor - h, z.w, h);
      }
      ctx.globalAlpha = 1;
      brackets(ctx, z, urgency);
    }
    if (z.kind === 'slam' || z.kind === 'mortar' || z.kind === 'cargo') {
      // A closing ring on the deck says exactly when.
      ctx.strokeStyle = urgency > 0.7 ? BONE : FOE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, floor - 2, z.w * (0.9 - urgency * 0.45), 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, floor - 2, z.w * 0.45, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12,7,8,0.65)';
      ctx.fill();
    }
    if (z.kind === 'cargo') {
      // The crate on its way down.
      const fall = Math.max(0, (urgency - 0.35) / 0.65);
      const y = z.y - 360 + fall * fall * 360;
      ctx.fillStyle = INK;
      ctx.strokeStyle = FOE;
      ctx.lineWidth = 2;
      ctx.fillRect(z.x + 6, y, z.w - 12, z.h);
      ctx.strokeRect(z.x + 6, y, z.w - 12, z.h);
      ctx.beginPath();
      ctx.moveTo(z.x + 8, y + 4);
      ctx.lineTo(z.x + z.w - 8, y + z.h - 4);
      ctx.moveTo(z.x + z.w - 8, y + 4);
      ctx.lineTo(z.x + 8, y + z.h - 4);
      ctx.stroke();
    }
    if (z.kind === 'column' || z.kind === 'floor' || z.kind === 'beam') {
      // Chevrons pointing into the lane.
      ctx.fillStyle = FOE;
      const n = z.kind === 'column' ? 1 : Math.max(2, Math.floor(z.w / 120));
      for (let i = 0; i < n; i++) {
        const x = z.x + ((i + 0.5) * z.w) / n;
        const y = z.kind === 'column' ? z.y + 14 : z.y - 16;
        ctx.beginPath();
        ctx.moveTo(x - 9, y);
        ctx.lineTo(x + 9, y);
        ctx.lineTo(x, y + 11);
        ctx.fill();
      }
    }
    return;
  }

  switch (z.kind) {
    case 'beam': {
      ctx.fillStyle = FOE_HOT;
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.fillStyle = BONE;
      ctx.fillRect(z.x, z.y + z.h * 0.3, z.w, z.h * 0.4);
      light(ctx, z.x + z.w, z.y + z.h / 2, 40, FOE, 1);
      break;
    }
    case 'column':
    case 'floor': {
      ctx.globalAlpha = getPlayerSettings().flashes ? 0.9 : 0.75;
      ctx.fillStyle = '#ff6a1f';
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.globalAlpha = 1;
      ctx.fillStyle = BONE;
      for (let x = z.x + 6; x < z.x + z.w - 4; x += 18) {
        const h = z.kind === 'column' ? z.h : 10 + Math.abs(Math.sin(t * 17 + x)) * 26;
        ctx.fillRect(x, floor - h, 6, h);
      }
      break;
    }
    case 'cargo': {
      ctx.fillStyle = INK;
      ctx.strokeStyle = FOE;
      ctx.lineWidth = 2;
      ctx.fillRect(z.x + 6, z.y, z.w - 12, z.h);
      ctx.strokeRect(z.x + 6, z.y, z.w - 12, z.h);
      break;
    }
    case 'slam':
      if (z.dmg <= 0) break;
    // falls through
    case 'mortar':
    case 'shock': {
      light(ctx, cx, floor - 16, z.w * 0.9, SODIUM, fade);
      ctx.strokeStyle = BONE;
      ctx.lineWidth = 3 * fade + 1;
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + (i / 6) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 12, floor + Math.sin(a) * 12);
        ctx.lineTo(cx + Math.cos(a) * z.w * (0.75 - fade * 0.25), floor + Math.sin(a) * z.h * (1.1 - fade * 0.3));
        ctx.stroke();
      }
      break;
    }
    default:
      ctx.fillStyle = DANGER;
      ctx.fillRect(z.x, z.y, z.w, z.h);
  }
}

export function drawZones(ctx: Ctx, world: World): void {
  for (const z of world.zones) zone(ctx, z, idleTime(world.time));
}
