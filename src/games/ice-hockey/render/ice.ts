// The sheet itself: floodlit ice, lines, boards and nets, plus the scratches
// that build up over a match.

import { createRng } from '@/games/shared/fx/juice';
import type { Team } from '../content/teams';
import {
  BLUE_LINE,
  CORNER_R,
  CX,
  CY,
  GOAL_DEPTH,
  GOAL_HALF,
  GOAL_LINE,
  RINK_H,
  RINK_W,
} from '../sim/rink';
import { drawCrest } from './crests';
import { drawHarbour } from './harbour';
import { INK, makeLayer, roundRect, sansFont, text, type Ctx } from './kit';
import { SCENERY } from './view';

/** The board thickness around the ice. */
export const BOARD = 14;
/** The ice layer's size and offset from rink coordinates. */
export const ICE_PAD = BOARD + 4;

const rinkPath = (ctx: Ctx, grow: number) =>
  roundRect(
    ctx,
    -grow,
    -grow,
    RINK_W + grow * 2,
    RINK_H + grow * 2,
    CORNER_R + grow
  );

const line = (
  ctx: Ctx,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number
) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
};

const ring = (
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  width: number
) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
};

function markings(ctx: Ctx, home: Team): void {
  const red = 'rgba(206, 58, 74, 0.8)';
  const blue = 'rgba(36, 104, 180, 0.8)';

  // The home badge, frozen under the surface in the club's colour.
  ctx.save();
  ctx.globalAlpha = 0.28;
  drawCrest(
    ctx,
    { crest: home.crest, primary: '#dcecf8', secondary: home.primary },
    CX,
    CY,
    54,
    false
  );
  ctx.restore();

  line(ctx, BLUE_LINE, 0, BLUE_LINE, RINK_H, blue, 6);
  line(ctx, RINK_W - BLUE_LINE, 0, RINK_W - BLUE_LINE, RINK_H, blue, 6);
  line(ctx, CX, 0, CX, RINK_H, red, 4);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.4;
  for (let y = 6; y < RINK_H; y += 12) {
    ctx.beginPath();
    ctx.moveTo(CX, y);
    ctx.lineTo(CX, y + 5);
    ctx.stroke();
  }
  ring(ctx, CX, CY, 58, blue, 2.5);
  ctx.fillStyle = blue;
  ctx.beginPath();
  ctx.arc(CX, CY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  for (const x of [GOAL_LINE + 96, RINK_W - GOAL_LINE - 96]) {
    for (const y of [CY - 108, CY + 108]) {
      ring(ctx, x, y, 44, red, 2);
      ctx.fillStyle = red;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      line(ctx, x - 9, y - 15, x - 9, y + 15, red, 1.6);
      line(ctx, x + 9, y - 15, x + 9, y + 15, red, 1.6);
    }
  }
  for (const x of [CX - 72, CX + 72]) {
    for (const y of [CY - 108, CY + 108]) {
      ctx.fillStyle = red;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const [gx, dir] of [
    [GOAL_LINE, 1],
    [RINK_W - GOAL_LINE, -1],
  ]) {
    line(ctx, gx, 16, gx, RINK_H - 16, red, 2);
    ctx.beginPath();
    ctx.arc(
      gx,
      CY,
      40,
      dir > 0 ? -Math.PI / 2 : Math.PI / 2,
      dir > 0 ? Math.PI / 2 : Math.PI * 1.5
    );
    ctx.closePath();
    ctx.fillStyle = 'rgba(105, 176, 232, 0.35)';
    ctx.fill();
    ctx.strokeStyle = red;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}

function nets(ctx: Ctx): void {
  const top = CY - GOAL_HALF;
  const bottom = CY + GOAL_HALF;
  for (const [gx, back] of [
    [GOAL_LINE, -1],
    [RINK_W - GOAL_LINE, 1],
  ]) {
    const bx = gx + back * GOAL_DEPTH;
    const left = Math.min(gx, bx);
    const frame = () => {
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(bx - back * 7, top);
      ctx.quadraticCurveTo(bx, top, bx, top + 9);
      ctx.lineTo(bx, bottom - 9);
      ctx.quadraticCurveTo(bx, bottom, bx - back * 7, bottom);
      ctx.lineTo(gx, bottom);
    };
    ctx.fillStyle = 'rgba(8, 20, 44, 0.16)';
    ctx.fillRect(left, top + 3, GOAL_DEPTH, GOAL_HALF * 2);
    frame();
    ctx.fillStyle = 'rgba(240, 246, 252, 0.72)';
    ctx.fill();
    ctx.save();
    ctx.clip();
    const mesh = 'rgba(70, 92, 128, 0.55)';
    for (let d = -GOAL_HALF * 2; d < GOAL_HALF * 2 + GOAL_DEPTH; d += 7) {
      const x = left + d;
      line(ctx, x, top, x + GOAL_HALF * 2, bottom, mesh, 0.8);
      line(ctx, x, bottom, x + GOAL_HALF * 2, top, mesh, 0.8);
    }
    ctx.restore();
    // The mesh used the path, so the pipe is traced again.
    frame();
    ctx.strokeStyle = '#b6202f';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const py of [top, bottom]) {
      ctx.fillStyle = INK.outline;
      ctx.beginPath();
      ctx.arc(gx, py, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e23b4b';
      ctx.beginPath();
      ctx.arc(gx, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function boards(ctx: Ctx): void {
  rinkPath(ctx, BOARD);
  ctx.fillStyle = '#e7ecf3';
  ctx.fill();
  rinkPath(ctx, BOARD - 1);
  ctx.strokeStyle = '#a6263a';
  ctx.lineWidth = 2;
  ctx.stroke();
  rinkPath(ctx, 2.5);
  ctx.strokeStyle = '#1d3f6e';
  ctx.lineWidth = 3;
  ctx.stroke();
  rinkPath(ctx, BOARD + 2);
  ctx.strokeStyle = 'rgba(160, 205, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const ads = [
    'TIDE & CO',
    'PIER NINE FISH',
    'LAMPLIGHT FERRY',
    'ROPEWALK ALE',
  ];
  const spots = [150, 270, 470, 590];
  for (const [y, shift] of [
    [-BOARD / 2 - 0.5, 0],
    [RINK_H + BOARD / 2 + 1.5, 2],
  ]) {
    spots.forEach((x, i) => {
      text(ctx, ads[(i + shift) % ads.length], x, y, {
        font: sansFont(13, 800),
        color: '#1d3f6e',
        max: 104,
      });
    });
  }
}

/** Where the four banks of lamps pool their light. */
const POOLS: ReadonlyArray<readonly [number, number]> = [
  [160, 108],
  [580, 108],
  [160, 316],
  [580, 316],
];

/** Pale in the middle, deep blue out by the boards, with light lying on it. */
function surface(ctx: Ctx): void {
  ctx.save();
  ctx.translate(CX, CY);
  ctx.scale(1, 0.64);
  const base = ctx.createRadialGradient(0, 0, 40, 0, 0, 420);
  base.addColorStop(0, '#abcaea');
  base.addColorStop(0.45, '#8fb3dc');
  base.addColorStop(0.76, '#678cbe');
  base.addColorStop(1, '#2f4d80');
  ctx.fillStyle = base;
  ctx.fillRect(-CX, -CY / 0.64, RINK_W, RINK_H / 0.64);
  ctx.restore();

  for (const [x, y] of POOLS) {
    const pool = ctx.createRadialGradient(x, y, 6, x, y, 150);
    pool.addColorStop(0, 'rgba(255, 253, 244, 0.96)');
    pool.addColorStop(0.36, 'rgba(240, 249, 255, 0.62)');
    pool.addColorStop(0.72, 'rgba(225, 240, 255, 0.16)');
    pool.addColorStop(1, 'rgba(225, 240, 255, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(x - 150, y - 150, 300, 300);
  }

  // Shade gathering under the boards.
  ctx.strokeStyle = 'rgba(12, 34, 74, 0.085)';
  for (const width of [74, 50, 30, 14]) {
    rinkPath(ctx, 0);
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** The stand's lamps and the far lights, lying long on the wet surface. */
function reflections(ctx: Ctx, rng: () => number): void {
  for (let i = 0; i < 46; i++) {
    const x = 20 + rng() * (RINK_W - 40);
    const h = 18 + rng() * 52;
    const warm = rng() < 0.6 ? '255, 226, 170' : '210, 232, 255';
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `rgba(${warm}, 0.34)`);
    g.addColorStop(1, `rgba(${warm}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, 2, 1.6 + rng() * 2.6, h);
  }
  for (const [x, y] of [
    [74, 70],
    [RINK_W - 74, 70],
    [74, RINK_H - 70],
    [RINK_W - 74, RINK_H - 70],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.28, 1);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 52);
    g.addColorStop(0, 'rgba(255, 250, 230, 0.75)');
    g.addColorStop(1, 'rgba(255, 250, 230, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-52, -52, 104, 104);
    ctx.restore();
  }
}

export function paintIce(home: Team): HTMLCanvasElement | null {
  return makeLayer(RINK_W + ICE_PAD * 2, RINK_H + ICE_PAD * 2, 2, ctx => {
    ctx.translate(ICE_PAD, ICE_PAD);
    // Shadow onto the quay.
    rinkPath(ctx, BOARD + 4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();
    boards(ctx);

    ctx.save();
    rinkPath(ctx, 0);
    ctx.clip();
    surface(ctx);
    const rng = createRng(1903);
    reflections(ctx, rng);

    // Grain and old cuts.
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle =
        rng() < 0.6 ? 'rgba(40,78,130,0.2)' : 'rgba(255,255,255,0.45)';
      ctx.fillRect(rng() * RINK_W, rng() * RINK_H, 1.2, 1.2);
    }
    ctx.strokeStyle = 'rgba(52, 96, 150, 0.14)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 70; i++) {
      const x = rng() * RINK_W;
      const y = rng() * RINK_H;
      const r = 20 + rng() * 70;
      const a = rng() * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x, y, r, a, a + 0.3 + rng() * 0.9);
      ctx.stroke();
    }

    markings(ctx, home);
    ctx.restore();
    nets(ctx);
  });
}

/**
 * Harbour and ice baked into one sheet, which is then cut up as the match goes
 * on. One big picture a frame costs far less than a stack of them.
 */
export class Ground {
  private readonly layer: HTMLCanvasElement | null;
  private readonly ctx: Ctx | null;

  constructor(
    harbour: HTMLCanvasElement | null,
    private readonly ice: HTMLCanvasElement | null
  ) {
    this.layer = makeLayer(SCENERY.w, SCENERY.h, 2, ctx => {
      ctx.translate(-SCENERY.x, -SCENERY.y);
      drawHarbour(ctx, harbour);
      this.lay(ctx, 1);
    });
    this.ctx = this.layer?.getContext('2d') ?? null;
  }

  /** Fresh ice over whatever is there, as strong as `alpha`. */
  private lay(ctx: Ctx, alpha: number): void {
    const { ice } = this;
    if (!ice) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(ice, -ICE_PAD, -ICE_PAD, ice.width / 2, ice.height / 2);
    ctx.restore();
  }

  /** One stride's worth of blade, from where the skater was to where they are. */
  cut(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    foot: number,
    hard: boolean
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.3 || len > 30) return;
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    const off = hard ? 6 : 4.5 * foot;
    ctx.lineCap = 'round';
    ctx.strokeStyle = hard
      ? 'rgba(52, 96, 150, 0.1)'
      : 'rgba(44, 88, 142, 0.055)';
    ctx.lineWidth = hard ? 2.4 : 0.9;
    ctx.beginPath();
    ctx.moveTo(x0 + nx * off, y0 + ny * off);
    ctx.lineTo(x1 + nx * off, y1 + ny * off);
    if (hard) {
      ctx.moveTo(x0 - nx * off, y0 - ny * off);
      ctx.lineTo(x1 - nx * off, y1 - ny * off);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x0 + nx * (off + 1.2), y0 + ny * (off + 1.2));
    ctx.lineTo(x1 + nx * (off + 1.2), y1 + ny * (off + 1.2));
    ctx.stroke();
  }

  /** A new sheet: all the cuts gone. */
  clear(): void {
    this.resurface(1);
  }

  /** The flood between periods: old cuts sink in but never quite go. */
  flood(): void {
    this.resurface(0.85);
  }

  /** Now and then the oldest cuts fade, so a long period never turns to fur. */
  settle(): void {
    this.resurface(0.1);
  }

  private resurface(alpha: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.save();
    rinkPath(ctx, 0);
    ctx.clip();
    this.lay(ctx, alpha);
    ctx.restore();
  }

  draw(ctx: Ctx): void {
    drawHarbour(ctx, this.layer);
  }
}
