// Frames the fight around the player: close on a duel, pulled back for a
// crowd, closer again as the ring shrinks, and never past the painted edge.

import { getPlayerSettings } from '@/lib/playerSettings';
import { alive } from '../sim/fighter';
import { hazardPhase } from '../sim/hazards';
import { clamp } from '../sim/math';
import type { Fighter, World } from '../sim/types';
import { CX, sx, sy, view, WIDE, type View } from './view';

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
export const held = (x: number, y: number, zoom: number, height: number) => ({
  x: clamp(x, 400 / zoom, 800 - 400 / zoom),
  y: clamp(y, height / 2 / zoom, height - height / 2 / zoom),
});

/** Something on the sand worth having in the picture. */
interface Thing {
  x: number;
  y: number;
  /** How far it reaches either side, up and down, in picture units. */
  side: number;
  up: number;
  down: number;
}

/** Rivals, gifts and any trap that is warning or live. */
function things(w: World, me: Fighter): Thing[] {
  const list: Thing[] = [];
  const add = (x: number, y: number, side: number, up: number, down: number) =>
    list.push({ x, y, side, up, down });
  for (const f of w.fighters) {
    if (f === me || !alive(f)) continue;
    add(f.x, f.y, 60, (f.boss ? 140 : 110) * f.scale, 34);
  }
  for (const h of w.hazards) {
    if (hazardPhase(h) === 'idle') continue;
    if (h.kind === 'sweeper') {
      for (const a of [h.angle, h.angle + Math.PI]) {
        add(Math.cos(a) * h.r, Math.sin(a) * h.r, 20, 40, 20);
      }
    } else add(h.x, h.y, h.r, h.r, h.r);
  }
  for (const g of w.gifts) add(g.x, g.y, 24, 60, 24);
  if (w.relic) add(w.relic.x, w.relic.y, 30, 70, 30);
  return list;
}

interface Frame {
  x: number;
  y: number;
  zoom: number;
}

/**
 * The view one screen shape wants: the player, the rivals close by and anything
 * else named in `seen`, never closer than `closest`.
 */
function frame(
  v: View,
  w: World,
  me: Fighter,
  seen: Thing[],
  closest: (rivals: number) => number
): Frame {
  const px = CX + me.x;
  const py = v.cy + me.y * v.squash;
  let left = px - 80;
  let right = px + 80;
  let top = py - 120;
  let bottom = py + 44;
  const take = (t: Thing) => {
    const x = CX + t.x;
    const y = v.cy + t.y * v.squash;
    left = Math.min(left, x - t.side);
    right = Math.max(right, x + t.side);
    top = Math.min(top, y - t.up);
    bottom = Math.max(bottom, y + t.down);
  };
  let nearest = Infinity;
  let near: Fighter | null = null;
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
      near = f;
    }
    if (d > NEAR) continue;
    framed += 1;
    tall ||= !!f.boss;
    take({
      x: f.x,
      y: f.y,
      side: 60,
      up: (f.boss ? 140 : 110) * f.scale,
      down: 34,
    });
  }
  // Nobody close: still show the way to the next one.
  if (!framed && near) {
    take({ x: near.x, y: near.y, side: 60, up: 110 * near.scale, down: 34 });
  }
  for (const t of seen) take(t);
  const band = v.bottom - v.top;
  const tight = 1 - w.ringRadius / w.radius;
  const zoom = clamp(
    Math.min(800 / (right - left), band / (bottom - top)),
    (tall ? 1.18 : 1.3) + tight * 0.5,
    closest(rivals)
  );
  let x = (left + right) / 2;
  let y = (top + bottom) / 2;
  // The player never slides to the edge to make room for others.
  x = clamp(x, px - 250 / zoom, px + 250 / zoom);
  const room = band / 460;
  const lift = (tall ? 180 : 110) * room;
  y = clamp(y, py - lift / zoom, py + (80 * room) / zoom);
  y -= ((v.top + v.bottom) / 2 - v.height / 2) / zoom;
  return { x, y, zoom };
}

