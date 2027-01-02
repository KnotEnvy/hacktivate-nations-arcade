// The frog: round, big-eyed and never still. Drawn facing up, then turned.

import type { Direction } from '../sim/types';
import { ellipse, type Ctx } from './draw';

export interface FrogPose {
  facing: Direction;
  /** 0 sitting, 1 fully stretched mid-leap. */
  stretch: number;
  /** 0..1 squash just after landing. */
  squash: number;
  time: number;
  /** Where the eyes wander to, -1..1. */
  lookX: number;
  lookY: number;
  happy?: boolean;
  dizzy?: boolean;
  bow?: boolean;
  /** Just missed by something: eyes wide, mouth round. */
  startled?: boolean;
  /** The frog being steered: a dark edge and a bright rim lift it off grass. */
  rim?: boolean;
}

const TURN: Record<Direction, number> = {
  up: 0,
  right: Math.PI / 2,
  down: Math.PI,
  left: -Math.PI / 2,
};

const SKIN = '#8fe043';
const SKIN_DARK = '#3f8f23';
const SKIN_LINE = '#1f4a14';
const BELLY = '#e8f7a4';

function leg(g: Ctx, side: number, stretch: number): void {
  const hipX = side * 10;
  const kneeX = side * (19 - stretch * 7);
  const kneeY = 5 + stretch * 10;
  const footX = side * (16 - stretch * 6);
  const footY = 16 + stretch * 15;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [color, width] of [[SKIN_LINE, 10], [SKIN_DARK, 7]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(hipX, 6);
    g.lineTo(kneeX, kneeY);
    g.lineTo(footX, footY);
    g.stroke();
  }
  // Three webbed toes.
  for (let i = -1; i <= 1; i++) {
    ellipse(g, footX + side * (4 - Math.abs(i)) + i * 4 * side, footY + 3 + (i === 0 ? 2 : 0), 2.6, 2.6, SKIN_LINE);
    ellipse(g, footX + side * (4 - Math.abs(i)) + i * 4 * side, footY + 3 + (i === 0 ? 2 : 0), 1.6, 1.6, SKIN);
  }
}

function arm(g: Ctx, side: number, stretch: number): void {
  const handX = side * (16 - stretch * 4);
  const handY = -8 - stretch * 9;
  g.lineCap = 'round';
  for (const [color, width] of [[SKIN_LINE, 8], [SKIN, 5]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(side * 9, -2);
    g.lineTo(handX, handY);
    g.stroke();
  }
  ellipse(g, handX + side, handY - 2, 3.4, 3, SKIN_LINE);
  ellipse(g, handX + side, handY - 2, 2.3, 2, BELLY);
}

/** The edge and rim widths round the whole frog, outermost first. */
const RIM = [
  ['#0b1c07', 4.6],
  ['#fbffdc', 2.9],
] as const;

function blob(g: Ctx, x: number, y: number, rx: number, ry: number): void {
  g.moveTo(x + rx, y);
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

/** The frog's whole outline, grown, painted behind it. */
function rim(g: Ctx, stretch: number): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [color, grow] of RIM) {
    g.fillStyle = color;
    g.strokeStyle = color;
    g.lineWidth = 8 + grow * 2;
    g.beginPath();
    for (const side of [-1, 1]) {
      g.moveTo(side * 10, 6);
      g.lineTo(side * (19 - stretch * 7), 5 + stretch * 10);
      g.lineTo(side * (16 - stretch * 6), 16 + stretch * 15);
      g.moveTo(side * 9, -2);
      g.lineTo(side * (16 - stretch * 4), -8 - stretch * 9);
    }
    g.stroke();
    g.beginPath();
    blob(g, 0, 2, 15 + grow, 17 + grow);
    blob(g, 0, -9, 14 + grow, 10.5 + grow);
    for (const side of [-1, 1]) {
      blob(g, side * 8.2, -13, 7 + grow, 7 + grow);
      blob(g, side * (19 - stretch * 6), 19.5 + stretch * 15, 4.5 + grow, 4 + grow);
    }
    g.fill();
  }
}

export function drawFrog(g: Ctx, x: number, y: number, pose: FrogPose, scale = 1): void {
  const breathe = Math.sin(pose.time * 3.4) * 0.035 * (1 - pose.stretch);
  const sx = 1 + pose.squash * 0.24 - pose.stretch * 0.12 + breathe;
  const sy = 1 - pose.squash * 0.2 + pose.stretch * 0.2 - breathe;
  g.save();
  g.translate(x, y);
  g.rotate(TURN[pose.facing]);
  g.scale(scale * sx, scale * sy);
  if (pose.rim) rim(g, pose.stretch);
  leg(g, -1, pose.stretch);
  leg(g, 1, pose.stretch);
  arm(g, -1, pose.stretch);
  arm(g, 1, pose.stretch);

  ellipse(g, 0, 2, 15, 17, SKIN_LINE);
  ellipse(g, 0, 2, 13.4, 15.4, SKIN);
  ellipse(g, 0, 6, 8.5, 9.5, '#a9ea55');
  ellipse(g, -6, 8, 3, 4, SKIN_DARK, 0.4);
  ellipse(g, 7, 5, 2.4, 3, SKIN_DARK, -0.3);
  ellipse(g, 1, 13, 2, 2.4, SKIN_DARK);

  // Head and eyes.
  ellipse(g, 0, -9, 14, 10.5, SKIN_LINE);
  ellipse(g, 0, -9, 12.6, 9.2, SKIN);
  const blink = pose.time % 3.7 < 0.13 && !pose.happy;
  for (const side of [-1, 1]) {
    const ex = side * 8.2;
    ellipse(g, ex, -13, 7, 7, SKIN_LINE);
    ellipse(g, ex, -13, 5.8, 5.8, SKIN);
    if (pose.dizzy) {
      g.strokeStyle = SKIN_LINE;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(ex - 3, -16);
      g.lineTo(ex + 3, -10);
      g.moveTo(ex + 3, -16);
      g.lineTo(ex - 3, -10);
      g.stroke();
    } else if (blink || pose.happy) {
      g.strokeStyle = SKIN_LINE;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(ex, pose.happy ? -12 : -14, 3.4, pose.happy ? Math.PI : 0, pose.happy ? Math.PI * 2 : Math.PI);
      g.stroke();
    } else {
      const wide = pose.startled ? 1 : 0;
      ellipse(g, ex, -13.5, 4.6 + wide, 4.8 + wide, '#ffffff');
      ellipse(g, ex + pose.lookX * 1.8, -14 + pose.lookY * 1.8, 2.5 - wide * 0.8, 2.8 - wide * 0.9, '#14220f');
      ellipse(g, ex + pose.lookX * 1.8 - 1, -15.2 + pose.lookY * 1.8, 0.9, 0.9, '#ffffff');
    }
  }
  // Cheeks and a small grin.
  ellipse(g, -9, -5, 2.6, 1.7, 'rgba(255,120,120,0.65)');
  ellipse(g, 9, -5, 2.6, 1.7, 'rgba(255,120,120,0.65)');
  if (pose.startled) ellipse(g, 0, -4, 2.6, 3, SKIN_LINE);
  else {
    g.strokeStyle = SKIN_LINE;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(0, -10, 6.5, Math.PI * 0.22, Math.PI * 0.78);
    g.stroke();
  }
  if (pose.bow) {
    ellipse(g, -4, -1, 4.5, 3, '#ff6fa5', 0.5);
    ellipse(g, 4, -1, 4.5, 3, '#ff6fa5', -0.5);
    ellipse(g, 0, -1, 2.2, 2.2, '#c93f76');
  }
  g.restore();
}
