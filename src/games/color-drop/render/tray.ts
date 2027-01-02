// The confectioner's bench: a warm dark wall, a hammered copper tray with a
// dimple for every drop, sugar crust, and lacquer that never quite stops
// dripping over the rim.

import { roundRectPath, withAlpha } from '@/games/shared/hud/canvasUi';
import { createRng } from '@/games/shared/fx/juice';
import { markBox } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { layer } from './art';
import { CELL, FLAVOURS, TALL_RIM, TRAY, type Tall } from './layout';

type Ctx = CanvasRenderingContext2D;

const RIM = 14;

/** The tiled wall and its lamp, lit from `(lampX, lampY)`. */
function paintWall(
  ctx: Ctx,
  height: number,
  lampX: number,
  lampY: number
): void {
  const wall = ctx.createLinearGradient(0, 0, 800, height);
  wall.addColorStop(0, '#3a1030');
  wall.addColorStop(0.55, '#250a22');
  wall.addColorStop(1, '#170612');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, 800, height);
  // Glazed wall tiles.
  for (let y = 0; y < height; y += 40) {
    for (let x = -40; x < 800; x += 80) {
      const off = (y / 40) % 2 ? 40 : 0;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.lineWidth = 2;
      roundRectPath(ctx, x + off + 2, y + 2, 76, 36, 6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 190, 170, 0.035)';
      ctx.fillRect(x + off + 6, y + 5, 68, 8);
    }
  }
  const lamp = ctx.createRadialGradient(lampX, lampY, 60, lampX, lampY, 520);
  lamp.addColorStop(0, 'rgba(255, 140, 90, 0.2)');
  lamp.addColorStop(1, 'rgba(255, 140, 90, 0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, 800, height);
}

