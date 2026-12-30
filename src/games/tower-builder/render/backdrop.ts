// The world behind the tower, cut from paper and layered by altitude. Every
// layer is drawn once and cached; only the sky is painted per frame.

import { blink } from '@/games/shared/fx/comfort';
import { mix } from '@/games/shared/hud/canvasUi';
import { createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { BIOMES } from '../content/biomes';
import * as C from '../core/constants';
import {
  blit,
  box,
  cutOut,
  disc,
  grainTile,
  makeLayer,
  poly,
  ridge,
  SHADOW,
  type Ctx,
  type Layer,
} from './paper';
import type { View } from './tall';

/** Camera offset at which floor `f` is being built. */
const camAt = (f: number): number =>
  Math.max(0, (f + 1) * C.FLOOR_H - C.CAMERA_LEAD);

/** Screen y for scenery meant to sit at `seenY` while floor `f` is built. */
const place = (f: number, seenY: number, cam: number, depth: number): number =>
  seenY + (cam - camAt(f)) * depth;

const floorAtCam = (cam: number): number =>
  cam <= 0 ? 0 : (cam + C.CAMERA_LEAD) / C.FLOOR_H - 1;

interface SkyStop {
  floor: number;
  top: string;
  bottom: string;
}

const SKY: SkyStop[] = BIOMES.map((b, i) => ({
  floor: i === 0 ? 3 : b.from + 2,
  top: b.top,
  bottom: b.bottom,
}));

interface Building {
  x: number;
  w: number;
  tone: string;
}

function skyline(
  w: number,
  h: number,
  seed: number,
  tones: string[],
  windows: string,
  minH: number,
  maxH: number,
  bw: number,
  built: Building[] = []
): Layer {
  return makeLayer(w, h, ctx => {
    const rng = createRng(seed);
    for (let x = -20; x < w; ) {
      const width = bw * (0.7 + rng() * 0.7);
      const height = minH + rng() * (maxH - minH);
      const y = h - height;
      const tone = tones[Math.floor(rng() * tones.length)];
      built.push({ x, w: width, tone });
      box(ctx, x, y, width, height + 10, tone, 2);
      const roof = rng();
      if (roof < 0.25) {
        cutOut(
          ctx,
          () =>
            poly(ctx, [
              [x + 4, y],
              [x + width / 2, y - 18],
              [x + width - 4, y],
            ]),
          tone
        );
      } else if (roof < 0.45) {
        box(ctx, x + width * 0.3, y - 12, width * 0.4, 12, tone, 1, 2);
      }
      ctx.fillStyle = windows;
      for (let wy = y + 10; wy < h - 14; wy += 17) {
        for (let wx = x + 7; wx < x + width - 10; wx += 13) {
          if (rng() < 0.75) ctx.fillRect(wx, wy, 6, 9);
        }
      }
      x += width + 3 + rng() * 10;
    }
  });
}

function waterTower(ctx: Ctx, x: number, y: number): void {
  ctx.strokeStyle = '#4a2f36';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const dx of [-13, 0, 13]) {
    ctx.moveTo(x + dx, y);
    ctx.lineTo(x + dx * 0.8, y - 20);
  }
  ctx.stroke();
  box(ctx, x - 17, y - 44, 34, 26, '#b06a4a', 3, 3);
  cutOut(
    ctx,
    () =>
      poly(ctx, [
        [x - 20, y - 43],
        [x, y - 58],
        [x + 20, y - 43],
      ]),
    '#7d4a3a'
  );
  ctx.fillStyle = 'rgba(255,240,220,0.35)';
  ctx.fillRect(x - 17, y - 34, 34, 2);
}

/** A storey's worth of the same buildings, repeated down a taller sheet. */
function shaft(
  built: readonly Building[],
  h: number,
  pane: { w: number; h: number; x: number; y: number; fill: string }
): Layer {
  return makeLayer(C.WIDTH, h, ctx => {
    const rng = createRng(61);
    for (const b of built) {
      box(ctx, b.x, -10, b.w, h + 20, b.tone, 2);
      ctx.fillStyle = pane.fill;
      for (let y = 5; y < h; y += pane.y) {
        for (let x = b.x + 8; x + pane.w < b.x + b.w - 4; x += pane.x) {
          if (rng() < 0.75) ctx.fillRect(x, y, pane.w, pane.h);
        }
      }
    }
  });
}

