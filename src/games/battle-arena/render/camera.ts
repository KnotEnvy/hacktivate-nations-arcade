// Frames the fight: closes in on a duel, pulls back for a crowd, and never
// shows past the edge of the painted colosseum.

import { clamp } from '../sim/math';
import { alive } from '../sim/fighter';
import type { World } from '../sim/types';
import { sx, sy } from './view';

const MAX_ZOOM = 1.34;
/** The band of screen the HUD leaves clear. */
const TOP = 78;
const BOTTOM = 572;

export class Camera {
  x = 400;
  y = 300;
  zoom = 1;

  reset(): void {
    this.x = 400;
    this.y = 300;
    this.zoom = 1;
  }

  /** Eases toward the living fighters, or back to the whole arena. */
  update(dt: number, w: World, follow: boolean): void {
    let x = 400;
    let y = 300;
    let zoom = 1;
    if (follow) {
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      for (const f of w.fighters) {
        if (!alive(f)) continue;
        left = Math.min(left, sx(f.x) - 130);
        right = Math.max(right, sx(f.x) + 130);
        top = Math.min(top, sy(f.y) - 128 * f.scale);
        bottom = Math.max(bottom, sy(f.y) + 62);
      }
      if (left < right) {
        zoom = clamp(
          Math.min(800 / (right - left), (BOTTOM - TOP) / (bottom - top)),
          1,
          MAX_ZOOM
        );
        x = (left + right) / 2;
        y = (top + bottom) / 2 - ((TOP + BOTTOM) / 2 - 300) / zoom;
      }
    }
    const k = 1 - Math.exp(-dt * 3.2);
    this.zoom += (zoom - this.zoom) * k;
    const halfW = 400 / this.zoom;
    const halfH = 300 / this.zoom;
    this.x = clamp(this.x + (x - this.x) * k, halfW, 800 - halfW);
    this.y = clamp(this.y + (y - this.y) * k, halfH, 600 - halfH);
  }

  apply(ctx: CanvasRenderingContext2D): void {
    ctx.translate(400, 300);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  /** Where a point on the canvas falls in the unzoomed picture. */
  viewX(screenX: number): number {
    return (screenX - 400) / this.zoom + this.x;
  }

  viewY(screenY: number): number {
    return (screenY - 300) / this.zoom + this.y;
  }
}
