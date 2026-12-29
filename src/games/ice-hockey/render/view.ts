// Where the rink sits on the 800x600 picture. Big screens see the whole sheet;
// small ones get a closer camera that pans with the puck.

import { clamp } from '../sim/rink';

export interface View {
  zoom: number;
  tx: number;
  ty: number;
}

export const FULL_VIEW: View = { zoom: 1, tx: 30, ty: 112 };
export const CLOSE_ZOOM = 1.28;
const CLOSE_TY = 56;

/** The picture's size and the rink point at its full-view top-left corner. */
export const WORLD = { x: -30, y: -112, w: 800, h: 600 };

export class Camera {
  private x = 370;
  private closeNow = false;
  readonly view: View = { ...FULL_VIEW };

  update(dt: number, close: boolean, focusX: number): View {
    const v = this.view;
    if (!close) {
      v.zoom = 1;
      v.tx = FULL_VIEW.tx;
      v.ty = FULL_VIEW.ty;
      this.closeNow = false;
      return v;
    }
    const half = 400 / CLOSE_ZOOM;
    const target = clamp(focusX, WORLD.x + half, WORLD.x + WORLD.w - half);
    const k = this.closeNow ? 1 - Math.exp(-4.5 * dt) : 1;
    this.closeNow = true;
    this.x += (target - this.x) * k;
    v.zoom = CLOSE_ZOOM;
    v.tx = 400 - this.x * CLOSE_ZOOM;
    v.ty = CLOSE_TY;
    return v;
  }
}

export const toScreenX = (v: View, x: number): number => x * v.zoom + v.tx;
export const toScreenY = (v: View, y: number): number => y * v.zoom + v.ty;