const FLANKS: ReadonlyArray<[number, number, number, string]> = [
  [-12, 92, 330, '#8a5a6a'],
  [86, 70, 420, '#6d5a7e'],
  [158, 56, 236, '#a06a5a'],
  [586, 60, 262, '#5f6f86'],
  [650, 82, 455, '#8a5a6a'],
  [734, 86, 350, '#6d5a7e'],
];

/** Tall neighbours either side; their roofs are the rooftop band. */
function flanks(): Layer {
  const h = 540;
  return makeLayer(C.WIDTH, h, ctx => {
    FLANKS.forEach(([x, w, height, tone], i) => {
      const y = h - height;
      box(ctx, x, y, w, height + 8, tone, 2, 5);
      box(ctx, x - 4, y - 6, w + 8, 10, '#e9cfa8', 2, 3);
      for (let wy = y + 18; wy < h - 40; wy += 30) {
        for (let wx = x + 10; wx + 14 <= x + w - 6; wx += 24) {
          ctx.fillStyle = SHADOW;
          ctx.fillRect(wx + 2, wy + 2, 13, 17);
          ctx.fillStyle = (wx + wy + i) % 5 === 0 ? '#ffd98a' : '#f3e2c4';
          ctx.fillRect(wx, wy, 13, 17);
          ctx.fillStyle = tone;
          ctx.fillRect(wx + 6, wy, 1.5, 17);
        }
      }
      if (i % 2 === 0) waterTower(ctx, x + w / 2, y - 6);
      else {
        box(ctx, x + 12, y - 30, 12, 26, '#7d4a3a', 1, 2);
        box(ctx, x + w - 26, y - 20, 16, 16, '#c8b597', 1, 2);
        ctx.strokeStyle = '#3b2b38';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + w - 18, y - 20);
        ctx.lineTo(x + w - 18, y - 46);
        ctx.moveTo(x + w - 26, y - 40);
        ctx.lineTo(x + w - 10, y - 40);
        ctx.stroke();
      }
    });
  });
}

function street(): Layer {
  const h = 190;
  // The pavement line sits 130 px down the layer.
  return makeLayer(C.WIDTH, h, ctx => {
    const ground = 130;
    const shops: Array<[number, string, string]> = [
      [6, '#c96b55', '#f3e2c4'],
      [112, '#4f8a86', '#f0b429'],
      [590, '#8d6aa0', '#f3e2c4'],
      [696, '#c9954a', '#e2534a'],
    ];
    for (const [x, wall, stripe] of shops) {
      box(ctx, x, ground - 74, 98, 74, wall, 3);
      box(ctx, x + 10, ground - 38, 30, 38, '#4a3040', 2, 2);
      box(ctx, x + 50, ground - 40, 38, 26, '#ffe8b0', 2, 2);
      for (let i = 0; i < 7; i++) {
        cutOut(
          ctx,
          () => {
            const sx = x + i * 14;
            ctx.beginPath();
            ctx.moveTo(sx, ground - 58);
            ctx.lineTo(sx + 14, ground - 58);
            ctx.lineTo(sx + 14, ground - 46);
            ctx.arc(sx + 7, ground - 46, 7, 0, Math.PI);
            ctx.closePath();
          },
          i % 2 ? stripe : '#fff4dd'
        );
      }
    }
    for (const x of [224, 566]) {
      box(ctx, x - 2, ground - 96, 5, 96, '#3b2b38', 1, 2);
      disc(ctx, x, ground - 100, 16, 'rgba(255,230,160,0.28)');
      disc(ctx, x, ground - 100, 8, '#ffe39a');
    }
    for (const x of [246, 548]) {
      box(ctx, x - 3, ground - 22, 6, 22, '#6b4a34', 1, 2);
      cutOut(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(x, ground - 36, 17, 0, Math.PI * 2);
          ctx.arc(x - 10, ground - 26, 12, 0, Math.PI * 2);
          ctx.arc(x + 11, ground - 27, 11, 0, Math.PI * 2);
        },
        '#5d9255'
      );
    }
    // Pavement and road.
    box(ctx, -10, ground, C.WIDTH + 20, 14, '#cbb597', 1, 3);
    ctx.fillStyle = '#4c4256';
    ctx.fillRect(0, ground + 14, C.WIDTH, h - ground - 14);
    ctx.fillStyle = '#f4e3c1';
    for (let x = 14; x < C.WIDTH; x += 66) {
      ctx.fillRect(x, ground + 34, 34, 5);
    }
  });
}

