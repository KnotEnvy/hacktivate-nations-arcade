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
  ...TOWN_LAMPS.map(([tx, ty]) => ({ x: (tx + 0.5) * TILE, y: ty * TILE, radius: 105, flicker: 0.25, warm: 2.4 })),
  // The windows throw their light out onto the flagstones.
  ...HOUSES.flatMap(h =>
    h.windows.map(tx => ({ x: (tx + 0.5) * TILE, y: (h.y1 + 0.9) * TILE, radius: 58, flicker: 0.15, warm: 2.6 })),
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

/** A ring of dressed stone set into the cobbles. */
function round(ctx: CanvasRenderingContext2D, x: number, y: number, stone: string): void {
  for (const [half, tall, color] of [
    [30, 14, 'rgba(6, 4, 14, 0.35)'],
    [28, 12, stone],
    [22, 8, 'rgba(6, 4, 14, 0.28)'],
    [20, 6, stone],
  ] as const) {
    fill(ctx, color, x - half, y - tall + 4, half * 2, tall * 2 - 8);
    fill(ctx, color, x - half + 6, y - tall, half * 2 - 12, tall * 2);
  }
  fill(ctx, 'rgba(255, 244, 214, 0.22)', x - 22, y - 12, 44, 1);
}

/** The smith's anvil on its block, and the coals beside it. */
function anvil(ctx: CanvasRenderingContext2D, x: number, y: number, biome: BiomePalette): void {
  fill(ctx, 'rgba(6, 4, 14, 0.4)', x - 11, y + 6, 40, 4);
  fill(ctx, '#3a2818', x - 7, y - 2, 14, 9);
  fill(ctx, '#5a4028', x - 7, y - 2, 14, 2);
  fill(ctx, '#2a2c36', x - 10, y - 9, 20, 7);
  fill(ctx, '#2a2c36', x - 14, y - 9, 5, 3);
  fill(ctx, '#8a8ea0', x - 10, y - 9, 20, 2);
  fill(ctx, '#3a3026', x + 14, y - 6, 14, 13);
  fill(ctx, '#1c1610', x + 16, y - 4, 10, 6);
  fill(ctx, biome.flameOuter, x + 17, y - 3, 8, 4);
  fill(ctx, biome.flameInner, x + 19, y - 2, 3, 2);
}

/**
 * The houses and lamps: painted with the floor and kept, under everyone who
 * walks, so the hero passes in front.
 */
export function drawTownscape(ctx: CanvasRenderingContext2D, biome: BiomePalette, spots?: LastlightView['spots']): void {
  if (spots) {
    // Each keeper has a paved round of their own; the gate has its threshold.
    for (const [spot, stone] of [
      [spots.smith, '#8b7a6a'],
      [spots.alchemist, '#7a8a7c'],
      [spots.quests, '#9a8662'],
    ] as const) round(ctx, spot.x, spot.y + 12, stone);
    anvil(ctx, spots.smith.x + 24, spots.smith.y + 12, biome);
    fill(ctx, 'rgba(255, 196, 110, 0.16)', spots.gate.x - 30, spots.gate.y - 28, 60, 12);
    fill(ctx, 'rgba(255, 196, 110, 0.28)', spots.gate.x - 22, spots.gate.y - 24, 44, 6);
  }
  for (const h of HOUSES) house(ctx, h, biome);
  for (const [tx, ty] of TOWN_LAMPS) lamp(ctx, (tx + 0.5) * TILE, (ty + 0.5) * TILE, biome);
}

interface Spot {
  x: number;
  y: number;
}

/**
 * Every door says what is behind it: name boards over the keepers, the board
 * and the gate. Drawn on the screen after the dark, at the chrome's own type
 * size, so they are as bright and as large as any other label.
 */
export function drawTownBoards(
  ctx: CanvasRenderingContext2D,
  town: LastlightView,
  view: { tall: boolean; zoom: number; top: number; h: number },
  camX: number,
  camY: number,
  /** Whether the hero has opened the way to the planes. */
  waysOpen: boolean,
  /** A banner is up: its band of the world is left to it. */
  bannerUp: boolean,
  /** So is a walk-up prompt, across the foot. */
  promptUp: boolean,
): void {
  const size = view.tall ? 28 : 17;
  // The wide view's readouts, chart and banner all live along the top.
  const clearTop = view.tall ? view.top + (bannerUp ? 116 : 0) : 132;
  const foot = view.top + view.h - (promptUp ? (view.tall ? 300 : 150) : 0);
  const { smith, alchemist, inn, temple, quests, gate, waydoor } = town.spots;
  const boards: Array<[string, Spot, number]> = [
    ['FORGE', smith, 50],
    ['POTIONS', alchemist, 54],
    ['INN', inn, 50],
    ['TEMPLE', temple, 58],
    ['QUESTS', quests, 30],
    ['THE DEPTHS', gate, 30],
  ];
  if (waysOpen) boards.push(['WAYDOOR', waydoor, 40]);
  for (const [name, spot, lift] of boards) {
    const at = (spot.x - camX) * view.zoom;
    const y = Math.round(view.top + (spot.y - lift - camY) * view.zoom);
    // Only for a place that is on screen, whole, and clear of other words.
    if (y - size - 8 < clearTop || y > foot || at < 20 || at > 780) continue;
    const half = (name.length * size * 0.6 + size * 0.9) / 2 + 4;
    board(ctx, name, Math.round(Math.max(half, Math.min(800 - half, at))), y, size);
  }
}

/** A small hanging board with a place's name on it. */
function board(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, size: number): void {
  ctx.font = `bold ${size}px monospace`;
  const w = Math.ceil((ctx.measureText?.(name)?.width ?? name.length * size * 0.6) + size * 0.9);
  const h = size + 7;
  const left = Math.round(x - w / 2);
  const top = Math.round(y - h);
  fill(ctx, '#120b06', left - 1, top - 1, w + 2, h + 2);
  fill(ctx, '#4a2f18', left, top, w, h);
  fill(ctx, '#6e4a26', left, top, w, 2);
  fill(ctx, '#c9973f', left, top + h - 1, w, 1);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText(name, x, top + size + 1);
}

export interface LastlightView {
  spots: Record<'smith' | 'alchemist' | 'inn' | 'temple' | 'quests' | 'gate' | 'waydoor', Spot>;
  banners: readonly Spot[];
}

/** The square's scenery, its keepers, the board and a live arc's cloth. */
export function drawLastlight(
  ctx: CanvasRenderingContext2D,
  tiles: TileRenderer,
  town: LastlightView,
  live: { color: string; accent: string } | null,
  time: number,
): void {
  const { smith, alchemist, inn, temple, quests } = town.spots;
  tiles.drawMerchant(ctx, smith.x, smith.y, time, 'smith');
  tiles.drawMerchant(ctx, alchemist.x, alchemist.y, time, 'alchemist');
  tiles.drawMerchant(ctx, inn.x, inn.y, time, 'inn'); // THE LAST LANTERN
  tiles.drawMerchant(ctx, temple.x, temple.y, time, 'temple');
  tiles.drawQuestBoard(ctx, quests.x, quests.y, time);
  // Wave P — the arc's cloth hangs while its tale is unfinished.
  if (!live) return;
  for (const spot of town.banners) tiles.drawBanner(ctx, spot.x, spot.y, live.color, live.accent, time);
}
