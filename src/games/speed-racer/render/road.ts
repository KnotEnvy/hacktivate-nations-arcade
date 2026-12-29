// The ground and tarmac, painted near to far so hills hide what is behind them.

import { idleTime } from '@/games/shared/fx/comfort';
import { STAGES } from '../content/stages';
import { DRAW, type Camera } from './camera';
import { mix, quad, WIDTH, HEIGHT, type Ctx } from './canvas';

const HAZE = 12;

interface Paint {
  ground: [string, string];
  right: [string, string];
  road: [string, string];
  rumble: [string, string];
  lane: string;
  glint: string;
}

// Each section's colours, pre-blended into its own haze by distance.
const palettes: Paint[][] = [];

function palette(stage: number, haze: number): Paint {
  if (!palettes[stage]) {
    const look = STAGES[stage].look;
    palettes[stage] = Array.from({ length: HAZE }, (_, i) => {
      const t = Math.pow(i / (HAZE - 1), 1.4) * 0.92;
      const fade = (c: string) => mix(c, look.fog, t);
      // The two bands are pushed a little apart so speed reads in the tarmac.
      const pair = (c: [string, string], lift = 0): [string, string] => [fade(mix(c[0], '#ffffff', lift)), fade(c[1])];
      return {
        ground: pair(look.ground),
        right: pair(look.rightGround ?? look.ground),
        road: pair(look.road, 0.05),
        rumble: pair(look.rumble),
        lane: fade(look.lane),
        glint: fade(mix(look.ground[0], '#ffffff', 0.32)),
      };
    });
  }
  return palettes[stage][haze];
}

/** One segment on screen: its near edge and its far edge. */
interface Edge {
  y: number;
  x: number;
  w: number;
  top: number;
  farX: number;
  farW: number;
}

/** A strip between two road positions (in half-widths) across one segment. */
function strip(g: Ctx, e: Edge, from: number, to: number, fill: string): void {
  quad(
    g,
    e.x + e.w * from, e.y,
    e.x + e.w * to, e.y,
    e.farX + e.farW * to, e.top,
    e.farX + e.farW * from, e.top,
    fill
  );
}

/** `sunX` is where the low sun sits, so water under it catches the light. */
export function drawRoad(g: Ctx, camera: Camera, base: number, clock: number, sunX: number | null): void {
  const time = idleTime(clock);
  // Everything below `floor` is already painted. Edges land on whole pixels so
  // neighbouring strips meet without hairline seams.
  let floor = HEIGHT;
  for (let i = 0; i < DRAW; i++) {
    const near = camera.slices[i];
    const far = camera.slices[i + 1];
    near.clip = floor;
    const top = Math.floor(far.y);
    if (far.z <= 1.6 || top >= floor) continue;
    const ny = floor;
    const span = near.y - far.y;
    const t = span > 0 ? Math.min(1, Math.max(0, (near.y - ny) / span)) : 0;
    const nx = near.x + (far.x - near.x) * t;
    const nw = near.w + (far.w - near.w) * t;
    const edge: Edge = { y: ny, x: nx, w: nw, top, farX: far.x, farW: far.w };
    const stage = near.segment.stage;
    const surface = STAGES[stage].surface;
    const haze = Math.min(HAZE - 1, Math.floor((Math.max(0, near.z) / 620) * HAZE));
    const paint = palette(stage, haze);
    const world = base + i;
    const band = Math.floor(world / 3) & 1;
    const coast = !!STAGES[stage].look.rightGround;

    g.fillStyle = paint.ground[band];
    g.fillRect(0, top, WIDTH, ny - top);
    if (coast) quad(g, nx + nw, ny, WIDTH + 2, ny, WIDTH + 2, top, far.x + far.w, top, paint.right[band]);

    // Glints on water and tufts on land, fixed to the ground so they rush past.
    if (haze < 6 && i < 80) {
      const water = surface === 'water' || surface === 'bridge';
      const seed = (world * 7919) % 997;
      for (let k = 0; k < 3; k++) {
        const side = water || coast ? (k & 1 ? -1 : 1) : (seed + k) & 1 ? 1 : -1;
        const wet = water || (coast && side > 0);
        const out = 1.35 + (((seed * (k + 3)) % 61) / 61) * 5;
        const x = far.x + side * far.w * out;
        if (x < -30 || x > WIDTH + 30) continue;
        const shimmer = wet ? 0.6 + 0.4 * Math.sin(time * 3 + seed + k) : 1;
        // Capped, so the near ones stay as flecks and never become blocks.
        const tall = Math.max(1, Math.min(wet ? 2.5 : 7, (ny - top) * (wet ? 0.16 : 0.4)));
        g.fillStyle = wet || k === 2 ? paint.glint : paint.ground[band ^ 1];
        g.fillRect(x, top, Math.max(1.5, Math.min(wet ? 34 : 14, far.w * (wet ? 0.22 : 0.07)) * shimmer), tall);
      }
    }
    if (coast && sunX !== null && far.x + far.w * 1.2 < sunX) {
      const wave = Math.sin(time * 4 + world * 1.7);
      const half = (16 + (i % 5) * 7) * (0.75 + 0.25 * wave);
      g.fillStyle = 'rgba(255,214,140,0.42)';
      g.fillRect(Math.max(far.x + far.w * 1.2, sunX - half + wave * 6), top, half * 2, Math.max(1, Math.min(3, (ny - top) * 0.35)));
    }

    if (surface === 'water') {
      strip(g, edge, -1.06, 1.06, paint.road[band]);
      if (world % 3 === 0) {
        strip(g, edge, -1.09, -1.02, paint.rumble[0]);
        strip(g, edge, 1.02, 1.09, paint.rumble[0]);
      }
      // Broken light on the channel, sliding under the hull.
      if (i < 70 && world % 2 === 0) {
        for (let k = 0; k < 3; k++) {
          const at = (((world * (k * 37 + 23)) % 97) / 97) * 1.8 - 0.9;
          const sway = 0.04 * Math.sin(time * 3 + world + k);
          strip(g, edge, at + sway, at + sway + 0.014 + 0.01 * k, k ? 'rgba(160,220,255,0.3)' : 'rgba(255,190,170,0.4)');
        }
      }
      // Ripple lines stand in for lane markings on the water.
      if (world % 5 === 0) {
        const drift = 0.05 * Math.sin(time * 2 + world);
        for (const lane of [-0.48, 0, 0.48]) strip(g, edge, lane - 0.07 + drift, lane + 0.07 + drift, paint.lane);
      }
    } else {
      strip(g, edge, -1.14, 1.14, paint.rumble[band]);
      strip(g, edge, -1.02, 1.02, paint.road[band]);
      // Tyre-polished tracks down each lane.
      if (i < 70) for (const lane of [-0.72, -0.24, 0.24, 0.72]) strip(g, edge, lane - 0.085, lane + 0.085, 'rgba(12,6,30,0.13)');
      strip(g, edge, -0.95, -0.92, paint.lane);
      strip(g, edge, 0.92, 0.95, paint.lane);
      if (band === 0) for (const lane of [-0.48, 0, 0.48]) strip(g, edge, lane - 0.012, lane + 0.012, paint.lane);
    }
    floor = top;
  }
  camera.slices[DRAW].clip = floor;
}
