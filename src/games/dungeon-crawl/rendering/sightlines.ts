// What the chrome must not hide. The slots and the hero panel thin out when
// something in the world is under them, and an attack being readied off-screen
// is flagged at the edge, so a closer camera never costs the warning.

import { PALETTE, VIEW } from '../data/constants';

interface Point {
  x: number;
  y: number;
  alive?: boolean;
}

export interface WorldView {
  camX: number;
  camY: number;
  zoom: number;
  hero: Point;
  enemies: ReadonlyArray<Point & { windup: number }>;
  boss: (Point & { phase: string }) | null;
  projectiles: ReadonlyArray<Point & { vx: number; vy: number; kind: string }>;
  /** Pickups, chests, urns and traps. */
  things: ReadonlyArray<Point>;
  /** Upright only: the world's rectangle on the canvas, and the slots' top. */
  top?: number;
  bottom?: number;
  slotsAt?: number;
}

/** Screen pixels the camera may drop below the map, under the action slots. */
export const HUD_CLEAR = 40;

/** Half a sprite, in world pixels. */
const BODY = 16;
const EDGE = 24;
/** Markers stop short of the action slots, and step aside from the hero panel. */
const FLOOR = VIEW.HEIGHT - 84;
const PANEL_CORNER = { x: 292, y: 140 } as const;

/** Is anything alive drawn inside this screen rectangle? */
export function somethingUnder(world: WorldView, x: number, y: number, w: number, h: number): boolean {
  const reach = BODY * world.zoom;
  const under = (p: Point): boolean => {
    if (p.alive === false) return false;
    const sx = (p.x - world.camX) * world.zoom;
    const sy = (p.y - world.camY) * world.zoom + (world.top ?? 0);
    return sx > x - reach && sx < x + w + reach && sy > y - reach && sy < y + h + reach;
  };
  return (
    under(world.hero) ||
    (world.boss !== null && under(world.boss)) ||
    world.enemies.some(under) ||
    world.projectiles.some(under) ||
    world.things.some(under)
  );
}

export interface Threat {
  /** Screen position, clamped to the edge. */
  x: number;
  y: number;
  kind: 'windup' | 'bolt';
}

/** Off-screen wind-ups, and hostile bolts on their way in. */
export function offscreenThreats(world: WorldView): Threat[] {
  const threats: Threat[] = [];
  const upright = world.top !== undefined;
  const top = world.top ?? 0;
  const bottom = world.bottom ?? VIEW.HEIGHT;
  const lowest = world.slotsAt !== undefined ? world.slotsAt - EDGE : FLOOR;
  const flag = (p: Point, kind: Threat['kind']): void => {
    const x = (p.x - world.camX) * world.zoom;
    const y = (p.y - world.camY) * world.zoom + top;
    if (x >= 0 && x <= VIEW.WIDTH && y >= top && y <= bottom) return;
    const at = {
      x: Math.max(EDGE, Math.min(VIEW.WIDTH - EDGE, x)),
      y: Math.max(top + EDGE, Math.min(lowest, y)),
    };
    // Upright, the hero panel has its own band; there is nothing to step round.
    if (!upright && at.x < PANEL_CORNER.x && at.y < PANEL_CORNER.y) at.x = PANEL_CORNER.x;
    threats.push({ ...at, kind });
  };
  for (const enemy of world.enemies) {
    if (enemy.alive && enemy.windup > 0) flag(enemy, 'windup');
  }
  if (world.boss?.alive && world.boss.phase === 'telegraph') flag(world.boss, 'windup');
  for (const shot of world.projectiles) {
    if (!shot.alive || shot.kind !== 'bolt') continue;
    const closing = shot.vx * (world.hero.x - shot.x) + shot.vy * (world.hero.y - shot.y) > 0;
    if (closing) flag(shot, 'bolt');
  }
  return threats;
}

export function drawThreats(ctx: CanvasRenderingContext2D, world: WorldView): void {
  // A phone shows these units small: the upright markers are drawn half again.
  const k = world.top !== undefined ? 1.5 : 1;
  for (const threat of offscreenThreats(world)) {
    ctx.save();
    ctx.translate(Math.round(threat.x), Math.round(threat.y));
    ctx.scale(k, k);
    const x = 0;
    const y = 0;
    ctx.fillStyle = 'rgba(10, 7, 5, 0.9)';
    ctx.fillRect(x - 13, y - 13, 26, 26);
    ctx.strokeStyle = threat.kind === 'bolt' ? '#ff6a5e' : PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 13, y - 13, 26, 26);
    ctx.lineWidth = 1;
    ctx.fillStyle = threat.kind === 'bolt' ? '#ff6a5e' : PALETTE.gold;
    if (threat.kind === 'bolt') {
      ctx.fillRect(x - 5, y - 5, 10, 10);
    } else {
      ctx.fillRect(x - 3, y - 9, 6, 11);
      ctx.fillRect(x - 3, y + 5, 6, 5);
    }
    ctx.restore();
  }
}
