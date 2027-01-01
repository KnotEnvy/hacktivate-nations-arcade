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
import { TILE_H, TILE_W, type Rect } from './layout';
import { stageFor, type Stage } from './stage';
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

/** A bed in its own units: 66 × 62 on the 4:3 picture, longer on a tall one. */
interface Bed {
  w: number;
  h: number;
}

/** Paint in the units of one bed, from its top left corner. */
function inBed(
  ctx: Ctx,
  rect: Rect,
  zoom: number,
  paint: (bed: Bed) => void
): void {
  ctx.save();
  ctx.translate(rect.x, rect.y);
  ctx.scale(zoom, zoom);
  paint({ w: rect.w / zoom, h: rect.h / zoom });
  ctx.restore();
}

function ground(
  ctx: Ctx,
  farm: Farm,
  i: number,
  season: number,
  bed: Bed
): void {
  const tile = farm.tiles[i];
  const palette = PALETTES[season];
  if (tile.tilled) {
    const layer = soilSprite(
      season,
      tile.water > 0,
      i % 3,
      palette.soil,
      palette.soilWet
    );
    place(ctx, layer.canvas, 0, 0, bed.w, bed.h);
    return;
  }
  // Fallow grass, still waiting for the spade.
  ctx.fillStyle = i % 2 ? 'rgba(90,120,40,0.16)' : 'rgba(255,250,200,0.12)';
  ctx.fillRect(4, 4, bed.w - 8, bed.h - 8);
  for (let k = 0; k < 4; k++) {
    tuft(
      ctx,
      12 + ((i * 7 + k * 17) % (bed.w - 24)),
      18 + ((i * 11 + k * 13) % (bed.h - 26)),
      7,
      palette.snow ? '#a9b8a0' : palette.grass,
      i * 5 + k
    );
  }
}

