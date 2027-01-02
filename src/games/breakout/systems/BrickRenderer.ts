// Neon tiles. Each tile is a block of tinted glass with thickness: a lit
// face over a dark underside, a gloss that is crisp on the cold cobalt rows
// and gives way to a hotter glow on the magenta ones, and a neon tube inside
// it, one length of tube per hit point. A hit puts one length out, steps the
// tint darker and shows one of the pre-rolled cracks, which forks and chips
// the edge it started from. A tile that takes more than one hit is set in a
// steel frame with a bolt at each end. A shuttle tile wears arrowheads; steel
// tiles are brushed grey with rivets.
//
// A tile depends only on (colour, size, hp, max hp, kind), so each look is
// painted once, at the screen's own scale, and stamped after that.

import { blink } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { BRICK_RAMP, COURT } from '../constants';
import type { Brick } from '../entities/types';
import { ease, roundRectPath } from '@/games/shared/hud/canvasUi';
import { blend, rgba } from './color';
import {
  drawStamp,
  makeStamp,
  realMatrix,
  stampScale,
  type Real,
} from './stamp';

const PAD = 10;
const DROP = 90;

/** A pane's body tint: one step darker for every point of damage. */
export function tileTint(color: string, hp: number, maxHp: number): string {
  return blend(color, '#150f30', Math.min(0.66, 0.22 * (maxHp - hp)));
}

/** 0 on the cold top of the ramp, 1 on the hot end. */
function heatOf(color: string): number {
  const i = (BRICK_RAMP as readonly string[]).indexOf(color);
  return i < 0 ? 0.5 : i / (BRICK_RAMP.length - 1);
}

/** The underside that shows below a tile's face. */
const lipOf = (h: number): number =>
  Math.max(3, Math.min(6, Math.round(h * 0.16)));

export class BrickRenderer {
  /** Vertical stretch of the drawing (an upright phone). */
  sy = 1;
  private sprites = new Map<string, HTMLCanvasElement | null>();
  private scale = 1;
  /** This frame's damaged tiles and where each was drawn. */
  private hurt: Brick[] = [];
  private hurtX: number[] = [];
  private hurtY: number[] = [];

  private sprite(b: Brick, h: number, scale: number): HTMLCanvasElement | null {
    const k = `${b.color}|${b.w.toFixed(1)}|${h.toFixed(1)}|${b.hp}|${b.maxHp}|${b.armored}|${b.drift > 0}`;
    const hit = this.sprites.get(k);
    if (hit !== undefined) return hit;
    const made = makeStamp(-PAD, -PAD, b.w + PAD * 2, h + PAD * 2, scale, g =>
      this.paintTile(g, 0, 0, b, h)
    );
    this.sprites.set(k, made);
    return made;
  }

