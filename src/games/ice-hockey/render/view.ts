// The camera. It follows the puck, looks ahead of it and tries to keep your
// skater in the picture; the whole sheet is a setting. On an upright phone the
// same rink is drawn turned a quarter, so you attack up the screen. Only the
// picture turns: the match underneath never knows.

import type { CameraChoice } from '../content/rules';
import {
  clamp,
  CX,
  CY,
  GOAL_DEPTH,
  GOAL_LINE,
  RINK_H,
  RINK_W,
} from '../sim/rink';

export interface View {
  zoom: number;
  tx: number;
  ty: number;
  /** Rink x runs up the screen and rink y runs across it. */
  turned: boolean;
  /** The canvas it was framed for. */
  height: number;
}

/** The whole sheet on one picture. */
export const FULL_VIEW: View = {
  zoom: 1,
  tx: 30,
  ty: 112,
  turned: false,
  height: 600,
};

/** Everything painted around the rink, in rink units. */
export const SCENERY = { x: -150, y: -210, w: 1040, h: 750 };

/** How far the following camera may look past the boards. */
const LIMIT = { left: -122, right: 862, top: -148, bottom: 500 };

const FOLLOW_ZOOM = 1.62;
const PHONE_ZOOM = 1.8;
const TIGHT = 1.18;
const REPLAY_ZOOM = 2.15;

/** The turned rink, boards and a little behind them. */
const ACROSS = RINK_H + 34;
const ALONG = RINK_W + 36;
/** Picture units under the score and over the bottom strip of a tall HUD. */
export const TOP_BAND = 96;
export const BOTTOM_BAND = 80;
/** The backs of the two nets: what a tall camera holds between the HUD. */
const OWN_NET = GOAL_LINE - GOAL_DEPTH - 2;
const FAR_NET = RINK_W - OWN_NET;

/** How big the rink is drawn for a camera setting on this size of picture. */
export function zoomFor(choice: CameraChoice, small: boolean): number {
  if (choice === 'rink') return 1;
  const follow = small ? PHONE_ZOOM : FOLLOW_ZOOM;
  return choice === 'close' ? follow * TIGHT : follow;
}

