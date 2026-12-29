// Skaters and goalies seen from the floodlights, plus the puck.

import { goalieHalves } from '../sim/goalie';
import { attackDir, PUCK_R, SKATER_R } from '../sim/rink';
import type { Goalie, Skater } from '../sim/types';
import { INK, roundRect, shade, type Ctx, type Jersey } from './kit';

const TAU = Math.PI * 2;
/** Skaters are drawn a little over their footprint so they read on a phone. */
const SPRITE = 1.14;

const oval = (
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string
) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
};

const disc = (ctx: Ctx, x: number, y: number, r: number, fill: string) =>
  oval(ctx, x, y, r, r, fill);

const stroke = (
  ctx: Ctx,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number
) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
};

export function drawShadow(ctx: Ctx, x: number, y: number, r: number): void {
  oval(ctx, x + 4, y + 6, r * 1.1, r * 0.9, 'rgba(12, 34, 66, 0.24)');
}

export function drawSkater(ctx: Ctx, s: Skater, jersey: Jersey): void {
  const speed = Math.hypot(s.vx, s.vy);
  const swing =
    s.braking > 0 ? 0 : Math.sin(s.stride * 4.2) * Math.min(1, speed / 110);
  const hand = s.deking > 0 ? -s.hand : s.hand;

  drawShadow(ctx, s.x, s.y, SKATER_R);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.stun > 0 ? s.heading + Math.sin(s.stun * 22) * 0.5 : s.heading);
  ctx.scale(SPRITE, SPRITE);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Skates push out to the side in turn; a stop plants both across.
  if (s.braking > 0) {
    stroke(ctx, 1, -12, 3, -1, INK.outline, 4.5);
    stroke(ctx, -7, 1, -5, 12, INK.outline, 4.5);
  } else {
    for (const side of [-1, 1]) {
      const push = Math.max(0, swing * side);
      const x = -5 - push * 8;
      const y = side * (7 + push * 6);
      stroke(ctx, x - 5, y + side * push * 3, x + 7, y, INK.outline, 4.4);
      stroke(
        ctx,
        x - 5,
        y + side * push * 3 + side * 1.6,
        x + 7,
        y + side * 1.6,
        '#c9d6e8',
        1
      );
    }
  }
  oval(ctx, -3, 0, 8.5, 11, shade(jersey.body, -0.45));

  // Stick: from the gloves to the blade on the ice.
  const reach = s.poking > 0 ? SKATER_R + 20 : SKATER_R + 9;
  const bx = s.checking > 0 ? 8 : reach;
  const by = s.checking > 0 ? hand * 18 : hand * 6;
  stroke(ctx, 3, -hand * 4, bx, by, INK.outline, 4.2);
  stroke(ctx, 3, -hand * 4, bx, by, '#d9b072', 2.2);
  stroke(ctx, bx, by, bx + 2, by - hand * 8, INK.outline, 4.6);
  if (s.charge >= 0) {
    // Wound up: the blade is cocked behind.
    stroke(ctx, 3, hand * 8, -15, hand * 17, INK.outline, 4.2);
    stroke(ctx, 3, hand * 8, -15, hand * 17, '#d9b072', 2.2);
  }

  // Shoulders and jersey.
  const lean = s.checking > 0 ? 3 : 0;
  oval(ctx, lean, 0, 10.8, 15.4, INK.outline);
  oval(ctx, lean, 0, 9.2, 13.8, jersey.body);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(lean, 0, 9.2, 13.8, 0, 0, TAU);
  ctx.clip();
  ctx.fillStyle = jersey.trim;
  if (jersey.hoops) {
    ctx.fillRect(lean - 7, -15, 3.2, 30);
    ctx.fillRect(lean + 1, -15, 3.2, 30);
  } else {
    ctx.fillRect(lean - 10, -12.2, 20, 3.2);
    ctx.fillRect(lean - 10, 9, 20, 3.2);
  }
  ctx.restore();

  // Arms and gloves.
  for (const side of [-1, 1]) {
    stroke(
      ctx,
      lean + 1,
      side * 11,
      10,
      side * 3 + hand * 1.5,
      INK.outline,
      6.6
    );
    stroke(
      ctx,
      lean + 1,
      side * 11,
      10,
      side * 3 + hand * 1.5,
      jersey.body,
      4.4
    );
    disc(ctx, 10.5, side * 3 + hand * 1.5, 3, INK.outline);
  }

  // Helmet.
  disc(ctx, lean + 1.5, 0, 7.6, INK.outline);
  disc(ctx, lean + 1.5, 0, 6.2, jersey.helmet);
  stroke(ctx, lean - 3, 0, lean + 6, 0, jersey.trim, 1.8);
  disc(ctx, lean - 0.5, -2.4, 1.8, 'rgba(255, 255, 255, 0.55)');
  ctx.restore();

  if (s.stun > 0.15) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK.outline;
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const a = s.stun * 9 + (i * TAU) / 3;
      star(ctx, s.x + Math.cos(a) * 13, s.y - 14 + Math.sin(a) * 5, 4.2);
    }
  }
}

