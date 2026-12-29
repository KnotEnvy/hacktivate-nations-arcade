// The night around the rink: sky, city across the water, the quay, floodlight
// towers and a crowd in the cold. Painted in full-view picture coordinates.

import { createRng } from '@/games/shared/fx/juice';
import type { Team } from '../content/teams';
import {
  INK,
  makeLayer,
  roundRect,
  sign,
  text,
  displayFont,
  type Ctx,
} from './kit';

const WINDOW_WARM = ['#ffe6b0', '#ffd9a0', '#cfe6ff', '#fff4dc'];

function sky(ctx: Ctx, rng: () => number): void {
  const g = ctx.createLinearGradient(0, 0, 0, 100);
  g.addColorStop(0, '#04091a');
  g.addColorStop(1, '#17294c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 800, 100);
  ctx.fillStyle = '#dfe9ff';
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.25 + rng() * 0.55;
    ctx.fillRect(rng() * 800, rng() * 46, 1.2, 1.2);
  }
  ctx.globalAlpha = 1;
}

function city(ctx: Ctx, rng: () => number): void {
  const ground = 72;
  for (const [tone, top, gap] of [
    ['#101d38', 24, 0],
    ['#0a142a', 36, 9],
  ] as const) {
    let x = -10 + gap;
    while (x < 810) {
      const w = 22 + rng() * 38;
      const h = 14 + rng() * (ground - top - 8);
      ctx.fillStyle = tone;
      ctx.fillRect(x, ground - h, w, h);
      if (rng() < 0.3) ctx.fillRect(x + w * 0.4, ground - h - 8, 3, 8);
      for (let wy = ground - h + 4; wy < ground - 4; wy += 6) {
        for (let wx = x + 3; wx < x + w - 3; wx += 6) {
          if (rng() > 0.2) continue;
          ctx.fillStyle = WINDOW_WARM[Math.floor(rng() * WINDOW_WARM.length)];
          ctx.globalAlpha = 0.45 + rng() * 0.5;
          ctx.fillRect(wx, wy, 2.2, 2.6);
          ctx.globalAlpha = 1;
        }
      }
      x += w + rng() * 7;
    }
  }
}

