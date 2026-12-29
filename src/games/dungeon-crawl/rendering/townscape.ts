// Lastlight's scenery: shingled roofs, lit windows and street lamps, so the
// home base reads as a place. Paint and light only; nothing here has collision
// or state, and both buildings are solid wall in the map already.

import { BiomePalette, TILE, TOWN_BUILDINGS } from '../data/constants';
import type { LightSource } from '../systems/Lighting';
import type { TileRenderer } from './TileRenderer';

/** Tile coordinates of the street lamps, clear of every station and door. */
export const TOWN_LAMPS: ReadonlyArray<readonly [number, number]> = [
  [10, 3],
  [16, 3],
  [9, 9],
  [17, 9],
  [10, 14],
  [16, 14],
  [2, 14],
  [22, 15],
];

interface House {
  x0: number;
  y0: number;
  x1: number;
  /** The row whose south face looks onto the square. */
  y1: number;
  door: number;
  windows: readonly number[];
  roof: string;
  roofShade: string;
  wall: string;
  beam: string;
}

const HOUSES: readonly House[] = [
  { ...TOWN_BUILDINGS.inn, windows: [2, 4, 6, 8], roof: '#8a4630', roofShade: '#5e2c1e', wall: '#8c6e4c', beam: '#3b2616' },
  { ...TOWN_BUILDINGS.temple, windows: [19, 20, 22, 23], roof: '#4a5578', roofShade: '#30384f', wall: '#8b8274', beam: '#4a443c' },
];

export const TOWN_LIGHTS: readonly LightSource[] = [
  ...TOWN_LAMPS.map(([tx, ty]) => ({ x: (tx + 0.5) * TILE, y: ty * TILE, radius: 105, flicker: 0.25 })),
  // The windows throw their light out onto the flagstones.
  ...HOUSES.flatMap(h =>
    h.windows.map(tx => ({ x: (tx + 0.5) * TILE, y: (h.y1 + 0.9) * TILE, radius: 58, flicker: 0.15 })),
  ),
];

function fill(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function house(ctx: CanvasRenderingContext2D, h: House, biome: BiomePalette): void {
  const left = h.x0 * TILE;
  const width = (h.x1 - h.x0 + 1) * TILE;
  const top = h.y0 * TILE;
  const face = h.y1 * TILE;

  // Facade: plaster between timbers, over the whole south row but the door.
  for (let tx = h.x0; tx <= h.x1; tx++) {
    if (tx === h.door) continue;
    fill(ctx, h.wall, tx * TILE, face, TILE, TILE);
    fill(ctx, h.beam, tx * TILE, face, 2, TILE);
    fill(ctx, h.beam, tx * TILE, face + TILE - 4, TILE, 4);
  }
  fill(ctx, h.beam, left + width - 2, face, 2, TILE);

  for (const tx of h.windows) {
    const x = tx * TILE + 8;
    fill(ctx, h.beam, x, face + 7, 16, 20);
    fill(ctx, biome.flameOuter, x + 2, face + 9, 12, 15);
    fill(ctx, biome.flameInner, x + 4, face + 12, 8, 9);
    fill(ctx, h.beam, x + 7, face + 9, 2, 15);
    fill(ctx, h.beam, x + 2, face + 16, 12, 2);
  }

  // A lantern over the door.
  const door = h.door * TILE;
  fill(ctx, h.beam, door + 2, face + 4, 7, 2);
  fill(ctx, biome.flameOuter, door + 2, face + 6, 6, 8);
  fill(ctx, biome.flameInner, door + 4, face + 8, 2, 4);

  // Shingled roof, hipped at the ends, with its eave over the facade.
  const depth = face - top;
  fill(ctx, h.roof, left + 10, top + 2, width - 20, 8);
  fill(ctx, h.roof, left, top + 10, width, depth - 10);
  for (let y = top + 18, row = 0; y < face; y += 9, row++) {
    fill(ctx, h.roofShade, left, y, width, 2);
    for (let x = left + (row % 2 ? 6 : 14); x < left + width - 4; x += 16) {
      fill(ctx, h.roofShade, x, y - 7, 2, 7);
    }
  }
  fill(ctx, h.beam, left + 10, top, width - 20, 3);
  fill(ctx, h.beam, left - 3, face - 2, width + 6, 5);
}

function lamp(ctx: CanvasRenderingContext2D, x: number, y: number, biome: BiomePalette): void {
  fill(ctx, 'rgba(0, 0, 0, 0.35)', x - 7, y + 9, 14, 4);
  fill(ctx, '#1d1712', x - 5, y + 7, 10, 4);
  fill(ctx, '#2c241c', x - 2, y - 16, 4, 24);
  fill(ctx, '#1d1712', x - 7, y - 30, 14, 3);
  fill(ctx, '#1d1712', x - 3, y - 33, 6, 3);
  fill(ctx, biome.flameOuter, x - 5, y - 27, 10, 11);
  fill(ctx, biome.flameInner, x - 2, y - 25, 4, 7);
  fill(ctx, '#1d1712', x - 6, y - 17, 12, 3);
}

/** Drawn after the tiles and before anyone walks, so the hero passes in front. */
function drawTownscape(ctx: CanvasRenderingContext2D, biome: BiomePalette): void {
  for (const h of HOUSES) house(ctx, h, biome);
  for (const [tx, ty] of TOWN_LAMPS) lamp(ctx, (tx + 0.5) * TILE, (ty + 0.5) * TILE, biome);
}

interface Spot {
  x: number;
  y: number;
}

export interface LastlightView {
  spots: Record<'smith' | 'alchemist' | 'inn' | 'temple' | 'quests', Spot>;
  banners: readonly Spot[];
}

/** The square's scenery, its keepers, the board and a live arc's cloth. */
export function drawLastlight(
  ctx: CanvasRenderingContext2D,
  tiles: TileRenderer,
  town: LastlightView,
  live: { color: string; accent: string } | null,
  biome: BiomePalette,
  time: number,
): void {
  drawTownscape(ctx, biome);
  const { smith, alchemist, inn, temple, quests } = town.spots;
  tiles.drawMerchant(ctx, smith.x, smith.y, time, '#5a3a22', '#3a2414'); // soot-brown
  tiles.drawMerchant(ctx, alchemist.x, alchemist.y, time);
  tiles.drawMerchant(ctx, inn.x, inn.y, time, '#7a5a30', '#4a3418'); // THE LAST LANTERN
  tiles.drawMerchant(ctx, temple.x, temple.y, time, '#d8d2c4', '#b89a4a'); // pale vestments
  tiles.drawQuestBoard(ctx, quests.x, quests.y, time);
  // Wave P — the arc's cloth hangs while its tale is unfinished.
  if (!live) return;
  for (const spot of town.banners) tiles.drawBanner(ctx, spot.x, spot.y, live.color, live.accent, time);
}