/** Road, near pavement and a paper park, below what a 4:3 frame shows. */
function frontage(): Layer {
  const h = 560;
  return makeLayer(C.WIDTH, h, ctx => {
    ctx.fillStyle = '#4c4256';
    ctx.fillRect(0, 0, C.WIDTH, 78);
    ctx.fillStyle = '#f4e3c1';
    for (let x = 14; x < C.WIDTH; x += 66) ctx.fillRect(x, 8, 34, 5);
    for (const [x, paint] of [
      [118, '#e2534a'],
      [560, '#f0b429'],
    ] as const) {
      box(ctx, x + 22, 22, 62, 26, paint, 10, 3);
      box(ctx, x + 32, 28, 18, 13, '#cfe4f0', 3, 0);
      box(ctx, x + 56, 28, 18, 13, '#cfe4f0', 3, 0);
      box(ctx, x, 40, 108, 24, paint, 8, 4);
      for (const wheel of [x + 24, x + 84]) {
        disc(ctx, wheel, 66, 11, '#2a1e2c');
        disc(ctx, wheel, 66, 4, '#cbb597');
      }
    }
    box(ctx, -10, 78, C.WIDTH + 20, 40, '#cbb597', 1, 3);
    ctx.fillStyle = 'rgba(60,40,50,0.25)';
    for (let x = 30; x < C.WIDTH; x += 74) ctx.fillRect(x, 80, 2, 36);
    ctx.fillStyle = '#6f9a5a';
    ctx.fillRect(0, 118, C.WIDTH, h - 118);
    const rng = createRng(83);
    for (let row = 0; row < 6; row++) {
      for (let x = 40 + (row % 2) * 66; x < C.WIDTH; x += 132) {
        const cx = x + rng() * 36 - 18;
        const cy = 160 + row * 74 + rng() * 20;
        box(ctx, cx - 3, cy, 6, 22, '#6b4a34', 1, 2);
        cutOut(
          ctx,
          () => {
            ctx.beginPath();
            ctx.arc(cx, cy - 8, 19, 0, Math.PI * 2);
            ctx.arc(cx - 12, cy + 2, 13, 0, Math.PI * 2);
            ctx.arc(cx + 13, cy + 1, 12, 0, Math.PI * 2);
          },
          row % 2 ? '#5d9255' : '#4f8250'
        );
      }
    }
  });
}

function cloud(w: number, fill: string, seed: number): Layer {
  const h = w * 0.46;
  return makeLayer(w + 12, h + 12, ctx => {
    const rng = createRng(seed);
    const puffs: Array<[number, number, number]> = [];
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      puffs.push([
        w * 0.16 + k * w * 0.68,
        h * 0.66 - Math.sin(k * Math.PI) * h * 0.2 - rng() * 6,
        h * (0.2 + Math.sin(k * Math.PI) * 0.16),
      ]);
    }
    cutOut(
      ctx,
      () => {
        ctx.beginPath();
        for (const [x, y, r] of puffs) {
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
        ctx.rect(w * 0.16, h * 0.62, w * 0.68, h * 0.24);
      },
      fill,
      4,
      6
    );
  });
}

