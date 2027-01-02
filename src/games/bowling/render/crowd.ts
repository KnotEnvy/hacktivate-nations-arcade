// Regulars in the lounges either side of the masking unit. They bob, and they
// throw their arms up when you earn it.

import { getPlayerSettings } from '@/lib/playerSettings';
import type { Ctx } from './camera';

const SEATS = [30, 74, 118, 148, 652, 686, 728, 770];
const SHIRTS = ['#d2642a', '#62d3c5', '#e8a93c', '#8a4fa8', '#c23b4f', '#5f8f4a', '#3f6fb5', '#e0d2b0'];
const SKIN = ['#f0c19a', '#8d5a3a', '#dfa878', '#c98d66'];
const HAIR = ['#2a1710', '#b5462c', '#e2b14e', '#45332a', '#d9d4cc'];

/**
 * `mood` runs from -1 (groan) through 0 to 1 (on their feet). `seats` are the
 * places along the rail, and an upright picture has fewer of them in view.
 */
export function drawCrowd(ctx: Ctx, time: number, mood: number, seats: readonly number[] = SEATS): void {
  const cheer = Math.max(0, mood);
  const groan = Math.max(0, -mood);
  const calm = getPlayerSettings().reducedMotion;
  seats.forEach((x, i) => {
    const bob = calm ? 0 : Math.sin(time * (1.3 + (i % 3) * 0.25) + i * 2.1) * 1.2;
    const hop = calm ? 0 : cheer * Math.abs(Math.sin(time * 9 + i)) * 9;
    const y = 180 - hop + bob + groan * 4;
    ctx.fillStyle = SHIRTS[i];
    ctx.beginPath();
    ctx.roundRect(x - 14, y - 26, 28, 34, 9);
    ctx.fill();
    if (cheer > 0.15) {
      ctx.strokeStyle = SHIRTS[i];
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + side * 11, y - 20);
        ctx.lineTo(x + side * (20 + Math.sin(time * 11 + i) * 3), y - 20 - 24 * cheer);
        ctx.stroke();
      }
    }
    ctx.fillStyle = SKIN[i % SKIN.length];
    ctx.beginPath();
    ctx.arc(x, y - 36 + groan * 3, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = HAIR[(i * 3) % HAIR.length];
    ctx.beginPath();
    ctx.arc(x, y - 39 + groan * 3, 10.5, Math.PI, 0);
    ctx.fill();
  });
  // The rail they lean on.
  for (const x of [0, 629]) {
    ctx.fillStyle = '#2a140c';
    ctx.fillRect(x, 181, 171, 11);
    ctx.fillStyle = '#d9dde2';
    ctx.fillRect(x, 178, 171, 4);
  }
}
