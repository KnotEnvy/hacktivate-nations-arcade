// Skaters and goalies seen from the floodlights, plus the puck. Everything is
// drawn facing +x and turned to the heading.

import { idleTime } from '@/games/shared/fx/comfort';
import { goalieHalves } from '../sim/goalie';
import { attackDir, PUCK_R, SKATER_R } from '../sim/rink';
import type { Goalie, Skater } from '../sim/types';
import {
  displayFont,
  INK,
  roundRect,
  shade,
  type Ctx,
  type Jersey,
} from './kit';

const TAU = Math.PI * 2;
/** Skaters are drawn a little over their footprint. */
const SPRITE = 1.2;

const BOOT = '#10141f';
const BLADE = '#e3edf9';
const WOOD = '#d9b072';
const GLOVE = '#141b2d';

export interface Pose {
  /** Radians a second the heading is swinging, smoothed. */
  turn: number;
  /** 1 falling to 0 after a shot or a pass. */
  follow: number;
  /** Seconds into a celebration, or -1. */
  cheer: number;
  /** The scorer gets the knee slide. */
  hero: boolean;
  /** Stick cocked, waiting for the pass. */
  ready: boolean;
  /** The puck is on this stick. */
  carrying: boolean;
}

export const CALM: Pose = {
  turn: 0,
  follow: 0,
  cheer: -1,
  hero: false,
  ready: false,
  carrying: false,
};

export interface GoaliePose {
  /** 0 standing to 1 down on the pads. */
  down: number;
  /** A goal has just gone past. */
  beaten: boolean;
}

export const STANCE: GoaliePose = { down: 0, beaten: false };

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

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

/** An outlined limb or shaft. */
const limb = (
  ctx: Ctx,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number
) => {
  stroke(ctx, x1, y1, x2, y2, INK.outline, width + 2.2);
  stroke(ctx, x1, y1, x2, y2, color, width);
};

/** Four banks of lamps throw more than one shadow. */
export function drawShadow(ctx: Ctx, x: number, y: number, r: number): void {
  oval(ctx, x + 5, y + 8, r * 1.15, r * 0.92, 'rgba(8, 28, 62, 0.24)');
  oval(ctx, x - 6, y + 6, r, r * 0.8, 'rgba(8, 28, 62, 0.11)');
}

/** The colour a player casts down into the ice. */
export function drawReflection(
  ctx: Ctx,
  x: number,
  y: number,
  color: string,
  turn = 0
): void {
  ctx.globalAlpha = 0.1;
  oval(ctx, x - Math.sin(turn) * 23, y + Math.cos(turn) * 23, 11, 9, color);
  ctx.globalAlpha = 1;
}

function skate(ctx: Ctx, x: number, y: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  stroke(ctx, -8, 0, 10, 0, INK.outline, 3.4);
  stroke(ctx, -7.6, 0, 9.6, 0, BLADE, 1.5);
  ctx.fillStyle = BOOT;
  roundRect(ctx, -5, -3.4, 11.5, 6.8, 3);
  ctx.fill();
  disc(ctx, 4, 0, 1.4, 'rgba(255, 255, 255, 0.35)');
  ctx.restore();
}

function legs(
  ctx: Ctx,
  s: Skater,
  jersey: Jersey,
  pose: Pose,
  phase: number,
  drive: number,
  cross: number,
  stunned: boolean
): void {
  const pants = shade(
    jersey.body === '#f7f9fc' ? jersey.trim : jersey.body,
    -0.45
  );
  for (const side of [-1, 1]) {
    let x: number;
    let y: number;
    let angle: number;
    if (stunned) {
      // Down in a heap, legs anywhere.
      x = -17 - side * 2;
      y = side * 14;
      angle = side * 0.9;
    } else if (s.braking > 0) {
      // Hockey stop: a wide stance, both blades dug in together.
      x = 4 + side * 2;
      y = side * 16.5;
      angle = 0.12;
    } else if (pose.cheer >= 0 && pose.hero) {
      x = side < 0 ? -21 : 5;
      y = side * (side < 0 ? 5 : 15);
      angle = side * 0.25;
    } else if (cross) {
      // Crossover: the outside skate steps over the inside one.
      const outside = side === -cross;
      const step = 0.5 + 0.5 * phase;
      x = outside ? lerp(-11, 8, step) : -15;
      y = outside ? lerp(side * 14, cross * 6, step) : cross * 9;
      angle = outside ? cross * 0.65 * step : -cross * 0.2;
    } else {
      // Stride: one leg drives out and back while the other glides under.
      const push = Math.max(0, phase * side) * drive;
      x = -13 - push * 7;
      y = side * (9 + push * 9);
      angle = side * (0.2 + push * 0.65);
    }
    limb(ctx, -5, side * 5.5, x, y, pants, 5.8);
    skate(ctx, x, y, angle);
  }
  ctx.fillStyle = pants;
  ctx.strokeStyle = INK.outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-8, 0, 6.5, 9.5, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
}