/** A corner badge: a tick where the sowing thrives, a cross where it will not. */
function outlookMark(ctx: Ctx, tile: Tile, seed: CropId, bed: Bed): void {
  if (tile.crop) return;
  const value = sowingOutlook(tile, seed);
  const x = bed.w - 15;
  const y = bed.h - 15;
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

function waterLens(ctx: Ctx, tile: Tile, bed: Bed): void {
  ctx.fillStyle = tile.water > 0 ? 'rgba(52,120,170,0.45)' : 'rgba(240,226,190,0.78)';
  ctx.fillRect(4, 4, bed.w - 8, bed.h - 8);
  // The picture of the reading, in the middle of the bed.
  const x = (bed.w - TILE_W) / 2;
  const y = (bed.h - TILE_H) / 2;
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

/**
 * A small card of bars at the head of the bed, thin enough that the soil and
 * whatever is growing there can still be seen.
 */
function soilLens(ctx: Ctx, tile: Tile, bed: Bed): void {
  const x = (bed.w - 64) / 2;
  const y = 2;
  ctx.fillStyle = 'rgba(250,240,214,0.6)';
  ctx.fillRect(x, y, 64, 37);
  ctx.font = sansFont(20, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  NUTRIENTS.forEach((nutrient, k) => {
    const bx = x + 2 + k * 21;
    const value = tile.soil[nutrient.key];
    const h = (value / 100) * 14;
    ctx.fillStyle = 'rgba(61,42,34,0.18)';
    ctx.fillRect(bx, y + 2, 18, 14);
    ctx.fillStyle = value < 30 ? RED : nutrient.color;
    ctx.fillRect(bx, y + 16 - h, 18, h);
    // Each nutrient has its own grain: bars, dots, slashes.
    ctx.fillStyle = 'rgba(255,248,226,0.85)';
    for (let py = y + 14; py > y + 16 - h; py -= 5) {
      if (k === 0) ctx.fillRect(bx + 1, py, 16, 1.4);
      else if (k === 1) ctx.fillRect(bx + 7.5, py - 1, 3, 3);
      else {
        ctx.fillRect(bx + 4, py, 3, 3);
        ctx.fillRect(bx + 11, py - 2, 3, 3);
      }
    }
    ctx.fillStyle = value < 30 ? RED : INK;
    ctx.fillText(nutrient.label, bx + 9, y + 27);
  });
}

const LEAN_STEP = 2.5;

/** How hard the weather bends standing crops: only rain and storms do. */
function gustOf(farm: Farm): number {
  const weather = farm.sky[0].w;
  const gust = weather === 'storm' ? 0.07 : weather === 'rain' ? 0.03 : 0;
  return getPlayerSettings().reducedMotion ? 0 : gust;
}

/** On a fair day a breeze crosses the field now and then. */
const BREEZE_EVERY = 6.5;
/** Columns a second. */
const BREEZE_SPEED = 5;

/** The column the breeze has reached, past the last one while the air is still. */
export const breezeAt = (time: number): number =>
  (time % BREEZE_EVERY) * BREEZE_SPEED - 1;

/**
 * While a breeze is anywhere over the field every living plant is drawn live.
 * Going column by column would repaint the whole kept picture at each one.
 */
const breezing = (time: number): boolean => {
  const at = breezeAt(time);
  return at > 0 && at < 7 + 1.6;
};

/** How far the passing breeze bends this bed: a column at a time. */
function breeze(i: number, time: number): number {
  const behind = breezeAt(time) - (i % 8);
  return behind > 0 && behind < 1.6 ? Math.sin((behind / 1.6) * Math.PI) * 0.09 : 0;
}

function lean(farm: Farm, i: number, time: number): number {
  if (getPlayerSettings().reducedMotion) return 0;
  const gust = gustOf(farm);
  return gust ? (Math.sin(time * 2.4 + i * 0.7) + 0.5) * gust : breeze(i, time);
}

/** Whether this bed's plant is on the move, and so cannot be kept painted. */
function moving(farm: Farm, i: number, look: FieldLook): boolean {
  if (getPlayerSettings().reducedMotion) return false;
  if (look.pop[i] > 0 || gustOf(farm) > 0) return true;
  const tile = farm.tiles[i];
  return !!tile.crop && !tile.dead && breezing(look.time);
}

/**
 * Everything the still part of the field is painted from. While this reads the
 * same, the picture made from it can be used again.
 */
export function stillKey(farm: Farm, look: FieldLook): string {
  let key = `${seasonOf(farm.day)}:${farm.land}:${farm.upgrades.glass}:${look.lens}:${gustOf(farm)}`;
  for (let i = 0; i < farm.tiles.length; i++) {
    if (!owns(farm, i)) continue;
    const tile = farm.tiles[i];
    key += tile.tilled ? (tile.water > 0 ? '|w' : '|t') : '|g';
    if (!tile.crop) continue;
    key += `${tile.crop}${growthStage(tile)}`;
    if (tile.dead) key += 'x';
    if (tile.dry > 0) key += 'd';
    if (moving(farm, i, look)) key += '^';
  }
  return key;
}

function plant(
  ctx: Ctx,
  farm: Farm,
  i: number,
  look: FieldLook,
  bed: Bed
): void {
  const tile = farm.tiles[i];
  if (!tile.crop) return;
  const x = (bed.w - TILE_W) / 2;
  const y = (bed.h - TILE_H) / 2 - SPRITE_LIFT;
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

function badges(
  ctx: Ctx,
  farm: Farm,
  i: number,
  time: number,
  bed: Bed
): void {
  const tile = farm.tiles[i];
  const x = (bed.w - TILE_W) / 2;
  const y = (bed.h - TILE_H) / 2;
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
function outline(ctx: Ctx, farm: Farm, i: number, bed: Bed): void {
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
  markBox(ctx, kind, 0, 0, bed.w, bed.h, -3);
}

function glasshouse(ctx: Ctx, farm: Farm, stage: Stage): void {
  if (farm.upgrades.glass < 1) return;
  const cols: number[] = [];
  for (let c = 0; c < 8; c++) if (owns(farm, c)) cols.push(c);
  if (!cols.length) return;
  inBed(ctx, stage.bed(cols[0]), stage.zoom, bed => {
    const x1 = cols.length * bed.w;
    ctx.fillStyle = 'rgba(190,226,240,0.14)';
    ctx.fillRect(0, -8, x1, bed.h + 6);
    for (let n = 0; n <= cols.length; n++) {
      const x = n * bed.w;
      brushLine(ctx, x, -8, x, bed.h - 3, 3, '#f4f1e6');
      if (n < cols.length) {
        brushLine(ctx, x, -8, x + bed.w / 2, -24, 3, '#f4f1e6');
        brushLine(ctx, x + bed.w / 2, -24, x + bed.w, -8, 3, '#f4f1e6');
        brushLine(ctx, x + 12, 2, x + 26, -6, 2, 'rgba(255,255,255,0.8)');
      }
    }
    brushLine(ctx, 0, -8, x1, -8, 3.4, '#f4f1e6');
    brushLine(ctx, 0, bed.h - 3, x1, bed.h - 3, 3.4, '#f4f1e6');
  });
}

/**
 * `still` is the soil and the plants at rest, which can be painted once and
 * kept; `live` is everything that goes over them frame by frame.
 */
export function drawField(
  ctx: Ctx,
  farm: Farm,
  look: FieldLook,
  stage: Stage = stageFor(600, farm.land),
  part: 'all' | 'still' | 'live' = 'all'
): void {
  const season = seasonOf(farm.day);
  const each = (paint: (i: number, bed: Bed) => void): void => {
    for (let i = 0; i < farm.tiles.length; i++) {
      if (!owns(farm, i)) continue;
      inBed(ctx, stage.bed(i), stage.zoom, bed => paint(i, bed));
    }
  };
  if (part !== 'live') each((i, bed) => ground(ctx, farm, i, season, bed));
  // Rows are drawn back to front so tall plants overlap the bed behind.
  if (look.lens !== 'water') {
    each((i, bed) => {
      if (part === 'all' || moving(farm, i, look) === (part === 'live')) {
        plant(ctx, farm, i, look, bed);
      }
    });
  }
  // The glass goes over the plants, so it waits with them when they sway.
  if (part === 'all' || gustOf(farm) > 0 === (part === 'live')) {
    glasshouse(ctx, farm, stage);
  }
  if (part === 'still') return;
  each((i, bed) => {
    const tile = farm.tiles[i];
    if (look.lens === 'water') waterLens(ctx, tile, bed);
    else if (look.lens === 'soil') soilLens(ctx, tile, bed);
    else {
      outline(ctx, farm, i, bed);
      badges(ctx, farm, i, look.time, bed);
      if (look.seed && canSow(farm, i, look.seed)) {
        outlookMark(ctx, tile, look.seed, bed);
      }
    }
  });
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
