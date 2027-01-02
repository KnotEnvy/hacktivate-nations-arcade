// The paddle, the ball and the capsules.
//
//   Paddle: a bar with rounded ends over a dark underside, lit from above,
//   with a bright window in the middle and a colour gradient that runs mint
//   at the centre to magenta at the ends — the ends are the "hot zones" that
//   send the ball out steep. A thruster glow underneath brightens with
//   speed; a return squashes it for 90ms.
//
//   Ball: a lit sphere in a soft halo, with ONE tapered comet ribbon behind
//   it drawn additively. The comet takes the streak tier's colour, so the
//   ball itself tells you the multiplier.
//
//   Capsules: a glowing token in its power's colour with a drawn icon, a
//   tail of light above it, and its name riding over it all the way down.
//
// `sy` is how much taller than its own units the court is drawn (an upright
// phone). Tops and centres are drawn where the rules have them.

import {
  CAPSULE_H,
  CAPSULE_W,
  COURT,
  SERVE_TIMEOUT,
  SQUASH_TIME,
  BALL_FLASH_TIME,
} from '../constants';
import type { Ball, Capsule, Paddle, PowerType } from '../entities/types';
import { idleTime, mark, markBox } from '@/games/shared/fx/comfort';
import { roundRectPath, sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { POWER_DEFS } from './powerups';
import { powerIcon } from './icons';
import { blend, rgba } from './color';
import {
  drawStamp,
  makeStamp,
  realMatrix,
  stampScale,
  type Real,
} from './stamp';

function glowSprite(color: string, r: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(r * 2);
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, rgba(color, 0.9));
  grad.addColorStop(0.35, rgba(color, 0.35));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, r * 2, r * 2);
  return c;
}

export interface BallLook {
  /** The streak tier's colour; the comet's length is set by the game. */
  color: string;
  blastArmed: boolean;
  time: number;
}

export class EntityRenderer {
  /** Vertical stretch of the drawing. */
  sy = 1;
  /** Type size of a falling capsule's name. */
  labelSize = 11;
  private glows = new Map<string, HTMLCanvasElement | null>();
  private stamps = new Map<string, HTMLCanvasElement | null>();
  private scale = 1;

  /** The ball is drawn round, a little larger where the court is taller. */
  private get ballScale(): number {
    return Math.pow(this.sy, 0.6);
  }

  private glow(color: string, r: number): HTMLCanvasElement | null {
    const key = `${color}|${r}`;
    if (!this.glows.has(key)) this.glows.set(key, glowSprite(color, r));
    return this.glows.get(key) ?? null;
  }

  private blitGlow(
    ctx: CanvasRenderingContext2D,
    color: string,
    x: number,
    y: number,
    r: number,
    sx = 1,
    sy = 1
  ): void {
    const s = this.glow(color, 32);
    if (!s) return;
    ctx.drawImage(s, x - r * sx, y - r * sy, r * 2 * sx, r * 2 * sy);
  }

  /** The screen's own transform, and stamps painted for it. */
  private surface(ctx: CanvasRenderingContext2D): Real | null {
    const real = realMatrix(ctx);
    const scale = real ? stampScale(real) : 1;
    if (scale !== this.scale) {
      this.scale = scale;
      this.stamps.clear();
    }
    return real;
  }

  /**
   * Art painted once in a `w` by `h` box and copied after that. False where
   * there is no canvas to keep it on: the caller paints it directly.
   */
  private stamp(
    ctx: CanvasRenderingContext2D,
    real: Real | null,
    key: string,
    x: number,
    y: number,
    w: number,
    h: number,
    paint: (g: CanvasRenderingContext2D) => void
  ): boolean {
    let art = this.stamps.get(key);
    if (art === undefined) {
      art = makeStamp(0, 0, w, h, this.scale, paint);
      this.stamps.set(key, art);
    }
    if (!art) return false;
    if (real) drawStamp(ctx, real, art, x, y);
    else ctx.drawImage(art, x, y);
    return true;
  }

