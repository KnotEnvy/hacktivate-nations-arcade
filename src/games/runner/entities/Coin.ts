// ===== src/games/runner/entities/Coin.ts =====
import { Vector2, Rectangle } from '@/games/shared/utils/Vector2';
import { idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { GROUND_Y } from '../systems/view';
import { weight } from '../systems/weight';

/** How far the halo reaches from the coin's middle. */
const HALO = 27;

interface Paint {
  halo: CanvasGradient;
  face: CanvasGradient;
}

// The two gradients are the same for every coin, so they are made once for a
// canvas rather than twice a coin a frame.
const paints = new WeakMap<CanvasRenderingContext2D, Paint>();

function paintFor(ctx: CanvasRenderingContext2D): Paint {
  let paint = paints.get(ctx);
  if (paint) return paint;
  const halo = ctx.createRadialGradient(0, 0, 4.5, 0, 0, HALO);
  halo.addColorStop(0, 'rgba(253, 224, 138, 0.6)');
  halo.addColorStop(1, 'rgba(253, 224, 138, 0)');
  const face = ctx.createLinearGradient(-9, -9, 9, 9);
  face.addColorStop(0, '#FFF0B8');
  face.addColorStop(0.5, '#FBC02D');
  face.addColorStop(1, '#D18B12');
  paint = { halo, face };
  paints.set(ctx, paint);
  return paint;
}

interface Sparkle {
  x: number;
  y: number;
  life: number;
  angle: number;
}

/**
 * A coin that actually spins.
 *
 * The old one rotated a flat square, which read as a tumbling tile. This one
 * scales its width by cos(spin) so it turns edge-on and back like a real coin,
 * and paints a rim when it is near edge-on so it never disappears.
 */
export class Coin {
  position: Vector2;
  velocity: Vector2;
  size: number = 18;

  private spin: number;
  private bobOffset: number = 0;
  private glowPhase: number;
  private sparkleTimer: number = 0;
  private sparkles: Sparkle[] = [];
  /** Magnet pull leans the coin toward the player; purely cosmetic. */
  private attractLean: number = 0;

  constructor(x: number, y: number) {
    this.position = new Vector2(x, y);
    this.velocity = new Vector2(-200, 0);
    // Desynchronise coins spawned in the same burst.
    this.spin = Math.random() * Math.PI * 2;
    this.glowPhase = Math.random() * Math.PI * 2;
  }

  update(dt: number, gameSpeed: number): void {
    this.velocity.x = -200 * gameSpeed;
    this.position = this.position.add(this.velocity.multiply(dt));

    this.spin += dt * 4.5;
    this.glowPhase += dt * 3;
    this.bobOffset = Math.sin(this.glowPhase * 0.8) * 3.5;
    this.attractLean *= Math.max(0, 1 - dt * 5);

    this.sparkleTimer += dt;
    if (this.sparkleTimer > 0.35 && this.sparkles.length < 3) {
      this.sparkleTimer = 0;
      const angle = Math.random() * Math.PI * 2;
      this.sparkles.push({
        x: Math.cos(angle) * this.size * 0.75,
        y: Math.sin(angle) * this.size * 0.75,
        life: 0.4,
        angle: Math.random() * Math.PI * 2,
      });
    }

    this.sparkles = this.sparkles.filter(s => {
      s.life -= dt;
      return s.life > 0;
    });
  }

  /** Called while a magnet is dragging this coin, for the lean. */
  markAttracted(): void {
    this.attractLean = 1;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const renderY = this.position.y + this.bobOffset;
    const cx = this.position.x + this.size / 2;
    const cy = renderY + this.size / 2;
    const r = this.size / 2;
    const paint = paintFor(ctx);

    // A shadow on the road under it, so a coin sits in the place.
    if (weight.tall) {
      const height = GROUND_Y - cy;
      const fade = Math.max(0, 1 - height / 150);
      if (fade > 0.05) {
        ctx.fillStyle = `rgba(0, 0, 0, ${(0.32 * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx, GROUND_Y - 1, 6 + fade * 5, 2 + fade * 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.translate(cx, cy);

    // Halo: one soft disc, breathing by its strength alone.
    const pulse = (Math.sin(idleTime(this.glowPhase)) + 1) * 0.5;
    ctx.globalAlpha = 0.62 + pulse * 0.38;
    ctx.fillStyle = paint.halo;
    ctx.beginPath();
    ctx.arc(0, 0, HALO, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Sparkles.
    for (const s of getPlayerSettings().reducedMotion ? [] : this.sparkles) {
      ctx.save();
      ctx.globalAlpha = s.life / 0.4;
      ctx.fillStyle = '#FFFFFF';
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillRect(-0.8, -4, 1.6, 8);
      ctx.fillRect(-4, -0.8, 8, 1.6);
      ctx.restore();
    }

    ctx.rotate(this.attractLean * 0.4);

    // The spin: width collapses to the rim and opens out again.
    const turn = Math.cos(this.spin);
    const faceWidth = Math.abs(turn) * r;
    const rimWidth = 1.8;
    const body = Math.max(faceWidth + rimWidth, rimWidth);

    // Edge/thickness, always drawn so the coin has a body at every angle,
    // with a dark line right round it. Nothing in any stage's scenery has
    // one, so a coin among flowers or lamps is still plainly a coin.
    ctx.strokeStyle = '#2E1A04';
    ctx.lineWidth = weight.tall ? 5.2 : 3.4;
    ctx.fillStyle = '#B4791C';
    ctx.beginPath();
    ctx.ellipse(0, 0, body, r, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fill();

    if (faceWidth > 1.2) {
      // Face, lit from the upper left.
      ctx.fillStyle = paint.face;
      this.ellipse(ctx, 0, 0, faceWidth, r);

      // Inner ring and stamp, narrowed with the turn so they foreshorten.
      ctx.strokeStyle = 'rgba(146, 64, 14, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(0.5, faceWidth * 0.62), r * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();

      const squeeze = faceWidth / r;
      if (squeeze > 0.45) {
        ctx.fillStyle = '#8A5309';
        ctx.fillRect(-1.3 * squeeze, -r * 0.45, 2.6 * squeeze, r * 0.9);
        ctx.fillRect(-4 * squeeze, -r * 0.3, 8 * squeeze, 2.2);
        ctx.fillRect(-4 * squeeze, r * 0.1, 8 * squeeze, 2.2);
      }

      // The glint: a hard white spark on the lit shoulder, which no petal has.
      const gx = -faceWidth * 0.42;
      const gy = -r * 0.42;
      const g = Math.min(3.6, 1.4 + faceWidth * 0.3);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(gx - g, gy - 0.75, g * 2, 1.5);
      ctx.fillRect(gx - 0.75, gy - g, 1.5, g * 2);
    } else {
      // Near edge-on: a bright sliver, so it flashes rather than vanishing.
      ctx.fillStyle = '#FFF3C4';
      ctx.fillRect(-rimWidth / 2, -r, rimWidth, r * 2);
    }

    ctx.restore();
  }

  private ellipse(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number
  ): void {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.4, rx), ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  getBounds(): Rectangle {
    // Generous: a coin you nearly touched should count.
    return new Rectangle(
      this.position.x - 3,
      this.position.y + this.bobOffset - 3,
      this.size + 6,
      this.size + 6
    );
  }

  isOffScreen(): boolean {
    return this.position.x + this.size < -20;
  }
}
