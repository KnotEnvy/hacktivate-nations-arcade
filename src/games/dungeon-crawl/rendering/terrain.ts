// Floors, walls, doors and stairs. Everything is placed by a hash of the tile,
// never the clock or the game's rng, so a floor looks the same every frame.
// Depth comes from three things: walls that show a lit cap and a front face,
// shadow where floor meets masonry, and on the planes, rims over a drop.

import { blink } from '@/games/shared/fx/comfort';
import { BiomePalette, PALETTE, TILE, mixHex } from '../data/constants';
import { TileMap } from '../dungeon/TileMap';

/** Deterministic per-tile noise, 0..1. */
export function tileHash(tx: number, ty: number, salt = 0): number {
  let h = (tx * 374761393 + ty * 668265263 + salt * 1442695041) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

interface Tones {
  slabs: string[];
  lit: string;
  cap: string;
  capLit: string;
  roof: string;
  bricks: string[];
}

const toneCache = new WeakMap<BiomePalette, Tones>();

function tones(biome: BiomePalette): Tones {
  let t = toneCache.get(biome);
  if (!t) {
    t = {
      slabs: [
        biome.floorA,
        biome.floorB,
        mixHex(biome.floorA, '#ffffff', 0.05),
        mixHex(biome.floorB, '#000000', 0.12),
      ],
      lit: mixHex(biome.floorA, '#ffffff', 0.13),
      cap: mixHex(biome.wallTop, '#ffffff', 0.06),
      capLit: mixHex(biome.wallTop, '#ffffff', 0.3),
      roof: mixHex(biome.wallFace, '#000000', 0.34),
      bricks: [
        biome.wallFace,
        mixHex(biome.wallFace, '#ffffff', 0.07),
        mixHex(biome.wallFace, '#000000', 0.14),
      ],
    };
    toneCache.set(biome, t);
  }
  return t;
}

const solid = (map: TileMap, tx: number, ty: number): boolean => TileMap.isSolidTile(map.get(tx, ty));

function rect(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** One flagstone, or two, or a clutch of cobbles. */
function slabs(ctx: CanvasRenderingContext2D, biome: BiomePalette, tx: number, ty: number): void {
  const t = tones(biome);
  const px = tx * TILE;
  const py = ty * TILE;
  rect(ctx, biome.floorCrack, px, py, TILE, TILE);
  const cut = tileHash(tx, ty, 1);
  const stones: Array<[number, number, number, number]> =
    biome.id === 'town' || cut > 0.9
      ? [
          [0, 0, 16, 15],
          [17, 0, 15, 15],
          [0, 16, 11, 16],
          [12, 16, 20, 16],
        ]
      : cut > 0.66
        ? [
            [0, 0, TILE, 15],
            [0, 16, TILE, 16],
          ]
        : [[0, 0, TILE, TILE]];
  stones.forEach(([x, y, w, h], i) => {
    const tone = t.slabs[Math.floor(tileHash(tx, ty, 2 + i) * t.slabs.length)];
    rect(ctx, tone, px + x, py + y, w - 1, h - 1);
    rect(ctx, t.lit, px + x, py + y, w - 2, 1);
  });
}

/** What lies on the floor says where you are. */
function litter(
  ctx: CanvasRenderingContext2D,
  biome: BiomePalette,
  tx: number,
  ty: number,
  time: number,
): void {
  const h = tileHash(tx, ty, 9);
  const px = tx * TILE;
  const py = ty * TILE;
  const ox = px + 4 + Math.floor(tileHash(tx, ty, 10) * 18);
  const oy = py + 4 + Math.floor(tileHash(tx, ty, 11) * 18);
  switch (biome.id) {
    case 'ember':
      if (h < 0.035) {
        // A live fissure.
        rect(ctx, '#7a2a08', ox, oy, 9, 2);
        rect(ctx, '#7a2a08', ox + 7, oy + 2, 2, 5);
        rect(ctx, biome.flameOuter, ox + 2, oy, 3, 1);
      } else if (h < 0.1) {
        rect(ctx, '#140e0a', ox, oy, 6, 3);
        rect(ctx, '#140e0a', ox + 2, oy - 2, 3, 2);
      }
      break;
    case 'bone':
      if (h < 0.07) {
        rect(ctx, '#b9ad8e', ox, oy, 9, 2);
        rect(ctx, '#b9ad8e', ox - 1, oy - 1, 2, 4);
        rect(ctx, '#b9ad8e', ox + 8, oy - 1, 2, 4);
      } else if (h < 0.085) {
        rect(ctx, '#cbbf9e', ox, oy, 8, 6);
        rect(ctx, '#cbbf9e', ox + 2, oy + 6, 4, 2);
        rect(ctx, '#1c180f', ox + 1, oy + 2, 2, 2);
        rect(ctx, '#1c180f', ox + 5, oy + 2, 2, 2);
      }
      break;
    case 'sunken':
      if (h < 0.08) {
        rect(ctx, '#0f2b2c', ox, oy + 1, 14, 6);
        rect(ctx, '#0f2b2c', ox + 3, oy - 1, 8, 10);
        rect(ctx, '#4f9e94', ox + 3, oy + 1, 6, 1);
      } else if (h < 0.17) {
        rect(ctx, '#2f6a42', ox, oy, 2, 4);
        rect(ctx, '#2f6a42', ox + 3, oy - 2, 2, 6);
        rect(ctx, '#2f6a42', ox + 6, oy + 1, 2, 3);
      }
      break;
    case 'ash':
      if (h < 0.11) {
        rect(ctx, '#4b4c57', ox, oy + 2, 11, 3);
        rect(ctx, '#63646f', ox + 2, oy, 6, 2);
        rect(ctx, '#63646f', ox + 9, oy + 5, 2, 2);
      }
      break;
    case 'silver-void':
      if (h < 0.12) {
        rect(ctx, '#cfe3ff', ox, oy, 2, 2);
        rect(ctx, '#7f93bd', ox + 6, oy + 7, 2, 2);
      }
      break;
    case 'brass-marches':
      // Ruled and ruled again, riveted where the lines cross.
      rect(ctx, '#2a1f0e', px, py + 15, TILE, 1);
      rect(ctx, '#2a1f0e', px + 15, py, 1, TILE);
      rect(ctx, '#a88a48', px + 14, py + 14, 3, 3);
      break;
    case 'churning':
      if (h < 0.2) {
        const drift = Math.round(Math.sin(time * 0.9 + h * 40) * 3);
        rect(ctx, h < 0.1 ? '#6c4a94' : '#2a5a7a', ox + drift, oy, 8, 2);
        rect(ctx, '#8a62b8', ox + drift + 6, oy + 2, 3, 2);
      }
      break;
    case 'the-pit':
      if (h < 0.1) {
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = '#0e0504';
          ctx.strokeRect(ox + i * 4 + 0.5, oy + (i % 2) + 0.5, 4, 3);
        }
      } else if (h < 0.15) {
        rect(ctx, '#7a2410', ox, oy, 7, 1);
      }
      break;
    default:
      if (h < 0.05) rect(ctx, biome.floorCrack, ox, oy, 5, 4);
  }
}

export function drawFloor(
  ctx: CanvasRenderingContext2D,
  map: TileMap,
  biome: BiomePalette,
  tx: number,
  ty: number,
  time: number,
): void {
  const px = tx * TILE;
  const py = ty * TILE;
  slabs(ctx, biome, tx, ty);
  if (tileHash(tx, ty, 8) > 0.94) {
    rect(ctx, biome.floorCrack, px + 8, py + 9, 9, 1);
    rect(ctx, biome.floorCrack, px + 16, py + 10, 1, 7);
    rect(ctx, biome.floorCrack, px + 17, py + 16, 6, 1);
  }
  litter(ctx, biome, tx, ty, time);

  if (biome.style === 'void') {
    // The island's lip, lit by the plane it floats in.
    const lip = biome.flameOuter;
    ctx.globalAlpha = 0.6;
    if (solid(map, tx, ty - 1)) rect(ctx, lip, px, py, TILE, 2);
    if (solid(map, tx, ty + 1)) rect(ctx, lip, px, py + TILE - 2, TILE, 2);
    if (solid(map, tx - 1, ty)) rect(ctx, lip, px, py, 2, TILE);
    if (solid(map, tx + 1, ty)) rect(ctx, lip, px + TILE - 2, py, 2, TILE);
    ctx.globalAlpha = 1;
    return;
  }
  if (solid(map, tx, ty - 1)) {
    rect(ctx, 'rgba(0, 0, 0, 0.42)', px, py, TILE, 6);
    rect(ctx, 'rgba(0, 0, 0, 0.2)', px, py + 6, TILE, 5);
  }
  if (solid(map, tx - 1, ty)) rect(ctx, 'rgba(0, 0, 0, 0.3)', px, py, 5, TILE);
  if (solid(map, tx + 1, ty)) rect(ctx, 'rgba(0, 0, 0, 0.18)', px + TILE - 4, py, 4, TILE);
}

/**
 * Masonry. A wall with open floor below shows its face; one buried in rock
 * shows only its roof, edged wherever a room lies beside it.
 */
export function drawWall(
  ctx: CanvasRenderingContext2D,
  map: TileMap,
  biome: BiomePalette,
  tx: number,
  ty: number,
): void {
  const t = tones(biome);
  const px = tx * TILE;
  const py = ty * TILE;
  if (solid(map, tx, ty + 1)) {
    rect(ctx, t.roof, px, py, TILE, TILE);
    if (tileHash(tx, ty, 5) > 0.6) rect(ctx, biome.wallEdge, px + 6, py + 12, 12, 2);
    if (!solid(map, tx, ty - 1)) rect(ctx, t.capLit, px, py, TILE, 3);
    if (!solid(map, tx - 1, ty)) rect(ctx, t.cap, px, py, 4, TILE);
    if (!solid(map, tx + 1, ty)) rect(ctx, t.cap, px + TILE - 4, py, 4, TILE);
    return;
  }
  rect(ctx, biome.wallEdge, px, py, TILE, TILE);
  rect(ctx, t.cap, px, py, TILE, 9);
  rect(ctx, t.capLit, px, py, TILE, 2);
  const offset = ty % 2 === 0 ? 0 : 8;
  for (let course = 0; course < 2; course++) {
    const y = py + 11 + course * 11;
    const seam = (offset + course * 16 + 8) % TILE;
    const tone = (side: number) => t.bricks[Math.floor(tileHash(tx, ty, 20 + course * 2 + side) * 3)];
    rect(ctx, tone(0), px, y, seam, 9);
    rect(ctx, tone(1), px + seam + 2, y, TILE - seam - 2, 9);
    rect(ctx, t.cap, px, y, seam, 1);
  }
  // The foot of the wall sinks into its own shadow.
  rect(ctx, 'rgba(0, 0, 0, 0.35)', px, py + TILE - 4, TILE, 4);
}

export function drawCrackedWall(
  ctx: CanvasRenderingContext2D,
  map: TileMap,
  biome: BiomePalette,
  tx: number,
  ty: number,
): void {
  drawWall(ctx, map, biome, tx, ty);
  const px = tx * TILE;
  const py = ty * TILE;
  // Hairline cracks with a pale lip: the hollow behind shows through.
  for (const [color, dx, dy] of [
    [mixHex(biome.wallTop, '#ffffff', 0.35), 1, 1],
    ['#05030a', 0, 0],
  ] as const) {
    rect(ctx, color, px + 14 + dx, py + 3 + dy, 2, 11);
    rect(ctx, color, px + 9 + dx, py + 13 + dy, 7, 2);
    rect(ctx, color, px + 16 + dx, py + 13 + dy, 2, 11);
    rect(ctx, color, px + 18 + dx, py + 22 + dy, 7, 2);
    rect(ctx, color, px + 8 + dx, py + 15 + dy, 2, 12);
  }
}

export function drawDoor(
  ctx: CanvasRenderingContext2D,
  map: TileMap,
  biome: BiomePalette,
  tx: number,
  ty: number,
  locked: boolean,
): void {
  const px = tx * TILE;
  const py = ty * TILE;
  if (!locked) {
    slabs(ctx, biome, tx, ty);
    rect(ctx, '#2a1a0e', px, py, 7, TILE);
    rect(ctx, '#2a1a0e', px + TILE - 7, py, 7, TILE);
    rect(ctx, PALETTE.doorWood, px + 1, py, 4, TILE);
    rect(ctx, PALETTE.doorWood, px + TILE - 5, py, 4, TILE);
    return;
  }
  rect(ctx, tones(biome).cap, px, py, TILE, TILE);
  rect(ctx, '#1a1008', px + 2, py + 3, TILE - 4, TILE - 3);
  for (let i = 0; i < 3; i++) rect(ctx, PALETTE.doorWood, px + 4 + i * 8, py + 5, 7, TILE - 5);
  rect(ctx, '#3a3a44', px + 3, py + 9, TILE - 6, 3);
  rect(ctx, '#3a3a44', px + 3, py + 25, TILE - 6, 3);
  rect(ctx, PALETTE.doorLocked, px + 11, py + 15, 10, 9);
  rect(ctx, PALETTE.keyGold, px + 14, py + 17, 4, 5);
}

export function drawStairs(
  ctx: CanvasRenderingContext2D,
  biome: BiomePalette,
  tx: number,
  ty: number,
  locked: boolean,
  time: number,
): void {
  const px = tx * TILE;
  const py = ty * TILE;
  rect(ctx, tones(biome).cap, px - 2, py - 2, TILE + 4, TILE + 4);
  rect(ctx, '#05030a', px + 2, py + 2, TILE - 4, TILE - 4);
  // Treads falling away into the dark.
  for (let step = 0; step < 4; step++) {
    const tread = mixHex(PALETTE.stairs, '#05030a', locked ? 0.55 + step * 0.1 : step * 0.22);
    rect(ctx, tread, px + 3 + step * 3, py + 4 + step * 6, TILE - 6 - step * 6, 4);
  }
  if (locked) {
    for (let bar = 0; bar < 4; bar++) rect(ctx, '#6a6a78', px + 5 + bar * 7, py + 2, 2, TILE - 4);
    return;
  }
  const pulse = blink(0.5 + 0.5 * Math.sin(time * 4), 0.5);
  rect(ctx, `rgba(255, 184, 77, ${0.14 + 0.2 * pulse})`, px + 4, py + 4, TILE - 8, TILE - 8);
  // Motes rise from the open stairwell, beckoning down.
  for (let m = 0; m < 3; m++) {
    const rise = (time * 0.6 + m * 0.37) % 1;
    const mx = px + 6 + ((m * 11 + 3) % (TILE - 12));
    rect(ctx, `rgba(255, 208, 120, ${(1 - rise) * 0.8})`, mx, Math.round(py + TILE - 6 - rise * (TILE - 4)), 2, 2);
  }
}

/** Over a drop, the tile just below an island shows the rock it stands on. */
export function drawCliff(ctx: CanvasRenderingContext2D, map: TileMap, biome: BiomePalette, tx: number, ty: number): void {
  if (ty === 0 || solid(map, tx, ty - 1)) return;
  const px = tx * TILE;
  const py = ty * TILE;
  rect(ctx, mixHex(biome.floorB, '#000000', 0.45), px, py, TILE, 9);
  for (let i = 0; i < 4; i++) {
    const drip = 3 + Math.floor(tileHash(tx, ty, 30 + i) * 9);
    rect(ctx, mixHex(biome.floorB, '#000000', 0.62), px + i * 8 + 1, py + 9, 5, drip);
  }
}