function stormBank(): Layer {
  return makeLayer(920, 230, ctx => {
    const tones = ['#3b3f5a', '#4b506e', '#60668a'];
    tones.forEach((tone, row) => {
      const rng = createRng(31 + row);
      const base = 60 + row * 56;
      cutOut(
        ctx,
        () => {
          ctx.beginPath();
          for (let x = -20; x < 940; x += 56) {
            const r = 34 + rng() * 26;
            const y = base + rng() * 16;
            ctx.moveTo(x + r, y);
            ctx.arc(x, y, r, 0, Math.PI * 2);
          }
        },
        tone,
        0,
        8
      );
    });
  });
}

function cloudSea(): Layer {
  return makeLayer(C.WIDTH, 170, ctx => {
    ridge(ctx, C.WIDTH, 70, 34, 170, '#8fa9d6', 5);
    ridge(ctx, C.WIDTH, 104, 30, 170, '#b7cbea', 6);
    ridge(ctx, C.WIDTH, 136, 24, 170, '#e1ecfa', 7);
  });
}

function aurora(): Layer {
  return makeLayer(920, 240, ctx => {
    const colors = [
      'rgba(90,230,180,',
      'rgba(120,170,255,',
      'rgba(200,130,255,',
    ];
    colors.forEach((color, i) => {
      for (let pass = 0; pass < 3; pass++) {
        ctx.strokeStyle = `${color}${0.09 + pass * 0.05})`;
        ctx.lineWidth = 46 - pass * 17;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-20, 90 + i * 40);
        ctx.bezierCurveTo(
          200,
          10 + i * 30,
          420,
          210 - i * 20,
          640,
          80 + i * 34
        );
        ctx.bezierCurveTo(760, 20 + i * 20, 860, 130, 940, 90 + i * 30);
        ctx.stroke();
      }
    });
  });
}

