// The inside of the tank: lamp light falling through the water, soap haze and
// far bubbles on layers that drift apart. All of it stays much fainter than the
// bubbles in play.

import { createRng } from '@/games/shared/fx/juice';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { WALL_L, WALL_R } from '../core/geometry';
import { blit, makeLayer, type Ctx, type Layer } from './kit';

const TANK = { x: WALL_L - 6, y: 8, w: WALL_R - WALL_L + 12, h: 506, r: 14 };
/** Spare width, so a layer can slide without showing its edge. */
const SLACK = 40;

/** Draw something so that the layer repeats seamlessly from top to bottom. */
const tiled = (y: number, r: number, draw: (y: number) => void): void => {
  draw(y);
  if (y < r) draw(y + TANK.h);
  if (y > TANK.h - r) draw(y - TANK.h);
};

function glow(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color}, ${alpha})`);
  g.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** The body of water: paler under the lamp, deep at the bottom. */
function water(): Layer {
  return makeLayer(TANK.w, TANK.h, ctx => {
    const g = ctx.createLinearGradient(0, 0, 0, TANK.h);
    g.addColorStop(0, '#1b4470');
    g.addColorStop(0.45, '#112757');
    g.addColorStop(1, '#090d2b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, TANK.w, TANK.h);
    glow(ctx, TANK.w / 2, 0, 300, '120, 215, 235', 0.22);
    // Darkness gathers in the corners of the glass.
    glow(ctx, 0, TANK.h, 260, '2, 3, 16', 0.55);
    glow(ctx, TANK.w, TANK.h, 260, '2, 3, 16', 0.55);
  });
}

/** Slanted shafts from the lamp over the works. */
function shafts(): Layer {
  return makeLayer(
    TANK.w + SLACK * 2,
    TANK.h,
    ctx => {
      const beams = [
        { x: 70, w: 44, alpha: 0.085 },
        { x: 190, w: 82, alpha: 0.06 },
        { x: 330, w: 30, alpha: 0.09 },
        { x: 420, w: 60, alpha: 0.055 },
      ];
      for (const beam of beams) {
        const g = ctx.createLinearGradient(0, 0, 0, TANK.h * 0.85);
        g.addColorStop(0, `rgba(170, 235, 245, ${beam.alpha})`);
        g.addColorStop(1, 'rgba(170, 235, 245, 0)');
        ctx.fillStyle = g;
        // Three widths on top of each other give the beam a soft edge.
        for (const k of [1, 0.66, 0.33]) {
          const pad = (beam.w * (1 - k)) / 2;
          ctx.beginPath();
          ctx.moveTo(beam.x + pad, 0);
          ctx.lineTo(beam.x + beam.w - pad, 0);
          ctx.lineTo(beam.x + beam.w * 1.5 + 90 - pad, TANK.h);
          ctx.lineTo(beam.x + 90 + pad, TANK.h);
          ctx.closePath();
          ctx.fill();
        }
      }
    },
    1
  );
}

/** Small far-off bubbles in a thin mist. */
function farHaze(): Layer {
  return makeLayer(TANK.w + SLACK * 2, TANK.h, ctx => {
    const rng = createRng(301);
    const width = TANK.w + SLACK * 2;
    for (let i = 0; i < 7; i++) {
      const x = rng() * width;
      const r = 60 + rng() * 50;
      tiled(rng() * TANK.h, r, y => glow(ctx, x, y, r, '130, 170, 235', 0.07));
    }
    for (let i = 0; i < 34; i++) {
      const x = rng() * width;
      const r = 2.5 + rng() * 6;
      const alpha = 0.1 + rng() * 0.1;
      tiled(rng() * TANK.h, r + 2, y => {
        ctx.strokeStyle = `rgba(165, 220, 255, ${alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(230, 250, 255, ${alpha})`;
        ctx.fillRect(x - r * 0.5, y - r * 0.55, 1.5, 1.5);
      });
    }
  });
}

/** Nearer soap: a few big soft clouds and out-of-focus bubbles. */
function nearHaze(): Layer {
  return makeLayer(
    TANK.w + SLACK * 2,
    TANK.h,
    ctx => {
      const rng = createRng(517);
      const width = TANK.w + SLACK * 2;
      for (let i = 0; i < 9; i++) {
        const x = rng() * width;
        const r = 36 + rng() * 44;
        const color = i % 3 ? '150, 205, 255' : '215, 170, 245';
        tiled(rng() * TANK.h, r, y => glow(ctx, x, y, r, color, 0.075));
      }
      for (let i = 0; i < 8; i++) {
        const x = rng() * width;
        const r = 12 + rng() * 16;
        tiled(rng() * TANK.h, r + 4, y => {
          ctx.strokeStyle = 'rgba(190, 220, 255, 0.05)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
      }
    },
    1
  );
}

export class TankDepth {
  private readonly water = water();
  private readonly shafts = shafts();
  private readonly far = farHaze();
  private readonly near = nearHaze();

  /** `lean` is -1..1: which way the player is looking, for parallax. */
  draw(ctx: Ctx, time: number, lean: number): void {
    ctx.save();
    roundRectPath(ctx, TANK.x, TANK.y, TANK.w, TANK.h, TANK.r);
    ctx.clip();
    ctx.translate(TANK.x, TANK.y);
    blit(ctx, this.water, 0, 0);

    ctx.globalAlpha = 0.8 + Math.sin(time * 0.6) * 0.2;
    blit(ctx, this.shafts, -SLACK + Math.sin(time * 0.23) * 24 + lean * 3, 0);
    ctx.globalAlpha = 1;

    this.rise(ctx, this.far, time * 7, -SLACK + lean * 7);
    this.rise(
      ctx,
      this.near,
      time * 15,
      -SLACK + Math.sin(time * 0.17) * 14 + lean * 18
    );
    this.ripples(ctx, time);
    ctx.restore();
  }

  /** A layer scrolling slowly upwards, drawn twice so it never runs out. */
  private rise(ctx: Ctx, layer: Layer, travelled: number, x: number): void {
    const y = -(travelled % TANK.h);
    blit(ctx, layer, x, y);
    blit(ctx, layer, x, y + TANK.h);
  }

  /** Light broken up by the surface, lying along the bottom of the tank. */
  private ripples(ctx: Ctx, time: number): void {
    ctx.strokeStyle = 'rgba(150, 230, 240, 0.09)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let line = 0; line < 3; line++) {
      const base = TANK.h - 16 - line * 15;
      ctx.beginPath();
      for (let x = 0; x <= TANK.w; x += 16) {
        const y =
          base +
          Math.sin(x * 0.037 + time * (0.9 + line * 0.35) + line * 2) * 4 +
          Math.sin(x * 0.011 - time * 0.6) * 3;
        if (x) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
}
