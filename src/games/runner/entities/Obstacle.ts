// ===== src/games/runner/entities/Obstacle.ts =====
import { Vector2, Rectangle } from '@/games/shared/utils/Vector2';
import { blink } from '@/games/shared/fx/comfort';
import { EnvironmentTheme, ThemePalette, EnvironmentSystem } from '../systems/EnvironmentSystem';
import { weight } from '../systems/weight';

export type ObstacleType = 'cactus' | 'high-barrier' | 'spike' | 'gap';

/**
 * Four hazards, one rule each:
 *
 *   cactus        a blocker at running height  -> jump it
 *   spike         a low bed of points          -> jump it
 *   high-barrier  hangs from above             -> slide under it
 *   gap           a hole in the floor          -> jump it
 *
 * Every theme re-skins those four, but never changes their silhouette: a
 * blocker is always a waist-high solid, a barrier always hangs with hazard
 * stripes. Learning the shape once has to be enough for all five stages.
 */
export class Obstacle {
  position: Vector2;
  size: Vector2;
  velocity: Vector2;
  type: ObstacleType;
  animationTime: number = 0;

  private theme: EnvironmentTheme;
  private variant: number;

  constructor(
    x: number,
    y: number,
    type: ObstacleType = 'cactus',
    theme: EnvironmentTheme = 'day',
    width?: number,
    height?: number
  ) {
    this.type = type;
    this.theme = theme;
    this.variant = Math.random();

    switch (type) {
      case 'high-barrier':
        this.size = new Vector2(width || 34, height || 64);
        break;
      case 'spike':
        this.size = new Vector2(width || 36, height || 24);
        break;
      case 'gap':
        this.size = new Vector2(width || 86, height || 12);
        break;
      case 'cactus':
      default:
        this.size = new Vector2(width || 26, height || 48);
        break;
    }

    this.position = new Vector2(x, y);
    this.velocity = new Vector2(-200, 0);
  }

  update(dt: number, gameSpeed: number): void {
    this.velocity.x = -200 * gameSpeed;
    this.position = this.position.add(this.velocity.multiply(dt));
    this.animationTime += dt;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const p = EnvironmentSystem.paletteFor(this.theme);
    switch (this.type) {
      case 'cactus':
        this.renderBlocker(ctx, p);
        break;
      case 'high-barrier':
        this.renderBarrier(ctx, p);
        break;
      case 'spike':
        this.renderSpikes(ctx, p);
        break;
      case 'gap':
        this.renderGap(ctx, p);
        break;
    }
  }

  // Every hazard is drawn the same way, so it stands off any backdrop: a dark
  // keyline round the whole shape, a body lighter than the scenery behind it,
  // and red or amber somewhere on it. The scenery has no keylines at all.

  // ------------------------------------------------------------- blocker ---

