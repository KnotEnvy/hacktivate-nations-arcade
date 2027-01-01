// ===== src/games/tapdodge/systems/Backdrop.ts =====
//
// The highway is a deck in the sky, seen from straight above. From the
// bottom up:
//
//   1. the deep: a gradient far below, on the shoulders only
//   2. two bands of scenery at different depths — cloud, rooftops, canyon or
//      storm — each painted once per zone into a strip that tiles vertically
//      and scrolls slower the farther down it is
//   3. the deck: one tile of road surface (grain, plate joints, lane paint,
//      cat's-eyes) with its kerbs and the outriggers that hold it up, which
//      runs at the road's own speed
//   4. the two lit rails in the zone accent, and ROAD PAINT — zone names and
//      RUSH markings that ride the road toward the ship, under every hazard,
//      so an announcement never hides one.
//
// Everything that does not change is painted once, at the screen's own
// resolution, and copied dot for dot. Nothing here glows, pulses or warns
// outside a RUSH: the road is quiet so that hazards are not.
//
// Zone changes crossfade over a second instead of cutting.

import { dimScenery } from '@/games/shared/fx/comfort';
import { displayFont, mix, withAlpha } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { chevronPair } from './icons';
import {
  GANTRY_H,
  LANES,
  LANE_W,
  ROAD_W,
  ROAD_X,
  SHIP_Y,
  VIEW_H,
  VIEW_W,
  mulberry32,
} from './layout';
import { RUSH_HOT, ZONES, ZoneStyle } from './palette';
import { SCALE, toScreen, type Upright } from './upright';

const FADE_SECONDS = 1;
/** How fast each scenery band runs, as a share of the road's speed. */
const FAR_RATE = 0.2;
const NEAR_RATE = 0.45;
/** The road tile repeats every four lane dashes. */
const DASH = 62;
const TILE_H = DASH * 4;
/** The deck's kerb and outriggers reach this far past the road edge. */
const EDGE = 48;
const KERB = 12;
/** Width of a scenery strip: one shoulder of the 4:3 road. */
const SHOULDER = ROAD_X;

type RGB = [number, number, number];
type Ctx = CanvasRenderingContext2D;

function rgbOf(hex: string): RGB {
  const p = parseInt(hex.slice(1), 16);
  return [(p >> 16) & 255, (p >> 8) & 255, p & 255];
}

function blend(a: string, b: string, t: number): RGB {
  const x = rgbOf(a);
  const y = rgbOf(b);
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(x[0] + (y[0] - x[0]) * k),
    Math.round(x[1] + (y[1] - x[1]) * k),
    Math.round(x[2] + (y[2] - x[2]) * k),
  ];
}