function torsoPath(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(-11, -7);
  ctx.quadraticCurveTo(-7, -11, -1, -13.5);
  ctx.quadraticCurveTo(8, -13, 8, -6);
  ctx.quadraticCurveTo(10, 0, 8, 6);
  ctx.quadraticCurveTo(8, 13, -1, 13.5);
  ctx.quadraticCurveTo(-7, 11, -11, 7);
  ctx.quadraticCurveTo(-13, 0, -11, -7);
  ctx.closePath();
}

function torso(ctx: Ctx, jersey: Jersey): void {
  torsoPath(ctx);
  ctx.strokeStyle = INK.outline;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.fillStyle = jersey.body;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = jersey.trim;
  if (jersey.hoops) {
    // Visitors wear bands across the back.
    ctx.fillRect(-11.5, -17, 3, 34);
    ctx.fillRect(3, -17, 3, 34);
  } else {
    ctx.fillRect(-13, -9.6, 24, 3.2);
    ctx.fillRect(-13, 6.4, 24, 3.2);
  }
  // Light from above on the near shoulder.
  oval(ctx, -1, -10, 8, 4.5, 'rgba(255, 255, 255, 0.16)');
  oval(ctx, -2, 11, 10, 5, 'rgba(0, 0, 0, 0.16)');
  ctx.restore();
  // Shoulder pads.
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade(jersey.body, 0.14);
    ctx.strokeStyle = INK.outline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(1, side * 12.6, 6, 4.6, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    stroke(ctx, -3, side * 13, 5, side * 13, jersey.trim, 2);
  }
}

interface Hands {
  /** Top hand, at the butt of the stick. */
  tx: number;
  ty: number;
  /** Lower hand. */
  bx: number;
  by: number;
  /** Heel of the blade. */
  hx: number;
  hy: number;
}

function hands(s: Skater, pose: Pose, hand: number, stunned: boolean): Hands {
  // At rest the blade sits where the simulation carries the puck.
  const out: Hands = {
    tx: 5,
    ty: -hand * 8,
    bx: 12,
    by: hand * 3,
    hx: (SKATER_R + 7) / SPRITE,
    hy: (hand * 17) / SPRITE,
  };
  const blend = (to: Hands, t: number) => {
    out.tx = lerp(out.tx, to.tx, t);
    out.ty = lerp(out.ty, to.ty, t);
    out.bx = lerp(out.bx, to.bx, t);
    out.by = lerp(out.by, to.by, t);
    out.hx = lerp(out.hx, to.hx, t);
    out.hy = lerp(out.hy, to.hy, t);
  };
  if (stunned) {
    blend({ tx: 8, ty: -12, bx: 6, by: 13, hx: 2, hy: hand * 25 }, 1);
  } else if (s.charge >= 0 || pose.ready) {
    // Wound up: the blade goes back and high.
    const t = s.charge >= 0 ? Math.min(1, s.charge / 0.35) : 0.85;
    blend(
      { tx: 6, ty: hand * 2, bx: 0, by: hand * 13, hx: -18, hy: hand * 19 },
      t
    );
  } else if (pose.follow > 0) {
    blend(
      { tx: 9, ty: -hand * 2, bx: 17, by: -hand * 3, hx: 26, hy: -hand * 12 },
      pose.follow
    );
  } else if (s.poking > 0) {
    blend(
      { tx: 10, ty: -hand * 2, bx: 18, by: hand * 2, hx: 28, hy: hand * 2 },
      1
    );
  } else if (s.checking > 0) {
    blend(
      { tx: 8, ty: -hand * 5, bx: 8, by: hand * 8, hx: 10, hy: hand * 19 },
      1
    );
  }
  return out;
}