  private renderBlocker(ctx: CanvasRenderingContext2D, p: ThemePalette): void {
    const { x, y } = this.position;
    const w = this.size.x;
    const h = this.size.y;

    this.groundShadow(ctx, x - 6, y + h, w + 12);

    switch (this.theme) {
      case 'desert': {
        // A saguaro: barrel plus one arm, ribbed, spined, and in flower.
        const body = () => {
          this.roundRect(ctx, x + 5, y, w - 10, h, 8);
          this.roundRect(ctx, x - 5, y + h * 0.34, 9, h * 0.36, 4.5);
          ctx.fillRect(x - 1, y + h * 0.58, 9, 8);
        };
        this.keyline(ctx, () => {
          this.roundRectPath(ctx, x + 5, y, w - 10, h, 8);
          this.roundRectPath(ctx, x - 5, y + h * 0.34, 9, h * 0.36 + 4, 4.5);
        });
        ctx.fillStyle = '#2F9150';
        body();
        ctx.fillStyle = '#57BF6E';
        this.roundRect(ctx, x + 7, y + 3, 5, h - 6, 2.5);
        this.roundRect(ctx, x - 3, y + h * 0.36, 3, h * 0.26, 1.5);
        ctx.strokeStyle = '#1D6437';
        ctx.lineWidth = 1.2;
        for (let i = 1; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(x + 5 + ((w - 10) / 3) * i, y + 6);
          ctx.lineTo(x + 5 + ((w - 10) / 3) * i, y + h - 3);
          ctx.stroke();
        }
        // Spines, so it reads as "do not touch".
        ctx.strokeStyle = '#FFF6D6';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 5; i++) {
          const sy = y + 7 + i * (h / 5.6);
          ctx.beginPath();
          ctx.moveTo(x + 6, sy);
          ctx.lineTo(x + 1, sy - 3);
          ctx.moveTo(x + w - 6, sy + 3);
          ctx.lineTo(x + w - 1, sy);
          ctx.stroke();
        }
        ctx.fillStyle = '#FF5E7A';
        this.dot(ctx, x + w / 2, y + 1, 4);
        ctx.fillStyle = '#FFD166';
        this.dot(ctx, x + w / 2, y + 1, 1.8);
        break;
      }

      case 'night': {
        // A road barrier: white with red chevrons, under a live amber lamp.
        this.keyline(ctx, () => {
          this.roundRectPath(ctx, x + 1, y + 8, w - 2, h - 8, 4);
          ctx.moveTo(x + w / 2 + 6, y + 6);
          ctx.arc(x + w / 2, y + 6, 6, 0, Math.PI * 2);
        });
        ctx.fillStyle = '#E9EEF8';
        this.roundRect(ctx, x + 1, y + 8, w - 2, h - 8, 4);
        ctx.fillStyle = '#B8C2D8';
        ctx.fillRect(x + w - 8, y + 10, 6, h - 12);
        ctx.save();
        this.roundRectPath(ctx, x + 1, y + 8, w - 2, h - 8, 4);
        ctx.clip();
        ctx.fillStyle = '#F0443C';
        for (let i = 0; i < 3; i++) {
          const top = y + 14 + i * 12;
          ctx.beginPath();
          ctx.moveTo(x, top + 6);
          ctx.lineTo(x + w / 2, top);
          ctx.lineTo(x + w, top + 6);
          ctx.lineTo(x + w, top + 11);
          ctx.lineTo(x + w / 2, top + 5);
          ctx.lineTo(x, top + 11);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#3A4466';
        ctx.fillRect(x, y + h - 5, w, 5);
        ctx.restore();
        const lamp = Math.sin(this.animationTime * 7) > 0 ? 1 : 0.35;
        const lit = blink(lamp);
        ctx.globalAlpha = 0.35 * lit;
        ctx.fillStyle = '#FFB020';
        this.dot(ctx, x + w / 2, y + 6, 13);
        ctx.globalAlpha = 0.4 + 0.6 * lit;
        ctx.fillStyle = '#FFC533';
        this.dot(ctx, x + w / 2, y + 6, 5.5);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#FFF3C4';
        this.dot(ctx, x + w / 2 - 1.5, y + 4.5, 2);
        break;
      }

      case 'forest': {
        // A cut stump: pale heartwood on top, bracket fungus down the side.
        this.keyline(ctx, () => {
          this.roundRectPath(ctx, x + 1, y + 6, w - 2, h - 6, 3);
          ctx.moveTo(x + w + 2, y + 7);
          ctx.ellipse(x + w / 2, y + 7, w / 2 + 2, 6, 0, 0, Math.PI * 2);
        });
        ctx.fillStyle = '#9A7148';
        this.roundRect(ctx, x + 1, y + 6, w - 2, h - 6, 3);
        ctx.fillStyle = '#6E4D2E';
        ctx.fillRect(x + w - 9, y + 8, 8, h - 8);
        ctx.strokeStyle = '#5A3D23';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(x + 6 + i * 6, y + 14);
          ctx.lineTo(x + 5 + i * 6, y + h - 3);
          ctx.stroke();
        }
        ctx.fillStyle = '#EBD3A0';
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + 7, w / 2 + 2, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#C49A5E';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + 7, w / 2 - 3, 3.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + 7, w / 2 - 8, 1.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Fungus: the warm mark.
        for (const [fy, fw] of [[20, 11], [31, 9]] as const) {
          ctx.fillStyle = '#FF8A3D';
          ctx.beginPath();
          ctx.ellipse(x + 1, y + fy, fw, 4, 0, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFD9A0';
          ctx.fillRect(x + 1 - fw, y + fy - 1, fw * 2, 1.6);
        }
        ctx.fillStyle = '#58A24C';
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h - 2, w / 2 + 3, 4, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'sunset': {
        // A basalt pillar, split and still burning inside.
        this.keyline(ctx, () => {
          this.pillarPath(ctx, x, y, w, h);
        });
        ctx.fillStyle = '#B98A8A';
        this.pillarPath(ctx, x, y, w, h);
        ctx.fill();
        ctx.fillStyle = '#E2B7A6';
        ctx.beginPath();
        ctx.moveTo(x + 3, y + 7);
        ctx.lineTo(x + w * 0.45, y);
        ctx.lineTo(x + w - 2, y + 5);
        ctx.lineTo(x + w * 0.5, y + 11);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#573A4E';
        ctx.fillRect(x + w * 0.5, y + 10, w * 0.5 - 2, h - 10);
        // The seams glow.
        const heat = blink(0.72 + Math.sin(this.animationTime * 4) * 0.28, 0.8);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const [colour, width] of [
          ['#FF5A1F', 4.5],
          ['#FFD27A', 1.8],
        ] as const) {
          ctx.globalAlpha = heat;
          ctx.strokeStyle = colour;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(x + w * 0.5, y + 11);
          ctx.lineTo(x + w * 0.38, y + h * 0.42);
          ctx.lineTo(x + w * 0.56, y + h * 0.62);
          ctx.lineTo(x + w * 0.44, y + h - 3);
          ctx.moveTo(x + w * 0.38, y + h * 0.42);
          ctx.lineTo(x + 4, y + h * 0.56);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        break;
      }

      default: {
        // Day: two crates, taped off.
        const mid = y + h / 2;
        this.keyline(ctx, () => {
          this.roundRectPath(ctx, x, mid, w, h / 2, 2.5);
          this.roundRectPath(ctx, x + 1, y, w - 2, h / 2, 2.5);
        });
        for (const [cx, cy, cw, ch] of [
          [x, mid, w, h / 2],
          [x + 1, y, w - 2, h / 2],
        ] as const) {
          ctx.fillStyle = '#B9793C';
          this.roundRect(ctx, cx, cy, cw, ch, 2.5);
          ctx.fillStyle = '#E4B06A';
          ctx.fillRect(cx + 3, cy + 3, cw - 6, ch - 6);
          ctx.strokeStyle = '#B9793C';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(cx + 3, cy + 3);
          ctx.lineTo(cx + cw - 3, cy + ch - 3);
          ctx.moveTo(cx + cw - 3, cy + 3);
          ctx.lineTo(cx + 3, cy + ch - 3);
          ctx.stroke();
          ctx.fillStyle = 'rgba(90, 48, 16, 0.28)';
          ctx.fillRect(cx + cw - 7, cy + 3, 4, ch - 6);
        }
        // Red and white tape across the top crate.
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 1, y + h * 0.16, w + 2, 6.5);
        ctx.clip();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(x - 1, y + h * 0.16, w + 2, 6.5);
        ctx.fillStyle = '#E5383B';
        for (let i = -1; i < 5; i++) {
          ctx.beginPath();
          ctx.moveTo(x + i * 9, y + h * 0.16 + 6.5);
          ctx.lineTo(x + i * 9 + 5, y + h * 0.16 + 6.5);
          ctx.lineTo(x + i * 9 + 10, y + h * 0.16);
          ctx.lineTo(x + i * 9 + 5, y + h * 0.16);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        break;
      }
    }

    void p;
  }

  private pillarPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + 2, y + h);
    ctx.lineTo(x + 3, y + 7);
    ctx.lineTo(x + w * 0.45, y);
    ctx.lineTo(x + w - 2, y + 5);
    ctx.lineTo(x + w - 1, y + h);
    ctx.closePath();
  }

  // ------------------------------------------------------------- barrier ---

  private renderBarrier(ctx: CanvasRenderingContext2D, p: ThemePalette): void {
    const { x, y } = this.position;
    const w = this.size.x;
    const h = this.size.y;

    // It hangs: cables from above, a body below, nothing touching the floor.
    // The clear space beneath is the instruction.
    // They thin out into the air rather than ruling a line up a tall sky.
    const cable = ctx.createLinearGradient(0, y - 6, 0, y - 260);
    cable.addColorStop(0, 'rgba(20, 16, 30, 0.8)');
    cable.addColorStop(0.55, 'rgba(20, 16, 30, 0.45)');
    cable.addColorStop(1, 'rgba(20, 16, 30, 0)');
    ctx.strokeStyle = cable;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 6, y - 6);
    ctx.lineTo(x + 6, y - 260);
    ctx.moveTo(x + w - 6, y - 6);
    ctx.lineTo(x + w - 6, y - 260);
    ctx.stroke();

    this.keyline(ctx, () => {
      this.roundRectPath(ctx, x - 5, y - 11, w + 10, 9, 3);
      this.roundRectPath(ctx, x, y - 2, w, h, 3);
    });
    ctx.fillStyle = '#4A4F66';
    this.roundRect(ctx, x - 5, y - 11, w + 10, 9, 3);
    ctx.fillStyle = '#7C839E';
    ctx.fillRect(x - 3, y - 10, w + 6, 2.5);

    ctx.fillStyle = '#FFCB2E';
    this.roundRect(ctx, x, y - 2, w, h, 3);

    // Hazard stripes, angled so they read as a barrier at a glance.
    ctx.save();
    this.roundRectPath(ctx, x, y - 2, w, h, 3);
    ctx.clip();
    ctx.fillStyle = '#23202E';
    for (let i = -h; i < w + h; i += 20) {
      ctx.beginPath();
      ctx.moveTo(x + i, y - 2);
      ctx.lineTo(x + i + 10, y - 2);
      ctx.lineTo(x + i + 10 - h, y + h);
      ctx.lineTo(x + i - h, y + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x, y - 2, 4, h);
    ctx.restore();

    // A lit underside edge marking the line you have to get below.
    const pulse = 0.55 + Math.sin(this.animationTime * 5) * 0.35;
    ctx.globalAlpha = blink(pulse, 0.9) * 0.45;
    ctx.fillStyle = '#FF5A4A';
    ctx.fillRect(x - 5, y + h - 8, w + 10, 12);
    ctx.globalAlpha = blink(pulse, 0.9);
    ctx.fillRect(x - 2, y + h - 5, w + 4, 5);
    ctx.globalAlpha = 1;

    void p;
  }

  // -------------------------------------------------------------- spikes ---

  private renderSpikes(ctx: CanvasRenderingContext2D, p: ThemePalette): void {
    const { x, y } = this.position;
    const w = this.size.x;
    const h = this.size.y;

    this.groundShadow(ctx, x - 4, y + h, w + 8);

    const spikeCount = Math.max(3, Math.floor(w / 11));
    const spikeW = w / spikeCount;
    const tip = (i: number) => h - 5 - (i % 2) * 5;

    this.keyline(ctx, () => {
      for (let i = 0; i < spikeCount; i++) {
        const sx = x + i * spikeW;
        ctx.moveTo(sx, y + h - 5);
        ctx.lineTo(sx + spikeW / 2, y + h - 5 - tip(i));
        ctx.lineTo(sx + spikeW, y + h - 5);
      }
      this.roundRectPath(ctx, x - 3, y + h - 6, w + 6, 6, 2);
    });

    for (let i = 0; i < spikeCount; i++) {
      const sx = x + i * spikeW;
      const sh = tip(i);
      ctx.fillStyle = '#8C97B0';
      ctx.beginPath();
      ctx.moveTo(sx, y + h - 5);
      ctx.lineTo(sx + spikeW / 2, y + h - 5 - sh);
      ctx.lineTo(sx + spikeW, y + h - 5);
      ctx.closePath();
      ctx.fill();

      // Lit left face.
      ctx.fillStyle = '#F4F7FF';
      ctx.beginPath();
      ctx.moveTo(sx + spikeW * 0.1, y + h - 5);
      ctx.lineTo(sx + spikeW / 2, y + h - 5 - sh);
      ctx.lineTo(sx + spikeW * 0.5, y + h - 5);
      ctx.closePath();
      ctx.fill();
    }

    // A red base plate, so the bed reads as a trap and not as a fence.
    ctx.fillStyle = '#E5383B';
    this.roundRect(ctx, x - 3, y + h - 6, w + 6, 6, 2);
    ctx.fillStyle = '#FFD166';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 1 + i * (w / 4), y + h - 4, w / 8, 2);

    // A glint travelling along the row.
    const glint = (this.animationTime * 1.6) % 2;
    if (glint < 1) {
      ctx.globalAlpha = 0.9 * (1 - Math.abs(glint - 0.5) * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x + glint * w, y + 3, 2, 6);
      ctx.globalAlpha = 1;
    }

    void p;
  }

  // ----------------------------------------------------------------- gap ---

  private renderGap(ctx: CanvasRenderingContext2D, p: ThemePalette): void {
    const { x, y } = this.position;
    const w = this.size.x;
    // `y` IS the ground line (see RunnerGame.spawnObstacle). Start the shaft
    // ABOVE it so the hole eats the lit top of the road, which the earth strip
    // paints from groundY - 11; starting at the line left that intact across
    // the pit, which read as a plank laid over the hole. It falls past the
    // foot of the tallest canvas.
    const top = y - 12;
    const depth = 520;

    const shaft = ctx.createLinearGradient(0, top, 0, top + 120);
    shaft.addColorStop(0, 'rgba(6, 4, 12, 0.9)');
    shaft.addColorStop(1, 'rgba(0, 0, 0, 1)');
    ctx.fillStyle = shaft;
    ctx.fillRect(x, top, w, depth);
    // The far wall of the pit catches a little light at its rim.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.fillRect(x, top, w, 5);

    // Crumbling lips on both sides.
    ctx.fillStyle = p.groundDeep;
    ctx.beginPath();
    ctx.moveTo(x - 8, top);
    ctx.lineTo(x + 4, top);
    ctx.lineTo(x + 10, top + 14);
    ctx.lineTo(x + 3, top + 44);
    ctx.lineTo(x - 8, top + 30);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w + 8, top);
    ctx.lineTo(x + w - 4, top);
    ctx.lineTo(x + w - 10, top + 14);
    ctx.lineTo(x + w - 3, top + 44);
    ctx.lineTo(x + w + 8, top + 30);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = p.groundTop;
    ctx.fillRect(x - 8, top - 2, 12, 4);
    ctx.fillRect(x + w - 4, top - 2, 12, 4);

    // Warning chevrons on the approach edge.
    const pulse = 0.5 + Math.sin(this.animationTime * 6) * 0.4;
    ctx.globalAlpha = blink(pulse, 0.9);
    ctx.strokeStyle = 'rgba(20, 16, 30, 0.8)';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#FF7A3C';
    for (let i = 0; i < 3; i++) {
      const cx = x - 34 + i * 11;
      ctx.beginPath();
      ctx.moveTo(cx, top + 2);
      ctx.lineTo(cx + 7, top + 2);
      ctx.lineTo(cx + 13, top + 12);
      ctx.lineTo(cx + 7, top + 22);
      ctx.lineTo(cx, top + 22);
      ctx.lineTo(cx + 6, top + 12);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // -------------------------------------------------------------- shared ---

  /** The dark line round a hazard's whole shape, laid before its paint. */
  private keyline(ctx: CanvasRenderingContext2D, shape: () => void): void {
    ctx.save();
    ctx.strokeStyle = '#1B1426';
    // Heavier on a phone, where the same hazard is a third the size in the hand.
    ctx.lineWidth = weight.tall ? 7.5 : 5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    shape();
    ctx.stroke();
    ctx.restore();
  }

  private dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  private groundShadow(
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    w: number
  ): void {
    ctx.save();
    ctx.globalAlpha = weight.tall ? 0.46 : 0.3;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, baseY - 1, w / 2 + (weight.tall ? 3 : 0), weight.tall ? 6 : 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Adds a rounded box to the current path. */
  private roundRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    this.roundRectPath(ctx, x, y, w, h, r);
    ctx.fill();
  }

  getBounds(): Rectangle {
    // The pit has to bite a runner still on the floor and clear one who has
    // jumped, so its hazard band starts just ABOVE the ground line. Starting
    // it exactly at the ground line made pits harmless: Rectangle.intersects
    // is strict, and a grounded player's bottom edge sits exactly there.
    if (this.type === 'gap') {
      return new Rectangle(
        this.position.x + 8,
        this.position.y - 6,
        this.size.x - 16,
        46
      );
    }
    if (this.type === 'spike') {
      // Forgive the outer edges of the spike bed.
      return new Rectangle(
        this.position.x + 3,
        this.position.y + 4,
        this.size.x - 6,
        this.size.y - 4
      );
    }
    return new Rectangle(
      this.position.x + 2,
      this.position.y,
      this.size.x - 4,
      this.size.y
    );
  }

  isOffScreen(): boolean {
    return this.position.x + this.size.x < -20;
  }
}