function planet(): Layer {
  return makeLayer(150, 110, ctx => {
    disc(ctx, 79, 61, 34, SHADOW);
    disc(ctx, 75, 55, 34, '#e28a5f');
    ctx.save();
    ctx.beginPath();
    ctx.arc(75, 55, 34, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#f2b277';
    ctx.fillRect(30, 40, 90, 9);
    ctx.fillStyle = '#b75f58';
    ctx.fillRect(30, 62, 90, 12);
    ctx.restore();
    ctx.strokeStyle = '#f6dca4';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(75, 56, 64, 16, -0.24, -0.35, Math.PI + 0.35);
    ctx.stroke();
  });
}

function moon(): Layer {
  return makeLayer(120, 120, ctx => {
    disc(ctx, 60, 60, 52, 'rgba(255,244,214,0.12)');
    disc(ctx, 63, 65, 38, SHADOW);
    disc(ctx, 60, 60, 38, '#f6ebc9');
    for (const [x, y, r] of [
      [48, 46, 8],
      [72, 66, 11],
      [50, 76, 5],
      [74, 44, 4],
    ]) {
      disc(ctx, x, y, r, '#dccd9f');
    }
  });
}

export class Backdrop {
  private farBuilt: Building[] = [];
  private midBuilt: Building[] = [];
  private far = skyline(
    C.WIDTH,
    250,
    11,
    ['#a9a3bd', '#b7adc0'],
    'rgba(255,248,230,0.45)',
    70,
    215,
    62,
    this.farBuilt
  );
  private mid = skyline(
    C.WIDTH,
    270,
    23,
    ['#7c7398', '#8d7592', '#6f7a9c'],
    'rgba(255,232,180,0.6)',
    60,
    225,
    80,
    this.midBuilt
  );
  private flank = flanks();
  private street = street();
  /** Only the upright cabinet needs these; made the first time it does. */
  private below: {
    far: Layer;
    mid: Layer;
    flank: Layer;
    front: Layer;
  } | null = null;
  /** What the canvas shows of the world, in world y. */
  private view: View = { top: 0, bottom: C.HEIGHT };
  private clouds = [
    cloud(200, '#fff8ea', 2),
    cloud(140, '#f3ecf4', 3),
    cloud(260, '#e8eef8', 4),
  ];
  private storm = stormBank();
  private sea = cloudSea();
  private lights = aurora();
  private planet = planet();
  private moon = moon();
  private grain = grainTile();
  private stars: Array<{ x: number; y: number; r: number; phase: number }>;
  private highStars: Array<{ x: number; y: number; r: number; phase: number }>;
  private rain: Array<{ x: number; y: number; len: number }>;

  constructor() {
    const rng = createRng(404);
    this.stars = Array.from({ length: 90 }, () => ({
      x: rng() * C.WIDTH,
      y: rng() * 520,
      r: 0.8 + rng() * 1.8,
      phase: rng() * 6.3,
    }));
    this.rain = Array.from({ length: 110 }, () => ({
      x: rng() * 900,
      y: rng() * 640,
      len: 10 + rng() * 14,
    }));
    const high = createRng(405);
    this.highStars = Array.from({ length: 140 }, () => ({
      x: high() * C.WIDTH,
      y: -high() * 700,
      r: 0.8 + high() * 1.8,
      phase: high() * 6.3,
    }));
  }

  private sky(ctx: Ctx, floor: number): void {
    let i = 0;
    while (i + 2 < SKY.length && floor >= SKY[i + 1].floor) i++;
    const a = SKY[i];
    const b = SKY[i + 1];
    const t = Math.max(0, Math.min(1, (floor - a.floor) / (b.floor - a.floor)));
    const { top, bottom } = this.view;
    const g = ctx.createLinearGradient(0, top, 0, C.HEIGHT);
    g.addColorStop(0, mix(a.top, b.top, t));
    g.addColorStop(1, mix(a.bottom, b.bottom, t));
    ctx.fillStyle = g;
    ctx.fillRect(-20, top - 20, C.WIDTH + 40, bottom - top + 40);
  }

  private get tall(): boolean {
    return this.view.bottom > C.HEIGHT;
  }

  /** Tile `layer` from `from` down to `to`, or to the foot of the sheet. */
  private carry(ctx: Ctx, layer: Layer, from: number, to: number): void {
    const end = Math.min(to, this.view.bottom);
    for (let y = from; y < end; y += layer.h) blit(ctx, layer, 0, y - 1);
  }

  draw(
    ctx: Ctx,
    cam: number,
    time: number,
    wind: number,
    view: View = { top: 0, bottom: C.HEIGHT }
  ): void {
    this.view = view;
    if (this.tall && !this.below) {
      this.below = {
        far: shaft(this.farBuilt, 170, {
          w: 6,
          h: 9,
          x: 13,
          y: 17,
          fill: 'rgba(255,248,230,0.45)',
        }),
        mid: shaft(this.midBuilt, 170, {
          w: 6,
          h: 9,
          x: 13,
          y: 17,
          fill: 'rgba(255,232,180,0.6)',
        }),
        flank: shaft(
          FLANKS.map(([x, w, , tone]) => ({ x, w, tone })),
          180,
          { w: 13, h: 17, x: 24, y: 30, fill: '#f3e2c4' }
        ),
        front: frontage(),
      };
    }
    const below = this.tall ? this.below : null;
    const ground = C.GROUND_Y + cam;
    const floor = floorAtCam(cam);
    const calm = getPlayerSettings().reducedMotion;
    const t = calm ? 0 : time;
    this.sky(ctx, floor);

    // Morning sun sets as the sky turns.
    if (floor < 24) {
      const y = 140 + cam * 0.5;
      disc(ctx, 640, y, 58, 'rgba(255,236,180,0.3)');
      disc(ctx, 643, y + 5, 40, 'rgba(120,60,50,0.18)');
      disc(ctx, 640, y, 40, '#ffe3a0');
    }

    if (floor > 26) this.drawStars(ctx, floor, t);
    if (floor > 34) {
      const y = place(42, 92, cam, 0.25);
      blit(ctx, this.moon, 600, y);
      blit(ctx, this.planet, 168, place(46, 250, cam, 0.3));
      this.satellite(ctx, t, place(44, 210, cam, 0.35));
    }
    if (floor > 25) {
      ctx.save();
      ctx.globalAlpha = Math.max(
        0,
        Math.min(1, (floor - 27) / 5) * (floor > 44 ? 0.6 : 1)
      );
      const sway = Math.sin(t * 0.2) * 24;
      blit(ctx, this.lights, -60 + sway, place(34, 110, cam, 0.3));
      ctx.restore();
    }

    // Far to near: skyline, then the sea of cloud once the city is below.
    const farY = C.GROUND_Y - 220 + cam * 0.32;
    blit(ctx, this.far, 0, farY);
    if (below) this.carry(ctx, below.far, farY + this.far.h, ground);
    const midY = C.GROUND_Y - 215 + cam * 0.55;
    blit(ctx, this.mid, 0, midY);
    if (below) this.carry(ctx, below.mid, midY + this.mid.h, ground);
    this.drawClouds(ctx, cam, t, false);
    const flankY = C.GROUND_Y - 505 + cam * 0.82;
    blit(ctx, this.flank, 0, flankY);
    if (below) this.carry(ctx, below.flank, flankY + this.flank.h, ground);
    if (floor > 4 && floor < 20) this.birds(ctx, t, place(11, 210, cam, 0.7));
    if (floor > 9 && floor < 27) {
      this.hotAirBalloon(ctx, t, place(17, 250, cam, 0.6));
    }

    // Once the storm is underneath, the sea of cloud lies over it.
    const stormBelow = floor > 31;
    if (stormBelow) this.drawStorm(ctx, cam, floor, t);
    if (floor > 27) {
      const y = place(33, 450, cam, 0.3);
      if (y < view.bottom) blit(ctx, this.sea, 0, y);
      // Below the sea of cloud there is only more cloud.
      const foot = y + this.sea.h - 2;
      if (below && foot < view.bottom) {
        const g = ctx.createLinearGradient(0, foot, 0, view.bottom);
        g.addColorStop(0, '#e1ecfa');
        g.addColorStop(1, '#8fa9d6');
        ctx.fillStyle = g;
        ctx.fillRect(-20, foot, C.WIDTH + 40, view.bottom - foot + 20);
      }
    }
    if (!stormBelow) this.drawStorm(ctx, cam, floor, t);
    blit(ctx, this.street, 0, ground - 130);
    if (below && ground + 60 < view.bottom) {
      blit(ctx, below.front, 0, ground + 59);
    }
    this.drawClouds(ctx, cam, t, true);
    if (floor > 20.5 && floor < 30.5) this.drawRain(ctx, floor, t, wind);
  }

  /**
   * Looms above, closes in, then drops away underneath. A taller sheet sees
   * both ends of that, so it fades in and out.
   */
  private drawStorm(ctx: Ctx, cam: number, floor: number, t: number): void {
    if (floor <= 16 || floor >= 40) return;
    const drift = Math.sin(t * 0.12) * 40;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (floor - 16) / 3, (40 - floor) / 3);
    blit(ctx, this.storm, -60 + drift, place(24, -30, cam, 1.6));
    blit(ctx, this.storm, -70 - drift, place(19, -60, cam, 1.3));
    ctx.restore();
  }

  private drawStars(ctx: Ctx, floor: number, t: number): void {
    const alpha = Math.min(1, (floor - 26) / 12);
    ctx.fillStyle = '#fff6da';
    const stars = this.tall ? [...this.stars, ...this.highStars] : this.stars;
    for (const s of stars) {
      if (s.y < this.view.top) continue;
      const twinkle = blink(Math.sin(t * 2 + s.phase), 0.5);
      ctx.globalAlpha = alpha * (0.55 + 0.45 * twinkle);
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  private drawClouds(ctx: Ctx, cam: number, t: number, near: boolean): void {
    // [floor seen, screen y, x, sprite, depth]
    const list: ReadonlyArray<[number, number, number, number, number]> = near
      ? [
          [15, 300, 40, 0, 1.05],
          [18, 430, 590, 2, 1.1],
          [21, 250, 640, 1, 1],
        ]
      : [
          [0, 96, 120, 1, 0.12],
          [0, 130, 470, 1, 0.1],
          [13, 200, 90, 2, 0.6],
          [16, 130, 520, 0, 0.55],
          [18, 320, 300, 1, 0.5],
          [20, 200, -20, 0, 0.65],
          [33, 420, 560, 1, 0.3],
        ];
    list.forEach(([f, sy, x, sprite, depth], i) => {
      const y = place(f, sy, cam, depth);
      const layer = this.clouds[sprite];
      if (y > this.view.bottom || y < this.view.top - layer.h) return;
      const span = C.WIDTH + layer.w;
      const px =
        ((((x + t * (5 + i * 1.7)) % span) + span) % span) - layer.w * 0.5;
      blit(ctx, layer, px, y);
    });
  }

  private birds(ctx: Ctx, t: number, y: number): void {
    ctx.strokeStyle = '#3b2b48';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const x = ((t * 36 + i * 26 + 60) % 900) - 50;
      const by = y + (i % 3) * 14 + Math.sin(t * 2 + i) * 4;
      const flap = Math.sin(t * 9 + i * 2) * 4;
      ctx.moveTo(x - 8, by - flap);
      ctx.lineTo(x, by);
      ctx.lineTo(x + 8, by - flap);
    }
    ctx.stroke();
  }

  private hotAirBalloon(ctx: Ctx, t: number, y: number): void {
    const x = 690 + Math.sin(t * 0.3) * 24;
    const by = y + Math.sin(t * 0.7) * 6;
    ctx.strokeStyle = '#4a2f36';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 14, by + 22);
    ctx.lineTo(x - 7, by + 46);
    ctx.moveTo(x + 14, by + 22);
    ctx.lineTo(x + 7, by + 46);
    ctx.stroke();
    disc(ctx, x + 4, by + 5, 30, SHADOW);
    disc(ctx, x, by, 30, '#e2534a');
    ctx.fillStyle = '#fff4dd';
    ctx.beginPath();
    ctx.ellipse(x, by, 12, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    box(ctx, x - 9, by + 44, 18, 14, '#a5713f', 2, 2);
  }

  private satellite(ctx: Ctx, t: number, y: number): void {
    const x = ((t * 18 + 500) % 940) - 70;
    box(ctx, x, y, 18, 14, '#d8dbe6', 2, 2);
    for (const dx of [-30, 22]) {
      box(ctx, x + dx, y + 1, 26, 12, '#4f7fc6', 1, 2);
      ctx.fillStyle = '#d8dbe6';
      ctx.fillRect(x + dx + 12, y + 1, 1.5, 12);
    }
  }

  private drawRain(ctx: Ctx, floor: number, t: number, wind: number): void {
    const strength = Math.min(1, (floor - 20.5) / 2, (30.5 - floor) / 2);
    const slant = 0.18 + wind * 0.3;
    ctx.strokeStyle = `rgba(214,228,255,${0.42 * strength})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const { top, bottom } = this.view;
    const first = Math.floor(top / 640) * 640;
    for (const drop of this.rain) {
      const fall = ((drop.y + t * 620) % 640) - 20;
      for (let k = first; k < bottom; k += 640) {
        const y = fall + k;
        if (y < top - 30 || y > bottom) continue;
        const x = ((((drop.x + y * slant) % 900) + 900) % 900) - 50;
        ctx.moveTo(x, y);
        ctx.lineTo(x + drop.len * slant, y + drop.len);
      }
    }
    ctx.stroke();
  }

  /** Paper fibre over the finished frame. */
  drawGrain(ctx: Ctx): void {
    ctx.save();
    ctx.globalAlpha = 0.55;
    const { top, bottom } = this.view;
    for (let y = top; y < bottom; y += 256) {
      for (let x = 0; x < C.WIDTH; x += 256) blit(ctx, this.grain, x, y);
    }
    ctx.restore();
  }
}