function arms(ctx: Ctx, jersey: Jersey, h: Hands, hand: number): void {
  for (const [x, y, side] of [
    [h.tx, h.ty, -hand],
    [h.bx, h.by, hand],
  ]) {
    const sx = 1;
    const sy = side * 12.6;
    const ex = (sx + x) / 2 - 1.5;
    const ey = (sy + y) / 2 + side * 3;
    limb(ctx, sx, sy, ex, ey, jersey.body, 4.8);
    limb(ctx, ex, ey, x, y, jersey.body, 4.1);
    stroke(
      ctx,
      lerp(ex, x, 0.55),
      lerp(ey, y, 0.55),
      lerp(ex, x, 0.72),
      lerp(ey, y, 0.72),
      jersey.trim,
      4.4
    );
  }
}

function glove(ctx: Ctx, x: number, y: number, trim: string): void {
  disc(ctx, x, y, 4.4, INK.outline);
  disc(ctx, x, y, 3.3, GLOVE);
  disc(ctx, x - 0.8, y - 0.8, 1.1, trim);
}

function stick(ctx: Ctx, h: Hands, hand: number): void {
  const dx = h.hx - h.tx;
  const dy = h.hy - h.ty;
  const len = Math.hypot(dx, dy) || 1;
  const butt = { x: h.tx - (dx / len) * 5, y: h.ty - (dy / len) * 5 };
  // The blade turns in from the heel; drawn as one piece with the shaft.
  const bx = h.hx + 3.5;
  const by = h.hy - hand * 9;
  ctx.strokeStyle = INK.outline;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(butt.x, butt.y);
  ctx.lineTo(h.hx, h.hy);
  ctx.lineTo(bx, by);
  ctx.stroke();
  stroke(ctx, butt.x, butt.y, h.hx, h.hy, WOOD, 2.4);
  stroke(ctx, h.hx, h.hy, bx, by, WOOD, 2.8);
  stroke(
    ctx,
    lerp(h.hx, bx, 0.3),
    lerp(h.hy, by, 0.3),
    lerp(h.hx, bx, 0.8),
    lerp(h.hy, by, 0.8),
    '#232838',
    2.8
  );
  disc(ctx, butt.x, butt.y, 2, '#232838');
}

function helmet(ctx: Ctx, jersey: Jersey, x: number): void {
  disc(ctx, x, 0, 7.6, INK.outline);
  disc(ctx, x, 0, 6.4, jersey.helmet);
  // Ear guards, the centre ridge and one glint off the lamps.
  oval(ctx, x - 0.5, -5.6, 2.6, 1.5, INK.outline);
  oval(ctx, x - 0.5, 5.6, 2.6, 1.5, INK.outline);
  stroke(ctx, x - 5.4, 0, x + 4.8, 0, jersey.trim, 2.2);
  stroke(ctx, x - 3.6, -3, x + 2, -3.4, 'rgba(8, 17, 34, 0.35)', 0.9);
  stroke(ctx, x - 3.6, 3, x + 2, 3.4, 'rgba(8, 17, 34, 0.35)', 0.9);
  disc(ctx, x - 2.4, -2.4, 1.7, 'rgba(255, 255, 255, 0.65)');
  // Visor, and a little chin under it.
  disc(ctx, x + 7.4, 0, 1.5, '#e8c4a2');
  ctx.strokeStyle = 'rgba(150, 214, 255, 0.95)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, 0, 6.6, -0.85, 0.85);
  ctx.stroke();
}