function paintTray(ctx: Ctx, rim: number): void {
  const { x, y, size } = TRAY;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  roundRectPath(
    ctx,
    x - rim - 4,
    y - rim + 6,
    size + rim * 2 + 8,
    size + rim * 2 + 6,
    26
  );
  ctx.fill();
  const copper = ctx.createLinearGradient(x, y, x + size, y + size);
  copper.addColorStop(0, '#f2a276');
  copper.addColorStop(0.28, '#b4583b');
  copper.addColorStop(0.55, '#e98e64');
  copper.addColorStop(1, '#7a2f22');
  ctx.fillStyle = copper;
  roundRectPath(ctx, x - rim, y - rim, size + rim * 2, size + rim * 2, 22);
  ctx.fill();
  ctx.fillStyle = '#2a0c1e';
  roundRectPath(ctx, x - 4, y - 4, size + 8, size + 8, 12);
  ctx.fill();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#3a1129' : '#431530';
      roundRectPath(
        ctx,
        x + c * CELL + 2,
        y + r * CELL + 2,
        CELL - 4,
        CELL - 4,
        14
      );
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 190, 170, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(
        x + c * CELL + CELL / 2,
        y + r * CELL + CELL / 2 + 2,
        CELL * 0.4,
        0.35,
        Math.PI - 0.35
      );
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffd9bd';
  const out = rim - 6;
  for (const [rx, ry] of [
    [x - out, y - out],
    [x + size + out, y - out],
    [x - out, y + size + out],
    [x + size + out, y + size + out],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintCrust(ctx: Ctx, layers: number): void {
  const rng = createRng(layers * 91);
  const glaze = ctx.createLinearGradient(0, 0, CELL, CELL);
  glaze.addColorStop(0, layers > 1 ? '#ffe2b0' : '#e8b376');
  glaze.addColorStop(1, layers > 1 ? '#c9833f' : '#8d4f2a');
  ctx.fillStyle = glaze;
  ctx.globalAlpha = layers > 1 ? 0.95 : 0.72;
  roundRectPath(ctx, 2, 2, CELL - 4, CELL - 4, 12);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(70, 25, 10, 0.6)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    let px = rng() < 0.5 ? 4 : CELL - 4;
    let py = 6 + rng() * (CELL - 12);
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let k = 0; k < 3; k++) {
      px += (CELL / 2 - px) * 0.28 + (rng() - 0.5) * 10;
      py += (CELL / 2 - py) * 0.2 + (rng() - 0.5) * 14;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = layers > 1 ? '#fff4d8' : '#ffdcae';
  ctx.lineWidth = layers > 1 ? 3 : 2;
  roundRectPath(ctx, 3, 3, CELL - 6, CELL - 6, 11);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 16; i++) {
    const edge = i % 4;
    const along = 6 + rng() * (CELL - 14);
    const inset = 4 + rng() * 7;
    const px = edge === 0 ? inset : edge === 1 ? CELL - inset : along;
    const py = edge === 2 ? inset : edge === 3 ? CELL - inset : along;
    ctx.fillRect(px, py, 2.4, 2.4);
  }
}

interface Drip {
  x: number;
  length: number;
  speed: number;
  color: string;
  phase: number;
}

export class TrayView {
  private bench: HTMLCanvasElement | null = null;
  private tallBench: { height: number; art: HTMLCanvasElement } | null = null;
  private readonly crusts: (HTMLCanvasElement | null)[] = [null, null];
  private readonly drips: Drip[];

  constructor() {
    const rng = createRng(17);
    this.drips = Array.from({ length: 11 }, (_, i) => ({
      x: TRAY.x + 22 + i * 46 + rng() * 18,
      length: 8 + rng() * 14,
      speed: 0.25 + rng() * 0.4,
      color: FLAVOURS[(i * 5) % FLAVOURS.length].base,
      phase: rng() * Math.PI * 2,
    }));
  }

  drawBench(ctx: Ctx, tall: Tall | null = null): void {
    if (!tall) {
      this.bench ??= layer(800, 600, x => {
        paintWall(x, 600, 290, 300);
        paintTray(x, RIM);
      });
      ctx.drawImage(this.bench, 0, 0, 800, 600);
      return;
    }
    const { height, scale, dx, dy, tray } = tall;
    if (this.tallBench?.height !== height) {
      const art = layer(800, height, x => {
        paintWall(x, height, 400, tray.y + tray.h / 2);
        x.translate(dx, dy);
        x.scale(scale, scale);
        paintTray(x, TALL_RIM);
      });
      this.tallBench = { height, art };
    }
    ctx.drawImage(this.tallBench.art, 0, 0, 800, height);
  }

  /** The copper edge glows hotter with every link of a chain. */
  drawHeat(ctx: Ctx, heat: number, time: number, tall: Tall | null): void {
    if (heat < 1.5) return;
    const { flashes, reducedMotion } = getPlayerSettings();
    const color =
      heat >= 10
        ? '#ff4fd8'
        : heat >= 5
          ? '#ff4f6e'
          : heat >= 3
            ? '#ff8a3c'
            : '#ffc247';
    const beat =
      flashes && !reducedMotion ? 0.85 + 0.15 * Math.sin(time * 14) : 1;
    const strength = Math.min(1, 0.35 + heat * 0.12) * beat;
    const rim = tall ? TALL_RIM : RIM;
    const { x, y, size } = TRAY;
    ctx.strokeStyle = color;
    for (const [width, alpha] of [
      [rim * 2 + 12, 0.28],
      [rim, 0.95],
    ]) {
      ctx.globalAlpha = alpha * strength;
      ctx.lineWidth = width;
      const out = rim / 2;
      roundRectPath(ctx, x - out, y - out, size + rim, size + rim, 18);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawCrust(ctx: Ctx, crust: number[][]): void {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const layers = Math.min(2, crust[r][c]);
        if (!layers) continue;
        const art = (this.crusts[layers - 1] ??= layer(CELL, CELL, x =>
          paintCrust(x, layers)
        ));
        ctx.drawImage(art, TRAY.x + c * CELL, TRAY.y + r * CELL, CELL, CELL);
        const x = TRAY.x + c * CELL;
        markBox(ctx, 'danger', x, TRAY.y + r * CELL, CELL, CELL, -4);
      }
    }
  }

  /** Lacquer hanging from the top rim, swelling and drawing back. */
  drawDrips(ctx: Ctx, time: number, tall: Tall | null = null): void {
    const t = getPlayerSettings().reducedMotion ? 0 : time;
    const top = TRAY.y - (tall ? TALL_RIM : RIM);
    for (const d of this.drips) {
      const swell = 0.5 + 0.5 * Math.sin(t * d.speed + d.phase);
      const len = d.length * (0.55 + swell * 0.45);
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(d.x - 9, top);
      ctx.quadraticCurveTo(d.x - 3, top + 2, d.x - 3, top + len * 0.6);
      ctx.arc(d.x, top + len, 4.6, Math.PI, 0, true);
      ctx.quadraticCurveTo(d.x + 3, top + 2, d.x + 9, top);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = withAlpha('#ffffff', 0.7);
      ctx.beginPath();
      ctx.arc(d.x - 1.6, top + len - 1, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