  paddle(
    ctx: CanvasRenderingContext2D,
    p: Paddle,
    catchOn: boolean,
    time: number
  ): void {
    const calm = getPlayerSettings().reducedMotion;
    const k = calm ? 0 : Math.max(0, p.squash / SQUASH_TIME);
    const tall = p.h * this.sy;
    const h = tall * (1 - 0.3 * k);
    const w = p.w * (1 + 0.06 * k);
    const x = p.cx - w / 2;
    const y = p.y * this.sy + (tall - h);
    const r = Math.min(h / 2, 12);
    const skirt = Math.round(3 + 2 * this.sy);

    ctx.save();
    // Thruster wash under the bar.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.4 + 0.6 * p.thrust;
    this.blitGlow(ctx, COURT.mint, p.cx, y + h + skirt, w * 0.62, 1, 0.34);
    if (p.thrust > 0.2) {
      // Exhaust off the trailing end.
      const dir = p.vx > 0 ? -1 : 1;
      ctx.globalAlpha = (p.thrust - 0.2) * 0.9;
      this.blitGlow(
        ctx,
        COURT.violet,
        p.cx + dir * w * 0.5,
        y + h / 2,
        18 + 14 * p.thrust,
        1.4,
        0.35 * Math.sqrt(this.sy)
      );
    }
    ctx.restore();

    ctx.save();
    // The underside first: the bar has thickness.
    ctx.fillStyle = '#060823';
    roundRectPath(ctx, x + 1, y + skirt, w - 2, h, r);
    ctx.fill();
    ctx.fillStyle = rgba(COURT.mint, 0.5);
    ctx.fillRect(x + r, y + h + skirt - 2, w - r * 2, 1.5);

    const body = ctx.createLinearGradient(x, 0, x + w, 0);
    body.addColorStop(0, COURT.pink);
    body.addColorStop(0.16, COURT.violet);
    body.addColorStop(0.34, COURT.mint);
    body.addColorStop(0.66, COURT.mint);
    body.addColorStop(0.84, COURT.violet);
    body.addColorStop(1, COURT.pink);
    ctx.fillStyle = body;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fill();
    // Lit from above, in shade underneath.
    const lit = ctx.createLinearGradient(0, y, 0, y + h);
    lit.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
    lit.addColorStop(0.42, 'rgba(255, 255, 255, 0)');
    lit.addColorStop(0.6, 'rgba(4, 2, 30, 0)');
    lit.addColorStop(1, 'rgba(4, 2, 30, 0.5)');
    ctx.fillStyle = lit;
    ctx.fill();
    ctx.strokeStyle = 'rgba(2, 3, 12, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // The bright window in the middle, set into the bar.
    const wh = Math.max(3, h * 0.34);
    const wy = y + h * 0.36;
    ctx.fillStyle = 'rgba(3, 4, 20, 0.6)';
    roundRectPath(
      ctx,
      p.cx - w * 0.27 - 1,
      wy - 1,
      w * 0.54 + 2,
      wh + 2,
      wh / 2
    );
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, p.cx - w * 0.27, wy, w * 0.54, wh, wh / 2);
    ctx.fill();
    // Where the hot ends begin.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(x + w * 0.15, y + h * 0.22, 1.5, h * 0.56);
    ctx.fillRect(x + w * 0.85 - 1.5, y + h * 0.22, 1.5, h * 0.56);

