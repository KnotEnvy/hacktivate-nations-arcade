// The night around the rink: a city across the water, boats at their moorings,
// the quay the ice is flooded on, floodlight towers and a crowd in the cold.
// Painted in rink coordinates; anything that moves is drawn each frame.

import { getPlayerSettings } from '@/lib/playerSettings';
import { createRng } from '@/games/shared/fx/juice';
import type { Team } from '../content/teams';
import { INK, makeLayer, roundRect, type Ctx } from './kit';
import { SCENERY } from './view';

const TAU = Math.PI * 2;
const WARM = ['#ffe6b0', '#ffd9a0', '#cfe6ff', '#fff4dc'];
/** Where the far shore meets the water, and the edges of the quay. */
const SHORE = -102;
const QUAY = { x: -60, y: -80, w: 860, h: 566 };
const CROWD = { x: 6, y: -82, w: 728, h: 60 };
const LIGHTHOUSE = { x: -104, y: -168 };

export const TOWERS: ReadonlyArray<readonly [number, number]> = [
  [-38, -46],
  [778, -46],
  [-38, 456],
  [778, 456],
];

function glow(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  rgb: string,
  alpha: number
): void {
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function sky(ctx: Ctx, rng: () => number): void {
  const g = ctx.createLinearGradient(0, SCENERY.y, 0, SHORE);
  g.addColorStop(0, '#030718');
  g.addColorStop(1, '#1c3058');
  ctx.fillStyle = g;
  ctx.fillRect(SCENERY.x, SCENERY.y, SCENERY.w, SHORE - SCENERY.y);
  ctx.fillStyle = '#dfe9ff';
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.25 + rng() * 0.55;
    ctx.fillRect(
      SCENERY.x + rng() * SCENERY.w,
      SCENERY.y + rng() * 56,
      1.2,
      1.2
    );
  }
  ctx.globalAlpha = 1;
  glow(ctx, 560, -178, 34, '222, 232, 255', 0.3);
  ctx.fillStyle = '#eef3ff';
  ctx.beginPath();
  ctx.arc(560, -178, 9, 0, TAU);
  ctx.fill();
}

function city(ctx: Ctx, rng: () => number): void {
  for (const [tone, tall, gap] of [
    ['#132244', 66, 0],
    ['#0a1530', 46, 13],
  ] as const) {
    let x = SCENERY.x - 10 + gap;
    while (x < SCENERY.x + SCENERY.w) {
      const w = 20 + rng() * 34;
      const h = 16 + rng() * (tall - 16);
      ctx.fillStyle = tone;
      ctx.fillRect(x, SHORE - h, w, h);
      if (rng() < 0.3) ctx.fillRect(x + w * 0.4, SHORE - h - 9, 3, 9);
      for (let wy = SHORE - h + 4; wy < SHORE - 4; wy += 6) {
        for (let wx = x + 3; wx < x + w - 3; wx += 6) {
          if (rng() > 0.26) continue;
          ctx.fillStyle = WARM[Math.floor(rng() * WARM.length)];
          ctx.globalAlpha = 0.5 + rng() * 0.5;
          ctx.fillRect(wx, wy, 2.4, 2.8);
          ctx.globalAlpha = 1;
        }
      }
      x += w + rng() * 8;
    }
  }
  // Harbour cranes with a red lamp at the tip.
  for (const [x, reach] of [
    [132, 52],
    [648, -46],
  ]) {
    ctx.strokeStyle = '#22355e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 9, SHORE);
    ctx.lineTo(x, SHORE - 76);
    ctx.lineTo(x + 9, SHORE);
    ctx.moveTo(x - Math.sign(reach) * 14, SHORE - 72);
    ctx.lineTo(x + reach, SHORE - 80);
    ctx.moveTo(x + reach * 0.8, SHORE - 79);
    ctx.lineTo(x + reach * 0.8, SHORE - 56);
    ctx.stroke();
    glow(ctx, x + reach, SHORE - 80, 7, '255, 90, 90', 0.9);
  }
  // The lighthouse on the end of the breakwater.
  ctx.fillStyle = '#d9e2f2';
  ctx.beginPath();
  ctx.moveTo(LIGHTHOUSE.x - 9, SHORE);
  ctx.lineTo(LIGHTHOUSE.x - 5, LIGHTHOUSE.y);
  ctx.lineTo(LIGHTHOUSE.x + 5, LIGHTHOUSE.y);
  ctx.lineTo(LIGHTHOUSE.x + 9, SHORE);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a5303f';
  ctx.fillRect(LIGHTHOUSE.x - 7, LIGHTHOUSE.y + 18, 14, 10);
  ctx.fillRect(LIGHTHOUSE.x - 8, LIGHTHOUSE.y + 42, 16, 10);
  glow(ctx, LIGHTHOUSE.x, LIGHTHOUSE.y - 4, 20, '255, 244, 200', 0.95);
}

