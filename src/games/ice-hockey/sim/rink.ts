// Rink geometry in rink units. The origin is the top-left corner of the ice.

export const RINK_W = 740;
export const RINK_H = 424;
export const CORNER_R = 96;
export const GOAL_LINE = 56;
export const GOAL_HALF = 46;
export const GOAL_DEPTH = 26;
export const BLUE_LINE = 262;
export const CY = RINK_H / 2;
export const CX = RINK_W / 2;
export const SKATER_R = 14;
export const PUCK_R = 5;
export const POST_R = 3.5;
export const BENCH_X = RINK_W / 2;

/** 0 is the player's side, which always attacks to the right. */
export type Side = 0 | 1;

export const other = (side: Side): Side => (side === 0 ? 1 : 0);
export const attackDir = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);
/** Goal line x of the net `side` defends. */
export const ownGoalX = (side: Side): number =>
  side === 0 ? GOAL_LINE : RINK_W - GOAL_LINE;
export const targetGoalX = (side: Side): number => ownGoalX(other(side));

export interface Contact {
  x: number;
  y: number;
  /** Inward normal of the boards at the contact. */
  nx: number;
  ny: number;
}

/** Where a circle of radius `r` would be pushed to, or null if it is inside. */
export function boardContact(x: number, y: number, r: number): Contact | null {
  const cornerX =
    x < CORNER_R ? CORNER_R : x > RINK_W - CORNER_R ? RINK_W - CORNER_R : null;
  const cornerY =
    y < CORNER_R ? CORNER_R : y > RINK_H - CORNER_R ? RINK_H - CORNER_R : null;
  if (cornerX !== null && cornerY !== null) {
    const dx = x - cornerX;
    const dy = y - cornerY;
    const d = Math.hypot(dx, dy);
    const max = CORNER_R - r;
    if (d <= max) return null;
    const ux = dx / d;
    const uy = dy / d;
    return {
      x: cornerX + ux * max,
      y: cornerY + uy * max,
      nx: -ux,
      ny: -uy,
    };
  }
  let nx = 0;
  let ny = 0;
  let px = x;
  let py = y;
  if (x < r) {
    px = r;
    nx = 1;
  } else if (x > RINK_W - r) {
    px = RINK_W - r;
    nx = -1;
  }
  if (y < r) {
    py = r;
    ny = 1;
  } else if (y > RINK_H - r) {
    py = RINK_H - r;
    ny = -1;
  }
  if (!nx && !ny) return null;
  const n = Math.hypot(nx, ny);
  return { x: px, y: py, nx: nx / n, ny: ny / n };
}

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

export const wrapAngle = (a: number): number => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

/** Turn `from` toward `to` by at most `step` radians. */
export const approachAngle = (from: number, to: number, step: number): number =>
  from + clamp(wrapAngle(to - from), -step, step);

export const dist = (ax: number, ay: number, bx: number, by: number): number =>
  Math.hypot(bx - ax, by - ay);

/** Distance from a point to a segment. */
export function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
