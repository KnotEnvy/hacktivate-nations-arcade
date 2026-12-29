import type { Hazard, StageDef } from '../content/stageTypes';
import type { Rect, World } from './types';

export const PISTON_WARN = 0.85;

const cycle = (h: Hazard, time: number): number =>
  h.period > 0 ? (time + h.phase) % h.period : 0;

export interface HazardState {
  /** The area that hurts right now, or null. */
  rect: Rect | null;
  /** 0..1 as a cyclic hazard winds up. */
  warning: number;
  /** Where it is, for drawing, even when harmless. */
  x: number;
  y: number;
  /** 0..1 through the live window. */
  live: number;
}

export function hazardState(h: Hazard, world: World): HazardState {
  const idle: HazardState = { rect: null, warning: 0, x: h.x, y: h.y, live: 0 };
  switch (h.kind) {
    case 'slag':
      return { ...idle, rect: { x: h.x, y: h.y + 6, w: h.w, h: h.h }, live: 1 };
    case 'jet':
    case 'piston': {
      const t = cycle(h, world.time);
      if (t < h.on) {
        return { ...idle, rect: { x: h.x, y: h.y, w: h.w, h: h.h }, live: 1 - t / h.on };
      }
      const left = h.period - t;
      return { ...idle, warning: left < PISTON_WARN ? 1 - left / PISTON_WARN : 0 };
    }
    case 'signal': {
      const z0 = h.zone0 ?? 0;
      const z1 = h.zone1 ?? 0;
      const t = cycle(h, world.time);
      const x = z1 - t * (h.speed ?? 0);
      const near = world.player.x > z0 - 500 && world.player.x < z1 + 300;
      if (x < z0) {
        const left = h.period - t;
        return { ...idle, x: z1, warning: near && left < 1 ? 1 - left : 0 };
      }
      return { ...idle, x, rect: { x, y: h.y, w: h.w, h: h.h }, live: 1 };
    }
    case 'rising': {
      const start = world.timers[h.key];
      if (start === undefined) return idle;
      const y = Math.max(h.stopY ?? 0, h.y - (world.time - start) * (h.speed ?? 0));
      return { ...idle, y, rect: { x: h.x, y: y + 8, w: h.w, h: 700 }, live: 1 };
    }
  }
}

export function hazardAt(
  stage: StageDef,
  world: World,
  body: Rect,
  hits: (a: Rect, b: Rect) => boolean
): Hazard | null {
  for (const h of stage.hazards) {
    const state = hazardState(h, world);
    if (state.rect && hits(body, state.rect)) return h;
  }
  return null;
}
