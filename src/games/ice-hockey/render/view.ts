// The camera. It follows the puck, looks ahead of it and tries to keep your
// skater in the picture; the whole sheet is a setting.

import type { CameraChoice } from '../content/rules';
import { clamp, CX, CY } from '../sim/rink';

export interface View {
  zoom: number;
  tx: number;
  ty: number;
}

/** The whole sheet on one picture. */
export const FULL_VIEW: View = { zoom: 1, tx: 30, ty: 112 };

/** Everything painted around the rink, in rink units. */
export const SCENERY = { x: -150, y: -210, w: 1040, h: 750 };

/** How far the following camera may look past the boards. */
const LIMIT = { left: -122, right: 862, top: -148, bottom: 500 };

const FOLLOW_ZOOM = 1.62;
const PHONE_ZOOM = 1.8;
const TIGHT = 1.18;
const REPLAY_ZOOM = 2.15;

/** How big the rink is drawn for a camera setting on this size of picture. */
export function zoomFor(choice: CameraChoice, small: boolean): number {
  if (choice === 'rink') return 1;
  const follow = small ? PHONE_ZOOM : FOLLOW_ZOOM;
  return choice === 'close' ? follow * TIGHT : follow;
}

export interface Focus {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** +1 or -1 while a side carries it, so the camera looks where it is going. */
  lead: number;
}

export interface Point {
  x: number;
  y: number;
}

const fit = (v: number, half: number, lo: number, hi: number): number =>
  half * 2 >= hi - lo ? (lo + hi) / 2 : clamp(v, lo + half, hi - half);

export class Camera {
  private x = CX;
  private y = CY;
  private live = false;
  readonly view: View = { ...FULL_VIEW };

  /** `keep` is someone who should stay in shot if the puck allows it. */
  follow(dt: number, zoom: number, focus: Focus, keep: Point | null): View {
    const v = this.view;
    if (zoom <= 1) {
      this.live = false;
      v.zoom = 1;
      v.tx = FULL_VIEW.tx;
      v.ty = FULL_VIEW.ty;
      return v;
    }
    const halfW = 400 / zoom;
    const halfH = 300 / zoom;
    let x = focus.x + clamp(focus.vx * 0.3, -110, 110) + focus.lead * 56;
    let y = focus.y + clamp(focus.vy * 0.22, -60, 60);
    if (keep) {
      // Slide toward your skater as far as the puck can afford.
      x = clamp(x, keep.x - (halfW - 36), keep.x + (halfW - 36));
      y = clamp(y, keep.y - (halfH - 44), keep.y + (halfH - 44));
    }
    const k = this.live ? 1 - Math.exp(-4.6 * dt) : 1;
    this.live = true;
    this.x += (x - this.x) * k;
    this.y += (y - this.y) * k;
    // However fast it goes, the puck stays clear of the edges and the score.
    this.x = clamp(this.x, focus.x - (halfW - 60), focus.x + (halfW - 60));
    this.y = clamp(this.y, focus.y - halfH + 40, focus.y + halfH - 92 / zoom);
    return this.place(zoom);
  }

  /** Tight on one point, for the replay. */
  close(dt: number, at: Point, snap: boolean): View {
    const k = snap || !this.live ? 1 : 1 - Math.exp(-6 * dt);
    this.live = true;
    this.x += (at.x - this.x) * k;
    this.y += (at.y - this.y) * k;
    return this.place(REPLAY_ZOOM);
  }

  private place(zoom: number): View {
    const v = this.view;
    this.x = fit(this.x, 400 / zoom, LIMIT.left, LIMIT.right);
    this.y = fit(this.y, 300 / zoom, LIMIT.top, LIMIT.bottom);
    v.zoom = zoom;
    v.tx = 400 - this.x * zoom;
    v.ty = 300 - this.y * zoom;
    return v;
  }
}

export const toScreenX = (v: View, x: number): number => x * v.zoom + v.tx;
export const toScreenY = (v: View, y: number): number => y * v.zoom + v.ty;