function star(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

export function drawGoalie(ctx: Ctx, g: Goalie, jersey: Jersey): void {
  const { up, down } = goalieHalves(g);
  const out = attackDir(g.side);
  drawShadow(ctx, g.x, g.y, 16);
  ctx.save();
  ctx.translate(g.x, g.y);
  // Deeper than life to be readable, but no wider than the save it can make.
  ctx.scale(out * 1.2, 1.04);
  ctx.lineCap = 'round';

  // Leg pads stretch to the side the save goes.
  for (const [dir, reach] of [
    [-1, up],
    [1, down],
  ]) {
    const top = dir < 0 ? -reach - 2 : 3;
    const height = reach - 1;
    ctx.fillStyle = INK.outline;
    roundRect(ctx, -6, top - 1.5, 15, height + 3, 5);
    ctx.fill();
    ctx.fillStyle = '#f4f6fb';
    roundRect(ctx, -4.5, top, 12, height, 4);
    ctx.fill();
    ctx.fillStyle = jersey.body;
    ctx.fillRect(-4.5, top + height * 0.4, 12, 2.6);
  }
  // Stick paddle held across the front.
  stroke(ctx, 6, -12, 14, 9, INK.outline, 5);
  stroke(ctx, 6, -12, 14, 9, '#d9b072', 3);
  stroke(ctx, 14, 9, 13, 18, INK.outline, 5);

  oval(ctx, -1, 0, 10, 14, INK.outline);
  oval(ctx, -1, 0, 8.4, 12.4, jersey.body);
  ctx.fillStyle = jersey.trim;
  ctx.fillRect(-5, -12, 3, 24);

  // Catcher and blocker.
  disc(ctx, 6, -13, 6, INK.outline);
  disc(ctx, 6, -13, 4.4, jersey.trim === '#ffffff' ? '#d9e2f0' : jersey.trim);
  ctx.fillStyle = INK.outline;
  roundRect(ctx, 2, 9, 10, 10, 2);
  ctx.fill();
  ctx.fillStyle = '#e8edf6';
  roundRect(ctx, 3.5, 10.5, 7, 7, 1.5);
  ctx.fill();

  // Masked helmet with its cage.
  disc(ctx, 1, 0, 8, INK.outline);
  disc(ctx, 1, 0, 6.6, jersey.helmet);
  stroke(ctx, 4.5, -4, 4.5, 4, '#23304d', 1.3);
  stroke(ctx, 6.6, -2.6, 6.6, 2.6, '#23304d', 1.1);
  stroke(ctx, 2, 0, 7.4, 0, '#23304d', 1.1);
  disc(ctx, -1.5, -2.6, 1.7, 'rgba(255, 255, 255, 0.55)');
  ctx.restore();
}

export function drawPuck(
  ctx: Ctx,
  x: number,
  y: number,
  speed: number,
  vx: number,
  vy: number,
  time: number,
  loose: boolean
): void {
  if (speed > 230) {
    ctx.lineCap = 'round';
    const k = Math.min(0.09, 34 / speed);
    stroke(
      ctx,
      x - vx * k,
      y - vy * k,
      x,
      y,
      'rgba(20, 45, 80, 0.3)',
      PUCK_R * 1.7
    );
  }
  oval(ctx, x + 2, y + 3, PUCK_R + 1, PUCK_R, 'rgba(10, 30, 60, 0.28)');
  // A halo so the little black disc is never lost.
  if (loose) {
    const pulse = 1 + Math.sin(time * 9) * 0.12;
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(8, 17, 34, 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, (PUCK_R + 6) * pulse, 0, TAU);
    ctx.stroke();
  }
  disc(ctx, x, y, PUCK_R + 2.2, '#ffffff');
  disc(ctx, x, y, PUCK_R + 0.4, '#05070d');
  disc(ctx, x - 1.4, y - 1.6, 1.3, 'rgba(160, 185, 220, 0.8)');
}
