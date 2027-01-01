// ===== src/games/runner/systems/ParallaxSystem.ts =====
//
// The backdrop, drawn back to front:
//
//   sky, its sun or moon, stars          static
//   clouds and what flies                0.08
//   far country                          0.14
//   middle ground                        0.30
//   roadside                             0.55
//   the earth under the road             1.00 (on the game's own odometer)
//   what passes in front                 1.75
//
// Every band except the sky is a SEAMLESS STRIP: painted once into an offscreen
// canvas whose ends meet, then blitted twice a frame. A strip is painted on a
// stage change, not 60 times a second, so the bands can carry far more detail
// than a per-frame renderer could, and nothing shimmers as it scrolls.
//
// What each stage paints is in scenery/. On a tall canvas the whole backdrop
// is painted larger (View.scene) standing on the same ground line; the road in
// front of it keeps its scale.
//
// If an offscreen canvas is unavailable (jsdom, exotic embeds) every band falls
// back to drawing straight to the passed context.

import { idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import {
  EnvironmentSystem,
  EnvironmentTheme,
  ThemePalette,
} from './EnvironmentSystem';
import { sceneryFor } from './scenery';
import { alpha, hash } from './scenery/kit';
import { GROUND_Y, View, WIDE } from './view';

type Paint = (
  ctx: CanvasRenderingContext2D,
  p: ThemePalette,
  width: number,
  height: number
) => void;

interface Band {
  name: string;
  speed: number;
  /** Painted height, in the band's own units. */
  height: number;
  /** How far its foot stands above the ground line: in road units, and in its own. */
  rise: number;
  lift: number;
  /** True for the backdrop, which a tall canvas shows larger. */
  scaled: boolean;
  paint: (theme: EnvironmentTheme) => Paint;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  phase: number;
}

/** Strip heights, in the backdrop's own units. */
export const FAR_HEIGHT = 420;
export const MID_HEIGHT = 420;
export const NEAR_HEIGHT = 110;
const CLOUD_HEIGHT = 330;
export const FRONT_HEIGHT = 70;
/** The earth strip starts this far above the ground line, for its tufts. */
export const EARTH_RISE = 24;
export const EARTH_HEIGHT = 284;

/** How much road a strip holds before it repeats. */
const STRIP_WIDTH = 1200;
/** The most pixels a strip is wide, however large the backdrop is drawn. */
const STRIP_PIXELS = 1600;

export class ParallaxSystem {
  private canvasWidth: number;
  private groundY: number;
  private distance = 0;
  private time = 0;
  /** Margin drawn past every edge, for the camera's pull-back. */
  private overscan = 110;
  private view: View = WIDE;

  private bands: Band[] = [];
  private front!: Band;
  private earth!: Band;
  /**
   * Cached strips, one per stage and band: the stage on show, and the next one
   * while it is being painted ahead of time.
   */
  private strips = new Map<string, HTMLCanvasElement>();
  private stripTheme: EnvironmentTheme | null = null;
  private warmTick = 0;

  private motes: Mote[] = [];
  private moteBudget = 0;

  setOverscan(margin: number): void {
    this.overscan = margin;
  }

  constructor(canvasWidth: number, groundY: number = GROUND_Y) {
    this.canvasWidth = canvasWidth;
    this.groundY = groundY;
    this.buildBands();
  }

  /** The canvas changed shape: repaint the strips at the new size. */
  setView(view: View): void {
    if (view === this.view) return;
    if (view.scene !== this.view.scene) {
      this.strips.clear();
      this.motes = [];
    }
    this.view = view;
  }

  /** How much larger than life the backdrop is drawn. */
  private get scene(): number {
    return this.view.scene;
  }

  /** The width of the picture in the backdrop's own units. */
  private get vw(): number {
    return this.canvasWidth / this.scene;
  }

  private buildBands(): void {
    this.bands = [
      {
        name: 'clouds',
        speed: 0.08,
        height: CLOUD_HEIGHT,
        rise: 0,
        lift: 560 - CLOUD_HEIGHT,
        scaled: true,
        paint: theme => (ctx, p, w, h) => {
          this.drawClouds(ctx, p, w, h);
          sceneryFor(theme).air?.(ctx, p, w, h);
        },
      },
      {
        name: 'far',
        speed: 0.14,
        height: FAR_HEIGHT,
        rise: 0,
        lift: 0,
        scaled: true,
        paint: theme => sceneryFor(theme).far,
      },
      {
        name: 'mid',
        speed: 0.3,
        height: MID_HEIGHT,
        rise: 0,
        lift: 0,
        scaled: true,
        paint: theme => sceneryFor(theme).mid,
      },
      {
        name: 'near',
        speed: 0.55,
        height: NEAR_HEIGHT,
        // A hair under the road's back edge, so no sky shows between them.
        rise: 9,
        lift: 0,
        scaled: true,
        paint: theme => sceneryFor(theme).near,
      },
    ];

    // Drawn AFTER the entities, so it passes in front of them: the cheapest
    // depth cue there is. Kept low, so it streaks past the runner's feet and
    // never across the body.
    this.front = {
      name: 'front',
      speed: 1.75,
      height: FRONT_HEIGHT,
      rise: 0,
      lift: 0,
      scaled: false,
      paint: theme => sceneryFor(theme).front,
    };
    this.earth = {
      name: 'earth',
      speed: 1,
      height: EARTH_HEIGHT,
      rise: EARTH_RISE - EARTH_HEIGHT,
      lift: 0,
      scaled: false,
      paint: theme => sceneryFor(theme).earth,
    };
  }

  /**
   * @param delta distance the world scrolled this frame, in world units
   * @param dt    seconds elapsed, for animation that is not scroll-driven
   */
  update(delta: number, dt = delta / 6000): void {
    this.distance += delta;
    this.time += dt;
    this.updateMotes(dt, delta);
  }

  reset(): void {
    this.distance = 0;
    this.time = 0;
    this.motes = [];
    this.strips.clear();
    this.stripTheme = null;
  }

  private useTheme(theme: EnvironmentTheme): void {
    if (this.stripTheme === theme) return;
    for (const key of [...this.strips.keys()]) {
      if (!key.startsWith(`${theme}/`)) this.strips.delete(key);
    }
    this.stripTheme = theme;
    this.motes = [];
  }

  /**
   * Paints the next stage's strips ahead of time, one every few frames, so the
   * stage does not change on a dropped frame. Called while the stage-clear
   * card is up; whatever is still missing is painted on first use as before.
   */
  warm(theme: EnvironmentTheme): void {
    if (theme === this.stripTheme || this.warmTick++ % 6 !== 0) return;
    const p = EnvironmentSystem.paletteFor(theme);
    for (const band of [...this.bands, this.earth, this.front]) {
      if (this.strips.has(`${theme}/${band.name}`)) continue;
      const scale = this.scaleOf(band);
      const units = this.stripUnits(scale);
      this.getStrip(band, theme, p, scale, units, Math.round(units * scale));
      return;
    }
  }

  render(ctx: CanvasRenderingContext2D, theme: EnvironmentTheme): void {
    const palette = EnvironmentSystem.paletteFor(theme);
    this.useTheme(theme);

    this.inScene(ctx, () => this.renderSky(ctx, palette));
    for (const band of this.bands) {
      this.renderBand(ctx, band, theme, palette, this.distance);
    }
    if (!this.still) this.inScene(ctx, () => this.renderMotes(ctx, palette));
  }

  /** Runs a painter in the backdrop's own units, standing on the ground line. */
  private inScene(ctx: CanvasRenderingContext2D, paint: () => void): void {
    if (this.scene === 1) {
      paint();
      return;
    }
    ctx.save();
    ctx.translate(0, this.groundY);
    ctx.scale(this.scene, this.scene);
    ctx.translate(0, -this.groundY);
    paint();
    ctx.restore();
  }

  /** Reduce motion: a backdrop that holds still, with nothing drifting. */
  private get still(): boolean {
    return getPlayerSettings().reducedMotion;
  }

  /** The road's own earth, scrolled by the game's odometer. */
  renderEarth(
    ctx: CanvasRenderingContext2D,
    theme: EnvironmentTheme,
    groundScroll: number
  ): void {
    const palette = EnvironmentSystem.paletteFor(theme);
    this.useTheme(theme);
    // Whatever the strip does not reach, down past the foot of the canvas.
    const over = this.overscan;
    const floor = this.view.height - this.view.lift + over;
    ctx.fillStyle = sceneryFor(theme).bedrock?.(palette) ?? palette.groundDeep;
    ctx.fillRect(-over, this.groundY + 12, this.canvasWidth + over * 2, floor - this.groundY - 12);
    this.renderBand(ctx, this.earth, theme, palette, groundScroll, true);
  }

  /**
   * The occluding band. Called by the game AFTER the entities are drawn, so
   * it passes in front of the runner.
   */
  renderForeground(ctx: CanvasRenderingContext2D, theme: EnvironmentTheme): void {
    // Held still it would sit on the runner's feet for the whole run.
    if (this.still) return;
    const palette = EnvironmentSystem.paletteFor(theme);
    this.useTheme(theme);
    this.renderBand(ctx, this.front, theme, palette, this.distance);
  }

  // ---------------------------------------------------------------- sky ----

  /** Sky gradient plus whatever hangs in it. Drawn every frame; it is cheap. */
  private renderSky(ctx: CanvasRenderingContext2D, p: ThemePalette): void {
    // Reach past the frame: the camera pulls back at speed and would
    // otherwise expose bare canvas above and to the sides of the sky.
    const over = this.overscan;
    const top = this.groundY - (this.view.ground + over + 120) / this.scene;
    const gradient = ctx.createLinearGradient(0, this.groundY - 560, 0, this.groundY);
    for (const stop of p.sky) gradient.addColorStop(stop.at, stop.color);
    ctx.fillStyle = gradient;
    ctx.fillRect(-over, top, this.vw + over * 2, this.groundY - top + 14);

    if (p.celestial === 'moon') this.drawStars(ctx, p);
    this.drawCelestial(ctx, p);
    if (this.stripTheme) {
      sceneryFor(this.stripTheme).horizon?.(
        ctx,
        p,
        this.vw,
        this.groundY,
        idleTime(this.time)
      );
    }

    // Horizon haze: the single strongest depth cue. Everything drawn after this
    // sits in front of it, everything painted into it recedes.
    const haze = ctx.createLinearGradient(0, this.groundY - 220, 0, this.groundY);
    haze.addColorStop(0, alpha(p.haze, 0));
    haze.addColorStop(1, alpha(p.haze, 0.55));
    ctx.fillStyle = haze;
    ctx.fillRect(-over, this.groundY - 220, this.vw + over * 2, 220);
  }

  private drawStars(ctx: CanvasRenderingContext2D, p: ThemePalette): void {
    // Stars drift a hair slower than the clouds, so the sky has depth too.
    const drift = this.still ? 0 : (this.distance * 0.02) % this.vw;
    const horizon = this.groundY - 120;
    for (let i = 0; i < 90; i++) {
      const x = (hash(i) * this.vw * 2 - drift) % (this.vw * 2);
      const sx = x < 0 ? x + this.vw * 2 : x;
      if (sx > this.vw) continue;
      const y = hash(i + 500) * horizon;
      // Twinkle: a slow per-star phase, never all at once.
      const twinkle =
        0.45 + 0.55 * Math.abs(Math.sin(idleTime(this.time) * 1.4 + i));
      const size = hash(i + 900) > 0.88 ? 2 : 1;
      // Fade stars out toward the bright horizon.
      const depth = 1 - y / horizon;
      ctx.globalAlpha = twinkle * (0.25 + depth * 0.65);
      ctx.fillStyle = hash(i + 1300) > 0.85 ? '#BFD7FF' : '#FFFFFF';
      ctx.fillRect(sx, y, size, size);
    }
    ctx.globalAlpha = 1;

    void p;
  }

  private drawCelestial(ctx: CanvasRenderingContext2D, p: ThemePalette): void {
    // Parked high and right, drifting only a little — it reads as very distant.
    const drift = this.still ? 0 : (this.distance * 0.01) % (this.vw * 4);
    const x = this.vw * 0.76 - drift * 0.06;
    const wrapped = ((x % (this.vw * 1.6)) + this.vw * 1.6) %
      (this.vw * 1.6);

    switch (p.celestial) {
      case 'sun':
        this.drawGlowOrb(ctx, wrapped, 92, 34, '#FFF6C9', '#FFD35B', 130);
        break;
      case 'setting-sun': {
        // Low, huge, and sitting right on the haze line.
        const sx = this.vw * 0.68;
        const sy = this.groundY - 252;
        this.drawGlowOrb(ctx, sx, sy, 66, '#FFF1C0', '#FF8A3D', 260);
        // A light path spilling down toward the horizon. Drawn as a radial
        // wash rather than a rectangle with a vertical gradient — that
        // version had hard left and right edges and read as a pale box
        // hanging in the sky.
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(1, (this.groundY - sy) / 150);
        const path = ctx.createRadialGradient(0, 0, 10, 0, 0, 150);
        path.addColorStop(0, 'rgba(255, 170, 90, 0.26)');
        path.addColorStop(0.6, 'rgba(255, 170, 90, 0.08)');
        path.addColorStop(1, 'rgba(255, 170, 90, 0)');
        ctx.fillStyle = path;
        ctx.beginPath();
        ctx.arc(0, 0, 150, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'moon': {
        const mx = this.vw * 0.78;
        const my = 96;
        this.drawGlowOrb(ctx, mx, my, 30, '#FFFFFF', '#CFE0FF', 120);
        // Craters, bitten out of the disc rather than painted on top.
        ctx.save();
        ctx.beginPath();
        ctx.arc(mx, my, 30, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = 'rgba(150, 170, 210, 0.45)';
        const craters: [number, number, number][] = [
          [-9, -7, 7],
          [8, 4, 9],
          [-4, 12, 5],
          [13, -11, 4],
        ];
        for (const [cx, cy, r] of craters) {
          ctx.beginPath();
          ctx.arc(mx + cx, my + cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        break;
      }
      case 'white-sun': {
        const sx = this.vw * 0.72;
        this.drawGlowOrb(ctx, sx, 74, 26, '#FFFFFF', '#FFF0B8', 190);
        // Heat shimmer: faint horizontal bands wobbling above the dunes.
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = '#FFFFFF';
        for (let i = 0; i < 6; i++) {
          const y = this.groundY - 40 - i * 9;
          const wob = Math.sin(idleTime(this.time) * 1.6 + i * 1.3) * 12;
          ctx.fillRect(wob, y, this.vw, 2);
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'shafts': {
        // God rays cutting down through the canopy.
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 5; i++) {
          const baseX = (i / 5) * this.vw + 60;
          const sway = Math.sin(idleTime(this.time) * 0.35 + i) * 18;
          const grad = ctx.createLinearGradient(0, 0, 0, this.groundY);
          grad.addColorStop(0, 'rgba(198, 236, 150, 0.16)');
          grad.addColorStop(0.7, 'rgba(198, 236, 150, 0.05)');
          grad.addColorStop(1, 'rgba(198, 236, 150, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(baseX - 22 + sway, 0);
          ctx.lineTo(baseX + 22 + sway, 0);
          ctx.lineTo(baseX + 96 + sway, this.groundY);
          ctx.lineTo(baseX + 20 + sway, this.groundY);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        break;
      }
    }
  }

  private drawGlowOrb(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    core: string,
    edge: string,
    glowRadius: number
  ): void {
    const glow = ctx.createRadialGradient(x, y, radius * 0.4, x, y, glowRadius);
    glow.addColorStop(0, alpha(edge, 0.45));
    glow.addColorStop(0.5, alpha(edge, 0.14));
    glow.addColorStop(1, alpha(edge, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    const disc = ctx.createRadialGradient(
      x - radius * 0.3,
      y - radius * 0.3,
      0,
      x,
      y,
      radius
    );
    disc.addColorStop(0, core);
    disc.addColorStop(1, edge);
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // -------------------------------------------------------------- bands ----

  /** Pixels per unit a band is painted at. */
  private scaleOf(band: Band): number {
    return band.scaled ? this.scene : 1;
  }

  private renderBand(
    ctx: CanvasRenderingContext2D,
    band: Band,
    theme: EnvironmentTheme,
    p: ThemePalette,
    distance: number,
    moving = !this.still
  ): void {
    const scale = this.scaleOf(band);
    const units = this.stripUnits(scale);
    const width = Math.round(units * scale);
    const scrolled = moving ? distance * band.speed : 0;
    const offset = ((scrolled % width) + width) % width;
    // The front band stands on the foot of the canvas, wherever that is.
    const foot =
      band === this.front
        ? this.view.height - this.view.lift
        : this.groundY - band.rise - band.lift * scale;
    const top = foot - band.height * scale;
    const strip = this.getStrip(band, theme, p, scale, units, width);

    if (strip) {
      ctx.drawImage(strip, -offset, top);
      if (width - offset < this.canvasWidth + this.overscan) {
        ctx.drawImage(strip, -offset + width, top);
      }
      // The camera's pull-back shows a little to the left of the frame too.
      if (offset < this.overscan) ctx.drawImage(strip, -offset - width, top);
      return;
    }

    // No offscreen canvas: paint the band straight into the frame instead.
    const paint = band.paint(theme);
    for (let tile = 0; tile < 2; tile++) {
      ctx.save();
      ctx.translate(-offset + tile * width, top);
      ctx.scale(scale, scale);
      paint(ctx, p, units, band.height);
      ctx.restore();
    }
  }

  /** How many of its own units a strip holds at this scale. */
  private stripUnits(scale: number): number {
    return Math.min(STRIP_WIDTH, Math.floor(STRIP_PIXELS / scale));
  }

  private getStrip(
    band: Band,
    theme: EnvironmentTheme,
    p: ThemePalette,
    scale: number,
    units: number,
    width: number
  ): HTMLCanvasElement | null {
    const key = `${theme}/${band.name}`;
    const cached = this.strips.get(key);
    if (cached) return cached;

    const canvas = this.makeCanvas(width, band.height * scale);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.scale(scale, scale);
    band.paint(theme)(ctx, p, units, band.height);
    this.strips.set(key, canvas);
    return canvas;
  }

  private makeCanvas(width: number, height: number): HTMLCanvasElement | null {
    try {
      if (typeof document === 'undefined') return null;
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(width);
      canvas.height = Math.ceil(height);
      // jsdom hands back the shared stub for every canvas, so a strip drawn
      // there would be blitted over the real frame. Only trust a context that
      // actually belongs to this element.
      if (canvas.getContext('2d') === null) return null;
      return canvas;
    } catch {
      return null;
    }
  }

  // ------------------------------------------------------------- clouds ---

  private drawClouds(
    ctx: CanvasRenderingContext2D,
    p: ThemePalette,
    width: number,
    h: number
  ): void {
    const count = Math.round(width / 210);
    for (let i = 0; i < count; i++) {
      const x = ((i + hash(i + 3) * 0.5) / count) * width;
      // Under a canopy the sky is mist, not weather: no cumulus there, and
      // the streaks hang low between the trunks, not up in the leaves.
      const canopy = p.skyline === 'canopy';
      const y = canopy ? h - 140 + hash(i + 61) * 90 : 40 + hash(i + 61) * (h - 150);
      const scale = 0.8 + hash(i + 97) * 0.9;
      const wispy = canopy || hash(i + 131) > 0.58;
      ctx.globalAlpha = p.cloudAlpha * (0.6 + hash(i + 151) * 0.4);

      for (const at of x + 150 * scale > width ? [x, x - width] : [x]) {
        if (wispy) {
          ctx.fillStyle = p.cloudLight;
          for (let s = 0; s < 3; s++) {
            ctx.beginPath();
            ctx.ellipse(
              at + s * 38 * scale,
              y + Math.sin(s + i) * 6,
              54 * scale,
              5 * scale,
              0.04,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
          continue;
        }
        // Cumulus: a flat, shadowed base under a lit, piled crown.
        const puffs: [number, number, number][] = [
          [0, 0, 20],
          [26, -6, 27],
          [58, -2, 22],
          [84, 2, 15],
          [18, -20, 19],
          [44, -22, 21],
        ];
        ctx.save();
        ctx.beginPath();
        ctx.rect(at - 40 * scale, y - 60 * scale, 170 * scale, 68 * scale);
        ctx.clip();
        // Each pass is one shape: puffs filled one by one show where they
        // overlap, because the cloud is not opaque.
        ctx.fillStyle = p.cloudShadow;
        ctx.beginPath();
        for (const [dx, dy, r] of puffs) {
          const cx = at + dx * scale;
          const cy = y + (dy + 5) * scale;
          ctx.moveTo(cx + r * scale, cy);
          ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.fillStyle = p.cloudLight;
        ctx.beginPath();
        for (const [dx, dy, r] of puffs) {
          const cx = at + (dx - 2) * scale;
          const cy = y + (dy - 3) * scale;
          ctx.moveTo(cx + r * 0.88 * scale, cy);
          ctx.arc(cx, cy, r * 0.88 * scale, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  // -------------------------------------------------------------- motes ---

  private updateMotes(dt: number, scrollDelta: number): void {
    if (this.moteBudget === 0) return;

    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.life -= dt;
      m.phase += dt;
      m.x += (m.vx - scrollDelta * 0.25) * dt;
      m.y += m.vy * dt;
      if (m.life <= 0 || m.x < -40 || m.y > this.groundY + 20 || m.y < -40) {
        this.motes.splice(i, 1);
      }
    }
  }

  private spawnMote(p: ThemePalette): void {
    const edgeX = this.vw + 20 + Math.random() * 80;
    switch (p.ambient) {
      case 'pollen':
        this.motes.push({
          x: edgeX,
          y: Math.random() * (this.groundY - 40),
          vx: -20 - Math.random() * 30,
          vy: -6 + Math.random() * 12,
          size: 1.5 + Math.random() * 2,
          life: 6,
          maxLife: 6,
          phase: Math.random() * 6,
        });
        break;
      case 'embers':
        this.motes.push({
          x: Math.random() * this.vw,
          y: this.groundY - Math.random() * 30,
          vx: -30 - Math.random() * 40,
          vy: -18 - Math.random() * 34,
          size: 1.5 + Math.random() * 2.5,
          life: 2.6,
          maxLife: 2.6,
          phase: Math.random() * 6,
        });
        break;
      case 'fireflies':
        this.motes.push({
          x: Math.random() * (this.vw + 60),
          y: this.groundY - 40 - Math.random() * 180,
          vx: -24 - Math.random() * 26,
          vy: -8 + Math.random() * 16,
          size: 2 + Math.random() * 1.6,
          life: 5,
          maxLife: 5,
          phase: Math.random() * 6,
        });
        break;
      case 'sand':
        this.motes.push({
          x: edgeX,
          y: this.groundY - Math.random() * 110,
          vx: -150 - Math.random() * 140,
          vy: -4 + Math.random() * 10,
          size: 1 + Math.random() * 1.6,
          life: 2.2,
          maxLife: 2.2,
          phase: Math.random() * 6,
        });
        break;
      case 'leaves':
        this.motes.push({
          x: edgeX,
          y: -20 - Math.random() * 60,
          vx: -40 - Math.random() * 40,
          vy: 24 + Math.random() * 28,
          size: 3 + Math.random() * 3,
          life: 9,
          maxLife: 9,
          phase: Math.random() * 6,
        });
        break;
    }
  }

  private renderMotes(ctx: CanvasRenderingContext2D, p: ThemePalette): void {
    this.moteBudget =
      p.ambient === 'sand' ? 70 : p.ambient === 'fireflies' ? 22 : 36;
    // Top up gradually so a theme change does not pop a full field into view.
    if (this.motes.length < this.moteBudget && Math.random() < 0.55) {
      this.spawnMote(p);
    }

    ctx.save();
    for (const m of this.motes) {
      const fade = Math.min(1, m.life / (m.maxLife * 0.3));
      switch (p.ambient) {
        case 'pollen':
          ctx.globalAlpha = 0.5 * fade;
          ctx.fillStyle = '#FFF6C9';
          ctx.beginPath();
          ctx.arc(m.x, m.y + Math.sin(m.phase * 2) * 6, m.size, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'embers':
          ctx.globalAlpha = 0.85 * fade;
          ctx.fillStyle = m.phase % 1 > 0.5 ? '#FFD37A' : '#FF7A3C';
          ctx.fillRect(m.x, m.y + Math.sin(m.phase * 5) * 3, m.size, m.size);
          break;
        case 'fireflies': {
          // Firefly light is a slow on/off, not a steady dot.
          const blink = Math.max(0, Math.sin(m.phase * 2.2));
          ctx.globalAlpha = blink * fade;
          const y = m.y + Math.sin(m.phase * 1.6) * 10;
          const glow = ctx.createRadialGradient(m.x, y, 0, m.x, y, m.size * 2.6);
          glow.addColorStop(0, 'rgba(214, 255, 160, 0.85)');
          glow.addColorStop(0.35, 'rgba(180, 255, 110, 0.35)');
          glow.addColorStop(1, 'rgba(160, 255, 90, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(m.x, y, m.size * 2.6, 0, Math.PI * 2);
          ctx.fill();
          // A hard point at the centre, so it reads as a light not a smudge.
          ctx.fillStyle = 'rgba(240, 255, 210, 0.95)';
          ctx.fillRect(m.x - 0.75, y - 0.75, 1.5, 1.5);
          break;
        }
        case 'sand':
          ctx.globalAlpha = 0.35 * fade;
          ctx.fillStyle = '#F6E3B4';
          ctx.fillRect(m.x, m.y, m.size * 5, m.size * 0.7);
          break;
        case 'leaves': {
          ctx.globalAlpha = 0.8 * fade;
          const tint = m.size > 4.5 ? '#C97A2E' : m.size > 3.8 ? '#8FA83C' : '#D9A441';
          ctx.fillStyle = tint;
          ctx.save();
          ctx.translate(m.x + Math.sin(m.phase * 1.8) * 18, m.y);
          ctx.rotate(m.phase * 2);
          ctx.beginPath();
          ctx.ellipse(0, 0, m.size, m.size * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}