function water(ctx: Ctx, rng: () => number): void {
  const g = ctx.createLinearGradient(0, 70, 0, 600);
  g.addColorStop(0, '#0d1f3c');
  g.addColorStop(1, '#050c1b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 70, 800, 530);
  // City lights broken up on the harbour.
  for (let i = 0; i < 90; i++) {
    const x = rng() * 800;
    const y = 73 + rng() * 17;
    ctx.fillStyle = WINDOW_WARM[Math.floor(rng() * WINDOW_WARM.length)];
    ctx.globalAlpha = 0.1 + rng() * 0.3;
    ctx.fillRect(x, y, 2 + rng() * 9, 1.2);
  }
  ctx.globalAlpha = 1;
}

function boat(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.fillStyle = '#04080f';
  ctx.beginPath();
  ctx.moveTo(x - 18 * s, y);
  ctx.lineTo(x + 18 * s, y);
  ctx.lineTo(x + 11 * s, y + 7 * s);
  ctx.lineTo(x - 12 * s, y + 7 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - 6 * s, y - 6 * s, 11 * s, 6 * s);
  ctx.fillRect(x + 1 * s, y - 18 * s, 1.4, 12 * s);
  ctx.fillStyle = INK.lamp;
  ctx.fillRect(x - 3 * s, y - 4 * s, 3, 2.5);
  ctx.fillRect(x + 1 * s - 0.5, y - 20 * s, 2.6, 2.6);
}

function quay(ctx: Ctx, rng: () => number): void {
  // Timber decks above and below the rink.
  for (const [y, h] of [
    [90, 14],
    [546, 54],
  ] as const) {
    ctx.fillStyle = '#141a2b';
    ctx.fillRect(0, y, 800, h);
    for (let x = 0; x < 800; x += 19) {
      ctx.fillStyle = rng() < 0.5 ? '#182036' : '#121829';
      ctx.fillRect(x, y, 17.5, h);
    }
    ctx.fillStyle = '#27314c';
    ctx.fillRect(0, y, 800, 2);
  }
  // Mooring posts down both sides.
  for (const x of [9, 791]) {
    for (let y = 150; y < 540; y += 62) {
      ctx.fillStyle = '#0c1220';
      roundRect(ctx, x - 5, y, 10, 20, 3);
      ctx.fill();
      ctx.fillStyle = '#d9e2f2';
      ctx.fillRect(x - 5, y + 4, 10, 2);
    }
  }
}

/** Benches and the penalty box along the near boards. */
function benches(ctx: Ctx, home: Team, away: Team): void {
  const bench = (x: number, color: string, trim: string) => {
    ctx.fillStyle = '#0b1120';
    roundRect(ctx, x, 551, 148, 20, 5);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + 18 + i * 28, 561, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.arc(x + 18 + i * 28, 559, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  bench(190, home.primary, home.secondary);
  bench(462, away.primary, away.secondary);
  ctx.fillStyle = '#0b1120';
  roundRect(ctx, 355, 549, 90, 24, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 220, 255, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(358, 552, 84, 18);
}

export function towerPositions(): Array<[number, number]> {
  return [
    [17, 98],
    [783, 98],
    [17, 566],
    [783, 566],
  ];
}

function towers(ctx: Ctx): void {
  for (const [x, y] of towerPositions()) {
    const glow = ctx.createRadialGradient(x, y - 30, 2, x, y - 30, 52);
    glow.addColorStop(0, 'rgba(255, 244, 214, 0.75)');
    glow.addColorStop(1, 'rgba(255, 244, 214, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 52, y - 82, 104, 104);
    ctx.strokeStyle = '#2b3550';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x - 6, y + 28);
    ctx.lineTo(x, y - 24);
    ctx.lineTo(x + 6, y + 28);
    ctx.stroke();
    ctx.fillStyle = '#1a2238';
    roundRect(ctx, x - 14, y - 40, 28, 18, 3);
    ctx.fill();
    ctx.fillStyle = INK.lamp;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillRect(x - 11 + i * 8, y - 37 + j * 7, 6, 5);
      }
    }
  }
}

export function paintHarbour(home: Team, away: Team): HTMLCanvasElement | null {
  return makeLayer(800, 600, 2, ctx => {
    const rng = createRng(4211);
    sky(ctx, rng);
    city(ctx, rng);
    water(ctx, rng);
    boat(ctx, 96, 77, 0.8);
    boat(ctx, 690, 80, 0.65);
    quay(ctx, rng);
    benches(ctx, home, away);
    towers(ctx);
    // The club banner over the near quay.
    sign(ctx, 300, 576, 200, 22, { r: 6 });
    text(ctx, 'QUAYSIDE RINK', 400, 587.5, {
      font: displayFont(13, 700),
      color: INK.cream,
    });
  });
}

const SKIN = ['#e8c4a2', '#c99a74', '#8d5f43', '#f1d3b8'];
const COATS = [
  '#2f3b59',
  '#4a3550',
  '#23485a',
  '#5a3a2e',
  '#394a35',
  '#6b6f7c',
];

/** One frame of the stand: `lift` raises arms and hats for a roar. */
export function paintCrowd(
  home: Team,
  lift: 0 | 1 | 2
): HTMLCanvasElement | null {
  return makeLayer(740, 26, 2, ctx => {
    const rng = createRng(77);
    const bob = createRng(91 + lift);
    for (let row = 0; row < 2; row++) {
      for (let x = 6 + row * 5; x < 736; x += 10.5) {
        const y = 12 + row * 8 - (bob() < 0.45 ? lift * 1.6 : 0);
        const coat =
          rng() < 0.28 ? home.primary : COATS[Math.floor(rng() * COATS.length)];
        ctx.fillStyle = coat;
        ctx.beginPath();
        ctx.arc(x, y + 8, 5.6, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(x - 5.6, y + 8, 11.2, 6);
        ctx.fillStyle = SKIN[Math.floor(rng() * SKIN.length)];
        ctx.beginPath();
        ctx.arc(x, y, 3.3, 0, Math.PI * 2);
        ctx.fill();
        // Woolly hats, this being a harbour in winter.
        ctx.fillStyle = rng() < 0.4 ? home.secondary : coat;
        ctx.beginPath();
        ctx.arc(x, y - 0.6, 3.6, Math.PI, 0);
        ctx.fill();
        if (lift === 2 && bob() < 0.4) {
          ctx.strokeStyle = coat;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x - 4, y + 7);
          ctx.lineTo(x - 7, y - 3);
          ctx.moveTo(x + 4, y + 7);
          ctx.lineTo(x + 7, y - 3);
          ctx.stroke();
        }
      }
    }
  });
}

/** Lamp light shivering on the water around the quay. */
export function drawRipples(ctx: Ctx, time: number): void {
  ctx.strokeStyle = '#ffe9bd';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 26; i++) {
    const side = i % 3;
    const x =
      side === 0
        ? 30 + ((i * 97) % 740)
        : side === 1
          ? 3 + (i % 5) * 3
          : 778 + (i % 5) * 3;
    const y = side === 0 ? 76 + ((i * 7) % 13) : 140 + ((i * 53) % 400);
    const phase = Math.sin(time * 1.6 + i * 2.3);
    ctx.globalAlpha = 0.1 + Math.max(0, phase) * 0.3;
    ctx.beginPath();
    ctx.moveTo(x - 3 - phase * 2, y);
    ctx.lineTo(x + 5 + phase * 2, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
