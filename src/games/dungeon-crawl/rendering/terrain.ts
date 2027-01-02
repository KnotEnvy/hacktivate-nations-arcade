// Floors, walls, doors and stairs. Everything is placed by a hash of the tile,
// never the clock or the game's rng, so a floor looks the same every frame and
// can be painted once and kept (see stonework.ts). Depth comes from walls that
// show a lit cap and a front face, shadow where floor meets masonry, and on the
// planes, rims over a drop. Each depth lays its stone its own way.
//
// Everything here is fillRect inside its own tile: a kept piece of floor is
// cut along tile lines, and the test canvas knows no other verb.

import { blink } from '@/games/shared/fx/comfort';
import { BiomePalette, PALETTE, TILE, mixHex } from '../data/constants';
import { Tile, TileMap } from '../dungeon/TileMap';

/** Deterministic per-tile noise, 0..1. */
export function tileHash(tx: number, ty: number, salt = 0): number {
  let h = (tx * 374761393 + ty * 668265263 + salt * 1442695041) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

/** Slow drift across the floor, 0..1: whole patches of stone run pale or dark. */
function patch(tx: number, ty: number, salt: number): number {
  const fx = tx / 4;
  const fy = ty / 4;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const sx = fx - x0;
  const sy = fy - y0;
  const a = tileHash(x0, y0, salt);
  const b = tileHash(x0 + 1, y0, salt);
  const c = tileHash(x0, y0 + 1, salt);
  const d = tileHash(x0 + 1, y0 + 1, salt);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

type Stone = readonly [x: number, y: number, w: number, h: number];

const ONE: readonly Stone[] = [[0, 0, 32, 32]];
const ROWS: readonly Stone[] = [[0, 0, 32, 16], [0, 16, 32, 16]];
const COLUMNS: readonly Stone[] = [[0, 0, 16, 32], [16, 0, 16, 32]];
const FOUR: readonly Stone[] = [[0, 0, 16, 16], [16, 0, 16, 16], [0, 16, 12, 16], [12, 16, 20, 16]];
const THREE: readonly Stone[] = [[0, 0, 32, 12], [0, 12, 18, 20], [18, 12, 14, 20]];
const COURSES: readonly Stone[] = [
  [0, 0, 20, 8], [20, 0, 12, 8],
  [0, 8, 10, 8], [10, 8, 22, 8],
  [0, 16, 24, 8], [24, 16, 8, 8],
  [0, 24, 14, 8], [14, 24, 18, 8],
];
const MOSAIC: readonly Stone[] = [
  [0, 0, 11, 11], [11, 0, 10, 11], [21, 0, 11, 11],
  [0, 11, 11, 10], [11, 11, 10, 10], [21, 11, 11, 10],
  [0, 21, 11, 11], [11, 21, 10, 11], [21, 21, 11, 11],
];
const COBBLES: readonly Stone[] = [
  [0, 0, 13, 10], [13, 0, 10, 12], [23, 0, 9, 10],
  [0, 10, 9, 11], [9, 12, 13, 10], [22, 10, 10, 12],
  [0, 21, 14, 11], [14, 22, 9, 10], [23, 22, 9, 10],
];

/** How each place lays its floor: [up to this roll, these stones]. */
const LAYS: Record<string, ReadonlyArray<readonly [number, readonly Stone[]]>> = {
  town: [[0.8, COBBLES], [1, FOUR]],
  ember: [[0.42, ONE], [0.6, ROWS], [0.74, COLUMNS], [0.92, THREE], [1, FOUR]],
  bone: [[0.3, MOSAIC], [0.62, FOUR], [0.82, ONE], [1, ROWS]],
  sunken: [[0.56, COURSES], [0.8, ROWS], [1, ONE]],
  ash: [[0.56, ONE], [0.8, THREE], [1, COLUMNS]],
};
const PLAIN: ReadonlyArray<readonly [number, readonly Stone[]]> = [[0.66, ONE], [0.9, ROWS], [1, FOUR]];

function lay(biome: BiomePalette, tx: number, ty: number): readonly Stone[] {
  const roll = tileHash(tx, ty, 1);
  const table = LAYS[biome.id] ?? PLAIN;
  for (const [upTo, stones] of table) if (roll < upTo) return stones;
  return ONE;
}

const STEPS = 9;
const MID = 4;

interface Tones {
  /** Floor stone from deep shade to worn pale; MID is the palette's own. */
  floor: string[];
  /** Wall face likewise. */
  face: string[];
  cap: string;
  capLit: string;
  capShade: string;
  roof: string[];
  lip: string;
}

const toneCache = new WeakMap<BiomePalette, Tones>();

function ramp(mid: string, dark: number, light: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < STEPS; i++) {
    out.push(i < MID ? mixHex(mid, '#000000', (MID - i) * dark) : mixHex(mid, '#ffffff', (i - MID) * light));
  }
  return out;
}

function tones(biome: BiomePalette): Tones {
  let t = toneCache.get(biome);
  if (!t) {
    const roof = mixHex(biome.wallFace, '#000000', 0.42);
    t = {
      floor: ramp(mixHex(biome.floorA, biome.floorB, 0.5), 0.075, 0.05),
      face: ramp(biome.wallFace, 0.08, 0.055),
      cap: mixHex(biome.wallTop, '#ffffff', 0.06),
      capLit: mixHex(biome.wallTop, '#ffffff', 0.34),
      capShade: mixHex(biome.wallTop, '#000000', 0.28),
      roof: [mixHex(roof, '#000000', 0.16), roof, mixHex(roof, '#ffffff', 0.05)],
      lip: mixHex(biome.wallFace, '#000000', 0.55),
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

const clampTone = (i: number): number => Math.max(0, Math.min(STEPS - 1, Math.round(i)));

/** A lone slab and its right-hand neighbour may be one long stone. */
function longSlab(map: TileMap, biome: BiomePalette, tx: number, ty: number): boolean {
  const left = tx - (tx & 1);
  if (tileHash(left, ty, 40) > 0.45) return false;
  for (const x of [left, left + 1]) {
    if (map.get(x, ty) !== Tile.Floor || lay(biome, x, ty) !== ONE) return false;
  }
  return true;
}

/** The floor's own stone: flags, courses, mosaic or cobbles, each with a worn edge. */
function slabs(ctx: CanvasRenderingContext2D, map: TileMap, biome: BiomePalette, tx: number, ty: number): void {
  const t = tones(biome);
  const px = tx * TILE;
  const py = ty * TILE;
  rect(ctx, biome.floorCrack, px, py, TILE, TILE);
  const stones = lay(biome, tx, ty);
  const drift = (patch(tx, ty, 3) - 0.5) * 4.6;
  const long = stones === ONE && longSlab(map, biome, tx, ty);
  const owner = long ? tx - (tx & 1) : tx;
  const cobbled = stones === COBBLES;
  stones.forEach(([x, y, w, h], i) => {
    const tone = clampTone(MID + drift + (tileHash(owner, ty, 2 + i) - 0.5) * 2.4);
    // A long slab runs on into the next tile with no joint between.
    const joint = long && !(tx & 1) ? 0 : 1;
    const sw = w - (x + w === TILE ? joint : 1);
    const sh = h - 1;
    rect(ctx, t.floor[tone], px + x, py + y, sw, sh);
    // Worn pale along the top, in shade along the foot.
    rect(ctx, t.floor[clampTone(tone + 2)], px + x, py + y, sw, 1);
    rect(ctx, t.floor[clampTone(tone - 2)], px + x, py + y + sh - 1, sw, 1);
    if (!(long && tx & 1 && x === 0)) rect(ctx, t.floor[clampTone(tone + 1)], px + x, py + y + 1, 1, sh - 2);
    if (cobbled) {
      // Rounded: the corners go back to the bed.
      rect(ctx, biome.floorCrack, px + x, py + y, 1, 1);
      rect(ctx, biome.floorCrack, px + x + sw - 1, py + y, 1, 1);
      rect(ctx, biome.floorCrack, px + x, py + y + sh - 1, 1, 1);
      rect(ctx, biome.floorCrack, px + x + sw - 1, py + y + sh - 1, 1, 1);
    } else if (w >= 16 && h >= 16 && tileHash(tx, ty, 50 + i) < 0.5) {
      // The middle of a big flag is polished by feet.
      const wx = 3 + Math.floor(tileHash(tx, ty, 60 + i) * (w - 14));
      const wy = 3 + Math.floor(tileHash(tx, ty, 70 + i) * (h - 12));
      rect(ctx, t.floor[clampTone(tone + 1)], px + x + wx, py + y + wy, 8, 5);
    }
  });
  // Grit.
  for (let i = 0; i < 2; i++) {
    const gx = px + 2 + Math.floor(tileHash(tx, ty, 80 + i) * 27);
    const gy = py + 2 + Math.floor(tileHash(tx, ty, 84 + i) * 27);
    rect(ctx, t.floor[i ? 1 : 7], gx, gy, 2, 1);
  }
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
      if (h < 0.022) {
        // A live fissure: a dull red seam, hot only at the heart.
        rect(ctx, '#3a1408', ox - 1, oy - 1, 11, 4);
        rect(ctx, '#3a1408', ox + 6, oy + 2, 4, 6);
        rect(ctx, '#8a2c0a', ox, oy, 9, 2);
        rect(ctx, '#8a2c0a', ox + 7, oy + 2, 2, 5);
        rect(ctx, '#d9601a', ox + 2, oy, 4, 1);
      } else if (h < 0.1) {
        rect(ctx, '#1c120c', ox, oy, 6, 3);
        rect(ctx, '#1c120c', ox + 2, oy - 2, 3, 2);
        rect(ctx, '#3a2418', ox + 1, oy, 2, 1);
      }
      break;
    case 'bone':
      if (h < 0.07) {
        rect(ctx, '#d8cba6', ox, oy, 9, 2);
        rect(ctx, '#d8cba6', ox - 1, oy - 1, 2, 4);
        rect(ctx, '#d8cba6', ox + 8, oy - 1, 2, 4);
        rect(ctx, '#8f8466', ox, oy + 2, 9, 1);
      } else if (h < 0.09) {
        rect(ctx, '#e2d6b2', ox, oy, 8, 6);
        rect(ctx, '#e2d6b2', ox + 2, oy + 6, 4, 2);
        rect(ctx, '#1c180f', ox + 1, oy + 2, 2, 2);
        rect(ctx, '#1c180f', ox + 5, oy + 2, 2, 2);
      }
      break;
    case 'sunken':
      if (h < 0.09) {
        // Standing water with a lit rim.
        rect(ctx, '#123a3d', ox, oy + 1, 14, 6);
        rect(ctx, '#123a3d', ox + 3, oy - 1, 8, 10);
        rect(ctx, '#7fd6c6', ox + 3, oy + 1, 6, 1);
        rect(ctx, '#2f7a78', ox + 2, oy + 6, 9, 1);
      } else if (h < 0.19) {
        rect(ctx, '#3f8a52', ox, oy, 2, 4);
        rect(ctx, '#3f8a52', ox + 3, oy - 2, 2, 6);
        rect(ctx, '#3f8a52', ox + 6, oy + 1, 2, 3);
        rect(ctx, '#62b070', ox + 3, oy - 2, 1, 2);
      }
      break;
    case 'ash':
      if (h < 0.13) {
        rect(ctx, '#6a6a80', ox, oy + 2, 11, 3);
        rect(ctx, '#8b8ba4', ox + 2, oy, 6, 2);
        rect(ctx, '#8b8ba4', ox + 9, oy + 5, 2, 2);
      } else if (h < 0.17) {
        rect(ctx, '#20202e', ox, oy, 10, 1);
        rect(ctx, '#20202e', ox + 9, oy + 1, 1, 6);
      }
      break;
    case 'town':
      if (h < 0.05) {
        // Grass between the cobbles.
        rect(ctx, '#4f6a3a', ox, oy, 2, 3);
        rect(ctx, '#4f6a3a', ox + 3, oy - 1, 2, 4);
        rect(ctx, '#6a8a4a', ox + 3, oy - 1, 1, 1);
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

/** True where the floor's litter moves, so it cannot be painted once and kept. */
export function floorMoves(biome: BiomePalette, tx: number, ty: number): boolean {
  return biome.id === 'churning' && tileHash(tx, ty, 9) < 0.2;
}

/** The shadow masonry throws on the floor beside it. */
function wallShade(ctx: CanvasRenderingContext2D, map: TileMap, tx: number, ty: number): void {
  const px = tx * TILE;
  const py = ty * TILE;
  if (solid(map, tx, ty - 1)) {
    rect(ctx, 'rgba(6, 4, 14, 0.5)', px, py, TILE, 4);
    rect(ctx, 'rgba(6, 4, 14, 0.28)', px, py + 4, TILE, 4);
    rect(ctx, 'rgba(6, 4, 14, 0.13)', px, py + 8, TILE, 5);
  }
  if (solid(map, tx - 1, ty)) {
    rect(ctx, 'rgba(6, 4, 14, 0.36)', px, py, 3, TILE);
    rect(ctx, 'rgba(6, 4, 14, 0.16)', px + 3, py, 4, TILE);
  }
  if (solid(map, tx + 1, ty)) {
    rect(ctx, 'rgba(6, 4, 14, 0.24)', px + TILE - 3, py, 3, TILE);
    rect(ctx, 'rgba(6, 4, 14, 0.1)', px + TILE - 6, py, 3, TILE);
  }
}

export function drawFloor(
  ctx: CanvasRenderingContext2D,
  map: TileMap,
  biome: BiomePalette,
  tx: number,
  ty: number,
  time: number,
  /** Leave out what moves: it is drawn over a kept floor every frame. */
  still = false,
): void {
  const px = tx * TILE;
  const py = ty * TILE;
  slabs(ctx, map, biome, tx, ty);
  if (tileHash(tx, ty, 8) > 0.93) {
    rect(ctx, biome.floorCrack, px + 8, py + 9, 9, 1);
    rect(ctx, biome.floorCrack, px + 16, py + 10, 1, 7);
    rect(ctx, biome.floorCrack, px + 17, py + 16, 6, 1);
  }
  if (!still || !floorMoves(biome, tx, ty)) litter(ctx, biome, tx, ty, time);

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
  wallShade(ctx, map, tx, ty);
}

/** Only the drifting litter of a floor tile, over its kept stone. */
export function drawFloorMotion(
  ctx: CanvasRenderingContext2D,
  biome: BiomePalette,
  tx: number,
  ty: number,
  time: number,
): void {
  litter(ctx, biome, tx, ty, time);
}

/** What grows on, runs down or is set into a wall face. */
function faceMarks(ctx: CanvasRenderingContext2D, biome: BiomePalette, tx: number, ty: number): void {
  const h = tileHash(tx, ty, 33);
  const px = tx * TILE;
  const py = ty * TILE;
  const ox = px + 3 + Math.floor(tileHash(tx, ty, 34) * 20);
  switch (biome.id) {
    case 'ember':
      if (h < 0.16) {
        // A seam still glowing.
        rect(ctx, '#7a2a08', ox, py + 20, 7, 2);
        rect(ctx, biome.flameOuter, ox + 1, py + 20, 4, 1);
      }
      break;
    case 'bone':
      if (h < 0.12) {
        // A niche with its tenant.
        rect(ctx, '#1c180f', ox, py + 13, 9, 9);
        rect(ctx, '#e2d6b2', ox + 2, py + 15, 5, 5);
        rect(ctx, '#1c180f', ox + 3, py + 17, 1, 1);
        rect(ctx, '#1c180f', ox + 5, py + 17, 1, 1);
      }
      break;
    case 'sunken':
      if (h < 0.34) {
        rect(ctx, '#3f8a52', ox, py + 10, 8, 2);
        rect(ctx, '#3f8a52', ox + 1, py + 12, 2, 5);
        rect(ctx, '#3f8a52', ox + 5, py + 12, 2, 3);
        rect(ctx, '#62b070', ox + 1, py + 10, 4, 1);
      } else if (h < 0.5) {
        rect(ctx, 'rgba(127, 214, 198, 0.3)', ox + 2, py + 11, 1, 17);
      }
      break;
    case 'ash':
      if (h < 0.3) {
        rect(ctx, '#9c9cb4', ox, py + 9, 9, 1);
        rect(ctx, '#20202e', ox + 4, py + 12, 1, 8);
        rect(ctx, '#20202e', ox + 5, py + 19, 4, 1);
      }
      break;
    case 'town':
      if (h < 0.18) {
        rect(ctx, '#4f6a3a', ox, py + 26, 6, 2);
        rect(ctx, '#6a8a4a', ox + 1, py + 25, 2, 1);
      }
      break;
  }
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
    // Living rock, seen from above: rough, and rimmed where a room cuts in.
    rect(ctx, t.roof[Math.floor(patch(tx, ty, 6) * 2.99)], px, py, TILE, TILE);
    for (let i = 0; i < 3; i++) {
      const fx = Math.floor(tileHash(tx, ty, 90 + i) * 22);
      const fy = Math.floor(tileHash(tx, ty, 94 + i) * 24);
      rect(ctx, t.roof[i === 2 ? 2 : 0], px + fx, py + fy, 6 + i * 3, 3 + (i & 1) * 3);
    }
    if (tileHash(tx, ty, 5) > 0.6) rect(ctx, biome.wallEdge, px + 6, py + 12, 12, 2);
    if (!solid(map, tx, ty - 1)) {
      rect(ctx, t.cap, px, py, TILE, 6);
      rect(ctx, t.capLit, px, py, TILE, 2);
      rect(ctx, t.capShade, px, py + 6, TILE, 1);
    }
    if (!solid(map, tx - 1, ty)) {
      rect(ctx, t.cap, px, py, 6, TILE);
      rect(ctx, t.capLit, px, py, 2, TILE);
      rect(ctx, t.capShade, px + 6, py, 1, TILE);
    }
    if (!solid(map, tx + 1, ty)) {
      rect(ctx, t.cap, px + TILE - 6, py, 6, TILE);
      rect(ctx, t.capShade, px + TILE - 7, py, 1, TILE);
      rect(ctx, t.capLit, px + TILE - 2, py, 2, TILE);
    }
    return;
  }
  rect(ctx, biome.wallEdge, px, py, TILE, TILE);
  // The cap: worn flat on top, lit along its near edge, overhanging the face.
  rect(ctx, t.cap, px, py, TILE, 9);
  rect(ctx, t.capLit, px, py, TILE, 2);
  if (tileHash(tx, ty, 7) > 0.5) rect(ctx, t.capShade, px + 4 + Math.floor(tileHash(tx, ty, 17) * 20), py + 4, 5, 2);
  rect(ctx, t.capShade, px, py + 8, TILE, 1);
  rect(ctx, t.lip, px, py + 9, TILE, 2);
  const drift = (patch(tx, ty, 4) - 0.5) * 3;
  const offset = ty % 2 === 0 ? 0 : 8;
  for (let course = 0; course < 2; course++) {
    const y = py + 11 + course * 11;
    const seam = (offset + course * 16 + 8) % TILE;
    const brick = (side: number, x: number, w: number): void => {
      const tone = clampTone(MID + drift + (tileHash(tx, ty, 20 + course * 2 + side) - 0.5) * 3.4 - course * 0.6);
      rect(ctx, t.face[tone], x, y, w, 9);
      rect(ctx, t.face[clampTone(tone + 2)], x, y, w, 1);
      rect(ctx, t.face[clampTone(tone - 2)], x, y + 8, w, 1);
    };
    brick(0, px, seam);
    brick(1, px + seam + 2, TILE - seam - 2);
  }
  faceMarks(ctx, biome, tx, ty);
  // The foot of the wall sinks into its own shadow.
  rect(ctx, 'rgba(6, 4, 14, 0.42)', px, py + TILE - 4, TILE, 4);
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

const WOOD = { dark: '#3a2412', mid: PALETTE.doorWood, lit: '#9a6e3e', iron: '#2a2a33', ironLit: '#6a6a7a' } as const;

export function drawDoor(
  ctx: CanvasRenderingContext2D,
  map: TileMap,
  biome: BiomePalette,
  tx: number,
  ty: number,
  locked: boolean,
): void {
  const t = tones(biome);
  const px = tx * TILE;
  const py = ty * TILE;
  if (!locked) {
    // An open doorway: a worn sill between stone jambs, the leaves thrown back.
    slabs(ctx, map, biome, tx, ty);
    const sill = t.floor[clampTone(MID + 3)];
    // A passage running east to west has its jambs above and below.
    const sideways = solid(map, tx, ty - 1) && solid(map, tx, ty + 1) && !solid(map, tx - 1, ty);
    if (sideways) {
      rect(ctx, sill, px + 3, py + 8, TILE - 6, TILE - 16);
      rect(ctx, 'rgba(6, 4, 14, 0.4)', px, py + 6, TILE, 2);
      for (const y of [py, py + TILE - 6]) {
        rect(ctx, t.cap, px, y, TILE, 6);
        rect(ctx, t.capLit, px, y, TILE, 2);
        rect(ctx, WOOD.dark, px + 4, y + 1, TILE - 8, 4);
        rect(ctx, WOOD.mid, px + 5, y + 1, TILE - 10, 3);
        rect(ctx, WOOD.lit, px + 5, y + 1, TILE - 10, 1);
        rect(ctx, WOOD.ironLit, px + 8, y + 2, 2, 2);
        rect(ctx, WOOD.ironLit, px + TILE - 10, y + 2, 2, 2);
      }
      return;
    }
    rect(ctx, sill, px + 8, py + 3, TILE - 16, TILE - 6);
    for (const x of [px, px + TILE - 7]) {
      rect(ctx, t.cap, x, py, 7, TILE);
      rect(ctx, t.capLit, x, py, 7, 2);
      rect(ctx, WOOD.dark, x + 1, py + 3, 5, TILE - 6);
      rect(ctx, WOOD.mid, x + 2, py + 4, 3, TILE - 8);
      rect(ctx, WOOD.lit, x + 2, py + 4, 1, TILE - 8);
      rect(ctx, WOOD.ironLit, x + 2, py + 8, 3, 2);
      rect(ctx, WOOD.ironLit, x + 2, py + TILE - 11, 3, 2);
    }
    rect(ctx, 'rgba(6, 4, 14, 0.3)', px + 7, py, 2, TILE);
    return;
  }
  // Barred: a stone frame, three iron-bound planks and a lock worth a key.
  rect(ctx, t.cap, px, py, TILE, TILE);
  rect(ctx, t.capLit, px, py, TILE, 2);
  rect(ctx, '#120a05', px + 2, py + 3, TILE - 4, TILE - 3);
  for (let i = 0; i < 3; i++) {
    rect(ctx, WOOD.mid, px + 4 + i * 8, py + 5, 7, TILE - 5);
    rect(ctx, WOOD.lit, px + 4 + i * 8, py + 5, 1, TILE - 5);
    rect(ctx, WOOD.dark, px + 10 + i * 8, py + 5, 1, TILE - 5);
  }
  for (const y of [py + 9, py + 25]) {
    rect(ctx, WOOD.iron, px + 3, y, TILE - 6, 3);
    rect(ctx, WOOD.ironLit, px + 3, y, TILE - 6, 1);
    rect(ctx, WOOD.ironLit, px + 5, y + 1, 1, 1);
    rect(ctx, WOOD.ironLit, px + TILE - 7, y + 1, 1, 1);
  }
  rect(ctx, '#5a4412', px + 10, py + 14, 12, 11);
  rect(ctx, PALETTE.doorLocked, px + 11, py + 15, 10, 9);
  rect(ctx, PALETTE.keyGold, px + 11, py + 15, 10, 2);
  rect(ctx, '#120a05', px + 15, py + 18, 2, 4);
  rect(ctx, '#120a05', px + 14, py + 18, 4, 2);
}

export function drawStairs(
  ctx: CanvasRenderingContext2D,
  biome: BiomePalette,
  tx: number,
  ty: number,
  locked: boolean,
  time: number,
): void {
  const t = tones(biome);
  const px = tx * TILE;
  const py = ty * TILE;
  rect(ctx, t.cap, px - 2, py - 2, TILE + 4, TILE + 4);
  rect(ctx, t.capLit, px - 2, py - 2, TILE + 4, 2);
  rect(ctx, t.capShade, px - 2, py + TILE, TILE + 4, 2);
  rect(ctx, '#05030a', px + 2, py + 2, TILE - 4, TILE - 4);
  // Treads falling away into the dark.
  for (let step = 0; step < 4; step++) {
    const tread = mixHex(PALETTE.stairs, '#05030a', locked ? 0.55 + step * 0.1 : step * 0.22);
    rect(ctx, tread, px + 3 + step * 3, py + 4 + step * 6, TILE - 6 - step * 6, 4);
    if (!locked) rect(ctx, mixHex(PALETTE.stairsGlow, '#05030a', step * 0.24), px + 3 + step * 3, py + 4 + step * 6, TILE - 6 - step * 6, 1);
  }
  if (locked) {
    for (let bar = 0; bar < 4; bar++) {
      rect(ctx, '#6a6a78', px + 5 + bar * 7, py + 2, 2, TILE - 4);
      rect(ctx, '#9a9aa8', px + 5 + bar * 7, py + 2, 1, TILE - 4);
    }
    rect(ctx, '#4a4a58', px + 3, py + 14, TILE - 6, 3);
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

/**
 * The dungeon's out-of-bounds: solid rock the torches never reach. Not pure
 * black (that reads as a missing tile) and not the starfield (that belongs to
 * the planes): the wall tone taken most of the way down, with a sparse grain
 * so a large expanse still reads as a surface.
 */
export function drawBedrock(ctx: CanvasRenderingContext2D, biome: BiomePalette, tx: number, ty: number): void {
  const px = tx * TILE;
  const py = ty * TILE;
  rect(ctx, mixHex(biome.wallFace, '#000000', 0.62), px, py, TILE, TILE);
  let h = (tx * 83492791) ^ (ty * 29874361);
  h = (h ^ (h >>> 13)) >>> 0;
  if (h % 3 !== 0) return; // most tiles stay plain; grain is an accent
  const gx = px + (h % (TILE - 3));
  h = (h * 1664525 + 1013904223) >>> 0;
  const gy = py + (h % (TILE - 2));
  rect(ctx, mixHex(biome.wallFace, '#000000', 0.48), gx, gy, 3, 2);
}

/**
 * The edge of the world on a plane: a flat well of the plane's own dark with a
 * scatter of far lights, placed by a hash of the tile, so the field is steady
 * as the camera moves and the same on every replay of the floor.
 */
export function drawVoid(ctx: CanvasRenderingContext2D, biome: BiomePalette, tx: number, ty: number): void {
  const px = tx * TILE;
  const py = ty * TILE;
  rect(ctx, biome.wallFace, px, py, TILE, TILE);
  let h = (tx * 73856093) ^ (ty * 19349663);
  h = (h ^ (h >>> 13)) >>> 0;
  const stars = h % 3; // 0-2 far lights per tile: sparse, never a texture
  for (let i = 0; i < stars; i++) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const sx = px + (h % (TILE - 2));
    h = (h * 1664525 + 1013904223) >>> 0;
    const sy = py + (h % (TILE - 2));
    const bright = (h >>> 16) % 4 === 0;
    rect(ctx, bright ? biome.flameInner : biome.wallTop, sx, sy, bright ? 2 : 1, bright ? 2 : 1);
  }
}

/** A wall torch: an iron sconce and a flame that leans and gutters. */
export function drawTorch(
  ctx: CanvasRenderingContext2D,
  biome: BiomePalette,
  tx: number,
  ty: number,
  time: number,
): void {
  const px = tx * TILE;
  const py = ty * TILE;
  rect(ctx, biome.cold ? '#2a3146' : '#1c130b', px + 12, py + 18, 8, 3);
  rect(ctx, biome.cold ? '#3a4258' : '#2c2014', px + 14, py + 19, 4, 8);
  rect(ctx, biome.cold ? '#56607c' : '#4a3620', px + 14, py + 19, 1, 8);
  const flick = Math.sin(time * 11 + tx * 3.1 + ty * 1.7);
  const lean = flick > 0.45 ? 1 : flick < -0.45 ? -1 : 0;
  const tall = flick > 0.3 ? 1 : 0;
  rect(ctx, biome.flameOuter, px + 11, py + 9 - tall, 10, 10 + tall);
  rect(ctx, biome.flameOuter, px + 13 + lean, py + 5 - tall, 6, 5);
  rect(ctx, biome.flameOuter, px + 15 + lean, py + 3 - tall, 2, 3);
  rect(ctx, biome.flameInner, px + 13, py + 11 + (flick > -0.2 ? 0 : 1), 6, 7);
  rect(ctx, biome.flameInner, px + 14 + lean, py + 8, 4, 4);
  rect(ctx, '#ffffff', px + 15, py + 14, 2, 3);
}

/** Everything about one tile that never moves. */
export function paintTile(ctx: CanvasRenderingContext2D, map: TileMap, biome: BiomePalette, tx: number, ty: number): void {
  const tile = map.get(tx, ty);
  switch (tile) {
    case Tile.Void:
      // Not one thing in both worlds: on a plane it is the edge of the world,
      // in the dungeon it is unlit bedrock, where stars would be nonsense.
      if (biome.style === 'void') drawVoid(ctx, biome, tx, ty);
      else drawBedrock(ctx, biome, tx, ty);
      break;
    case Tile.Floor:
      drawFloor(ctx, map, biome, tx, ty, 0, true);
      break;
    case Tile.Wall:
    case Tile.TorchWall:
      // Past the gate a solid tile is not masonry, it is where the plane
      // stops. Collision, sight and pathing read the same tile either way.
      if (biome.style === 'void') {
        drawVoid(ctx, biome, tx, ty);
        drawCliff(ctx, map, biome, tx, ty);
      } else {
        drawWall(ctx, map, biome, tx, ty);
      }
      break;
    case Tile.CrackedWall:
      drawCrackedWall(ctx, map, biome, tx, ty);
      break;
    case Tile.Door:
    case Tile.LockedDoor:
      drawDoor(ctx, map, biome, tx, ty, tile === Tile.LockedDoor);
      break;
    case Tile.Stairs:
      // The stairwell is drawn live; under it lies plain floor.
      drawFloor(ctx, map, biome, tx, ty, 0, true);
      break;
  }
}

/** What moves on a tile, drawn every frame over the kept stone. */
export function paintTileMotion(
  ctx: CanvasRenderingContext2D,
  map: TileMap,
  biome: BiomePalette,
  tx: number,
  ty: number,
  time: number,
  drift: number,
  stairsLocked: boolean,
): void {
  const tile = map.get(tx, ty);
  if (tile === Tile.TorchWall) drawTorch(ctx, biome, tx, ty, time);
  else if (tile === Tile.Stairs) drawStairs(ctx, biome, tx, ty, stairsLocked, time);
  else if (tile === Tile.Floor && floorMoves(biome, tx, ty)) drawFloorMotion(ctx, biome, tx, ty, drift);
}

/** Whether a tile has anything for paintTileMotion to draw. */
export function tileMoves(map: TileMap, biome: BiomePalette, tx: number, ty: number): boolean {
  const tile = map.get(tx, ty);
  return tile === Tile.TorchWall || tile === Tile.Stairs || (tile === Tile.Floor && floorMoves(biome, tx, ty));
}
