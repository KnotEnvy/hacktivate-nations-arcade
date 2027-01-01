// Where everything stands, for each shape of screen. The 4:3 picture is the
// one the constants in layout.ts describe. An upright phone gets a tall one:
// the sheet of strips is the top bar, the valley and yard, the beds across the
// whole width, then the next job and two rows of tools under the thumbs.

import { ownedRect } from '../sim/rules';
import {
  BAR_Y,
  SHELF,
  SPOTS,
  TILE_H,
  TILE_W,
  WORKSHOP_X,
  WORKSHOP_Y,
  fieldRect,
  tileRect,
  zoomOf,
  type Rect,
  type SpotId,
} from './layout';

export type ShelfId = keyof typeof SHELF | 'lens';
export type YardSpot = SpotId | 'dog';
export type Shop = keyof typeof WORKSHOP_X;

export interface Offset {
  x: number;
  y: number;
}

export interface Stage {
  tall: boolean;
  /** Canvas height. */
  h: number;
  land: number;
  /** A bed's rect on the screen. */
  bed(i: number): Rect;
  /** All the owned beds. */
  field: Rect;
  /** Screen units per unit of bed art. */
  zoom: number;
  /** The top of the tool shelf: weather and nightfall stop here. */
  barY: number;
  shelf: Record<ShelfId, Rect>;
  /** The farm card, and Aunt Hazel's words over it. */
  next: Rect;
  lesson: Rect;
  skip: Rect;
  /** One-tap chores, most urgent first. */
  chores(count: number): Rect[];
  spots: Record<YardSpot, Rect>;
  /** Where each workshop stands: its middle and its foot. */
  shops: Record<Shop, Offset>;
  /**
   * How far each part of the painted valley has moved from its place on the
   * 4:3 picture. `far` is everything beyond the hedge.
   */
  shift: Record<
    'far' | 'house' | 'barn' | 'well' | 'hives' | 'coop' | 'pond',
    Offset
  >;
  /** The paddock the cows and sheep share. */
  paddock: Rect;
  /** Where coins fly to. */
  purse: Offset;
  /** The top of the news line. */
  newsY: number;
}

const DOG: Rect = { x: 80, y: 192, w: 56, h: 46 };
const ZERO: Offset = { x: 0, y: 0 };

function deskStage(land: number): Stage {
  const zoom = zoomOf(land);
  const shops = Object.fromEntries(
    Object.entries(WORKSHOP_X).map(([id, x]) => [id, { x, y: WORKSHOP_Y }])
  ) as Record<Shop, Offset>;
  return {
    tall: false,
    h: 600,
    land,
    bed: i => tileRect(i, land),
    field: fieldRect(land),
    zoom,
    barY: BAR_Y,
    shelf: { ...SHELF, lens: { x: 706, y: 412, w: 90, h: 90 } },
    next: { x: 146, y: 63, w: 394, h: 74 },
    lesson: { x: 120, y: 66, w: 576, h: 94 },
    skip: { x: 588, y: 70, w: 92, h: 86 },
    chores: count =>
      Array.from({ length: count }, (_, i) => ({
        x: 4,
        y: 414 - i * 90,
        w: 132,
        h: 88,
      })),
    spots: { ...SPOTS, pasture: { ...SPOTS.pasture, h: 130 }, dog: DOG },
    shops,
    shift: {
      far: ZERO,
      house: ZERO,
      barn: ZERO,
      well: ZERO,
      hives: ZERO,
      coop: ZERO,
      pond: ZERO,
    },
    paddock: SPOTS.pasture,
    purse: { x: 506, y: 31 },
    newsY: 140,
  };
}

const TOP_H = 164;
/** The band of yard between the far valley and the beds. */
const YARD_MIN = 220;
const YARD_MAX = 320;
const ACTION_H = 104;
/** What five rows of beds would like. */
const FIELD_WANT = 580;