function water(ctx: Ctx, rng: () => number): void {
  const bottom = SCENERY.y + SCENERY.h;
  const g = ctx.createLinearGradient(0, SHORE, 0, bottom);
  g.addColorStop(0, '#14345c');
  g.addColorStop(0.45, '#0a2142');
  g.addColorStop(1, '#061329');
  ctx.fillStyle = g;
  ctx.fillRect(SCENERY.x, SHORE, SCENERY.w, bottom - SHORE);
  // City lights broken up on the harbour.
  for (let i = 0; i < 240; i++) {
    const x = SCENERY.x + rng() * SCENERY.w;
    const y = SHORE + 2 + rng() * rng() * 46;
    ctx.fillStyle = WARM[Math.floor(rng() * WARM.length)];
    ctx.globalAlpha = 0.14 + rng() * 0.34;
    ctx.fillRect(x, y, 2 + rng() * 9, 1.3);
  }
  // Long columns of light down the sides, under the towers.
  for (const [tx, ty] of TOWERS) {
    const x = tx + (tx < 0 ? -58 : 58);
    for (let k = 0; k < 22; k++) {
      ctx.fillStyle = '#ffe9bd';
      ctx.globalAlpha = 0.34 * (1 - k / 22);
      const w = 8 + rng() * 22;
      ctx.fillRect(x - w / 2 + (rng() - 0.5) * 9, ty - 20 + k * 6, w, 1.6);
    }
  }
  ctx.globalAlpha = 1;
}

function quay(ctx: Ctx, rng: () => number): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, QUAY.x - 2, QUAY.y + 8, QUAY.w + 4, QUAY.h, 46);
  ctx.fill();
  ctx.save();
  roundRect(ctx, QUAY.x, QUAY.y, QUAY.w, QUAY.h, 42);
  ctx.clip();
  ctx.fillStyle = '#1b2236';
  ctx.fillRect(QUAY.x, QUAY.y, QUAY.w, QUAY.h);
  for (let x = QUAY.x; x < QUAY.x + QUAY.w; x += 17) {
    ctx.fillStyle = rng() < 0.5 ? '#222a42' : '#171e31';
    ctx.fillRect(x, QUAY.y, 15.6, QUAY.h);
  }
  // Warm spill from the lamps along the sides.
  for (const x of [QUAY.x + 20, QUAY.x + QUAY.w - 20]) {
    for (const y of [70, 212, 354]) glow(ctx, x, y, 44, '255, 204, 132', 0.3);
  }
  ctx.restore();
  ctx.strokeStyle = '#46557c';
  ctx.lineWidth = 3;
  roundRect(ctx, QUAY.x, QUAY.y, QUAY.w, QUAY.h, 42);
  ctx.stroke();

  // Shovelled snow banked against the boards.
  for (let i = 0; i < 150; i++) {
    const side = i % 3;
    const x =
      side === 0
        ? -24 - rng() * 9
        : side === 1
          ? 764 + rng() * 9
          : 40 + rng() * 120 + (i % 2) * 540;
    const y = side === 2 ? 446 + rng() * 8 : 62 + rng() * 300;
    ctx.fillStyle = rng() < 0.5 ? '#aac0de' : '#c9d9ee';
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rng() * 6, 3 + rng() * 4, rng() * 3, 0, TAU);
    ctx.fill();
  }

  // Bollards along the edge and lamps on short posts.
  for (const x of [QUAY.x + 9, QUAY.x + QUAY.w - 9]) {
    for (let y = -14; y < 440; y += 52) {
      ctx.fillStyle = '#090e1a';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#8795b8';
      ctx.beginPath();
      ctx.arc(x - 1, y - 1, 2.6, 0, TAU);
      ctx.fill();
    }
    for (const y of [70, 212, 354]) {
      glow(ctx, x + (x < 0 ? 11 : -11), y, 12, '255, 220, 150', 0.95);
    }
  }
}

/** Bleachers on the far side; the crowd stands on them. */
function stands(ctx: Ctx): void {
  for (let i = 0; i < 3; i++) {
    const y = CROWD.y + 12 + i * 17;
    ctx.fillStyle = i % 2 ? '#2b3452' : '#333d5f';
    ctx.fillRect(CROWD.x, y, CROWD.w, 17);
    ctx.fillStyle = '#4b5880';
    ctx.fillRect(CROWD.x, y, CROWD.w, 1.6);
  }
}

