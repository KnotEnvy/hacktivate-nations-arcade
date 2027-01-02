/** Projects the road ahead into screen slices: curves and hills accumulate with distance. */
import { SEG, type Segment, type Track } from '../sim/track';
import { ROAD_HALF } from '../sim/tuning';
import { WIDTH } from './canvas';
import { CAM_HEIGHT, FOCAL, PLAYER_DZ, WIDE, type View } from './view';

export const DRAW = 180;
const CURVE_VIS = 3.2;
const HILL_VIS = 2;
const NEAR = 1.6;

export interface Slice {
  /** Metres ahead of the camera. */
  z: number;
  /** Sideways and vertical offset of the road centre, metres. */
  off: number;
  high: number;
  x: number;
  y: number;
  /** Screen half-width of the road, and pixels per metre. */
  w: number;
  scale: number;
  /** Nothing in this segment shows below this line (hill crests). */
  clip: number;
  segment: Segment;
}

export interface Point {
  x: number;
  y: number;
  scale: number;
  z: number;
  clip: number;
}

export class Camera {
  readonly slices: Slice[] = [];
  /** The shape being drawn; set before `update`. */
  view: View = WIDE;
  private base = 0;
  private camZ = 0;
  private camX = 0;
  private camY = 0;

  /** World index of the first slice's segment. */
  get first(): number {
    return this.base;
  }

  update(track: Track, z: number, x: number): void {
    this.camZ = z - PLAYER_DZ;
    this.base = Math.floor(this.camZ / SEG);
    this.camX = x * ROAD_HALF * 0.85;
    const count = track.segments.length;
    const at = (i: number) => track.segments[(((this.base + i) % count) + count) % count];
    const frac = this.camZ / SEG - this.base;
    const own = z / SEG - Math.floor(z / SEG);
    const under = at(Math.floor(z / SEG) - this.base);
    this.camY = (under.y1 + (under.y2 - under.y1) * own) * HILL_VIS + CAM_HEIGHT;

    let off = 0;
    let slope = -at(0).curve * frac * CURVE_VIS;
    for (let i = 0; i <= DRAW; i++) {
      const segment = at(i);
      const slice = (this.slices[i] ??= {} as Slice);
      slice.segment = segment;
      slice.z = (i - frac) * SEG;
      slice.off = off;
      slice.high = segment.y1 * HILL_VIS;
      const depth = Math.max(NEAR, slice.z);
      slice.scale = (FOCAL * this.view.zoom) / depth;
      slice.x = WIDTH / 2 + (off - this.camX) * slice.scale;
      slice.y = this.view.horizon + (this.camY - slice.high) * ((FOCAL * this.view.stretch) / depth);
      slice.w = ROAD_HALF * slice.scale;
      off += slope;
      slope += segment.curve * CURVE_VIS;
    }
  }

  /** Index of the segment a world distance falls in, relative to the camera. */
  indexOf(z: number): number {
    return Math.floor(z / SEG) - this.base;
  }

  /** Where something at distance `z` and road position `x`, `up` metres high, lands. */
  project(z: number, x: number, up = 0, out: Point = { x: 0, y: 0, scale: 0, z: 0, clip: 0 }): Point | null {
    const depth = z - this.camZ;
    const i = this.indexOf(z);
    // Nothing has a place on screen until the first frame has been projected.
    if (depth < NEAR + 0.5 || i < 0 || i >= DRAW || !this.slices.length) return null;
    const a = this.slices[i];
    const b = this.slices[i + 1];
    const t = z / SEG - Math.floor(z / SEG);
    out.z = depth;
    out.scale = (FOCAL * this.view.zoom) / depth;
    out.x = WIDTH / 2 + (a.off + (b.off - a.off) * t + x * ROAD_HALF - this.camX) * out.scale;
    // The road plane is stretched; heights above it are drawn like the sprites.
    const road = (this.camY - (a.high + (b.high - a.high) * t)) * ((FOCAL * this.view.stretch) / depth);
    out.y = this.view.horizon + road - up * out.scale;
    out.clip = a.clip;
    return out;
  }
}