  /** Paint one tile with its top-left at (x, y), `h` tall as drawn. */
  paintTile(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    b: Brick,
    h: number = b.h * this.sy
  ): void {
    const { w } = b;
    const dmg = b.maxHp - b.hp;
    if (b.armored) {
      this.paintSteel(g, x, y, b, dmg, h);
      return;
    }
    const tint = tileTint(b.color, b.hp, b.maxHp);
    const heat = heatOf(b.color);
    const lip = lipOf(h);
    const face = h - lip;

    // Neon halo, painted once into the sprite.
    g.save();
    g.shadowColor = rgba(b.color, 0.7 - 0.13 * dmg);
    g.shadowBlur = 10;
    g.fillStyle = rgba(b.color, 0.35);
    roundRectPath(g, x, y, w, h, 4);
    g.fill();
    g.restore();

    // The underside, then the face standing proud of it.
    g.fillStyle = blend(tint, '#05030f', 0.7);
    roundRectPath(g, x, y, w, h, 4);
    g.fill();
    const body = g.createLinearGradient(0, y, 0, y + face);
    body.addColorStop(0, blend(tint, '#ffffff', 0.3 - 0.1 * heat));
    body.addColorStop(0.5, tint);
    body.addColorStop(1, blend(tint, '#140a38', 0.42 - 0.2 * heat));
    g.fillStyle = body;
    roundRectPath(g, x, y, w, face, 4);
    g.fill();

    // Gloss across the top of the pane: crisp on cold glass, soft on hot.
    const gloss = g.createLinearGradient(0, y + 1, 0, y + face * 0.48);
    gloss.addColorStop(0, `rgba(255, 255, 255, ${0.5 - 0.22 * heat})`);
    gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = gloss;
    roundRectPath(g, x + 2, y + 1.5, w - 4, face * 0.46, 3);
    g.fill();

    if (b.maxHp > 1) this.paintFrame(g, x, y, b, face);
    else {
      g.strokeStyle = rgba(blend(b.color, '#ffffff', 0.3), 0.95);
      g.lineWidth = 1.3;
      roundRectPath(g, x + 0.65, y + 0.65, w - 1.3, face - 1.3, 3.5);
      g.stroke();
    }

    this.paintTube(g, x, y, b, face, heat);
    if (b.drift > 0) {
      // A shuttle: arrowheads out of both ends.
      const my = y + face / 2;
      const a = Math.min(5, face * 0.28);
      g.fillStyle = 'rgba(255, 255, 255, 0.85)';
      g.beginPath();
      g.moveTo(x + 4, my);
      g.lineTo(x + 4 + a, my - a);
      g.lineTo(x + 4 + a, my + a);
      g.closePath();
      g.moveTo(x + w - 4, my);
      g.lineTo(x + w - 4 - a, my - a);
      g.lineTo(x + w - 4 - a, my + a);
      g.closePath();
      g.fill();
    }
  }