/** Benches and the penalty box along the near boards. */
function benches(ctx: Ctx, home: Team, away: Team): void {
  const bench = (x: number, color: string, trim: string) => {
    ctx.fillStyle = '#0b1120';
    roundRect(ctx, x, 447, 150, 27, 6);
    ctx.fill();
    ctx.fillStyle = '#3a4568';
    ctx.fillRect(x + 6, 468, 138, 3);
    for (let i = 0; i < 4; i++) {
      const px = x + 22 + i * 35;
      ctx.fillStyle = INK.outline;
      ctx.beginPath();
      ctx.ellipse(px, 460, 13, 9, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(px, 460, 11.4, 7.6, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.arc(px, 456, 5.6, 0, TAU);
      ctx.fill();
    }
  };
  bench(160, home.primary, home.secondary);
  bench(430, away.primary, away.secondary);
  ctx.fillStyle = '#0b1120';
  roundRect(ctx, 323, 444, 94, 30, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 220, 255, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(327, 448, 86, 22);
}

function towers(ctx: Ctx): void {
  for (const [x, y] of TOWERS) {
    glow(ctx, x, y - 34, 74, '255, 244, 214', 0.6);
    ctx.strokeStyle = '#4a5880';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 8, y + 24);
    ctx.lineTo(x, y - 28);
    ctx.lineTo(x + 8, y + 24);
    ctx.moveTo(x - 5, y + 4);
    ctx.lineTo(x + 5, y - 6);
    ctx.stroke();
    ctx.fillStyle = '#1a2238';
    roundRect(ctx, x - 17, y - 46, 34, 21, 3);
    ctx.fill();
    ctx.fillStyle = INK.lamp;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillRect(x - 14.5 + i * 7.6, y - 43 + j * 8.4, 6, 6.4);
      }
    }
  }
}

/** Festoon bulbs sagging between posts over the stand. */
function festoon(ctx: Ctx): void {
  for (let span = 0; span < 4; span++) {
    const x0 = CROWD.x + span * (CROWD.w / 4);
    const x1 = x0 + CROWD.w / 4;
    ctx.strokeStyle = 'rgba(190, 200, 230, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x0, -84);
    ctx.quadraticCurveTo((x0 + x1) / 2, -68, x1, -84);
    ctx.stroke();
    for (let i = 1; i < 9; i++) {
      const t = i / 9;
      const x = x0 + (x1 - x0) * t;
      const y = -84 + 32 * t * (1 - t);
      glow(ctx, x, y, 5, i % 2 ? '255, 214, 140' : '255, 238, 200', 0.95);
    }
  }
}

export function paintHarbour(home: Team, away: Team): HTMLCanvasElement | null {
  return makeLayer(SCENERY.w, SCENERY.h, 1.5, ctx => {
    ctx.translate(-SCENERY.x, -SCENERY.y);
    const rng = createRng(4211);
    sky(ctx, rng);
    water(ctx, rng);
    city(ctx, rng);
    quay(ctx, rng);
    stands(ctx);
    benches(ctx, home, away);
    towers(ctx);
  });
}

export function drawHarbour(ctx: Ctx, layer: HTMLCanvasElement | null): void {
  if (layer) {
    ctx.drawImage(layer, SCENERY.x, SCENERY.y, SCENERY.w, SCENERY.h);
  }
}

const SKIN = ['#e8c4a2', '#c99a74', '#8d5f43', '#f1d3b8'];
const COATS = [
  '#4a5d8f',
  '#76508a',
  '#2f7285',
  '#8a543c',
  '#56733f',
  '#9298a8',
  '#b0454f',
];