const wideClosest = (rivals: number): number =>
  rivals <= 1 ? 1.95 : rivals <= 3 ? 1.75 : 1.6;
const tallClosest = (rivals: number): number =>
  rivals <= 1 ? 2.35 : rivals <= 3 ? 2.05 : 1.8;

/**
 * An upright phone moves in closer than a desktop only when everything the
 * desktop view would show still fits, so nothing is ever read later there.
 */
export function aim(v: View, w: World, me: Fighter): Frame {
  const wide = frame(WIDE, w, me, [], wideClosest);
  if (v.height <= WIDE.height) return wide;
  const { x, y } = held(wide.x, wide.y, wide.zoom, WIDE.height);
  const seen = things(w, me).filter(t => {
    const dx = (CX + t.x - x) * wide.zoom;
    const dy = (WIDE.cy + t.y * WIDE.squash - y) * wide.zoom;
    const side = t.side * wide.zoom;
    return Math.abs(dx) < 400 + side / 2 && Math.abs(dy) < 300;
  });
  return frame(v, w, me, seen, tallClosest);
}

export class Camera {
  x = 400;
  y = 300;
  zoom = 1;
  private following = false;
  private height = 600;

  reset(): void {
    this.x = 400;
    this.y = view.height / 2;
    this.zoom = 1;
    this.height = view.height;
    this.following = false;
  }

  /** Eases toward the player and whoever is close, or back to the arena. */
  update(dt: number, w: World, follow: boolean): void {
    // A turned phone is a new picture: cut to it rather than glide.
    const turned = this.height !== view.height;
    this.height = view.height;
    const me = follow ? w.fighters.find(f => f.isPlayer) : undefined;
    this.following = !!me;
    if (me && getPlayerSettings().reducedMotion) {
      if (turned) {
        this.x = sx(me.x);
        this.y = sy(me.y);
      }
      this.followCalmly(dt, sx(me.x), sy(me.y));
      return;
    }
    const to = me ? aim(view, w, me) : { x: 400, y: view.height / 2, zoom: 1 };
    const k = turned ? 1 : 1 - Math.exp(-dt * 3.6);
    this.zoom += (to.zoom - this.zoom) * k;
    const next = held(
      this.x + (to.x - this.x) * k,
      this.y + (to.y - this.y) * k,
      this.zoom,
      view.height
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
    const middle = (view.top + view.bottom) / 2 - view.height / 2;
    const to = py - 40 - middle / zoom;
    const x = trail(this.x, px, SLACK_X / zoom);
    const y = trail(this.y, to, SLACK_Y / zoom);
    const k = 1 - Math.exp(-dt * 3);
    this.zoom = zoom;
    this.x += (x - this.x) * k;
    this.y += (y - this.y) * k;
    Object.assign(this, held(this.x, this.y, zoom, view.height));
  }

  /** What is drawn: Reduce motion changes apply at once, even while paused. */
  private get drawn(): Frame {
    const h = view.height;
    const calm = getPlayerSettings().reducedMotion;
    if (calm && !this.following) return { x: 400, y: h / 2, zoom: 1 };
    const zoom = calm ? CALM_ZOOM : this.zoom;
    // Held here too, for a phone turned while the game is paused.
    return { ...held(this.x, this.y, zoom, h), zoom };
  }

  apply(ctx: CanvasRenderingContext2D): void {
    const { x, y, zoom } = this.drawn;
    ctx.translate(400, view.height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-x, -y);
  }

  /** Where a point on the canvas falls in the unzoomed picture. */
  viewX(screenX: number): number {
    const { x, zoom } = this.drawn;
    return (screenX - 400) / zoom + x;
  }

  viewY(screenY: number): number {
    const { y, zoom } = this.drawn;
    return (screenY - view.height / 2) / zoom + y;
  }

  screenX(viewX: number): number {
    const { x, zoom } = this.drawn;
    return (viewX - x) * zoom + 400;
  }

  screenY(viewY: number): number {
    const { y, zoom } = this.drawn;
    return (viewY - y) * zoom + view.height / 2;
  }
}