export function rgba(c: RGB, alpha: number): string {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

interface Paint {
  text: string;
  sub: string;
  color: string;
  y: number;
  chevrons: boolean;
}

interface Layer {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

/** Device pixels per unit, whatever the sharp surface reports. */
function backingScale(ctx: Ctx): number {
  try {
    const proto =
      typeof CanvasRenderingContext2D === 'undefined'
        ? null
        : CanvasRenderingContext2D.prototype;
    const a = proto?.getTransform?.call(ctx)?.a;
    if (typeof a !== 'number' || !Number.isFinite(a)) return 1;
    return Math.min(2, Math.max(1, Math.round(Math.abs(a) * 4) / 4));
  } catch {
    return 1;
  }
}

export class Backdrop {
  private zone = 0;
  private fromZone = 0;
  private fade = 1;
  private farY = 0;
  private nearY = 0;
  private roadY = 0;
  private paints: Paint[] = [];
  private layers = new Map<string, Layer | null>();
  private hazes = new Map<string, { ctx: Ctx; fill: CanvasGradient }>();
  private res = 1;

  reset(): void {
    this.zone = 0;
    this.fromZone = 0;
    this.fade = 1;
    this.farY = 0;
    this.nearY = 0;
    this.roadY = 0;
    this.paints = [];
  }

  setZone(zone: number): void {
    if (zone === this.zone) return;
    this.fromZone = this.zone;
    this.zone = zone;
    this.fade = 0;
  }

  getZone(): number {
    return this.zone;
  }

  /** The accent right now, mid-crossfade and mid-rush included. */
  accentRgb(rushBlend = 0, pulse = 0): RGB {
    const from = ZONES[this.fromZone].accent;
    const to = ZONES[this.zone].accent;
    const base = blend(from, to, this.fade);
    if (rushBlend <= 0) return base;
    const hex = `#${base.map(v => v.toString(16).padStart(2, '0')).join('')}`;
    return blend(hex, RUSH_HOT, rushBlend * (0.75 + 0.25 * pulse));
  }

  /** A phone screen: the small line under the road paint is bigger. */
  bigType = false;
  /** No flashing wanted: the RUSH rails glow steadily instead of pulsing. */
  steady = false;
  /** The taller road, while the phone is upright. */
  upright: Upright | null = null;

  /**
   * Paint text across the lanes at the far end of the road; `lead` holds it
   * back that many px of road.
   */
  paint(
    text: string,
    color: string,
    sub = '',
    chevrons = false,
    lead = 0
  ): void {
    this.paints.push({ text, sub, color, y: GANTRY_H - 70 - lead, chevrons });
  }

  update(dt: number, dy: number): void {
    if (this.fade < 1) this.fade = Math.min(1, this.fade + dt / FADE_SECONDS);
    // A stretched road runs faster under the eye, scenery and all.
    const seen = dy * (this.upright?.scroll ?? 1);
    this.roadY = (this.roadY + seen) % TILE_H;
    // The road runs on with Reduce motion; the parallax around it stands.
    if (!getPlayerSettings().reducedMotion) {
      this.farY = (this.farY + seen * FAR_RATE) % VIEW_H;
      this.nearY = (this.nearY + seen * NEAR_RATE) % VIEW_H;
    }
    for (const p of this.paints) p.y += dy;
    this.paints = this.paints.filter(p => p.y < SHIP_Y - 60);
  }

  render(ctx: Ctx, time: number, rushBlend: number): void {
    const res = backingScale(ctx);
    if (res !== this.res) {
      this.res = res;
      this.layers.clear();
    }
    const fading = this.fade < 1;
    if (fading) this.drawZone(ctx, this.fromZone, 1);
    this.drawZone(ctx, this.zone, fading ? this.fade : 1);

    if (rushBlend > 0) {
      ctx.fillStyle = rgba(rgbOf(RUSH_HOT), 0.05 * rushBlend);
      ctx.fillRect(this.screenX(ROAD_X), 0, this.screenW(ROAD_W), this.height);
    }

    dimScenery(ctx, 0, 0, VIEW_W, this.height, 0.5);
    this.drawPaint(ctx);
    const beat = this.steady ? 0.5 : 0.5 + 0.5 * Math.sin(time * 9);
    const pulse = rushBlend > 0 ? beat : 0;
    this.drawRails(ctx, this.accentRgb(rushBlend, pulse), rushBlend, pulse);
  }

  // ------------------------------------------------------------ layers

  private get height(): number {
    return this.upright?.height ?? VIEW_H;
  }

  private screenX(x: number): number {
    return this.upright ? x * SCALE + this.upright.dx : x;
  }

  private screenW(w: number): number {
    return this.upright ? w * SCALE : w;
  }

  /** A whole device pixel, so a copy lands dot for dot. */
  private snap(v: number): number {
    return Math.round(v * this.res) / this.res;
  }

  private drawZone(ctx: Ctx, zone: number, alpha: number): void {
    const style = ZONES[zone];
    const height = this.height;
    const left = this.screenX(ROAD_X);
    const roadW = this.screenW(ROAD_W);
    const right = left + roadW;
    ctx.save();
    ctx.globalAlpha = alpha;

    // The deep, on the shoulders only: the deck covers the rest.
    const deep = ctx.createLinearGradient(0, 0, 0, height);
    deep.addColorStop(0, style.skyTop);
    deep.addColorStop(1, style.skyBottom);
    ctx.fillStyle = deep;
    ctx.fillRect(0, 0, left, height);
    ctx.fillRect(right, 0, VIEW_W - right, height);

    // Scenery: the strip's inner edge always meets the road, so a narrow
    // shoulder shows what is nearest the deck.
    const bands: Array<[number, number]> = [
      [0, this.farY],
      [1, this.nearY],
    ];
    for (const [depth, scroll] of bands) {
      for (const side of [0, 1]) {
        const strip = this.layer(
          `scenery:${zone}:${depth}:${side}`,
          SHOULDER,
          VIEW_H,
          g => paintScenery(g, style, zone, depth, side)
        );
        if (!strip) continue;
        const x = side === 0 ? left - SHOULDER : right;
        for (let y = this.snap(scroll) - VIEW_H; y < height; y += VIEW_H) {
          ctx.drawImage(strip.canvas, x, y, strip.w, strip.h);
        }
      }
    }

    const tile = this.layer(`road:${zone}:${roadW}`, roadW + EDGE * 2, TILE_H, g =>
      paintRoad(g, style, roadW)
    );
    if (tile) {
      for (let y = this.snap(this.roadY) - TILE_H; y < height; y += TILE_H) {
        ctx.drawImage(tile.canvas, left - EDGE, y, tile.w, tile.h);
      }
    } else {
      ctx.fillStyle = style.road;
      ctx.fillRect(left, 0, roadW, height);
    }

    // Distance: the far end of the deck stands in the zone's haze.
    const far = Math.round(height * 0.4);
    ctx.fillStyle = this.haze(ctx, zone, far);
    ctx.fillRect(left, 0, roadW, far);
    ctx.restore();
  }

  /** The far haze for a zone, made once for each canvas and height. */
  private haze(ctx: Ctx, zone: number, far: number): CanvasGradient {
    const key = `${zone}:${far}`;
    const kept = this.hazes.get(key);
    if (kept && kept.ctx === ctx) return kept.fill;
    const fill = ctx.createLinearGradient(0, 0, 0, far);
    fill.addColorStop(0, withAlpha(ZONES[zone].accent, 0.2));
    fill.addColorStop(1, withAlpha(ZONES[zone].accent, 0));
    if (this.hazes.size >= 12) this.hazes.clear();
    this.hazes.set(key, { ctx, fill });
    return fill;
  }

  private drawRails(
    ctx: Ctx,
    accent: RGB,
    rushBlend: number,
    pulse: number
  ): void {
    const glowA = 0.16 + 0.22 * rushBlend * pulse;
    const height = this.height;
    const left = this.screenX(ROAD_X);
    const right = this.screenX(ROAD_X + ROAD_W);
    ctx.save();
    for (const x of [left, right]) {
      ctx.fillStyle = rgba(accent, glowA);
      ctx.fillRect(x - 4.5, 0, 9, height);
      ctx.fillStyle = rgba(accent, 0.95);
      ctx.fillRect(x - 1.25, 0, 2.5, height);
    }
    ctx.restore();
  }

  private drawPaint(ctx: Ctx): void {
    if (this.paints.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = ROAD_X + ROAD_W / 2;
    const up = this.upright;
    for (const p of this.paints) {
      const y = up ? toScreen(up, cx, p.y).y : p.y;
      const shown = paintFade(p.y);
      // Bright on a dark edge, so the name reads against every zone's road.
      ctx.globalAlpha = 0.92 * shown;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = 'rgba(2, 4, 10, 0.9)';
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.font = displayFont(44, 800);
      ctx.strokeText(p.text, cx, y);
      ctx.fillText(p.text, cx, y);
      if (p.sub) {
        const size = up ? 32 : this.bigType ? 26 : 18;
        ctx.font = displayFont(size, 700);
        ctx.strokeText(p.sub, cx, y - 40);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(p.sub, cx, y - 40);
      }
      if (p.chevrons) {
        ctx.globalAlpha = 0.5 * shown;
        ctx.strokeStyle = p.color;
        for (let l = 0; l < LANES; l++) {
          const x = this.screenX(ROAD_X + LANE_W * (l + 0.5));
          chevronPair(ctx, x, y + 46, 26, 'down', 4);
        }
      }
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ caches

  /** A picture painted once at the screen's resolution; null without a DOM. */
  private layer(
    key: string,
    w: number,
    h: number,
    paint: (g: Ctx) => void
  ): Layer | null {
    const cached = this.layers.get(key);
    if (cached !== undefined) return cached;
    let made: Layer | null = null;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(w * this.res);
      canvas.height = Math.ceil(h * this.res);
      const g = canvas.getContext('2d');
      if (g) {
        g.save();
        g.scale(this.res, this.res);
        paint(g);
        g.restore();
        made = { canvas, w, h };
      }
    }
    this.layers.set(key, made);
    return made;
  }
}

/**
 * Road paint is gone before it reaches the ship, so it never runs under the
 * ship, the lesson's words or a score popping off a near miss.
 */
const paintFade = (y: number): number =>
  Math.max(0, Math.min(1, (SHIP_Y - 62 - y) / 80));

// ------------------------------------------------------------------ road
//
// One tile of deck, EDGE wider than the road on each side. It repeats every
// TILE_H, so everything on it is placed on that period.

function paintRoad(g: Ctx, style: ZoneStyle, roadW: number): void {
  const rnd = mulberry32(4242);
  const x0 = EDGE;
  const x1 = EDGE + roadW;
  const lane = roadW / LANES;
  const wide = roadW > ROAD_W;
  const steel = mix(style.road, '#8ea2c8', 0.16);
  const steelLight = mix(style.road, '#b9c8e6', 0.34);
  const steelDark = mix(style.road, '#000000', 0.45);

  // The drop off the deck's edge: the world below is darker beside it.
  for (const [from, to] of [
    [x0 - KERB, 0],
    [x1 + KERB, x1 + EDGE],
  ]) {
    const shade = g.createLinearGradient(from, 0, to, 0);
    shade.addColorStop(0, 'rgba(1, 3, 9, 0.62)');
    shade.addColorStop(1, 'rgba(1, 3, 9, 0)');
    g.fillStyle = shade;
    g.fillRect(Math.min(from, to), 0, Math.abs(to - from), TILE_H);
  }

  // Outriggers: the arms the deck hangs from, one pair a tile, each with a
  // marker lamp at its tip.
  const armY = TILE_H * 0.5 + 20;
  for (const dir of [-1, 1]) {
    const root = dir < 0 ? x0 - KERB : x1 + KERB;
    const tip = root + dir * 30;
    g.fillStyle = 'rgba(1, 3, 9, 0.45)';
    g.fillRect(Math.min(root, tip) + 3, armY + 5, 30, 9);
    g.fillStyle = steelDark;
    g.fillRect(Math.min(root, tip), armY, 30, 9);
    g.fillStyle = steel;
    g.fillRect(Math.min(root, tip), armY, 30, 3);
    g.strokeStyle = steel;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(root, armY - 22);
    g.lineTo(tip - dir * 6, armY + 2);
    g.moveTo(root, armY + 30);
    g.lineTo(tip - dir * 6, armY + 7);
    g.stroke();
    g.fillStyle = withAlpha(style.accent, 0.22);
    g.beginPath();
    g.arc(tip - dir * 3, armY + 4.5, 6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = mix(style.accent, '#ffffff', 0.45);
    g.beginPath();
    g.arc(tip - dir * 3, armY + 4.5, 2.2, 0, Math.PI * 2);
    g.fill();
  }

  // The surface.
  g.fillStyle = mix(style.road, '#93a8d0', 0.1);
  g.fillRect(x0, 0, roadW, TILE_H);

  // The deck is laid in plates, one a lane between each pair of joints, and
  // no two are quite the same tone.
  const joints = roadW > ROAD_W ? [0] : [0, TILE_H / 2];
  const span = TILE_H / joints.length;
  for (const jy of joints) {
    for (let i = 0; i < LANES; i++) {
      const tone = rnd() - 0.5;
      g.fillStyle =
        tone > 0
          ? `rgba(170, 195, 240, ${(tone * 0.1).toFixed(3)})`
          : `rgba(0, 0, 0, ${(-tone * 0.26).toFixed(3)})`;
      // A plate runs from one joint to the next, wrapping the tile's end.
      g.fillRect(x0 + i * lane, jy + 46, lane, span);
      g.fillRect(x0 + i * lane, jy + 46 - TILE_H, lane, span);
    }
  }

  // Each lane is worn a little lighter down its middle.
  for (let i = 0; i < LANES; i++) {
    const lx = x0 + i * lane;
    const wear = g.createLinearGradient(lx, 0, lx + lane, 0);
    wear.addColorStop(0, 'rgba(0, 0, 0, 0.14)');
    wear.addColorStop(0.5, 'rgba(190, 215, 255, 0.055)');
    wear.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
    g.fillStyle = wear;
    g.fillRect(lx, 0, lane, TILE_H);
    // The running grooves either side of its middle: a cut and a lit lip.
    for (const off of [0.27, 0.73]) {
      const gx = Math.round(lx + lane * off);
      g.fillStyle = 'rgba(0, 0, 0, 0.26)';
      g.fillRect(gx, 0, 1.5, TILE_H);
      g.fillStyle = 'rgba(190, 212, 255, 0.07)';
      g.fillRect(gx + 1.5, 0, 1, TILE_H);
    }
  }

  // Grain: the aggregate in the surface, light chips and dark pits.
  const chips = Math.round(roadW * 2.4);
  for (let i = 0; i < chips; i++) {
    const x = x0 + rnd() * roadW;
    const y = rnd() * TILE_H;
    const light = rnd() < 0.42;
    g.fillStyle = light
      ? `rgba(190, 212, 255, ${(0.03 + rnd() * 0.07).toFixed(3)})`
      : `rgba(0, 0, 0, ${(0.1 + rnd() * 0.16).toFixed(3)})`;
    const s = rnd() < 0.8 ? 1 : 2;
    g.fillRect(x, y, s, s);
  }

  // What traffic leaves behind: long dark streaks down the lanes.
  for (let i = 0; i < 7; i++) {
    const x = x0 + (Math.floor(rnd() * LANES) + 0.25 + rnd() * 0.5) * lane;
    const y = rnd() * TILE_H;
    const len = 50 + rnd() * 90;
    const streak = g.createLinearGradient(0, y, 0, y + len);
    streak.addColorStop(0, 'rgba(0, 0, 0, 0)');
    streak.addColorStop(0.5, 'rgba(0, 0, 0, 0.2)');
    streak.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = streak;
    const w = 3 + rnd() * 4;
    g.fillRect(x, y, w, len);
    // Streaks that run off the tile come back in at its top.
    g.save();
    g.translate(0, -TILE_H);
    g.fillRect(x, y, w, len);
    g.restore();
  }

  // Service hatches let into the deck: a bolted plate, a lit lip.
  for (let i = 0; i < 2; i++) {
    const hx = x0 + (Math.floor(rnd() * LANES) + 0.5) * lane - 13 + (rnd() - 0.5) * 30;
    const hy = 70 + i * (TILE_H / 2) + rnd() * 30;
    g.fillStyle = 'rgba(0, 0, 0, 0.3)';
    g.fillRect(hx, hy, 26, 22);
    g.fillStyle = 'rgba(170, 195, 240, 0.06)';
    g.fillRect(hx + 1.5, hy + 1.5, 23, 19);
    g.fillStyle = 'rgba(190, 212, 255, 0.14)';
    g.fillRect(hx + 1.5, hy + 20.5, 23, 1);
    g.fillStyle = 'rgba(0, 0, 0, 0.45)';
    for (const [bx, by] of [
      [4, 4],
      [20, 4],
      [4, 16],
      [20, 16],
    ]) {
      g.fillRect(hx + bx, hy + by, 2, 2);
    }
  }

  // Plate joints: a dark gap and the lip that catches light.
  for (const y of joints) {
    g.fillStyle = 'rgba(0, 0, 0, 0.48)';
    g.fillRect(x0, y + 44, roadW, 2);
    g.fillStyle = 'rgba(190, 212, 255, 0.11)';
    g.fillRect(x0, y + 46, roadW, 1.5);
    // A row of rivets each side of the joint.
    for (let x = x0 + 12; x < x1 - 8; x += 15) {
      g.fillStyle = 'rgba(0, 0, 0, 0.45)';
      g.fillRect(x, y + 37, 2.5, 2.5);
      g.fillRect(x, y + 51, 2.5, 2.5);
      g.fillStyle = 'rgba(190, 212, 255, 0.17)';
      g.fillRect(x, y + 39.5, 2.5, 1);
      g.fillRect(x, y + 53.5, 2.5, 1);
    }
  }

  // The kerb lamps throw pools of the zone's light across the outer lanes.
  const lampYs = [17, 17 + DASH * 2];
  const reach = wide ? 112 : 84;
  g.save();
  g.beginPath();
  g.rect(x0, 0, roadW, TILE_H);
  g.clip();
  for (const ex of [x0, x1]) {
    for (const ly of lampYs) {
      for (const wrap of [-TILE_H, 0, TILE_H]) {
        const cy = ly + wrap;
        const pool = g.createRadialGradient(ex, cy, 2, ex, cy, reach);
        pool.addColorStop(0, withAlpha(style.accent, 0.34));
        pool.addColorStop(0.45, withAlpha(style.accent, 0.11));
        pool.addColorStop(1, withAlpha(style.accent, 0));
        g.fillStyle = pool;
        g.fillRect(ex - reach, cy - reach, reach * 2, reach * 2);
      }
    }
  }
  g.restore();

  // Lane paint: worn dashes, and a cat's-eye in each gap.
  const paint = mix(style.accent, '#ffffff', 0.6);
  for (let i = 1; i < LANES; i++) {
    const x = Math.round(x0 + i * lane);
    for (let y = 0; y < TILE_H; y += DASH) {
      g.fillStyle = 'rgba(0, 0, 0, 0.35)';
      g.fillRect(x - 2.5, y + 1, 5, 30);
      g.fillStyle = withAlphaOf(paint, 0.34);
      g.fillRect(x - 1.5, y + 2, 3, 28);
      g.fillStyle = withAlphaOf(paint, 0.16);
      g.fillRect(x - 1.5, y + 2, 3, 3 + rnd() * 6);
      g.fillStyle = 'rgba(0, 0, 0, 0.5)';
      g.fillRect(x - 2.5, y + 44, 5, 5);
      g.fillStyle = withAlphaOf(paint, 0.75);
      g.fillRect(x - 1.5, y + 45, 3, 3);
    }
  }

  // The kerb's shadow across the outer lanes, and a solid edge line.
  for (const [from, to] of [
    [x0, x0 + 26],
    [x1, x1 - 26],
  ]) {
    const shade = g.createLinearGradient(from, 0, to, 0);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = shade;
    g.fillRect(Math.min(from, to), 0, 26, TILE_H);
  }
  // A rumble strip inside each kerb, striped in the zone's colour, then the
  // solid edge line. On the wide road it carries the lamps as well: there
  // the shoulder is off the screen, so the roadside has to be on the deck.
  const strip = wide ? 16 : 8;
  const stripe = mix(style.road, style.accent, 0.5);
  for (const sx of [x0, x1 - strip]) {
    g.fillStyle = steelDark;
    g.fillRect(sx, 0, strip, TILE_H);
    g.save();
    g.beginPath();
    g.rect(sx, 0, strip, TILE_H);
    g.clip();
    g.fillStyle = stripe;
    for (let y = -strip; y < TILE_H + strip; y += DASH / 2) {
      g.beginPath();
      g.moveTo(sx, y + strip);
      g.lineTo(sx + strip, y);
      g.lineTo(sx + strip, y + DASH / 4);
      g.lineTo(sx, y + strip + DASH / 4);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.fillStyle = 'rgba(0, 0, 0, 0.4)';
    g.fillRect(sx, 0, strip, TILE_H);
  }
  g.fillStyle = withAlphaOf(paint, 0.5);
  g.fillRect(x0 + strip, 0, 2, TILE_H);
  g.fillRect(x1 - strip - 2, 0, 2, TILE_H);
  if (wide) {
    const lamp = mix(style.accent, '#ffffff', 0.55);
    for (const lx of [x0 + 3, x1 - strip + 3]) {
      for (const ly of lampYs) {
        g.fillStyle = 'rgba(0, 0, 0, 0.6)';
        g.fillRect(lx - 1, ly - 9, strip - 4, 20);
        g.fillStyle = steelLight;
        g.fillRect(lx, ly - 8, strip - 6, 16);
        g.fillStyle = lamp;
        g.fillRect(lx + 2, ly - 5, strip - 10, 10);
        g.fillStyle = '#ffffff';
        g.fillRect(lx + 3, ly - 3, strip - 12, 3);
      }
    }
  }

  // Kerbs: a steel barrier each side, lit along its inner edge, with a post
  // and a reflector every dash.
  for (const dir of [-1, 1]) {
    const inner = dir < 0 ? x0 : x1;
    const outer = inner + dir * KERB;
    const body = g.createLinearGradient(inner, 0, outer, 0);
    body.addColorStop(0, steelLight);
    body.addColorStop(0.35, steel);
    body.addColorStop(1, steelDark);
    g.fillStyle = body;
    g.fillRect(Math.min(inner, outer), 0, KERB, TILE_H);
    g.fillStyle = 'rgba(0, 0, 0, 0.55)';
    g.fillRect(outer - (dir < 0 ? 0 : 1), 0, 1, TILE_H);
    for (let y = 0; y < TILE_H; y += DASH) {
      const px = Math.min(inner + dir * 3, inner + dir * 10);
      g.fillStyle = 'rgba(0, 0, 0, 0.5)';
      g.fillRect(px, y + 14, 7, 12);
      g.fillStyle = steelLight;
      g.fillRect(px, y + 12, 7, 11);
      g.fillStyle = mix(style.accent, '#ffffff', 0.35);
      g.fillRect(px + 2, y + 15, 3, 5);
    }
  }
}

/** `withAlpha` for the `rgb(r, g, b)` strings `mix` returns. */
function withAlphaOf(color: string, alpha: number): string {
  if (color.startsWith('#')) return withAlpha(color, alpha);
  return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
}

// ---------------------------------------------------------------- scenery
//
// Each strip is one shoulder wide and VIEW_H tall, and everything on it is
// drawn again at ±VIEW_H so its top and bottom edges meet when it tiles.
// `depth` 0 is the far band, 1 the near one. Painters work in distance from
// the road, so the two sides mirror without sharing a layout.

interface Strip {
  g: Ctx;
  style: ZoneStyle;
  rnd: () => number;
  /** The strip x that is `d` px out from the road. */
  out: (d: number) => number;
  /** +1 where out runs rightward. */
  dir: number;
}

function paintScenery(
  g: Ctx,
  style: ZoneStyle,
  zone: number,
  depth: number,
  side: number
): void {
  const s: Strip = {
    g,
    style,
    rnd: mulberry32(1000 + zone * 77 + depth * 31 + side * 7),
    out: d => (side === 0 ? SHOULDER - d : d),
    dir: side === 0 ? -1 : 1,
  };
  g.save();
  g.beginPath();
  g.rect(0, 0, SHOULDER, VIEW_H);
  g.clip();
  const painters = {
    clouds: [cloudSea, cloudBanks],
    towers: [streets, rooftops],
    canyon: [canyonFloor, canyonWalls],
    storm: [stormDeep, stormHeads],
  } as const;
  painters[style.scenery][depth === 0 ? 0 : 1](s);
  g.restore();
}

function wrapped(y: number, draw: (yy: number) => void): void {
  draw(y);
  draw(y - VIEW_H);
  draw(y + VIEW_H);
}

/** One soft lobe of cloud: `color` at its heart, nothing at its edge. */
function puff(
  g: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha = 1
): void {
  const fill = g.createRadialGradient(x, y, r * 0.15, x, y, r);
  fill.addColorStop(0, withAlphaOf(color, alpha));
  fill.addColorStop(0.6, withAlphaOf(color, alpha * 0.8));
  fill.addColorStop(1, withAlphaOf(color, 0));
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/**
 * A bank of cloud seen from above: a few big lobes that run together, drawn
 * as one shadow, one body and one lit crown so it reads as a single mass.
 */
function bank(
  s: Strip,
  cx: number,
  cy: number,
  size: number,
  body: string,
  lit: string,
  shadow: number
): void {
  const n = 4 + Math.floor(s.rnd() * 3);
  const lobes = Array.from({ length: n }, (_, i) => ({
    dx: (s.rnd() - 0.5) * size * 1.1,
    dy: (i / (n - 1) - 0.5) * size * 2.2 + (s.rnd() - 0.5) * size * 0.5,
    r: size * (0.95 + s.rnd() * 0.55),
  }));
  wrapped(cy, yy => {
    if (shadow > 0) {
      for (const p of lobes) {
        puff(s.g, cx + p.dx + 7, yy + p.dy + 16, p.r, '#010309', shadow);
      }
    }
    for (const p of lobes) puff(s.g, cx + p.dx, yy + p.dy, p.r, body);
    // The light comes from the upper left and only touches the crowns.
    for (const p of lobes) {
      puff(
        s.g,
        cx + p.dx - p.r * 0.22,
        yy + p.dy - p.r * 0.26,
        p.r * 0.62,
        lit,
        0.55
      );
    }
  });
}

// Zone 1: a sea of cloud far below, and brighter banks drifting nearer.
function cloudSea(s: Strip): void {
  const { style } = s;
  for (let i = 0; i < 7; i++) {
    bank(
      s,
      s.out(4 + s.rnd() * 92),
      s.rnd() * VIEW_H,
      26 + s.rnd() * 16,
      mix(style.skyBottom, style.far, 0.8),
      mix(style.far, style.near, 0.45),
      0
    );
  }
}

function cloudBanks(s: Strip): void {
  const { style } = s;
  for (let i = 0; i < 3; i++) {
    bank(
      s,
      s.out(40 + s.rnd() * 50),
      (i / 3) * VIEW_H + s.rnd() * 110,
      22 + s.rnd() * 12,
      style.near,
      mix(style.near, style.detail, 0.5),
      0.45
    );
  }
}

// Zone 2: the street grid far below, then the roofs of the towers the road
// runs between, each with the face it shows and the shadow it throws.
function streets(s: Strip): void {
  const { g, style, rnd } = s;
  g.fillStyle = withAlphaOf(mix(style.far, style.skyTop, 0.4), 0.9);
  g.fillRect(0, 0, SHOULDER, VIEW_H);
  for (let y = 0; y < VIEW_H; y += 50) {
    g.fillStyle = withAlpha(style.detail, 0.1);
    g.fillRect(0, y + 22, SHOULDER, 3);
  }
  for (const d of [30, 74]) {
    g.fillStyle = withAlpha(style.detail, 0.1);
    g.fillRect(s.out(d) - 1.5, 0, 3, VIEW_H);
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = withAlpha(style.detail, 0.18 + rnd() * 0.4);
    g.fillRect(rnd() * SHOULDER, rnd() * VIEW_H, 1.5, 1.5);
  }
}

function rooftops(s: Strip): void {
  const { g, style, rnd } = s;
  let y = 0;
  while (y < VIEW_H - 30) {
    const h = 44 + rnd() * 52;
    const w = 38 + rnd() * 34;
    const d = 26 + rnd() * 14;
    const x0 = Math.min(s.out(d), s.out(d + w));
    const face = 8 + rnd() * 10;
    const units = 1 + Math.floor(rnd() * 3);
    const pad = rnd() < 0.3;
    const lights = Array.from({ length: 4 + Math.floor(rnd() * 5) }, () => ({
      lx: 4 + rnd() * (w - 8),
      on: rnd() < 0.7,
    }));
    wrapped(y, yy => {
      const roofH = h - 14 - face;
      g.fillStyle = 'rgba(1, 2, 8, 0.5)';
      g.fillRect(x0 + 6, yy + 10, w, roofH + face);
      // The face it shows, with its lit windows.
      g.fillStyle = mix(style.far, '#000000', 0.25);
      g.fillRect(x0, yy + roofH, w, face);
      for (const l of lights) {
        if (!l.on) continue;
        g.fillStyle = withAlpha(style.detail, 0.75);
        g.fillRect(x0 + l.lx, yy + roofH + 3, 2, Math.max(2, face - 6));
      }
      // The roof: a lit parapet round a darker deck.
      g.fillStyle = mix(style.near, style.detail, 0.28);
      g.fillRect(x0, yy, w, roofH);
      g.fillStyle = style.near;
      g.fillRect(x0 + 2.5, yy + 2.5, w - 5, roofH - 4);
      g.fillStyle = mix(style.near, '#000000', 0.3);
      for (let u = 0; u < units; u++) {
        g.fillRect(x0 + 7 + u * 12, yy + 8, 8, 8);
      }
      g.fillStyle = mix(style.near, style.detail, 0.4);
      for (let u = 0; u < units; u++) {
        g.fillRect(x0 + 7 + u * 12, yy + 8, 8, 2);
      }
      if (pad && roofH > 34 && w > 44) {
        g.strokeStyle = withAlpha(style.detail, 0.5);
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(x0 + w - 16, yy + roofH - 15, 9, 0, Math.PI * 2);
        g.stroke();
      }
    });
    y += h;
  }
}

// Zone 3: a river down on the canyon floor, then the walls stepping up and
// out from the road in lit terraces.
function canyonFloor(s: Strip): void {
  const { g, style, rnd } = s;
  const phase = rnd() * 6;
  const mid = (y: number) =>
    34 +
    16 * Math.sin((Math.PI * 2 * y) / VIEW_H + phase) +
    7 * Math.sin((Math.PI * 6 * y) / VIEW_H + phase * 2);
  g.strokeStyle = withAlpha(style.detail, 0.32);
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  for (let y = -10; y <= VIEW_H + 10; y += 10) {
    if (y === -10) g.moveTo(s.out(mid(y)), y);
    else g.lineTo(s.out(mid(y)), y);
  }
  g.stroke();
  g.strokeStyle = withAlpha(style.accent, 0.3);
  g.lineWidth = 1.5;
  g.stroke();
}

function canyonWalls(s: Strip): void {
  const { g, style, rnd } = s;
  // Integer harmonics of the strip height keep every edge periodic.
  const terraces: Array<[number, string, string]> = [
    [58, style.far, mix(style.far, style.detail, 0.35)],
    [78, mix(style.far, style.near, 0.6), mix(style.near, style.detail, 0.4)],
    [94, style.near, mix(style.near, style.detail, 0.6)],
  ];
  for (const [base, fill, rim] of terraces) {
    const waves = [1, 3, 7].map(k => ({ k, a: 3 + rnd() * 7, p: rnd() * 7 }));
    const edge = (y: number) =>
      base +
      waves.reduce(
        (sum, w) =>
          sum + w.a * Math.sin((Math.PI * 2 * w.k * y) / VIEW_H + w.p),
        0
      );
    const trace = (shift: number) => {
      g.beginPath();
      g.moveTo(s.out(SHOULDER + 20), 0);
      for (let y = 0; y <= VIEW_H; y += 8) g.lineTo(s.out(edge(y) + shift), y);
      g.lineTo(s.out(SHOULDER + 20), VIEW_H);
      g.closePath();
    };
    // The terrace's shadow falls inward, onto the one below it.
    trace(-9);
    g.fillStyle = 'rgba(1, 6, 7, 0.5)';
    g.fill();
    trace(0);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = rim;
    g.lineWidth = 1.5;
    g.beginPath();
    for (let y = 0; y <= VIEW_H; y += 8) {
      if (y === 0) g.moveTo(s.out(edge(y)), y);
      else g.lineTo(s.out(edge(y)), y);
    }
    g.stroke();
  }
  g.strokeStyle = withAlpha(style.detail, 0.22);
  g.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    const y = rnd() * VIEW_H;
    const d = 64 + rnd() * 30;
    const len = 6 + rnd() * 10;
    wrapped(y, yy => {
      g.beginPath();
      g.moveTo(s.out(d), yy);
      g.lineTo(s.out(d + len), yy + 2);
      g.stroke();
    });
  }
}

// Zone 4: black weather below, then thunderheads with a cold light on them
// and the rain coming off them.
function stormDeep(s: Strip): void {
  const { style } = s;
  for (let i = 0; i < 8; i++) {
    bank(
      s,
      s.out(6 + s.rnd() * 90),
      s.rnd() * VIEW_H,
      24 + s.rnd() * 14,
      mix(style.skyBottom, style.far, 0.8),
      style.far,
      0
    );
  }
}

function stormHeads(s: Strip): void {
  const { g, style, rnd } = s;
  for (let i = 0; i < 4; i++) {
    bank(
      s,
      s.out(36 + rnd() * 52),
      (i / 4) * VIEW_H + rnd() * 70,
      17 + rnd() * 9,
      style.near,
      mix(style.near, style.detail, 0.6),
      0.55
    );
  }
  g.strokeStyle = withAlpha(style.detail, 0.26);
  g.lineWidth = 1;
  for (let i = 0; i < 40; i++) {
    const y = rnd() * VIEW_H;
    const x = rnd() * SHOULDER;
    wrapped(y, yy => {
      g.beginPath();
      g.moveTo(x, yy);
      g.lineTo(x - 5, yy + 16);
      g.stroke();
    });
  }
}