/** One frame of the stand: `lift` gets them off their seats. */
export function paintCrowd(
  home: Team,
  lift: 0 | 1 | 2
): HTMLCanvasElement | null {
  return makeLayer(CROWD.w, CROWD.h, 2, ctx => {
    const rng = createRng(77);
    const bob = createRng(91 + lift);
    for (let row = 0; row < 3; row++) {
      for (let x = 9 + (row % 2) * 7; x < CROWD.w - 8; x += 14.5) {
        const up = bob() < 0.55 ? lift * 2.4 : 0;
        const px = x + (rng() - 0.5) * 4;
        const y = 16 + row * 16 - up + (rng() - 0.5) * 3.5;
        // Stairs and the odd empty seat break up the rows.
        if (Math.abs((x % 182) - 91) < 6 || rng() < 0.05) continue;
        const coat =
          rng() < 0.32 ? home.primary : COATS[Math.floor(rng() * COATS.length)];
        ctx.fillStyle = INK.outline;
        ctx.beginPath();
        ctx.arc(px, y + 9, 7.6, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = coat;
        ctx.beginPath();
        ctx.arc(px, y + 9.4, 6.4, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(px - 6.4, y + 9, 12.8, 6);
        ctx.fillStyle = SKIN[Math.floor(rng() * SKIN.length)];
        ctx.beginPath();
        ctx.arc(px, y, 4.1, 0, TAU);
        ctx.fill();
        // Woolly hats with bobbles, this being a harbour in winter.
        ctx.fillStyle = rng() < 0.4 ? home.secondary : coat;
        ctx.beginPath();
        ctx.arc(px, y - 0.8, 4.5, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, y - 5.6, 1.7, 0, TAU);
        ctx.fill();
        // A scarf in the home colour.
        if (rng() < 0.22) {
          ctx.fillStyle = home.secondary;
          ctx.fillRect(px - 4, y + 3.4, 8, 2.4);
        }
        if (lift === 2 && bob() < 0.45) {
          ctx.strokeStyle = coat;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(px - 5, y + 8);
          ctx.lineTo(px - 8, y - 6);
          ctx.moveTo(px + 5, y + 8);
          ctx.lineTo(px + 8, y - 6);
          ctx.stroke();
        }
      }
    }
    // Night in the stand: the back rows fall away, the front catches the rink.
    ctx.globalCompositeOperation = 'source-atop';
    const dusk = ctx.createLinearGradient(0, 0, 0, CROWD.h);
    dusk.addColorStop(0, 'rgba(7, 13, 34, 0.74)');
    dusk.addColorStop(0.6, 'rgba(10, 18, 44, 0.46)');
    dusk.addColorStop(1, 'rgba(12, 24, 56, 0.2)');
    ctx.fillStyle = dusk;
    ctx.fillRect(0, 0, CROWD.w, CROWD.h);
    ctx.globalCompositeOperation = 'source-over';
  });
}

/** The crowd frame, with phones flashing when there is something to see. */
export function drawCrowd(
  ctx: Ctx,
  image: HTMLCanvasElement | null,
  time: number,
  roaring: boolean
): void {
  if (image) ctx.drawImage(image, CROWD.x, CROWD.y, CROWD.w, CROWD.h);
  const { flashes: wanted, reducedMotion } = getPlayerSettings();
  // Cameras in the crowd are flashes like any other.
  const flashes = !wanted || reducedMotion ? 0 : roaring ? 9 : 2;
  const beat = Math.floor(time * 7);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < flashes; i++) {
    // A cheap hash, so each beat lights different seats.
    const n = (beat * 97 + i * 211) % 691;
    if (!roaring && n % 5) continue;
    const x = CROWD.x + 14 + ((n * 53) % (CROWD.w - 28));
    const y = CROWD.y + 16 + ((n * 7) % 3) * 16;
    ctx.fillRect(x - 1.6, y - 0.6, 3.2, 1.2);
    ctx.fillRect(x - 0.6, y - 1.6, 1.2, 3.2);
  }
}

const boat = (
  ctx: Ctx,
  x: number,
  y: number,
  size: number,
  hull: string,
  tilt: number
): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(size, size);
  ctx.fillStyle = 'rgba(3, 10, 24, 0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 9, 24, 4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.lineTo(23, 0);
  ctx.lineTo(14, 9);
  ctx.lineTo(-16, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8edf7';
  ctx.fillRect(-20, -1.6, 41, 2);
  ctx.fillRect(-9, -9, 15, 8);
  ctx.fillStyle = INK.lamp;
  ctx.fillRect(-6, -7, 3.4, 3.4);
  ctx.fillRect(0, -7, 3.4, 3.4);
  ctx.strokeStyle = '#aab6d2';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(9, -1);
  ctx.lineTo(9, -24);
  ctx.stroke();
  ctx.fillStyle = INK.lamp;
  ctx.fillRect(7.6, -27, 3, 3);
  ctx.restore();
};

const MOORINGS: ReadonlyArray<readonly [number, number, number, string]> = [
  [-96, 76, 1.05, '#8c2f3d'],
  [-92, 288, 0.9, '#22507a'],
  [838, 140, 0.95, '#2d6b58'],
  [842, 372, 1.1, '#8c5a24'],
  [96, 516, 1, '#22507a'],
  [612, 520, 0.9, '#8c2f3d'],
];

const BUOYS: ReadonlyArray<readonly [number, number, string]> = [
  [-118, 176, '#ff6b6b'],
  [-122, 424, '#6bf0a0'],
  [868, 262, '#6bf0a0'],
  [864, 30, '#ff6b6b'],
  [280, 522, '#ff6b6b'],
  [470, 526, '#6bf0a0'],
];

/** Boats riding, the ferry crossing, ripples and the lighthouse beam. */
export function drawHarbourLife(ctx: Ctx, time: number): void {
  // Ripples catching the light, all round the quay.
  ctx.strokeStyle = '#ffe9bd';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 46; i++) {
    const where = i % 4;
    const x =
      where === 0
        ? SCENERY.x + 20 + ((i * 97) % (SCENERY.w - 40))
        : where === 1
          ? -132 + ((i * 29) % 58)
          : where === 2
            ? 814 + ((i * 31) % 58)
            : -20 + ((i * 89) % 780);
    const y =
      where === 0
        ? SHORE + 5 + ((i * 7) % 15)
        : where === 3
          ? 496 + ((i * 11) % 34)
          : -40 + ((i * 53) % 500);
    const phase = Math.sin(time * 1.7 + i * 2.3);
    ctx.globalAlpha = 0.08 + Math.max(0, phase) * 0.4;
    ctx.beginPath();
    ctx.moveTo(x - 4 - phase * 3, y);
    ctx.lineTo(x + 5 + phase * 3, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Each mooring's cabin light, broken up on the water under it.
  ctx.fillStyle = INK.lamp;
  MOORINGS.forEach(([x, y, size], i) => {
    for (let k = 0; k < 6; k++) {
      const sway = Math.sin(time * 2.1 + k * 1.3 + i) * (1.5 + k * 0.7);
      const w = (13 - k * 1.5) * size;
      ctx.globalAlpha = 0.5 - k * 0.07;
      ctx.fillRect(x - w / 2 + sway, y + 14 + k * 5.5, w, 1.8);
    }
  });
  // Channel buoys, winking red and green.
  BUOYS.forEach(([x, y, hull], i) => {
    const bob = Math.sin(time * 1.4 + i * 1.9) * 1.6;
    const lit = (time * 0.8 + i * 0.37) % 1 < 0.45;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0a1226';
    ctx.fillRect(x - 4, y + bob, 8, 7);
    ctx.fillStyle = hull;
    if (lit) {
      ctx.beginPath();
      ctx.arc(x, y - 3 + bob, 3.2, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.arc(x, y - 3 + bob, 11, 0, TAU);
      ctx.fill();
      ctx.fillRect(x - 3, y + 11, 6, 2);
      ctx.fillRect(x - 1.5, y + 17, 3, 2);
    } else {
      ctx.fillRect(x - 2, y - 2 + bob, 4, 3);
    }
  });
  ctx.globalAlpha = 1;

  MOORINGS.forEach(([x, y, size, hull], i) => {
    boat(
      ctx,
      x,
      y + Math.sin(time * 1.1 + i * 2) * 1.8,
      size,
      hull,
      Math.sin(time * 0.8 + i) * 0.035
    );
  });

  // The late ferry, lit from end to end.
  const x = ((time * 13 + 260) % 1200) - 220;
  ctx.fillStyle = '#0a1226';
  ctx.fillRect(x - 34, -97, 68, 9);
  ctx.fillStyle = '#dbe4f4';
  ctx.fillRect(x - 24, -103, 48, 6);
  ctx.fillStyle = '#ffd98c';
  for (let i = 0; i < 8; i++) ctx.fillRect(x - 21 + i * 5.6, -101.6, 3.2, 2.8);
  ctx.globalAlpha = 0.3;
  ctx.fillRect(x - 26, -86, 52, 1.4);
  ctx.globalAlpha = 1;

  const a = time * 0.9;
  ctx.fillStyle = 'rgba(255, 244, 200, 0.12)';
  ctx.beginPath();
  ctx.moveTo(LIGHTHOUSE.x, LIGHTHOUSE.y - 4);
  ctx.arc(LIGHTHOUSE.x, LIGHTHOUSE.y - 4, 146, a - 0.1, a + 0.1);
  ctx.closePath();
  ctx.fill();
}

/** The festoon, drawn over the crowd it hangs above. */
export function paintFestoon(): HTMLCanvasElement | null {
  return makeLayer(CROWD.w, 30, 2, ctx => {
    ctx.translate(-CROWD.x, 90);
    festoon(ctx);
  });
}

export function drawFestoon(ctx: Ctx, layer: HTMLCanvasElement | null): void {
  if (layer) ctx.drawImage(layer, CROWD.x, -90, CROWD.w, 30);
}
