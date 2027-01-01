// The beds: soil, plants, pests, frost cloth, glass and the two lenses.

import { markBox } from '@/games/shared/fx/comfort';
import { sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { CROPS, type CropId } from '../content/crops';
import {
  canSow,
  growthStage,
  isRipe,
  owns,
  seasonOf,
  sowingOutlook,
  underGlass,
} from '../sim/rules';
import type { Farm, Tile } from '../sim/types';
import type { Lens } from '../ui/app';
import {
  brushLine,
  dab,
  stampBlob,
  place,
  type Ctx,
} from './brush';
import { toolIcon } from './icons';
import { TILE_H, TILE_W, tileX, tileY, zoomField } from './layout';
import { INK, PALETTES, RED } from './palette';
import {
  cropSprite,
  deadSprite,
  soilSprite,
  SPRITE_H,
  SPRITE_LIFT,
  SPRITE_W,
} from './plants';
import { tuft } from './trees';

export interface FieldLook {
  lens: Lens;
  /** Crop being sown, to show which ground suits it. */
  seed: CropId | null;
  time: number;
  /** Per-tile pop after being worked, seconds left. */
  pop: Float32Array;
}

function ground(ctx: Ctx, farm: Farm, i: number, season: number): void {
  const tile = farm.tiles[i];
  const x = tileX(i);
  const y = tileY(i);
  const palette = PALETTES[season];
  if (tile.tilled) {
    const layer = soilSprite(
      season,
      tile.water > 0,
      i % 3,
      palette.soil,
      palette.soilWet
    );
    place(ctx, layer.canvas, x, y, TILE_W, TILE_H);
    return;
  }
  // Fallow grass, still waiting for the spade.
  ctx.fillStyle = i % 2 ? 'rgba(90,120,40,0.16)' : 'rgba(255,250,200,0.12)';
  ctx.fillRect(x + 4, y + 4, TILE_W - 8, TILE_H - 8);
  for (let k = 0; k < 4; k++) {
    tuft(
      ctx,
      x + 12 + ((i * 7 + k * 17) % (TILE_W - 24)),
      y + 18 + ((i * 11 + k * 13) % (TILE_H - 26)),
      7,
      palette.snow ? '#a9b8a0' : palette.grass,
      i * 5 + k
    );
  }
}

/** A corner badge: a tick where the sowing thrives, a cross where it will not. */
function outlookMark(ctx: Ctx, tile: Tile, i: number, seed: CropId): void {
  if (tile.crop) return;
  const value = sowingOutlook(tile, seed);
  const x = tileX(i) + TILE_W - 15;
  const y = tileY(i) + TILE_H - 15;
  if (value >= 0.97) {
    stampBlob(ctx, x, y, 11, 11, '#e9f3c4', 7);
    const icon = toolIcon('check');
    place(ctx, icon.canvas, x - 9, y - 9, 18, 18);
  } else if (value < 0.72) {
    stampBlob(ctx, x, y, 11, 11, '#f7d8cc', 9);
    brushLine(ctx, x - 5, y - 5, x + 5, y + 5, 3.4, RED);
    brushLine(ctx, x + 5, y - 5, x - 5, y + 5, 3.4, RED);
  }
}

function waterLens(ctx: Ctx, tile: Tile, i: number): void {
  const x = tileX(i);
  const y = tileY(i);
  ctx.fillStyle = tile.water > 0 ? 'rgba(52,120,170,0.45)' : 'rgba(240,226,190,0.78)';
  ctx.fillRect(x + 4, y + 4, TILE_W - 8, TILE_H - 8);
  if (tile.water > 0) {
    // Ripples mark wet ground for those who cannot tell the tint.
    ctx.strokeStyle = 'rgba(235,248,255,0.9)';
    ctx.lineWidth = 1.8;
    for (let k = 0; k < 3; k++) {
      const py = y + 15 + k * 16;
      ctx.beginPath();
      ctx.moveTo(x + 9, py);
      for (let px = 9; px < TILE_W - 12; px += 12) {
        ctx.quadraticCurveTo(x + px + 6, py - 5, x + px + 12, py);
      }
      ctx.stroke();
    }
  }
  const drops = Math.ceil(tile.water / 2);
  ctx.font = sansFont(22, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  stampBlob(ctx, x + TILE_W / 2, y + TILE_H / 2, 16, 14, '#fff6dd', 11);
  ctx.fillStyle = drops ? '#1f5c86' : RED;
  ctx.fillText(drops ? String(drops) : 'dry', x + TILE_W / 2, y + TILE_H / 2 + 1);
}

const NUTRIENTS = [
  { key: 'n', label: 'N', color: '#3f7d46' },
  { key: 'p', label: 'P', color: '#8a4f9a' },
  { key: 'k', label: 'K', color: '#c06a1c' },
] as const;

function soilLens(ctx: Ctx, tile: Tile, i: number): void {
  const x = tileX(i);
  const y = tileY(i);
  ctx.fillStyle = 'rgba(250,240,214,0.93)';
  ctx.fillRect(x + 3, y + 3, TILE_W - 6, TILE_H - 6);
  ctx.font = sansFont(20, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  NUTRIENTS.forEach((nutrient, k) => {
    const bx = x + 7 + k * 19;
    const value = tile.soil[nutrient.key];
    const h = (value / 100) * 30;
    ctx.fillStyle = 'rgba(61,42,34,0.14)';
    ctx.fillRect(bx, y + 6, 13, 30);
    ctx.fillStyle = value < 30 ? RED : nutrient.color;
    ctx.fillRect(bx, y + 36 - h, 13, h);
    // Each nutrient has its own grain: bars, dots, slashes.
    ctx.fillStyle = 'rgba(255,248,226,0.85)';
    for (let py = y + 34; py > y + 36 - h; py -= 6) {
      if (k === 0) ctx.fillRect(bx + 1, py, 11, 1.6);
      else if (k === 1) ctx.fillRect(bx + 5, py - 1, 3, 3);
      else {
        ctx.fillRect(bx + 2, py, 3, 3);
        ctx.fillRect(bx + 8, py - 3, 3, 3);
      }
    }
    ctx.fillStyle = value < 30 ? RED : INK;
    ctx.fillText(nutrient.label, bx + 6.5, y + 48);
  });
}

const LEAN_STEP = 2.5;

/** How far a standing crop bends: only rain and storms move the field. */
function lean(farm: Farm, i: number, time: number): number {
  const weather = farm.sky[0].w;
  const gust = weather === 'storm' ? 0.07 : weather === 'rain' ? 0.03 : 0;
  if (!gust || getPlayerSettings().reducedMotion) return 0;
  return (Math.sin(time * 2.4 + i * 0.7) + 0.5) * gust;
}

function plant(ctx: Ctx, farm: Farm, i: number, look: FieldLook): void {
  const tile = farm.tiles[i];
  if (!tile.crop) return;
  const x = tileX(i);
  const y = tileY(i) - SPRITE_LIFT;
  const layer = tile.dead
    ? deadSprite(i % 2)
    : cropSprite(tile.crop, growthStage(tile), i % 3);
  const still = getPlayerSettings().reducedMotion;
  const pop = still ? 0 : look.pop[i];
  // A thirsty plant droops: the same picture, shorter.
  const droop = !tile.dead && tile.dry > 0 ? 0.82 : 1;
  const top = y + (SPRITE_H - 6) * (1 - droop);
  const height = SPRITE_H * droop;
  const sway = tile.dead ? 0 : lean(farm, i, look.time);
  if (pop > 0) {
    const squash = Math.sin(pop * 18) * pop * 0.35;
    ctx.save();
    ctx.translate(x + SPRITE_W / 2, y + SPRITE_H - 6);
    ctx.scale(1 + squash * 0.6, (1 - squash) * droop);
    ctx.drawImage(layer.canvas, -SPRITE_W / 2, -SPRITE_H + 6, SPRITE_W, SPRITE_H);
    ctx.restore();
    return;
  }
  // Bent in a few steps only, because each is a painted copy of its own.
  const bend = Math.round((sway * SPRITE_H) / LEAN_STEP) * LEAN_STEP;
  place(ctx, layer.canvas, x, top, SPRITE_W, height, bend);
}

function badges(ctx: Ctx, farm: Farm, i: number, time: number): void {
  const tile = farm.tiles[i];
  const x = tileX(i);
  const y = tileY(i);
  const bob = getPlayerSettings().reducedMotion
    ? 0
    : Math.sin(time * 3 + i) * 2;
  if (tile.covered) {
    ctx.globalAlpha = 0.8;
    stampBlob(ctx, x + TILE_W / 2, y + TILE_H / 2 + 6, 28, 21, '#f4efe4', 13 + (i % 3));
    ctx.globalAlpha = 1;
    brushLine(ctx, x + 10, y + 36, x + 56, y + 34, 1.2, '#b8ad9a');
  }
  if (tile.dead) return;
  if (tile.pest) {
    stampBlob(ctx, x + 51, y + 13 + bob, 13, 13, '#fff6dd', 15);
    const bug = toolIcon('bug');
    place(ctx, bug.canvas, x + 40, y + 2 + bob, 22, 22);
  } else if (tile.crop && tile.water === 0 && !isRipe(tile) && !underGlass(farm, i)) {
    // Thirsty: an empty drop, outlined in red.
    const cx = x + 52;
    const cy = y + 14 + bob;
    stampBlob(ctx, cx, cy, 11, 11, '#fff6dd', 17);
    ctx.strokeStyle = tile.dry > 0 ? RED : '#2f6f96';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.quadraticCurveTo(cx + 7, cy + 2, cx + 4, cy + 5);
    ctx.quadraticCurveTo(cx, cy + 9, cx - 4, cy + 5);
    ctx.quadraticCurveTo(cx - 7, cy + 2, cx, cy - 7);
    ctx.stroke();
  } else if (isRipe(tile)) {
    // Ripe: a little burst of light.
    const cx = x + 54;
    const cy = y + 10 + bob;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI;
      brushLine(ctx, cx - Math.cos(a) * 9, cy - Math.sin(a) * 9, cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, k % 2 ? 2 : 3.2, '#fff3a8');
    }
    dab(ctx, cx, cy, 6, 6, 0, '#ffd23a');
  }
}

/** A glazed frame over the top row once the glasshouse is up. */
/** High contrast: brackets the beds in trouble, dashes the ones ready. */
function outline(ctx: Ctx, farm: Farm, i: number): void {
  const tile = farm.tiles[i];
  if (!tile.crop) return;
  const thirsty = tile.water === 0 && !isRipe(tile) && !underGlass(farm, i);
  const kind =
    tile.dead || tile.pest || thirsty
      ? 'danger'
      : isRipe(tile)
        ? 'pickup'
        : null;
  if (!kind) return;
  markBox(ctx, kind, tileX(i), tileY(i), TILE_W, TILE_H, -3);
}

function glasshouse(ctx: Ctx, farm: Farm): void {
  if (farm.upgrades.glass < 1) return;
  const cols: number[] = [];
  for (let c = 0; c < 8; c++) if (owns(farm, c)) cols.push(c);
  if (!cols.length) return;
  const x0 = tileX(cols[0]);
  const x1 = tileX(cols[cols.length - 1]) + TILE_W;
  const y = tileY(cols[0]);
  ctx.fillStyle = 'rgba(190,226,240,0.14)';
  ctx.fillRect(x0, y - 8, x1 - x0, TILE_H + 6);
  for (let x = x0; x <= x1; x += TILE_W) {
    brushLine(ctx, x, y - 8, x, y + TILE_H - 3, 3, '#f4f1e6');
    if (x < x1) {
      brushLine(ctx, x, y - 8, x + TILE_W / 2, y - 24, 3, '#f4f1e6');
      brushLine(ctx, x + TILE_W / 2, y - 24, x + TILE_W, y - 8, 3, '#f4f1e6');
      brushLine(ctx, x + 12, y + 2, x + 26, y - 6, 2, 'rgba(255,255,255,0.8)');
    }
  }
  brushLine(ctx, x0, y - 8, x1, y - 8, 3.4, '#f4f1e6');
  brushLine(ctx, x0, y + TILE_H - 3, x1, y + TILE_H - 3, 3.4, '#f4f1e6');
}

export function drawField(ctx: Ctx, farm: Farm, look: FieldLook): void {
  const season = seasonOf(farm.day);
  ctx.save();
  zoomField(ctx, farm.land);
  for (let i = 0; i < farm.tiles.length; i++) {
    if (owns(farm, i)) ground(ctx, farm, i, season);
  }
  // Rows are drawn back to front so tall plants overlap the bed behind.
  for (let i = 0; i < farm.tiles.length; i++) {
    if (!owns(farm, i)) continue;
    if (look.lens === 'none') plant(ctx, farm, i, look);
  }
  glasshouse(ctx, farm);
  for (let i = 0; i < farm.tiles.length; i++) {
    if (!owns(farm, i)) continue;
    const tile = farm.tiles[i];
    if (look.lens === 'water') waterLens(ctx, tile, i);
    else if (look.lens === 'soil') soilLens(ctx, tile, i);
    else {
      outline(ctx, farm, i);
      badges(ctx, farm, i, look.time);
      if (look.seed && canSow(farm, i, look.seed)) {
        outlookMark(ctx, tile, i, look.seed);
      }
    }
  }
  ctx.restore();
}

/** Why this tile looks as it does, for the line under the cursor. */
export function describeTile(farm: Farm, i: number): string {
  const tile = farm.tiles[i];
  if (!tile.crop) {
    const after = tile.last ? `, after ${tile.last === 'legume' ? 'beans' : tile.last}` : '';
    return `${tile.tilled ? 'Bare bed' : 'Grass'}${after}`;
  }
  const crop = CROPS[tile.crop];
  if (tile.dead) return `${crop.name}: withered`;
  if (isRipe(tile)) return `${crop.name}: ready`;
  const left = Math.ceil(crop.days - tile.age);
  const thirsty = tile.water === 0 && !underGlass(farm, i);
  return `${crop.name}: ${left} day${left === 1 ? '' : 's'}${thirsty ? ', dry' : ''}${tile.pest ? ', pests' : ''}`;
}
