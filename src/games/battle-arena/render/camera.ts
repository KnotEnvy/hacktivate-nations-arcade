// Frames the fight around the player: close on a duel, pulled back for a
// crowd, closer again as the ring shrinks, and never past the painted edge.

import { getPlayerSettings } from '@/lib/playerSettings';
import { clamp } from '../sim/math';
import { alive } from '../sim/fighter';
import type { World } from '../sim/types';
import { sx, sy } from './view';

/** The band of screen the HUD leaves clear. */
const TOP = 96;
const BOTTOM = 556;
/** Rivals farther than this are pointed to, not framed. */
const NEAR = 250;
/** Reduce motion: one fighting distance, never changed. */
const CALM_ZOOM = 1.6;
/** Reduce motion: the player moves this far, in screen px, before the view does. */
const SLACK_X = 110;
const SLACK_Y = 70;

/** `at`, pulled along only once `to` is more than `slack` away. */
const trail = (at: number, to: number, slack: number): number =>
  to - at > slack ? to - slack : at - to > slack ? to + slack : at;

/** A view centre kept inside the painted picture at this zoom. */
const held = (x: number, y: number, zoom: number) => ({
  x: clamp(x, 400 / zoom, 800 - 400 / zoom),
  y: clamp(y, 300 / zoom, 600 - 300 / zoom),
});

export class Camera {
  x = 400;
  y = 300;
  zoom = 1;
  private following = false;

  reset(): void {
    this.x = 400;
    this.y = 300;
    this.zoom = 1;
    this.following = false;
  }

  /** Eases toward the player and whoever is close, or back to the arena. */
  update(dt: number, w: World, follow: boolean): void {
    let x = 400;
    let y = 300;
    let zoom = 1;
    const me = follow ? w.fighters.find(f => f.isPlayer) : undefined;
    this.following = !!me;
    if (me && getPlayerSettings().reducedMotion) {
      this.followCalmly(dt, sx(me.x), sy(me.y));
      return;
    }
    if (me) {
      let left = sx(me.x) - 80;
      let right = sx(me.x) + 80;
      let top = sy(me.y) - 120;
      let bottom = sy(me.y) + 44;
      let nearest = Infinity;
      let closest = null;
      let rivals = 0;
      let framed = 0;
      // A champion stands tall: give it headroom under the readouts.
      let tall = false;
      for (const f of w.fighters) {
        if (f === me || !alive(f)) continue;
        rivals += 1;
        const d = Math.hypot(f.x - me.x, f.y - me.y);
        if (d < nearest) {
          nearest = d;
          closest = f;
        }
        if (d > NEAR) continue;
        framed += 1;
        tall ||= !!f.boss;
        left = Math.min(left, sx(f.x) - 60);
        right = Math.max(right, sx(f.x) + 60);
        top = Math.min(top, sy(f.y) - (f.boss ? 140 : 110) * f.scale);
        bottom = Math.max(bottom, sy(f.y) + 34);
      }
      // Nobody close: still show the way to the next one.
      if (!framed && closest) {
        left = Math.min(left, sx(closest.x) - 60);
        right = Math.max(right, sx(closest.x) + 60);
        top = Math.min(top, sy(closest.y) - 110 * closest.scale);
        bottom = Math.max(bottom, sy(closest.y) + 34);
      }
      const most = rivals <= 1 ? 1.95 : rivals <= 3 ? 1.75 : 1.6;
      const tight = 1 - w.ringRadius / w.radius;
      zoom = clamp(
        Math.min(800 / (right - left), (BOTTOM - TOP) / (bottom - top)),
        (tall ? 1.18 : 1.3) + tight * 0.5,
        most
      );
      x = (left + right) / 2;
      y = (top + bottom) / 2;
      // The player never slides to the edge to make room for others.
      x = clamp(x, sx(me.x) - 250 / zoom, sx(me.x) + 250 / zoom);
      const lift = tall ? 180 : 110;
      y = clamp(y, sy(me.y) - lift / zoom, sy(me.y) + 80 / zoom);
      y -= ((TOP + BOTTOM) / 2 - 300) / zoom;
    }
    const k = 1 - Math.exp(-dt * 3.6);
    this.zoom += (zoom - this.zoom) * k;
    const next = held(
      this.x + (x - this.x) * k,
      this.y + (y - this.y) * k,
      this.zoom
    );
    this.x = next.x;
    this.y = next.y;
  }

  /**
   * Reduce motion: fighters at close to their usual size, and a view that
   * only drifts after the player, with no framing, zoom or sway.
   */
  private followCalmly(dt: number, px: number, py: number): void {
    const zoom = CALM_ZOOM;
    // Head and shoulders sit mid-way down the band the HUD leaves clear.
    const aim = py - 40 - ((TOP + BOTTOM) / 2 - 300) / zoom;
    const x = trail(this.x, px, SLACK_X / zoom);
    const y = trail(this.y, aim, SLACK_Y / zoom);
    const k = 1 - Math.exp(-dt * 3);
    this.zoom = zoom;
    this.x += (x - this.x) * k;
    this.y += (y - this.y) * k;
    Object.assign(this, held(this.x, this.y, zoom));
  }

  /** What is drawn: Reduce motion changes apply at once, even while paused. */
  private get view(): { x: number; y: number; zoom: number } {
    if (!getPlayerSettings().reducedMotion) return this;
    if (!this.following) return { x: 400, y: 300, zoom: 1 };
    return { ...held(this.x, this.y, CALM_ZOOM), zoom: CALM_ZOOM };
  }

  apply(ctx: CanvasRenderingContext2D): void {
    const { x, y, zoom } = this.view;
    ctx.translate(400, 300);
    ctx.scale(zoom, zoom);
    ctx.translate(-x, -y);
  }

  /** Where a point on the canvas falls in the unzoomed picture. */
  viewX(screenX: number): number {
    const { x, zoom } = this.view;
    return (screenX - 400) / zoom + x;
  }

  viewY(screenY: number): number {
    const { y, zoom } = this.view;
    return (screenY - 300) / zoom + y;
  }

  screenX(viewX: number): number {
    const { x, zoom } = this.view;
    return (viewX - x) * zoom + 400;
  }

  screenY(viewY: number): number {
    const { y, zoom } = this.view;
    return (viewY - y) * zoom + 300;
  }
}
