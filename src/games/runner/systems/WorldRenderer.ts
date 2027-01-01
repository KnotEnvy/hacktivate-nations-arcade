// ===== src/games/runner/systems/WorldRenderer.ts =====
//
// The full-frame effects that sit over the world: speed lines, the hurt
// vignette and the stage's light. All three are in SCREEN space, drawn after
// the camera is released: they must not zoom, and they cover the canvas
// exactly, whatever its height. (The road and its earth are a scenery strip:
// see ParallaxSystem.renderEarth.)

import { ThemePalette } from './EnvironmentSystem';
import { View, WIDE } from './view';

export interface VignetteState {
  /** 0-1, how fresh the last hit is. */
  hurt: number;
  /** True while the player is on their last life. */
  lastLife: boolean;
  /** Free-running clock, for the idle pulse. */
  time: number;
}

export class WorldRenderer {
  private width: number;
  /** Where the world sits on the canvas. Set by the game when it changes. */
  view: View = WIDE;

  constructor(width: number) {
    this.width = width;
  }

  private get height(): number {
    return this.view.height;
  }

  /** The ground line on the canvas. */
  private get groundY(): number {
    return this.view.ground;
  }

  // ------------------------------------------------------------- screen ---

  /**
   * Streaks tearing past at speed.
   *
   * Lanes are deterministic and animated by the odometer: picking them at
   * random every frame produces a flicker rather than a streak.
   *
   * @param heat 0 = still, 1 = as fast as the game gets
   */
  renderSpeedLines(
    ctx: CanvasRenderingContext2D,
    heat: number,
    distance: number
  ): void {
    if (heat <= 0.02) return;

    const count = Math.round(heat * 16);
    ctx.save();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineCap = 'round';

    for (let i = 0; i < count; i++) {
      const lane = (i * 97) % 100;
      const top = lane < 50;
      // Kept to the upper sky and the strip just above the floor, so they
      // never sit on the hazard the player is reading.
      const y = top
        ? this.groundY - 532 + (lane / 50) * 165
        : this.groundY - 26 - ((lane - 50) / 50) * 88;
      const x =
        this.width - ((distance * 2.4 + i * 211) % (this.width + 420));
      const len = 40 + (i % 4) * 46;

      ctx.globalAlpha = heat * (0.14 + ((i % 5) / 5) * 0.18);
      ctx.lineWidth = 1 + (i % 3) * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Red pulled in from the edges — never over the middle of the playfield,
   * which is where the player is looking.
   */
  renderVignettes(ctx: CanvasRenderingContext2D, s: VignetteState): void {
    if (s.hurt > 0) {
      this.vignette(ctx, 0.28, 0.78, `rgba(180, 20, 20, ${0.62 * s.hurt})`);
    }

    if (s.lastLife) {
      const pulse = 0.14 + Math.abs(Math.sin(s.time * 3)) * 0.1;
      this.vignette(ctx, 0.36, 0.8, `rgba(160, 24, 24, ${pulse})`);
    }
  }

  private vignette(
    ctx: CanvasRenderingContext2D,
    innerScale: number,
    outerScale: number,
    edgeColor: string
  ): void {
    const cx = this.width / 2;
    const cy = this.height / 2;
    const gradient = ctx.createRadialGradient(
      cx,
      cy,
      this.height * innerScale,
      cx,
      cy,
      this.height * outerScale
    );
    gradient.addColorStop(0, edgeColor.replace(/[\d.]+\)$/, '0)'));
    gradient.addColorStop(1, edgeColor);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  /** One light wash so entities drawn in their own palettes share the stage's light. */
  renderAmbientLight(ctx: CanvasRenderingContext2D, p: ThemePalette): void {
    if (p.ambientLightAlpha <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = p.ambientLightAlpha;
    ctx.fillStyle = p.ambientLight;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }

}
