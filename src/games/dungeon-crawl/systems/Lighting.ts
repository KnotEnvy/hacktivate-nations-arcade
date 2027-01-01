// ===== src/games/dungeon-crawl/systems/Lighting.ts =====
// Torchlight atmosphere: a darkness layer composited over the world with
// radial holes punched out for the player's torch, wall torches, and the
// stairs glow. Uses an offscreen canvas + destination-out; degrades to a
// no-op when the 2D context is a test stub without gradient support.

import { LIGHTING, TILE } from '../data/constants';

export interface LightSource {
  x: number; // world px
  y: number;
  radius: number;
  flicker: number; // 0..1 how much the radius wobbles
  /** How strongly it colours what it lights: a flame more than a lantern's spill. Default 1. */
  warm?: number;
}

/** The palette's part in the dark: its shade, and the colour its flames cast. */
export interface Tint {
  shade: string;
  glow: string;
}

const DEFAULT_TINT: Tint = { shade: '4, 2, 8', glow: '#ff9a3d' };
const SPRITE = 128;
/** How much of the flame's colour a plain light adds to what it reaches. */
const GLOW = 0.075;
/** How far a light's soft edge runs past its radius. */
const REACH = 1.12;
/** The hole one light cuts in the dark: [distance / reach, how much it lifts]. */
const FALLOFF: ReadonlyArray<[number, number]> = [[0, 1], [0.4, 0.88], [0.72, 0.42], [1, 0]];

/** The dark still lying over a world point once every light has cut its hole. */
export function lightLeft(lights: readonly LightSource[], darkness: number, x: number, y: number): number {
  let left = darkness;
  for (const light of lights) {
    const d = Math.hypot(x - light.x, y - light.y) / (light.radius * REACH);
    if (d >= 1) continue;
    const next = FALLOFF.findIndex(([at]) => at > d);
    const [a, from] = FALLOFF[next - 1];
    const [b, to] = FALLOFF[next];
    left *= 1 - (from + ((to - from) * (d - a)) / (b - a));
  }
  return left;
}

export class Lighting {
  private buffer: HTMLCanvasElement | null = null;
  private bctx: CanvasRenderingContext2D | null = null;
  private supported = true;
  private time = 0;
  /** One soft disc per colour, drawn scaled: no gradients built per frame. */
  private sprites = new Map<string, HTMLCanvasElement | null>();

  private ensureBuffer(width: number, height: number): boolean {
    if (!this.supported) return false;
    if (!this.buffer) {
      this.buffer = document.createElement('canvas');
      const ctx = this.buffer.getContext('2d');
      if (!ctx || typeof ctx.createRadialGradient !== 'function') {
        this.supported = false;
        return false;
      }
      this.bctx = ctx;
    }
    if (this.buffer.width !== width || this.buffer.height !== height) {
      this.buffer.width = width;
      this.buffer.height = height;
    }
    return this.bctx !== null;
  }

  private sprite(color: string): HTMLCanvasElement | null {
    let sprite = this.sprites.get(color);
    if (sprite !== undefined) return sprite;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SPRITE;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const half = SPRITE / 2;
      const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
      const n = parseInt(color.slice(1), 16);
      const rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
      for (const [at, alpha] of FALLOFF) gradient.addColorStop(at, `rgba(${rgb}, ${alpha})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, SPRITE, SPRITE);
    }
    sprite = ctx ? canvas : null;
    this.sprites.set(color, sprite);
    return sprite;
  }

  update(dt: number): void {
    this.time += dt;
  }

  /**
   * Composite the darkness layer onto the main context (screen space), then
   * warm or chill what the flames reach. `camX/camY` convert world lights.
   */
  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    camX: number,
    camY: number,
    floor: number,
    lights: LightSource[],
    // A plane is lit by what it IS, so its palette may name its own darkness.
    // Absent (every dungeon floor) = the floor-derived torchlit dark.
    darknessOverride?: number,
    tint: Tint = DEFAULT_TINT,
  ): void {
    if (!this.ensureBuffer(width, height) || !this.bctx || !this.buffer) return;
    const bctx = this.bctx;

    const darkness = Lighting.darknessFor(floor, darknessOverride);

    bctx.globalCompositeOperation = 'source-over';
    bctx.clearRect(0, 0, width, height);
    bctx.fillStyle = `rgba(${tint.shade}, ${darkness})`;
    bctx.fillRect(0, 0, width, height);

    const hole = this.sprite('#000000');
    const glow = this.sprite(tint.glow);
    const seen: Array<[number, number, number, number]> = [];
    bctx.globalCompositeOperation = 'destination-out';
    for (const light of lights) {
      const sx = light.x - camX;
      const sy = light.y - camY;
      // Two-band flicker: slow breathing + fast crackle.
      const wobble =
        1 +
        light.flicker *
          (0.035 * Math.sin(this.time * 9 + light.x * 0.13) +
            0.02 * Math.sin(this.time * 23 + light.y * 0.31));
      const r = light.radius * wobble * REACH;
      if (sx < -r || sy < -r || sx > width + r || sy > height + r) continue;
      if (hole) bctx.drawImage(hole, sx - r, sy - r, r * 2, r * 2);
      seen.push([sx, sy, r, light.warm ?? 1]);
    }
    bctx.globalCompositeOperation = 'source-over';

    ctx.save();
    // The dark and the glows are soft ramps stretched over the screen. Taking
    // the nearest texel looks the same as blending four and costs a fraction.
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.buffer, 0, 0, width, height);
    if (glow) {
      // A pale flame is added more gently, or it only turns the stone to milk.
      const n = parseInt(tint.glow.slice(1), 16);
      const hi = Math.max((n >> 16) & 255, (n >> 8) & 255, n & 255) || 1;
      const lo = Math.min((n >> 16) & 255, (n >> 8) & 255, n & 255);
      const rich = 0.3 + (0.75 * (hi - lo)) / hi;
      ctx.globalCompositeOperation = 'lighter';
      // Warm pools on cool shadow: the flame's colour, strongest at its foot.
      for (const [sx, sy, r, warm] of seen) {
        ctx.globalAlpha = Math.min(0.4, GLOW * warm * rich);
        ctx.drawImage(glow, sx - r * 0.8, sy - r * 0.8, r * 1.6, r * 1.6);
      }
    }
    ctx.restore();
  }

  /** How dark a floor is, or the dark a plane names for itself. */
  static darknessFor(floor: number, override?: number): number {
    return (
      override ??
      Math.min(LIGHTING.DARKNESS_MAX, LIGHTING.DARKNESS_BASE + LIGHTING.DARKNESS_PER_FLOOR * (floor - 1))
    );
  }

  /** Player torch radius including Keen Eye stacks. */
  static playerTorchRadius(keenEyeStacks: number): number {
    return LIGHTING.BASE_TORCH_RADIUS + keenEyeStacks * LIGHTING.RADIUS_PER_KEEN_EYE;
  }

  static wallTorchLight(tx: number, ty: number): LightSource {
    return {
      x: tx * TILE + TILE / 2,
      y: ty * TILE + TILE / 2,
      radius: LIGHTING.WALL_TORCH_RADIUS,
      flicker: 1,
      warm: 2.6,
    };
  }
}