/** The same settings on a picture taller than it is wide, the rink turned. */
export function uprightZoom(choice: CameraChoice, height: number): number {
  const fill = 800 / ACROSS;
  if (choice === 'rink') return Math.min(fill, height / ALONG);
  return choice === 'close' ? fill * TIGHT : fill;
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
  private wasTurned = false;
  readonly view: View = { ...FULL_VIEW };

  /** `keep` is someone who should stay in shot if the puck allows it. */
  follow(dt: number, zoom: number, focus: Focus, keep: Point | null): View {
    const v = this.view;
    this.face(false);
    if (zoom <= 1) {
      this.live = false;
      return Object.assign(v, FULL_VIEW);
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
    this.ease(x, y, dt, 4.6);
    // However fast it goes, the puck stays clear of the edges and the score.
    this.x = clamp(this.x, focus.x - (halfW - 60), focus.x + (halfW - 60));
    this.y = clamp(this.y, focus.y - halfH + 40, focus.y + halfH - 92 / zoom);
    return this.place(zoom);
  }

  /**
   * The turned rink on a tall picture. The camera frames the ice between the
   * score and the foot of the picture, so on most phones both nets stay in
   * view and it barely moves.
   */
  upright(
    dt: number,
    zoom: number,
    height: number,
    focus: Focus,
    keep: Point | null
  ): View {
    this.face(true);
    const along = (height - TOP_BAND - BOTTOM_BAND) / 2 / zoom;
    const across = 400 / zoom;
    // The shorter the picture, the further ahead of the puck it has to look.
    const ahead = height < 1200 ? 95 : 70;
    let x = focus.x + clamp(focus.vx * 0.3, -110, 110) + focus.lead * ahead;
    let y = focus.y + clamp(focus.vy * 0.22, -60, 60);
    if (keep) {
      x = clamp(x, keep.x - (along - 36), keep.x + (along - 36));
      y = clamp(y, keep.y - (across - 36), keep.y + (across - 36));
    }
    this.ease(x, y, dt, 4.6);
    // However fast it goes, the puck stays clear of the score and the foot.
    const clear = along - 40 / zoom;
    this.x = clamp(this.x, focus.x - clear, focus.x + clear);
    this.y = clamp(this.y, focus.y - (across - 40), focus.y + (across - 40));
    return this.placeTurned(zoom, height, focus.x);
  }

  /** Tight on one point, for the replay. */
  close(dt: number, at: Point, snap: boolean, height = 600): View {
    const turned = height > 600;
    this.face(turned);
    if (snap) this.live = false;
    this.ease(at.x, at.y, dt, 6);
    return turned
      ? this.placeTurned(REPLAY_ZOOM * 1.1, height, at.x)
      : this.place(REPLAY_ZOOM);
  }

  /** A turned phone starts the camera afresh: the old aim means nothing. */
  private face(turned: boolean): void {
    if (turned !== this.wasTurned) this.live = false;
    this.wasTurned = turned;
  }

  private ease(x: number, y: number, dt: number, rate: number): void {
    const k = this.live ? 1 - Math.exp(-rate * dt) : 1;
    this.live = true;
    this.x += (x - this.x) * k;
    this.y += (y - this.y) * k;
  }

  private place(zoom: number): View {
    const v = this.view;
    this.x = fit(this.x, 400 / zoom, LIMIT.left, LIMIT.right);
    this.y = fit(this.y, 300 / zoom, LIMIT.top, LIMIT.bottom);
    v.zoom = zoom;
    v.tx = 400 - this.x * zoom;
    v.ty = 300 - this.y * zoom;
    v.turned = false;
    v.height = 600;
    return v;
  }

  private placeTurned(zoom: number, height: number, puck: number): View {
    const v = this.view;
    // A puck behind a net takes the frame with it.
    const x = fit(
      this.x,
      (height - TOP_BAND - BOTTOM_BAND) / 2 / zoom,
      Math.min(OWN_NET, puck - 24),
      Math.max(FAR_NET, puck + 24)
    );
    const y = fit(this.y, 400 / zoom, CY - ACROSS / 2, CY + ACROSS / 2);
    v.zoom = zoom;
    v.tx = 400 - y * zoom;
    v.ty = (height + TOP_BAND - BOTTOM_BAND) / 2 + x * zoom;
    v.turned = true;
    v.height = height;
    return v;
  }
}

/** A still shot of the whole width, for the rink behind a tall menu. */
export function restingView(height: number): View {
  const zoom = Math.max(800 / ACROSS, height / ALONG);
  return {
    zoom,
    tx: 400 - CY * zoom,
    ty: height / 2 + CX * zoom,
    turned: true,
    height,
  };
}

/** Where a spot on the ice lands on the picture. */
export const toScreen = (v: View, x: number, y: number): Point =>
  v.turned
    ? { x: y * v.zoom + v.tx, y: -x * v.zoom + v.ty }
    : { x: x * v.zoom + v.tx, y: y * v.zoom + v.ty };

export const toScreenX = (v: View, x: number): number => x * v.zoom + v.tx;
export const toScreenY = (v: View, y: number): number => y * v.zoom + v.ty;

/** Draw in rink coordinates from here. */
export function applyView(ctx: CanvasRenderingContext2D, v: View): void {
  ctx.translate(v.tx, v.ty);
  ctx.scale(v.zoom, v.zoom);
  if (v.turned) ctx.rotate(-Math.PI / 2);
}

/** Radians that stand a word or a number upright again inside the view. */
export const unturn = (v: View): number => (v.turned ? Math.PI / 2 : 0);
