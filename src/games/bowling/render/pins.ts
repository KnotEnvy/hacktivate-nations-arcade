// The pins: one painted sprite, stood or thrown wherever the physics puts it.

import { getPlayerSettings } from '@/lib/playerSettings';
import { PIN_H, PIN_R, type Pin } from '../logic/physics';
import { makeLayer, project, type Ctx } from './camera';

/** Profile: [height, radius] in inches. */
const PROFILE: Array<[number, number]> = [
  [0, 1.15], [0.6, 1.45], [2.5, 2.2], [4.5, 2.38], [6.3, 2.15], [8.4, 1.38], [10.2, 0.94],
  [11.2, 0.93], [12.6, 1.2], [13.7, 1.28], [14.6, 0.92], [15, 0.05],
];
const UNIT = 20;
const WIDTH = PIN_R * 2 * UNIT;
const HEIGHT = PIN_H * UNIT;

function outline(ctx: Ctx): void {
  const at = (h: number, r: number): [number, number] => [WIDTH / 2 + r * UNIT, HEIGHT - h * UNIT];
  ctx.beginPath();
  ctx.moveTo(...at(0, -PROFILE[0][1]));
  ctx.lineTo(...at(0, PROFILE[0][1]));
  for (let i = 1; i < PROFILE.length - 1; i++) {
    const [h, r] = PROFILE[i];
    const [h2, r2] = PROFILE[i + 1];
    ctx.quadraticCurveTo(...at(h, r), ...at((h + h2) / 2, (r + r2) / 2));
  }
  ctx.quadraticCurveTo(...at(15.2, 0.6), ...at(15, 0));
  for (let i = PROFILE.length - 2; i > 0; i--) {
    const [h, r] = PROFILE[i];
    const [h2, r2] = PROFILE[i - 1];
    ctx.quadraticCurveTo(...at(h, -r), ...at((h + h2) / 2, -(r + r2) / 2));
  }
  ctx.closePath();
}

let sprite: HTMLCanvasElement | null = null;

function pinSprite(): HTMLCanvasElement | null {
  if (sprite) return sprite;
  const layer = makeLayer(WIDTH, HEIGHT, 1);
  if (!layer) return null;
  const { ctx } = layer;
  ctx.save();
  outline(ctx);
  ctx.clip();
  const body = ctx.createLinearGradient(0, 0, WIDTH, 0);
  body.addColorStop(0, '#9c8f7c');
  body.addColorStop(0.28, '#fbf6ea');
  body.addColorStop(0.45, '#ffffff');
  body.addColorStop(0.8, '#e4dac6');
  body.addColorStop(1, '#8d8070');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#d0342c';
  for (const h of [9.7, 11.05]) ctx.fillRect(0, HEIGHT - (h + 0.75) * UNIT, WIDTH, 0.75 * UNIT);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(WIDTH * 0.34, HEIGHT - 14.4 * UNIT, WIDTH * 0.07, 12 * UNIT);
  ctx.restore();
  outline(ctx);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(70,45,30,0.55)';
  ctx.stroke();
  sprite = layer.canvas;
  return sprite;
}

export function drawPinShadow(ctx: Ctx, pin: Pin): void {
  const base = project(pin.x, 0, pin.z);
  ctx.fillStyle = 'rgba(45,20,8,0.28)';
  ctx.beginPath();
  if (pin.tilt < 0.4) {
    ctx.ellipse(base.x, base.y, PIN_R * base.s * 1.05, PIN_R * base.s * 0.42, 0, 0, Math.PI * 2);
  } else {
    const len = PIN_H * Math.sin(pin.tilt);
    const mid = project(pin.x + (Math.cos(pin.dir) * len) / 2, 0, pin.z + (Math.sin(pin.dir) * len) / 2);
    const end = project(pin.x + Math.cos(pin.dir) * len, 0, pin.z + Math.sin(pin.dir) * len);
    const half = Math.hypot(end.x - base.x, end.y - base.y) / 2;
    ctx.ellipse(mid.x, mid.y, Math.max(half, PIN_R * mid.s), PIN_R * mid.s * 0.5, Math.atan2(end.y - base.y, end.x - base.x), 0, Math.PI * 2);
  }
  ctx.fill();
}

export function drawPin(ctx: Ctx, pin: Pin, time: number, lift = 0): void {
  if (pin.status === 'gone') return;
  const lean = Math.sin(pin.tilt) * PIN_H;
  const rest = PIN_R * Math.sin(pin.tilt) + lift;
  const base = project(pin.x, rest, pin.z);
  const head = project(pin.x + lean * Math.cos(pin.dir), rest + Math.cos(pin.tilt) * PIN_H, pin.z + lean * Math.sin(pin.dir));
  const dx = head.x - base.x;
  const dy = head.y - base.y;
  // Seen end-on a fallen pin is still as deep as it is wide.
  const length = Math.max(PIN_R * 1.7 * base.s, Math.hypot(dx, dy));
  let angle = dx || dy ? Math.atan2(dx, -dy) : 0;
  if (pin.wobble > 0 && !getPlayerSettings().reducedMotion) angle += Math.sin(time * 34 + pin.number) * pin.wobble * 0.13;
  const art = pinSprite();
  const width = PIN_R * 2 * base.s;
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(angle);
  if (art) ctx.drawImage(art, -width / 2, -length, width, length);
  ctx.restore();
}
