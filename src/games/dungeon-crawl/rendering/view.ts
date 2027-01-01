// Where the world is drawn on the canvas, and how close the camera stands. A
// wide canvas is the 800x600 room it always was. An upright phone's canvas is
// taller: a band for the readouts, the world under it, and the action slots
// laid over the foot of the world. Pure geometry; nothing in the rules reads it.

import { VIEW } from '../data/constants';
import { WORLD_ZOOM } from '../ui/draw';
import { HUD_CLEAR } from './sightlines';

/** The readouts above the world, and the row of slots over its foot. */
export const BAND = 150;
export const SLOTS = 112;

/** Closeups that keep a 32px tile on whole pixels, nearest first. */
const ZOOMS = [1.75, 1.625, 1.5, 1.375, 1.25] as const;

/** The torch's light fades out a little past its radius (see Lighting). */
const GLOW = 1.12;

/**
 * The most world an upright view shows from top to bottom: as far as the wide
 * view sees from side to side, so turning the phone never shows farther.
 */
const MAX_WORLD_HEIGHT = VIEW.WIDTH / WORLD_ZOOM;

export interface View {
  tall: boolean;
  /** The canvas's height. */
  height: number;
  zoom: number;
  /** The world's rectangle on the canvas. */
  top: number;
  h: number;
  /** How much of that rectangle is clear of the slots. */
  clear: number;
  /** The smallest type to draw inside the world, in world px (0: as authored). */
  minType: number;
}

/** 11 css px on a 320px-wide phone, in canvas units. */
const LEGIBLE = 28;

/**
 * The view for a canvas of this height, for a hero whose torch reaches
 * `torch` px. Upright, the camera stands as close as it can while the whole
 * pool of torchlight stays on screen; a wider torch steps it back.
 */
export function viewFor(height: number, torch: number): View {
  if (height <= VIEW.HEIGHT) {
    const wide = { zoom: WORLD_ZOOM, top: 0, h: VIEW.HEIGHT, clear: VIEW.HEIGHT, minType: 0 };
    return { tall: false, height, ...wide };
  }
  const room = height - BAND;
  const zoom =
    ZOOMS.find(
      z => VIEW.WIDTH / 2 / z >= torch * GLOW && (room - SLOTS) / 2 / z >= torch * 0.96,
    ) ?? WORLD_ZOOM;
  const h = Math.min(room, Math.round(MAX_WORLD_HEIGHT * zoom));
  const minType = Math.ceil(LEGIBLE / zoom);
  return { tall: true, height, zoom, top: height - h, h, clear: h - SLOTS, minType };
}

export interface Camera {
  x: number;
  y: number;
}

/** The hero in the middle of the clear part, held inside the map. */
export function cameraFor(view: View, player: { x: number; y: number }, worldW: number, worldH: number): Camera {
  const w = VIEW.WIDTH / view.zoom;
  const h = view.h / view.zoom;
  const clear = view.clear / view.zoom;
  // The floor's last rows may rise clear of the action slots.
  const under = view.tall ? SLOTS / view.zoom : HUD_CLEAR / view.zoom;
  let x = Math.max(0, Math.min(worldW - w, player.x - w / 2));
  let y = Math.max(0, Math.min(worldH - h + under, player.y - clear / 2));
  if (worldW <= w) x = (worldW - w) / 2;
  if (view.tall) {
    if (worldH <= clear) y = (worldH - clear) / 2;
  } else if (worldH <= h) {
    y = (worldH - h) / 2;
  }
  return { x, y };
}

/** Upright, the world keeps to its own rectangle under the band. */
export function enterWorldRect(ctx: CanvasRenderingContext2D, view: View): void {
  ctx.beginPath();
  ctx.rect(0, view.top, VIEW.WIDTH, view.h);
  ctx.clip();
  ctx.translate(0, view.top);
}

/** Puts the context in world space under a camera at (camX, camY). */
export function enterWorld(ctx: CanvasRenderingContext2D, view: View, camX: number, camY: number): void {
  const { zoom } = view;
  if (view.tall) enterWorldRect(ctx, view);
  ctx.scale(zoom, zoom);
  // Whole screen pixels, so tiles never show seams.
  ctx.translate(Math.round(-camX * zoom) / zoom, Math.round(-camY * zoom) / zoom);
}