  /** The steel frame of a tile that takes more than one hit. */
  private paintFrame(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    b: Brick,
    face: number
  ): void {
    const { w } = b;
    const steel = g.createLinearGradient(0, y, 0, y + face);
    steel.addColorStop(0, '#fbfcff');
    steel.addColorStop(0.42, '#b4bdd2');
    steel.addColorStop(0.58, '#78819a');
    steel.addColorStop(1, '#dde3f0');
    g.strokeStyle = steel;
    g.lineWidth = 2.6;
    roundRectPath(g, x + 1.3, y + 1.3, w - 2.6, face - 2.6, 3);
    g.stroke();
    // A dark line parts the steel from the glass it holds.
    g.strokeStyle = 'rgba(8, 6, 26, 0.6)';
    g.lineWidth = 1;
    roundRectPath(g, x + 3.1, y + 3.1, w - 6.2, face - 6.2, 2);
    g.stroke();
    if (b.drift > 0) return;
    // A bolt at each end.
    for (const bx of [x + 7.2, x + w - 7.2]) {
      g.fillStyle = '#1b2033';
      g.beginPath();
      g.arc(bx, y + face / 2, 2.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#e9edf8';
      g.beginPath();
      g.arc(bx - 0.4, y + face / 2 - 0.4, 1.3, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** The tube inside the glass: one length per hit point, lit while it lasts. */
  private paintTube(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    b: Brick,
    face: number,
    heat: number
  ): void {
    const n = b.maxHp;
    const gap = 4;
    const inset = b.drift > 0 ? 15 : b.maxHp > 1 ? 13 : 12;
    const run = b.w - inset * 2;
    const len = (run - gap * (n - 1)) / n;
    const th = Math.max(3, Math.round(face * 0.2));
    const ty = Math.round(y + face * 0.64 - th / 2);
    const lit = blend(b.color, '#ffffff', 0.8);
    for (let i = 0; i < n; i++) {
      const tx = x + inset + i * (len + gap);
      roundRectPath(g, tx, ty, len, th, th / 2);
      if (i < b.hp) {
        g.save();
        g.shadowColor = blend(b.color, '#ffffff', 0.45);
        g.shadowBlur = 4 + 4 * heat;
        g.fillStyle = lit;
        g.fill();
        g.restore();
      } else {
        g.fillStyle = 'rgba(4, 3, 16, 0.6)';
        g.fill();
        g.strokeStyle = rgba(b.color, 0.55);
        g.lineWidth = 1;
        g.stroke();
      }
    }
  }

  private paintSteel(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    b: Brick,
    dmg: number,
    full: number
  ): void {
    const { w } = b;
    // A plate with an underside, like the glass beside it.
    g.fillStyle = '#141824';
    roundRectPath(g, x, y, w, full, 2.5);
    g.fill();
    const h = full - lipOf(full);
    const body = g.createLinearGradient(0, y, 0, y + h);
    body.addColorStop(0, blend('#c6cde0', '#5a6278', 0.18 * dmg));
    body.addColorStop(0.5, blend('#8e97ad', '#3a4054', 0.18 * dmg));
    body.addColorStop(1, blend(COURT.steelDark, '#1d2130', 0.18 * dmg));
    g.fillStyle = body;
    roundRectPath(g, x, y, w, h, 2.5);
    g.fill();

    // Brushed hatch.
    g.save();
    roundRectPath(g, x, y, w, h, 2.5);
    g.clip();
    g.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = -h; i < w; i += 6) {
      g.moveTo(x + i, y + h);
      g.lineTo(x + i + h, y);
    }
    g.stroke();
    g.restore();

    g.strokeStyle = '#e3e8f3';
    g.lineWidth = 1.2;
    roundRectPath(g, x + 0.6, y + 0.6, w - 1.2, h - 1.2, 2.5);
    g.stroke();

    g.fillStyle = '#20263a';
    for (const [rx, ry] of [
      [x + 4.5, y + 4.5],
      [x + w - 4.5, y + 4.5],
      [x + 4.5, y + h - 4.5],
      [x + w - 4.5, y + h - 4.5],
    ]) {
      g.beginPath();
      g.arc(rx, ry, 1.6, 0, Math.PI * 2);
      g.fill();
    }
    this.paintCells(g, x, y, h, b, '#f1f4fb', 'rgba(20, 24, 38, 0.8)');
  }

  private paintCells(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    h: number,
    b: Brick,
    full: string,
    empty: string
  ): void {
    const cw = 8;
    const ch = 3;
    const gap = 3;
    const total = b.maxHp * cw + (b.maxHp - 1) * gap;
    let cx = x + (b.w - total) / 2;
    const cy = y + h - 6.5;
    for (let i = 0; i < b.maxHp; i++) {
      if (i < b.hp) {
        g.fillStyle = full;
        g.fillRect(cx, cy, cw, ch);
      } else {
        g.strokeStyle = empty;
        g.lineWidth = 1;
        g.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      }
      cx += cw + gap;
    }
  }

  /**
   * Match point: with only a few tiles left, they pulse so the player can
   * see where to aim. `time` drives the pulse; 0 bricks = off.
   */
  beacon(ctx: CanvasRenderingContext2D, bricks: Brick[], time: number): void {
    const k = blink(0.35 + 0.35 * Math.sin(time * 5), 0.7);
    const sy = this.sy;
    ctx.save();
    ctx.strokeStyle = rgba(COURT.mintBright, k);
    ctx.lineWidth = 2;
    for (const b of bricks) {
      if (!b.alive || b.armored) continue;
      roundRectPath(ctx, b.x - 4, b.y * sy - 4, b.w + 8, b.h * sy + 8, 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, bricks: Brick[], animate = true): void {
    const sy = this.sy;
    const real: Real | null = realMatrix(ctx);
    const scale = real ? stampScale(real) : 1;
    if (scale !== this.scale) {
      this.scale = scale;
      this.sprites.clear();
    }
    const { reducedMotion: calm, screenShake, flashes } = getPlayerSettings();
    let alpha = 1;
    const hurt = this.hurt;
    hurt.length = 0;
    ctx.save();
    for (const b of bricks) {
      if (!b.alive) continue;
      if (b.enter <= 0 && b.enterDelay > 0) continue;
      // Shake and drop-in are only drawn; the physics uses the settled tile.
      let x = b.x;
      let y = b.y * sy;
      let a = 1;
      if (animate) {
        if (b.shake > 0) x += Math.sin(b.shake * 90) * 2 * screenShake;
        if (b.enter < 1) {
          if (!calm) y -= (1 - ease.outBack(b.enter)) * DROP * sy;
          a = Math.min(1, b.enter * 3);
        }
      }
      if (a !== alpha) {
        ctx.globalAlpha = a;
        alpha = a;
      }
      const h = b.h * sy;
      const s = this.sprite(b, h, scale);
      if (!s) this.paintTile(ctx, x, y, b, h);
      else if (real) drawStamp(ctx, real, s, x - PAD, y - PAD);
      else ctx.drawImage(s, x - PAD, y - PAD);
      if (b.hp < b.maxHp) {
        this.hurtX[hurt.length] = x;
        this.hurtY[hurt.length] = y;
        hurt.push(b);
      }
      if (animate && b.flash > 0) {
        roundRectPath(ctx, x, y, b.w, h, 4);
        if (flashes) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.7, b.flash * 7)})`;
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        } else {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }
    if (hurt.length > 0) {
      if (alpha !== 1) ctx.globalAlpha = 1;
      this.drawCracks(ctx, false);
      this.drawCracks(ctx, true);
    }
    ctx.restore();
  }

  /**
   * Every damaged tile's cracks, glass or steel, in three strokes for the
   * whole wall: the chips out of the edges, a dark bed, the bright line.
   * Each crack forks once, so that even the first one shows across a tile.
   */
  private drawCracks(ctx: CanvasRenderingContext2D, steel: boolean): void {
    const sy = this.sy;
    const { hurt, hurtX, hurtY } = this;
    let any = false;
    for (const b of hurt) {
      if (b.armored === steel) any = true;
    }
    if (!any) return;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // A taller tile (an upright phone) wants a heavier line.
    const fat = Math.sqrt(sy);

    // Chips: the edge is broken where each crack starts.
    ctx.fillStyle = steel ? 'rgba(10, 12, 20, 0.9)' : '#070518';
    ctx.beginPath();
    for (let j = 0; j < hurt.length; j++) {
      const b = hurt[j];
      if (b.armored !== steel) continue;
      const n = Math.min(b.cracks.length, b.maxHp - b.hp);
      for (let i = 0; i < n; i++) {
        const [p, q] = b.cracks[i].points;
        const x = hurtX[j] + p.x;
        const y = hurtY[j] + p.y * sy;
        const into = q.y > p.y ? 1 : -1;
        ctx.moveTo(x - 4.5, y);
        ctx.lineTo(x + 4.5, y);
        ctx.lineTo(x + (q.x - p.x) * 0.4, y + into * 5.5 * fat);
        ctx.closePath();
      }
    }
    ctx.fill();

    for (const [color, width, off] of [
      [steel ? 'rgba(255, 255, 255, 0.4)' : 'rgba(6, 4, 20, 0.8)', 3.4, 0.6],
      [steel ? 'rgba(10, 12, 20, 0.9)' : 'rgba(255, 255, 255, 0.96)', 1.5, 0],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width * fat;
      ctx.beginPath();
      for (let j = 0; j < hurt.length; j++) {
        const b = hurt[j];
        if (b.armored !== steel) continue;
        const x = hurtX[j];
        const y = hurtY[j];
        const n = Math.min(b.cracks.length, b.maxHp - b.hp);
        for (let i = 0; i < n; i++) {
          const pts = b.cracks[i].points;
          ctx.moveTo(x + pts[0].x, y + pts[0].y * sy + off);
          for (let k = 1; k < pts.length; k++) {
            ctx.lineTo(x + pts[k].x, y + pts[k].y * sy + off);
          }
          // The fork: the second leg mirrored about the first bend.
          if (pts.length > 2) {
            ctx.moveTo(x + pts[1].x, y + pts[1].y * sy + off);
            ctx.lineTo(
              x + 2 * pts[1].x - pts[2].x,
              y + (pts[1].y + (pts[2].y - pts[1].y) * 0.8) * sy + off
            );
          }
        }
      }
      ctx.stroke();
    }
  }
}
