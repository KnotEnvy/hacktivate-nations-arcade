// The soap works at night: tiled wall, a glass tank with a brass press for a
// ceiling, the rinse trough and the bubble wand.

import { blink, idleTime, MARK_COLORS } from '@/games/shared/fx/comfort';
import { createRng } from '@/games/shared/fx/juice';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import {
  CEILING_Y,
  D,
  LAUNCH_X,
  LAUNCH_Y,
  LINE_Y,
  ROW_H,
  WALL_L,
  WALL_R,
} from '../core/geometry';
import { TankDepth } from './depth';
import {
  blit,
  BRASS,
  BRASS_HI,
  BRASS_LO,
  disc,
  makeLayer,
  text,
  type Ctx,
  type Layer,
} from './kit';

/** Where the next shot waits; also the swap button. */
export const DISH = { x: 318, y: 556, r: 34 };

export const WIDTH = 800;
export const HEIGHT = 600;

function softBubble(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  alpha: number
): void {
  const g = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.85, `rgba(150,220,255,${alpha * 0.5})`);
  g.addColorStop(1, `rgba(255,190,240,${alpha})`);
  disc(ctx, x, y, r, 'rgba(255,255,255,0.015)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.45, y - r * 0.5, r * 0.2, r * 0.09, -0.7, 0, 7);
  ctx.fill();
}

function wall(height = HEIGHT): Layer {
  const sideways = height === HEIGHT;
  return makeLayer(WIDTH, height, ctx => {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, '#14244a');
    g.addColorStop(0.55, '#2a2a66');
    g.addColorStop(1, '#3d2a64');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WIDTH, height);
    // Glazed tiles.
    const rng = createRng(21);
    for (let row = 0; row < Math.ceil(height / 42); row++) {
      for (let col = -1; col < 18; col++) {
        const x = col * 50 + (row % 2) * 25;
        const y = row * 42;
        ctx.fillStyle = `rgba(150,190,255,${0.025 + rng() * 0.05})`;
        roundRectPath(ctx, x + 2, y + 2, 46, 38, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x + 8, y + 5, 20, 2);
      }
    }
    // The upright tank covers the margins the bubbles and pipes live in.
    if (!sideways) return;
    for (let i = 0; i < 18; i++) {
      softBubble(
        ctx,
        rng() < 0.5 ? rng() * 150 : 650 + rng() * 150,
        rng() * 560,
        10 + rng() * 42,
        0.14 + rng() * 0.18
      );
    }
    // Pipes feeding the works.
    for (const x of [24, 776]) {
      ctx.fillStyle = BRASS_LO;
      ctx.fillRect(x - 9, 0, 18, 600);
      ctx.fillStyle = BRASS;
      ctx.fillRect(x - 6, 0, 8, 600);
      for (const y of [60, 250, 440]) {
        ctx.fillStyle = BRASS_LO;
        ctx.fillRect(x - 13, y, 26, 12);
        ctx.fillStyle = BRASS_HI;
        ctx.fillRect(x - 11, y + 2, 22, 3);
      }
    }
  });
}

/** Glass reflections and the brass frame, over the bubbles. */
function frame(): Layer {
  return makeLayer(WIDTH, HEIGHT, ctx => {
    const x = WALL_L - 6;
    const w = WALL_R - WALL_L + 12;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(x + 8, 16, 14, 488);
    ctx.fillRect(x + 26, 16, 4, 488);
    ctx.fillRect(x + w - 18, 16, 8, 488);
    ctx.strokeStyle = BRASS_LO;
    ctx.lineWidth = 9;
    roundRectPath(ctx, x - 2, 6, w + 4, 510, 16);
    ctx.stroke();
    ctx.strokeStyle = BRASS;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = BRASS_HI;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    for (const bx of [x - 2, x + w + 2]) {
      for (const by of [40, 160, 280, 400, 490]) {
        disc(ctx, bx, by, 3, BRASS_HI);
      }
    }
  });
}

export class Scene {
  private readonly back = wall();
  private readonly front = frame();
  private tall: Layer | null = null;
  private readonly depth = new TankDepth();
  private readonly drifters = Array.from({ length: 7 }, (_, i) => {
    const rng = createRng(70 + i);
    return {
      x: i % 2 ? 40 + rng() * 90 : 670 + rng() * 90,
      r: 8 + rng() * 18,
      speed: 12 + rng() * 18,
      offset: rng() * 700,
    };
  });
  private readonly soft = makeLayer(64, 64, ctx =>
    softBubble(ctx, 32, 32, 30, 0.5)
  );

  /** The wall of the upright works, in canvas coordinates. */
  drawTallWall(ctx: Ctx, height: number): void {
    if (this.tall?.h !== height) this.tall = wall(height);
    blit(ctx, this.tall, 0, 0);
  }

  drawBack(ctx: Ctx, time: number, tension: number, lean = 0): void {
    blit(ctx, this.back, 0, 0);
    this.drawDepth(ctx, time, lean);
    const idle = idleTime(time);
    for (const d of this.drifters) {
      const y = 620 - ((idle * d.speed + d.offset) % 700);
      const x = d.x + Math.sin(idle * 0.7 + d.offset) * 8;
      ctx.drawImage(this.soft.canvas, x - d.r, y - d.r, d.r * 2, d.r * 2);
    }
    this.drawAlarm(ctx, time, tension, -20, HEIGHT + 20);
  }