    if (catchOn) {
      // CATCH: a lime tacky strip along the top, beading.
      ctx.fillStyle = COURT.lime;
      ctx.fillRect(x + r, y - 1, w - r * 2, 2.5);
      for (let i = 0; i < 5; i++) {
        const bx = x + r + ((i + 0.5) / 5) * (w - r * 2);
        const drip = 1.5 + Math.sin(idleTime(time) * 4 + i * 1.7) * 1.2;
        ctx.beginPath();
        ctx.arc(bx, y + 1.5, drip, 0, Math.PI);
        ctx.fill();
      }
    }
    ctx.restore();
    markBox(ctx, 'player', x, y, w, h, 3);
  }

  ball(ctx: CanvasRenderingContext2D, b: Ball, look: BallLook): void {
    const { flashes, reducedMotion } = getPlayerSettings();
    const real = this.surface(ctx);
    const y = b.y * this.sy;
    const r = b.r * this.ballScale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (!reducedMotion) this.comet(ctx, b, look, r);
    const flash = flashes ? Math.max(0, b.flash / BALL_FLASH_TIME) : 0;
    this.blitGlow(ctx, look.color, b.x, y, r * (3.2 + flash * 2.2));
    ctx.restore();

    const box = Math.ceil(r) + 3;
    const paint = (g: CanvasRenderingContext2D): void =>
      this.paintBall(g, box, box, r, look.color);
    if (
      !this.stamp(
        ctx,
        real,
        `ball|${look.color}|${r.toFixed(2)}`,
        b.x - box,
        y - box,
        box * 2,
        box * 2,
        paint
      )
    ) {
      ctx.save();
      ctx.translate(b.x - box, y - box);
      paint(ctx);
      ctx.restore();
    }

    if (flash > 0 || look.blastArmed) {
      ctx.save();
      if (flash > 0) {
        ctx.globalAlpha = flash * 0.8;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, y, r * (1 + flash * 0.15), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (look.blastArmed) {
        ctx.strokeStyle = COURT.pink;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.lineDashOffset = -idleTime(look.time) * 30;
        ctx.beginPath();
        ctx.arc(
          b.x,
          y,
          r + 5 + Math.sin(idleTime(look.time) * 10) * 1.2,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
    mark(ctx, 'player', b.x, y, r + 4);
  }

  /** A lit sphere: white where the floodlight lands, its tier's colour in shade. */
  private paintBall(
    g: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string
  ): void {
    g.fillStyle = rgba(color, 0.6);
    g.beginPath();
    g.arc(cx, cy, r + 1.4, 0, Math.PI * 2);
    g.fill();
    const body = g.createRadialGradient(
      cx - r * 0.3,
      cy - r * 0.38,
      r * 0.1,
      cx,
      cy,
      r
    );
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.5, '#ffffff');
    body.addColorStop(0.82, blend(color, '#ffffff', 0.55));
    body.addColorStop(1, color);
    g.fillStyle = body;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    // Shade on the underside gives it a body.
    const shade = g.createRadialGradient(
      cx - r * 0.25,
      cy - r * 0.3,
      r * 0.55,
      cx,
      cy,
      r * 1.05
    );
    shade.addColorStop(0, 'rgba(20, 8, 60, 0)');
    shade.addColorStop(1, 'rgba(20, 8, 60, 0.42)');
    g.fillStyle = shade;
    g.fill();
  }

  /** One tapered ribbon along the trail, bright at the head, gone at the tail. */
  private comet(
    ctx: CanvasRenderingContext2D,
    b: Ball,
    look: BallLook,
    r: number
  ): void {
    const pts = b.trail;
    if (pts.length < 2) return;
    const sy = this.sy;
    const n = pts.length;
    const head = pts[n - 1];
    const tail = pts[0];
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)];
      const c = pts[Math.min(n - 1, i + 1)];
      let dx = c.x - a.x;
      let dy = (c.y - a.y) * sy;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const half = r * 0.95 * (i / (n - 1));
      left.push(pts[i].x - dy * half, pts[i].y * sy + dx * half);
      right.push(pts[i].x + dy * half, pts[i].y * sy - dx * half);
    }
    const grad = ctx.createLinearGradient(
      tail.x,
      tail.y * sy,
      head.x,
      head.y * sy
    );
    grad.addColorStop(0, rgba(look.color, 0));
    grad.addColorStop(1, rgba(look.color, 0.8));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    for (let i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
    for (let i = right.length - 2; i >= 0; i -= 2)
      ctx.lineTo(right[i], right[i + 1]);
    ctx.closePath();
    ctx.fill();
  }

  capsule(ctx: CanvasRenderingContext2D, c: Capsule): void {
    const def = POWER_DEFS[c.type];
    const real = this.surface(ctx);
    const sway = Math.sin(idleTime(c.age) * 2.6) * 3;
    const w = CAPSULE_W;
    const h = CAPSULE_H * this.sy;
    const x = c.x + sway;
    const y = c.y * this.sy;
    const tail = Math.round(34 * Math.sqrt(this.sy));

    ctx.save();
    // A breathing halo, so a reward never looks like a hazard.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 + 0.2 * Math.sin(idleTime(c.age) * 6);
    this.blitGlow(ctx, def.color, x, y, w * 0.95, 1, Math.max(0.6, h / w));
    ctx.globalAlpha = 1;
    // The light it trails as it falls.
    const beam = (g: CanvasRenderingContext2D): void => {
      const fade = g.createLinearGradient(0, 0, 0, tail);
      fade.addColorStop(0, rgba(def.color, 0));
      fade.addColorStop(1, rgba(def.color, 0.42));
      g.fillStyle = fade;
      g.beginPath();
      g.moveTo(w * 0.5, 0);
      g.lineTo(w * 0.82, tail);
      g.lineTo(w * 0.18, tail);
      g.closePath();
      g.fill();
    };
    const tailY = y - h / 2 - tail + 3;
    if (
      !this.stamp(
        ctx,
        real,
        `tail|${def.color}|${tail}`,
        x - w / 2,
        tailY,
        w,
        tail,
        beam
      )
    ) {
      ctx.translate(x - w / 2, tailY);
      beam(ctx);
      ctx.translate(-(x - w / 2), -tailY);
    }
    ctx.globalCompositeOperation = 'source-over';

    const pad = 2;
    const body = (g: CanvasRenderingContext2D): void =>
      this.paintCapsule(g, pad, pad, w, h, c.type);
    const bx = x - w / 2 - pad;
    const by = y - h / 2 - pad;
    if (
      !this.stamp(
        ctx,
        real,
        `cap|${c.type}|${h.toFixed(1)}`,
        bx,
        by,
        w + pad * 2,
        h + pad * 2,
        body
      )
    ) {
      ctx.translate(bx, by);
      body(ctx);
      ctx.translate(-bx, -by);
    }

    // Its name, once it has dropped clear of the tile it came from.
    const named = Math.min(1, (c.age - 0.2) / 0.25);
    if (named > 0) {
      ctx.globalAlpha = named;
      ctx.font = sansFont(this.labelSize, 800);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const ly = y - h / 2 - Math.max(5, this.labelSize * 0.32);
      ctx.fillStyle = 'rgba(2, 3, 12, 0.8)';
      ctx.fillText(def.label, x + 1, ly + 1.5);
      ctx.fillStyle = blend(def.color, '#ffffff', 0.25);
      ctx.fillText(def.label, x, ly);
    }
    ctx.restore();
    mark(ctx, 'pickup', c.x, y, w / 2 + 5, h / 2 + 5);
  }

  /** The token: its power's colour all through, with the icon in dark ink. */
  private paintCapsule(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    type: PowerType
  ): void {
    const color = POWER_DEFS[type].color;
    const r = Math.min(h / 2, 11);
    const fill = g.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, blend(color, '#ffffff', 0.45));
    fill.addColorStop(0.5, color);
    fill.addColorStop(1, blend(color, '#0b0630', 0.45));
    g.fillStyle = fill;
    roundRectPath(g, x, y, w, h, r);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.5;
    roundRectPath(g, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r);
    g.stroke();
    g.fillStyle = 'rgba(255, 255, 255, 0.4)';
    roundRectPath(g, x + 5, y + 2.5, w - 10, Math.max(2, h * 0.16), 2);
    g.fill();
    powerIcon(
      g,
      type,
      x + w / 2,
      y + h / 2 + 0.5,
      Math.min(h - 5, 26),
      '#07082a'
    );
  }

  /**
   * The serve guide: chevrons fanning out along the launch direction, and a
   * ring around the ball that runs down to the automatic serve.
   */
  aim(
    ctx: CanvasRenderingContext2D,
    b: Ball,
    angle: number,
    waited: number | null,
    color: string
  ): void {
    // The way the ball will be seen to go on a court drawn taller.
    let dx = Math.sin(angle);
    let dy = -Math.cos(angle) * this.sy;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const by = b.y * this.sy;
    const grow = Math.sqrt(this.sy);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * grow;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const d = (22 + i * 15) * grow;
      const x = b.x + dx * d;
      const y = by + dy * d;
      ctx.globalAlpha = 0.9 * (1 - i / 7);
      // A chevron pointing along the aim.
      const s = (5 - i * 0.35) * grow;
      ctx.beginPath();
      ctx.moveTo(x - dx * s + dy * s, y - dy * s - dx * s);
      ctx.lineTo(x, y);
      ctx.lineTo(x - dx * s - dy * s, y - dy * s + dx * s);
      ctx.stroke();
    }
    if (waited !== null) {
      const left = Math.max(0, 1 - waited / SERVE_TIMEOUT);
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(
        b.x,
        by,
        b.r * this.ballScale + 6,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * left
      );
      ctx.stroke();
    }
    ctx.restore();
  }
}
