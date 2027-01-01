// The court: a floodlit glass floor. Under it, soft lamps of colour a long
// way down; on it, a perspective grid that recedes toward the far (top) rail
// and falls away at the near end, court markings, two floodlight beams from
// the corner masts, and three LED perimeter rails. Every set lights the far
// end in its own colour. All of that is static, so it is painted once, at the
// screen's own scale, and stamped; per frame only the rail flashes (where the
// ball just rang off) and a cleared set's running lights are drawn on top.
//
// `sy` is how much taller than its own units the court is drawn (an upright
// phone); nothing here knows the rules.

import {
  ARENA,
  BRICK_RAMP,
  COURT,
  RAIL_FLASH_TIME,
  RAIL_THICKNESS,
  VIEW_H,
  VIEW_W,
} from '../constants';
import { blink, idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { RailSide } from './physics';
import { rgba } from './color';
import { drawStamp, makeStamp, realMatrix, stampScale } from './stamp';

export interface RailFlash {
  side: RailSide;
  /** Position along the rail: y for side rails, x for the top rail. */
  pos: number;
  t: number;
}

const L = ARENA.left - RAIL_THICKNESS;
const R = ARENA.right + RAIL_THICKNESS;

/** The far end's light, one per set and round again. */
const SET_LIGHTS = [
  COURT.mint,
  '#63d2ff',
  COURT.violet,
  COURT.pink,
  '#5cf2a0',
] as const;

/** A small fixed-seed generator: the same floor on every build. */
function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ArenaRenderer {
  /** Vertical stretch of the drawing. */
  sy = 1;
  /** The set being played; picks the far end's colour. */
  level = 1;
  private art: HTMLCanvasElement | null = null;
  private key = '';
  private ember: HTMLCanvasElement | null = null;
  private emberKey = '';

  /** Forget the painted court; the next frame paints it again. */
  build(): void {
    this.art = null;
    this.key = '';
    this.ember = null;
    this.emberKey = '';
  }

  /**
   * The last ball: a soft red light along the line the ball must not cross.
   * It breathes slowly; with Reduce motion on, or flashes off, it is steady.
   */
  drawLastBall(ctx: CanvasRenderingContext2D, time: number): void {
    const H = VIEW_H * this.sy;
    const reach = Math.round(64 * Math.sqrt(this.sy));
    const w = ARENA.right - ARENA.left;
    const paint = (g: CanvasRenderingContext2D): void => {
      const glow = g.createLinearGradient(0, H - reach, 0, H);
      glow.addColorStop(0, 'rgba(255, 70, 84, 0)');
      glow.addColorStop(0.6, 'rgba(255, 70, 84, 0.2)');
      glow.addColorStop(1, 'rgba(255, 70, 84, 0.55)');
      g.fillStyle = glow;
      g.fillRect(ARENA.left, H - reach, w, reach);
      g.fillStyle = 'rgba(255, 120, 128, 0.85)';
      g.fillRect(ARENA.left, H - 3, w, 3);
    };
    const k = blink(0.8 + 0.2 * Math.sin(idleTime(time) * 2.6), 0.8);
    const real = realMatrix(ctx);
    ctx.save();
    ctx.globalAlpha = k;
    if (real) {
      const scale = stampScale(real);
      const key = `${scale}|${this.sy}`;
      if (key !== this.emberKey) {
        this.emberKey = key;
        this.ember = makeStamp(ARENA.left, H - reach, w, reach, scale, paint);
      }
    }
    if (real && this.ember) {
      drawStamp(ctx, real, this.ember, ARENA.left, H - reach);
    } else paint(ctx);
    ctx.restore();
  }

  private get light(): string {
    return SET_LIGHTS[(Math.max(1, this.level) - 1) % SET_LIGHTS.length];
  }

  drawFloor(ctx: CanvasRenderingContext2D): void {
    const real = realMatrix(ctx);
    if (!real) {
      this.paint(ctx);
      return;
    }
    const scale = stampScale(real);
    const key = `${scale}|${this.sy}|${this.light}`;
    if (key !== this.key) {
      this.key = key;
      this.art = makeStamp(0, 0, VIEW_W, VIEW_H * this.sy, scale, g =>
        this.paint(g)
      );
    }
    if (this.art) drawStamp(ctx, real, this.art, 0, 0);
    else this.paint(ctx);
  }

  private paint(g: CanvasRenderingContext2D): void {
    const sy = this.sy;
    const H = VIEW_H * sy;
    const top = ARENA.top * sy;
    const w = ARENA.right - ARENA.left;
    const h = H - top;
    const light = this.light;

    g.fillStyle = COURT.void;
    g.fillRect(0, 0, VIEW_W, H);

    // Floor: lit at the far rail, black at the near end.
    const floor = g.createLinearGradient(0, top, 0, H);
    floor.addColorStop(0, '#161b52');
    floor.addColorStop(0.42, '#0a0d2c');
    floor.addColorStop(1, COURT.floorBottom);
    g.fillStyle = floor;
    g.fillRect(ARENA.left, top, w, h);

    g.save();
    g.beginPath();
    g.rect(ARENA.left, top, w, h);
    g.clip();

    // A long way under the glass: soft lamps in the wall's own colours.
    const roll = dice(97);
    const lamps = [BRICK_RAMP[0], BRICK_RAMP[3], BRICK_RAMP[7], light];
    for (let i = 0; i < 14; i++) {
      const x = ARENA.left + roll() * w;
      const y = top + roll() * h * 0.82;
      const r = 50 + roll() * 110;
      const lamp = g.createRadialGradient(x, y, 0, x, y, r);
      const color = lamps[i % lamps.length];
      lamp.addColorStop(0, rgba(color, 0.075));
      lamp.addColorStop(0.55, rgba(color, 0.03));
      lamp.addColorStop(1, rgba(color, 0));
      g.fillStyle = lamp;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // The set's light along the far end, where the wall hangs.
    const far = g.createLinearGradient(0, top, 0, top + 210 * sy);
    far.addColorStop(0, rgba(light, 0.2));
    far.addColorStop(0.5, rgba(light, 0.06));
    far.addColorStop(1, rgba(light, 0));
    g.fillStyle = far;
    g.fillRect(ARENA.left, top, w, 210 * sy);

    // Perspective grid: verticals converge on a point above the far rail,
    // cross-lines bunch up toward it. Every fourth line is a lane line.
    const vx = VIEW_W / 2;
    const vy = -520 * sy;
    const lines = Math.round(13 * sy);
    for (const lane of [false, true]) {
      g.strokeStyle = rgba(COURT.grid, lane ? 0.8 : 0.42);
      g.lineWidth = 1;
      g.beginPath();
      for (let i = -14; i <= 14; i++) {
        if ((i % 4 === 0) !== lane) continue;
        const bx = vx + i * 70;
        g.moveTo(vx + (bx - vx) * ((top - vy) / (H - vy)), top);
        g.lineTo(bx, H);
      }
      for (let k = 1; k <= lines; k++) {
        if ((k % 4 === 0) !== lane) continue;
        const y = top + h * Math.pow(k / lines, 1.75);
        g.moveTo(ARENA.left, y);
        g.lineTo(ARENA.right, y);
      }
      g.stroke();
    }

    // Floodlight beams from the two corner masts, crossing mid-court.
    for (const side of [0, 1]) {
      const from = side === 0 ? ARENA.left : ARENA.right;
      const to = side === 0 ? 1 : -1;
      const beam = g.createLinearGradient(from, top, from + to * 520, H * 0.8);
      beam.addColorStop(0, rgba(COURT.mintBright, 0.065));
      beam.addColorStop(1, rgba(COURT.mintBright, 0));
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(from, top);
      g.lineTo(from + to * 610, H * 0.78);
      g.lineTo(from + to * 330, H * 0.92);
      g.closePath();
      g.fill();
    }

    // Court markings: a centre ring, a service line, a half-circle at the
    // near end.
    g.strokeStyle = rgba(COURT.line, 0.06);
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(
      VIEW_W / 2,
      330 * sy,
      118,
      118 * Math.sqrt(sy),
      0,
      0,
      Math.PI * 2
    );
    g.stroke();
    g.setLineDash([10, 8]);
    g.beginPath();
    g.moveTo(ARENA.left, 470 * sy);
    g.lineTo(ARENA.right, 470 * sy);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.ellipse(VIEW_W / 2, H, 96, 96 * Math.sqrt(sy), 0, Math.PI, Math.PI * 2);
    g.stroke();

    // The near end falls away, and the edges darken.
    const fall = g.createLinearGradient(0, top + h * 0.5, 0, H);
    fall.addColorStop(0, 'rgba(1, 1, 4, 0)');
    fall.addColorStop(1, 'rgba(1, 1, 4, 0.58)');
    g.fillStyle = fall;
    g.fillRect(ARENA.left, top, w, h);
    const vig = g.createRadialGradient(
      VIEW_W / 2,
      H * 0.42,
      160,
      VIEW_W / 2,
      H * 0.42,
      Math.max(560, H * 0.7)
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    g.fillStyle = vig;
    g.fillRect(ARENA.left, top, w, h);
    g.restore();

    this.paintRails(g, top, H);
  }

  private paintRails(
    g: CanvasRenderingContext2D,
    top: number,
    H: number
  ): void {
    const t = RAIL_THICKNESS;
    const T = top - t;
    // Housing.
    g.fillStyle = '#0c0f2b';
    g.fillRect(L, T, t, H - T);
    g.fillRect(ARENA.right, T, t, H - T);
    g.fillRect(L, T, R - L, t);

    // A continuous LED core along the inner edge, glowing. The one
    // shadowBlur on the court, and it runs once.
    const run = H - top + 2;
    g.save();
    g.shadowColor = COURT.mint;
    g.shadowBlur = 12;
    g.fillStyle = rgba(COURT.mint, 0.85);
    g.fillRect(ARENA.left - 2, top - 2, 2, run);
    g.fillRect(ARENA.right, top - 2, 2, run);
    g.fillRect(ARENA.left - 2, top - 2, ARENA.right - ARENA.left + 4, 2);
    g.restore();

    // Brighter LED nodes every 48px, like a perimeter board.
    g.fillStyle = COURT.mintBright;
    for (let y = top + 46; y < H; y += 48) {
      g.fillRect(ARENA.left - 3, y, 3, 3);
      g.fillRect(ARENA.right, y, 3, 3);
    }
    for (let x = ARENA.left + 42; x < ARENA.right - 20; x += 48) {
      g.fillRect(x, top - 3, 3, 3);
    }

    // Corner posts: the floodlight masts.
    g.fillStyle = COURT.mintBright;
    for (const x of [L, ARENA.right]) {
      g.fillRect(x, T, t, 12);
    }
    g.fillRect(L, T, 16, t);
    g.fillRect(R - 16, T, 16, t);
  }

  /** The bright spot where the ball just rang off a rail. */
  drawFlashes(ctx: CanvasRenderingContext2D, flashes: RailFlash[]): void {
    if (flashes.length === 0) return;
    const sy = this.sy;
    const top = ARENA.top * sy;
    const T = top - RAIL_THICKNESS;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of flashes) {
      const k = Math.max(0, f.t / RAIL_FLASH_TIME);
      const span = 56;
      if (f.side === 'top') {
        const g = ctx.createLinearGradient(f.pos - span, 0, f.pos + span, 0);
        g.addColorStop(0, rgba(COURT.mintBright, 0));
        g.addColorStop(0.5, rgba(COURT.mintBright, 0.95 * k));
        g.addColorStop(1, rgba(COURT.mintBright, 0));
        ctx.fillStyle = g;
        ctx.fillRect(f.pos - span, T, span * 2, RAIL_THICKNESS + 2);
        ctx.globalAlpha = 0.35 * k;
        ctx.fillRect(f.pos - span, top, span * 2, 12);
        ctx.globalAlpha = 1;
      } else {
        const x = f.side === 'left' ? L : ARENA.right - 2;
        const at = f.pos * sy;
        const g = ctx.createLinearGradient(0, at - span, 0, at + span);
        g.addColorStop(0, rgba(COURT.mintBright, 0));
        g.addColorStop(0.5, rgba(COURT.mintBright, 0.95 * k));
        g.addColorStop(1, rgba(COURT.mintBright, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x, at - span, RAIL_THICKNESS + 2, span * 2);
        ctx.globalAlpha = 0.35 * k;
        const bx = f.side === 'left' ? ARENA.left : ARENA.right - 12;
        ctx.fillRect(bx, at - span, 12, span * 2);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  /**
   * A set is cleared: lights run up both side rails and meet over the far
   * end. `t` is seconds into the celebration, `k` its strength 0..1. With
   * Reduce motion the rails simply stand lit.
   */
  drawLap(ctx: CanvasRenderingContext2D, t: number, k: number): void {
    if (k <= 0) return;
    const sy = this.sy;
    const top = ARENA.top * sy;
    const H = VIEW_H * sy;
    const { reducedMotion: calm, flashes } = getPlayerSettings();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (!calm && flashes && t < 0.5) {
      // One wave of light up the court, from the paddle to the far rail.
      const reach = 150 * sy;
      const y = H - (t / 0.5) * (H - top + reach);
      const wave = ctx.createLinearGradient(0, y, 0, y + reach);
      wave.addColorStop(0, rgba(COURT.mintBright, 0));
      wave.addColorStop(0.35, rgba(COURT.mintBright, 0.2 * k));
      wave.addColorStop(1, rgba(COURT.mintBright, 0));
      ctx.fillStyle = wave;
      ctx.fillRect(
        ARENA.left,
        Math.max(top, y),
        ARENA.right - ARENA.left,
        reach
      );
    }
    ctx.fillStyle = COURT.mintBright;
    if (calm) {
      ctx.globalAlpha = 0.4 * k;
      ctx.fillRect(ARENA.left - 4, top, 4, H - top);
      ctx.fillRect(ARENA.right, top, 4, H - top);
      ctx.fillRect(ARENA.left, top - 4, ARENA.right - ARENA.left, 4);
      ctx.restore();
      return;
    }
    const n = 7;
    const half = (ARENA.right - ARENA.left) / 2;
    for (let i = 0; i < n; i++) {
      const p = (t * 0.85 + i / n) % 1;
      ctx.globalAlpha = k * (0.35 + 0.65 * p);
      const y = H - p * (H - top);
      ctx.fillRect(ARENA.left - 5, y - 16, 6, 32);
      ctx.fillRect(ARENA.right - 1, y - 16, 6, 32);
      const x = p * half;
      ctx.fillRect(ARENA.left + x - 16, top - 5, 32, 6);
      ctx.fillRect(ARENA.right - x - 16, top - 5, 32, 6);
    }
    ctx.restore();
  }
}