  /** The water inside the tank. */
  drawDepth(ctx: Ctx, time: number, lean: number): void {
    const still = getPlayerSettings().reducedMotion;
    this.depth.draw(ctx, still ? 0 : time, still ? 0 : lean);
  }

  /** The whole room warms as the line gets close. */
  drawAlarm(
    ctx: Ctx,
    time: number,
    tension: number,
    top: number,
    bottom: number
  ): void {
    if (tension <= 0.45) return;
    const beat = blink(0.75 + Math.sin(idleTime(time) * 6) * 0.25, 0.75);
    ctx.fillStyle = `rgba(255, 60, 90, ${(tension - 0.45) * 0.3 * beat})`;
    ctx.fillRect(-20, top, WIDTH + 40, bottom - top);
  }

  /** The press: a brass plate on two pistons. `drop` is in rows, eased. */
  drawPress(ctx: Ctx, drop: number): void {
    const y = CEILING_Y + drop * ROW_H;
    const x = WALL_L - 2;
    const w = WALL_R - WALL_L + 4;
    if (drop > 0.02) {
      ctx.fillStyle = 'rgba(40, 24, 60, 0.85)';
      ctx.fillRect(x, 12, w, y - 16);
      for (const px of [x + w * 0.25, x + w * 0.75]) {
        ctx.fillStyle = BRASS_LO;
        ctx.fillRect(px - 9, 10, 18, y - 16);
        ctx.fillStyle = '#c9d3ea';
        ctx.fillRect(px - 5, 10, 6, y - 16);
      }
    }
    ctx.fillStyle = BRASS_LO;
    ctx.fillRect(x, y - 12, w, 12);
    ctx.fillStyle = BRASS;
    ctx.fillRect(x, y - 12, w, 8);
    ctx.fillStyle = BRASS_HI;
    ctx.fillRect(x, y - 12, w, 2);
    for (let rx = x + 14; rx < x + w - 8; rx += D) {
      disc(ctx, rx, y - 6, 2.4, BRASS_LO);
    }
  }

  drawLine(ctx: Ctx, time: number, tension: number): void {
    const alert = tension > 0.45;
    const sharp = getPlayerSettings().highContrast;
    const beat = blink(0.65 + Math.sin(idleTime(time) * 8) * 0.35);
    ctx.save();
    ctx.strokeStyle = alert
      ? `rgba(255, 111, 125, ${beat})`
      : 'rgba(255, 150, 170, 0.45)';
    ctx.lineWidth = alert ? 3 : 2;
    if (sharp) {
      // The line is the danger here: solid colour, thick, over black.
      ctx.beginPath();
      ctx.moveTo(WALL_L, LINE_Y);
      ctx.lineTo(WALL_R, LINE_Y);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = MARK_COLORS.danger;
      ctx.lineWidth = 5;
    }
    ctx.setLineDash([10, 9]);
    ctx.lineDashOffset = -idleTime(time) * (alert ? 30 : 8);
    ctx.beginPath();
    ctx.moveTo(WALL_L, LINE_Y);
    ctx.lineTo(WALL_R, LINE_Y);
    ctx.stroke();
    ctx.restore();
    if (alert) {
      text(ctx, 'THE LINE', WALL_L + 8, LINE_Y + 23, {
        size: 20,
        color: '#ff8c99',
        outline: true,
      });
    }
  }

  drawFront(ctx: Ctx): void {
    blit(ctx, this.front, 0, 0);
  }

  /** `floor` is how far down the trough reaches. */
  drawWater(ctx: Ctx, time: number, floor = HEIGHT): void {
    const idle = idleTime(time);
    for (let layer = 0; layer < 2; layer++) {
      ctx.fillStyle = layer ? '#2e6f9e' : 'rgba(127, 224, 232, 0.55)';
      if (layer && floor > HEIGHT) {
        // A deeper trough darkens towards its foot.
        const deep = ctx.createLinearGradient(0, HEIGHT, 0, floor);
        deep.addColorStop(0, '#2e6f9e');
        deep.addColorStop(1, '#122b57');
        ctx.fillStyle = deep;
      }
      ctx.beginPath();
      ctx.moveTo(0, floor);
      for (let x = 0; x <= WIDTH; x += 20) {
        const y =
          (layer ? 590 : 584) +
          Math.sin(x * 0.045 + idle * (layer ? -1.6 : 2.2)) * 3;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(WIDTH, floor);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawWand(ctx: Ctx, angle: number, kick: number): void {
    ctx.save();
    ctx.translate(LAUNCH_X, LAUNCH_Y);
    ctx.rotate(angle + Math.PI / 2);
    ctx.translate(0, kick * 5);
    // Handle.
    ctx.fillStyle = BRASS_LO;
    roundRectPath(ctx, -8, 28, 16, 44, 7);
    ctx.fill();
    ctx.fillStyle = BRASS;
    roundRectPath(ctx, -5, 30, 8, 40, 4);
    ctx.fill();
    // Loop.
    ctx.strokeStyle = BRASS_LO;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = BRASS;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = BRASS_HI;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Which way it blows.
    ctx.fillStyle = BRASS_HI;
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.lineTo(-9, -34);
    ctx.lineTo(9, -34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawDish(ctx: Ctx, dish: { x: number; y: number; r: number } = DISH): void {
    const { x, y, r } = dish;
    disc(ctx, x, y + 3, r, 'rgba(6, 8, 28, 0.5)');
    disc(ctx, x, y, r, BRASS_LO);
    disc(ctx, x, y, r - 3, BRASS);
    disc(ctx, x, y, r - 7, '#1c2356');
  }
}
