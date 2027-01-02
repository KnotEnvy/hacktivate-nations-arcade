// Weather you can feel: rain, snow, falling leaves, heat, frost and lightning.

import { screenFlash } from '@/games/shared/fx/comfort';
import { flashAlpha } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Weather } from '../sim/types';
import {
  blit,
  brushLine,
  dab,
  makeLayer,
  stampBlob,
  type Ctx,
  type Layer,
} from './brush';

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

function rain(ctx: Ctx, time: number, heavy: boolean, h: number): void {
  // As thick on a long screen as on the 4:3 one.
  const count = Math.round(((heavy ? 170 : 100) * (h + 138)) / 640);
  const fall = h + 138;
  ctx.strokeStyle = 'rgba(214,236,255,0.62)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  const slant = heavy ? 9 : 4;
  for (let i = 0; i < count; i++) {
    const speed = 520 + hash(i) * 180;
    const y = (hash(i + 3) * fall + time * speed) % fall;
    const x = (hash(i + 7) * 860 - (y / fall) * slant * 6 + 860) % 860 - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - slant * 0.5, y + 12);
  }
  ctx.stroke();
  // Little rings where drops land.
  ctx.strokeStyle = 'rgba(232,246,255,0.7)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const k = (time * 2.2 + hash(i + 11)) % 1;
    const step = Math.floor(time * 2.2 + hash(i + 11));
    const x = hash(i * 13 + step) * 800;
    const y = 190 + hash(i * 17 + step) * (h - 202);
    ctx.globalAlpha = 1 - k;
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + k * 7, 1 + k * 2.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function flakes(ctx: Ctx, time: number, h: number): void {
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  const fall = h + 118;
  for (let i = 0; i < (90 * fall) / 620; i++) {
    const y = (hash(i) * fall + time * (22 + hash(i + 1) * 30)) % fall;
    const x = (hash(i + 2) * 820 + Math.sin(time * 0.8 + i) * 18) % 820;
    const r = 1.4 + hash(i + 4) * 2.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drifting(
  ctx: Ctx,
  time: number,
  colors: readonly string[],
  count: number,
  h: number
): void {
  const fall = h + 58;
  for (let i = 0; i < (count * fall) / 560; i++) {
    const y = ((hash(i + 20) * fall + time * (20 + hash(i) * 22)) % fall) + 40;
    const x =
      (hash(i + 21) * 900 + time * 16 + Math.sin(time * 1.1 + i) * 30) % 900 - 40;
    dab(ctx, x, y, 8, 4.6, time * 1.6 + i, colors[i % colors.length], 0.92);
  }
}

/** Soft cloud shadows sliding over the ground. */
function shadows(ctx: Ctx, time: number, dark: number, h: number): void {
  ctx.fillStyle = `rgba(40,52,84,${dark})`;
  for (let i = 0; i < 3; i++) {
    const x = ((time * 9 + i * 340) % 1100) - 150;
    ctx.beginPath();
    ctx.ellipse(x, (h / 502) * (250 + i * 90), 150, 56, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

let shade: Layer | null = null;

/** A soft patch of shade, painted once and stamped wherever a cloud is. */
function cloudShade(): Layer {
  if (shade) return shade;
  shade = makeLayer(320, 150, 1);
  const { ctx } = shade;
  ctx.translate(160, 75);
  ctx.scale(160, 75);
  const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  soft.addColorStop(0, 'rgba(30,48,90,0.22)');
  soft.addColorStop(0.65, 'rgba(30,48,90,0.14)');
  soft.addColorStop(1, 'rgba(30,48,90,0)');
  ctx.fillStyle = soft;
  ctx.fillRect(-1, -1, 2, 2);
  return shade;
}

/** Two small clouds go over, and their shade crosses the beds. */
function passing(ctx: Ctx, time: number, h: number): void {
  const layer = cloudShade();
  for (let i = 0; i < 2; i++) {
    const x = ((time * 17 + i * 590) % 1180) - 340;
    blit(ctx, layer, x, h * (0.22 + i * 0.4));
  }
}

export interface Storm {
  /** Seconds left of the current flash. */
  flash: number;
}

export function drawWeather(
  ctx: Ctx,
  weather: Weather,
  season: number,
  time: number,
  storm: Storm,
  /** Where the sky's part of the screen ends: the top of the tool shelf. */
  h = 502
): void {
  const still = getPlayerSettings().reducedMotion;
  const t = still ? 0 : time;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 800, h);
  ctx.clip();
  if (weather === 'cloud') {
    ctx.fillStyle = 'rgba(110,126,156,0.12)';
    ctx.fillRect(0, 0, 800, h);
    shadows(ctx, t, 0.09, h);
  } else if (weather === 'rain') {
    ctx.fillStyle = 'rgba(52,70,112,0.22)';
    ctx.fillRect(0, 0, 800, h);
    rain(ctx, t, false, h);
  } else if (weather === 'storm') {
    ctx.fillStyle = 'rgba(30,38,70,0.38)';
    ctx.fillRect(0, 0, 800, h);
    shadows(ctx, t * 3, 0.15, h);
    rain(ctx, t, true, h);
    // Lightning, sheet and bolt alike, is left out with flashes off.
    if (screenFlash(storm.flash) > 0) {
      ctx.fillStyle = `rgba(240,246,255,${flashAlpha(storm.flash * 3)})`;
      ctx.fillRect(0, 0, 800, h);
      let x = 560;
      let y = 62;
      for (let i = 0; i < 6; i++) {
        const nx = x + (hash(i + 40) - 0.5) * 36;
        brushLine(ctx, x, y, nx, y + 18, 3, '#fffbe0');
        x = nx;
        y += 18;
      }
    }
  } else if (weather === 'snow') {
    ctx.fillStyle = 'rgba(170,190,224,0.16)';
    ctx.fillRect(0, 0, 800, h);
    flakes(ctx, t, h);
  } else if (weather === 'heat') {
    ctx.fillStyle = 'rgba(255,150,40,0.13)';
    ctx.fillRect(0, 0, 800, h);
    ctx.strokeStyle = 'rgba(255,244,200,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const x = 90 + i * 78;
      const rise = (t * 18 + i * 37) % 90;
      ctx.globalAlpha = 1 - rise / 90;
      ctx.beginPath();
      ctx.moveTo(x, 300 + hash(i) * 150 - rise);
      ctx.bezierCurveTo(
        x + 7,
        290 + hash(i) * 150 - rise,
        x - 7,
        280 + hash(i) * 150 - rise,
        x,
        270 + hash(i) * 150 - rise
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (weather === 'frost') {
    ctx.fillStyle = 'rgba(190,218,255,0.2)';
    ctx.fillRect(0, 0, 800, h);
    for (let i = 0; i < 70; i++) {
      const x = hash(i + 50) * 800;
      const y = 180 + hash(i + 51) * (h - 187);
      const k = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.4 + i));
      ctx.globalAlpha = k;
      brushLine(ctx, x - 3, y, x + 3, y, 1.2, '#ffffff');
      brushLine(ctx, x, y - 3, x, y + 3, 1.2, '#ffffff');
    }
    ctx.globalAlpha = 1;
  } else if (!still) {
    passing(ctx, t, h);
    // Fair weather still has the season in the air.
    if (season === 0) drifting(ctx, t, ['#ffd6e0', '#fff0f4'], 14, h);
    else if (season === 2) {
      drifting(ctx, t, ['#d4622c', '#e7b539', '#b23f2a'], 16, h);
    }
  }
  if (season === 2 && weather === 'cloud' && !still) {
    drifting(ctx, t, ['#d4622c', '#e7b539'], 10, h);
  }
  ctx.restore();
}

/** Dusk, a starry night, then dawn: how one day becomes the next. */
export function drawNight(ctx: Ctx, progress: number, h = 502): void {
  // 0 -> 1: dark peaks in the middle.
  const dark = Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI);
  if (dark <= 0) return;
  const { flashes, reducedMotion } = getPlayerSettings();
  // Days run quickly on fast forward, so with flashes off night barely dims.
  const deep = flashes ? 0.72 : 0.25;
  ctx.save();
  ctx.fillStyle = `rgba(20,24,62,${dark * deep})`;
  ctx.fillRect(0, 0, 800, h);
  ctx.globalAlpha = dark;
  for (let i = 0; i < 40; i++) {
    dab(ctx, hash(i + 60) * 800, 70 + hash(i + 61) * 90, 2.6, 2.6, 0, '#fff6c8');
  }
  // The moon holds its place with Reduce motion on.
  const x = 120 + (reducedMotion ? 0.5 : progress) * 540;
  const y = 130 - (reducedMotion ? 1 : dark) * 40;
  stampBlob(ctx, x, y, 17, 17, '#fbeeb4', 90, { wobble: 0.03, rim: null });
  dab(ctx, x + 6, y - 5, 26, 26, 0, 'rgba(20,24,62,0.85)');
  ctx.restore();
}