/** The number on the back, kept upright so it can be read. */
function number(
  ctx: Ctx,
  value: number,
  x: number,
  y: number,
  jersey: Jersey,
  turn: number
): void {
  const pale = jersey.body === '#f7f9fc';
  ctx.font = displayFont(10, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = pale ? '#ffffff' : INK.outline;
  ctx.save();
  ctx.translate(x, y);
  if (turn) ctx.rotate(turn);
  ctx.strokeText(String(value), 0, 0);
  ctx.fillStyle = pale ? INK.navy : '#ffffff';
  ctx.fillText(String(value), 0, 0);
  ctx.restore();
}

export function drawSkater(
  ctx: Ctx,
  s: Skater,
  jersey: Jersey,
  pose: Pose = CALM,
  turn = 0
): void {
  const speed = Math.hypot(s.vx, s.vy);
  const drive = s.braking > 0 ? 0 : Math.min(1, speed / 105);
  const phase = Math.sin(s.stride * 4.2);
  const hand = s.deking > 0 ? -s.hand : s.hand;
  const stunned = s.stun > 0.25;
  const cross =
    !stunned && speed > 90 && Math.abs(pose.turn) > 1.6
      ? Math.sign(pose.turn)
      : 0;
  const cheering = pose.cheer >= 0;
  // A hockey stop turns the body side-on, unless the puck has to be minded.
  const stop = s.braking > 0 && !pose.carrying ? hand * 1.2 : 0;
  const angle =
    s.heading +
    stop +
    (stunned ? Math.sin(s.stun * 20) * 0.7 : phase * drive * 0.11) +
    (s.charge >= 0 ? -hand * 0.22 : hand * pose.follow * 0.24);

  drawShadow(ctx, s.x, s.y, SKATER_R);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(angle);
  // Arms in the air make a bigger shape.
  const size = SPRITE * (cheering ? 1.08 : 1);
  ctx.scale(size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  legs(ctx, s, jersey, pose, phase, drive, cross, stunned);
  const lean = s.checking > 0 ? 4 : s.braking > 0 ? -2.5 : drive * 1.5;
  ctx.save();
  ctx.translate(lean, 0);
  torso(ctx, jersey);
  ctx.restore();

  if (cheering) {
    // Stick raised over the head in both hands.
    const pump = Math.sin(pose.cheer * 11) * 2.5;
    const x = 14 + pump;
    limb(ctx, 0, -12, x, -13, jersey.body, 5);
    limb(ctx, 0, 12, x, 13, jersey.body, 5);
    limb(ctx, x, -20, x, 21, WOOD, 2.1);
    limb(ctx, x, 21, x + 7, 24, '#232838', 3.2);
    helmet(ctx, jersey, 3 + lean);
    glove(ctx, x, -13, jersey.trim);
    glove(ctx, x, 13, jersey.trim);
  } else {
    const h = hands(s, pose, hand, stunned);
    arms(ctx, jersey, h, hand);
    helmet(ctx, jersey, 3 + lean);
    // Over the body, so the whole stick reads from above.
    stick(ctx, h, hand);
    glove(ctx, h.tx, h.ty, jersey.trim);
    glove(ctx, h.bx, h.by, jersey.trim);
  }
  ctx.restore();

  number(
    ctx,
    s.profile.number,
    s.x - Math.cos(angle) * 9.5,
    s.y - Math.sin(angle) * 9.5,
    jersey,
    turn
  );

  if (s.stun > 0.15) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK.outline;
    ctx.lineWidth = 1;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(turn);
    for (let i = 0; i < 3; i++) {
      const a = s.stun * 9 + (i * TAU) / 3;
      star(ctx, Math.cos(a) * 14, -17 + Math.sin(a) * 5, 4.4);
    }
    ctx.restore();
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

export function drawGoalie(
  ctx: Ctx,
  g: Goalie,
  jersey: Jersey,
  pose: GoaliePose = STANCE,
  turn = 0
): void {
  const { up, down } = goalieHalves(g);
  const out = attackDir(g.side);
  drawShadow(ctx, g.x, g.y, 17);
  ctx.save();
  ctx.translate(g.x, g.y);
  // Deeper than life to be readable, but no wider than the save it can make.
  ctx.scale(out * 1.25, 1.08);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const low = pose.beaten ? 1 : pose.down;
  // Leg pads: upright in the stance, thrown flat and wide to make a save.
  for (const dir of [-1, 1]) {
    const reach = (dir < 0 ? up : down) + low * 2.5;
    const x = lerp(-4, -1, low);
    const long = lerp(13, 9, low);
    const top = dir < 0 ? -reach - 1 : 2.5;
    const height = reach - 1.5;
    ctx.fillStyle = INK.outline;
    roundRect(ctx, x - 1.5, top - 1.5, long + 3, height + 3, 5);
    ctx.fill();
    ctx.fillStyle = '#f4f6fb';
    roundRect(ctx, x, top, long, height, 4);
    ctx.fill();
    ctx.fillStyle = jersey.body;
    ctx.fillRect(x, top + height * 0.36, long, 3);
    stroke(
      ctx,
      x + 1,
      top + height * 0.66,
      x + long - 1,
      top + height * 0.66,
      '#8b97ad',
      1
    );
    // Skate at the end of the pad.
    const toe = dir < 0 ? top : top + height;
    stroke(ctx, x, toe, x + long - 3, toe, BOOT, 3);
  }

  const bob = pose.beaten ? -3 : 0;
  oval(ctx, -2 + bob, 0, 11, 15.5, INK.outline);
  oval(ctx, -2 + bob, 0, 9.4, 13.8, jersey.body);
  ctx.fillStyle = jersey.trim;
  ctx.fillRect(-7 + bob, -13, 3, 26);
  oval(ctx, -3 + bob, -8, 6, 3.6, 'rgba(255, 255, 255, 0.16)');

  // Catcher on one side, out further when the save goes that way.
  const catchY = -14 - Math.max(0, -g.reach) * 9;
  limb(ctx, -1, -11, 7, catchY, jersey.body, 5.4);
  disc(ctx, 8, catchY, 7, INK.outline);
  disc(
    ctx,
    8,
    catchY,
    5.6,
    jersey.trim === '#ffffff' ? '#d9e2f0' : jersey.trim
  );
  // The pocket, deep in the middle, with its lacing round the rim.
  oval(ctx, 9.6, catchY, 3, 4, 'rgba(8, 17, 34, 0.55)');
  ctx.strokeStyle = INK.outline;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(7.4, catchY, 4.6, -1.05, 1.05);
  ctx.stroke();

  // Paddle across the front, held in the blocker hand.
  const blockY = 13 + Math.max(0, g.reach) * 7;
  limb(ctx, -1, 11, 7, blockY, jersey.body, 5.4);
  limb(ctx, 9, blockY, 17, -4, WOOD, 3.6);
  limb(ctx, 17, -4, 16, -13, '#232838', 4);
  ctx.fillStyle = INK.outline;
  roundRect(ctx, 3, blockY - 6, 11, 12, 2.5);
  ctx.fill();
  ctx.fillStyle = '#e8edf6';
  roundRect(ctx, 4.5, blockY - 4.5, 8, 9, 2);
  ctx.fill();
  ctx.fillStyle = jersey.body;
  ctx.fillRect(4.5, blockY - 1, 8, 2.4);

  // Painted mask and cage.
  const mx = 1 + (pose.beaten ? -4 : 0);
  disc(ctx, mx, 0, 8.6, INK.outline);
  disc(ctx, mx, 0, 7.2, jersey.helmet);
  stroke(ctx, mx - 5.5, -3, mx, -4.6, jersey.trim, 2);
  stroke(ctx, mx - 5.5, 3, mx, 4.6, jersey.trim, 2);
  stroke(ctx, mx - 6, 0, mx - 1, 0, jersey.trim, 2);
  disc(ctx, mx + 3.6, 0, 4.2, '#1a2338');
  for (const y of [-2.2, 0, 2.2]) {
    stroke(ctx, mx + 0.6, y, mx + 7.4, y, '#c9d3e6', 0.8);
  }
  stroke(ctx, mx + 5, -3.6, mx + 5, 3.6, '#c9d3e6', 0.8);
  disc(ctx, mx - 2, -3, 1.6, 'rgba(255, 255, 255, 0.55)');
  ctx.restore();

  number(ctx, jersey.goalie, g.x - out * 13, g.y, jersey, turn);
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
      'rgba(8, 24, 56, 0.34)',
      PUCK_R * 1.9
    );
  }
  oval(ctx, x + 2, y + 3, PUCK_R + 1.4, PUCK_R + 0.4, 'rgba(6, 22, 52, 0.34)');
  // Black rubber, a thin white rim and a glow, so nothing else reads like it.
  if (loose) {
    const pulse = 1 + Math.sin(idleTime(time) * 9) * 0.12;
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(8, 17, 34, 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, (PUCK_R + 7) * pulse, 0, TAU);
    ctx.stroke();
  }
  disc(ctx, x, y, PUCK_R + 4.6, 'rgba(255, 255, 255, 0.45)');
  disc(ctx, x, y, PUCK_R + 2.4, '#ffffff');
  disc(ctx, x, y, PUCK_R + 1.2, '#03050a');
  oval(ctx, x - 1.4, y - 2, 2.4, 1.3, 'rgba(120, 150, 190, 0.8)');
}