function tallStage(h: number, land: number): Stage {
  const rowH = h < 1450 ? 112 : 126;
  const trayY = h - rowH * 2 - 10;
  const actionY = trayY - ACTION_H - 6;
  const yardY = TOP_H + 4;
  const yardH = Math.max(
    YARD_MIN,
    Math.min(YARD_MAX, actionY - yardY - FIELD_WANT - 12)
  );

  const own = ownedRect(land);
  const areaY = yardY + yardH + 8;
  const areaH = actionY - 8 - areaY;
  const pitchX = Math.min(180, Math.floor(788 / own.cols));
  const pitchY = Math.min(
    Math.floor(areaH / own.rows),
    Math.floor(pitchX * 1.5)
  );
  const zoom = Math.min(pitchX / TILE_W, (pitchY / TILE_H) * 1.08);
  const field: Rect = {
    x: 400 - (own.cols * pitchX) / 2,
    y: areaY + Math.floor((areaH - own.rows * pitchY) / 2),
    w: own.cols * pitchX,
    h: own.rows * pitchY,
  };
  const bed = (i: number): Rect => ({
    x: field.x + ((i % 8) - own.col) * pitchX,
    y: field.y + (Math.floor(i / 8) - own.row) * pitchY,
    w: pitchX,
    h: pitchY,
  });

  // Two lines of yard: buildings behind, the well and animals in front.
  const back = yardY + 4;
  const front = yardY + 122;
  const frontH = yardH - 124;
  const spots: Record<YardSpot, Rect> = {
    house: { x: 4, y: back, w: 122, h: 112 },
    dog: { x: 76, y: back + 100, w: 56, h: 46 },
    barn: { x: 668, y: back - 4, w: 128, h: 118 },
    well: { x: 6, y: front + (frontH - 76), w: 76, h: 76 },
    hives: { x: 90, y: front + (frontH - 60), w: 122, h: 56 },
    coop: { x: 216, y: front + (frontH - 90), w: 122, h: 90 },
    pasture: { x: 344, y: front, w: 316, h: frontH },
    pond: { x: 668, y: front + (frontH - 76), w: 124, h: 72 },
  };
  const from = (id: Exclude<YardSpot, 'dog' | 'pasture'>): Offset => ({
    x: spots[id].x - SPOTS[id].x,
    y: spots[id].y - SPOTS[id].y,
  });
  const shops = Object.fromEntries(
    (Object.keys(WORKSHOP_X) as Shop[]).map((id, i) => [
      id,
      { x: 184 + i * 108, y: back + 108 },
    ])
  ) as Record<Shop, Offset>;

  const cell = 160;
  const key = (col: number, row: number): Rect => ({
    x: 3 + col * cell,
    y: trayY + row * rowH,
    w: 154,
    h: rowH - 2,
  });
  const chips = (count: number): Rect[] =>
    Array.from({ length: count }, (_, i) => ({
      x: 794 - (i + 1) * 152,
      y: actionY,
      w: 148,
      h: ACTION_H,
    }));

  return {
    tall: true,
    h,
    land,
    bed,
    field,
    zoom,
    barY: trayY - 4,
    shelf: {
      hand: key(0, 0),
      seed: key(1, 0),
      water: key(2, 0),
      soil: key(3, 0),
      lens: key(4, 0),
      market: key(0, 1),
      town: key(1, 1),
      estate: key(2, 1),
      fast: key(3, 1),
      sleep: key(4, 1),
    },
    next: { x: 6, y: actionY, w: 788, h: ACTION_H },
    lesson: { x: 8, y: TOP_H + 6, w: 784, h: 132 },
    skip: { x: 664, y: TOP_H + 14, w: 120, h: 114 },
    chores: chips,
    spots,
    shops,
    shift: {
      // The river's foot meets the yard.
      far: { x: 0, y: yardY - 160 },
      house: from('house'),
      barn: from('barn'),
      well: from('well'),
      hives: from('hives'),
      coop: from('coop'),
      pond: from('pond'),
    },
    paddock: spots.pasture,
    purse: { x: 362, y: 44 },
    newsY: TOP_H + 8,
  };
}

let cached: { key: string; stage: Stage } | null = null;

/** The stage for a canvas this tall and a farm this big. */
export function stageFor(canvasHeight: number, land: number): Stage {
  const key = `${canvasHeight}:${land}`;
  if (cached?.key !== key) {
    cached = {
      key,
      stage:
        canvasHeight > 600 ? tallStage(canvasHeight, land) : deskStage(land),
    };
  }
  return cached.stage;
}
