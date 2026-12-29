// A pilot with human limits for balance runs: one target at a time, keyboard
// turning, and only consulted every few frames. Type imports only, so it can
// also be injected into a browser to play the real thing.
import type { World } from '../sim/world';

interface Thing {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

const wrapped = (d: number, size: number): number =>
  d > size / 2 ? d - size : d < -size / 2 ? d + size : d;

/** Seconds until the thing touches the ship if neither steers, or Infinity. */
function impact(w: World, t: Thing): number {
  const p = w.ship;
  const dx = wrapped(t.x - p.x, 800);
  const dy = wrapped(t.y - p.y, 600);
  const vx = t.vx - p.vx;
  const vy = t.vy - p.vy;
  const reach = t.r + 17;
  const a = vx * vx + vy * vy;
  const b = 2 * (dx * vx + dy * vy);
  const c = dx * dx + dy * dy - reach * reach;
  if (c <= 0) return 0;
  const disc = b * b - 4 * a * c;
  if (a === 0 || disc < 0) return Infinity;
  const at = (-b - Math.sqrt(disc)) / (2 * a);
  return at >= 0 ? at : Infinity;
}

function targets(w: World): Thing[] {
  const list: Thing[] = [];
  for (const r of w.rocks) list.push(r);
  for (const s of w.saucers) list.push(s);
  const m = w.mothership;
  if (m) {
    if (!m.nodes.length) list.push({ ...m, vx: 0, vy: 0, r: 58 });
    for (const n of m.nodes) {
      const a = m.angle + n.offset;
      list.push({
        x: m.x + Math.cos(a) * 104,
        y: m.y + Math.sin(a) * 104,
        vx: -Math.sin(a) * 60,
        vy: Math.cos(a) * 60,
        r: 15,
      });
    }
  }
  return list;
}

export function planAsteroids(w: World): string[] {
  const p = w.ship;
  if (!p.alive) return [];
  const things = targets(w);
  const hazards: Thing[] = [
    ...things,
    ...w.foeShots.map(s => ({ ...s, r: 4 })),
    ...w.mines.map(m => ({ ...m, r: 80 })),
    ...(w.well ? [{ ...w.well, vx: 0, vy: 0, r: 110 }] : []),
  ];
  let soon = Infinity;
  let threat: Thing | null = null;
  for (const h of hazards) {
    const at = impact(w, h);
    if (at < soon) {
      soon = at;
      threat = h;
    }
  }

  const keys: string[] = [];
  let aimAt: Thing | null = null;
  if (threat && soon < 1.4 && things.includes(threat)) aimAt = threat;
  else {
    let best = Infinity;
    for (const t of [...things, ...w.mines.map(m => ({ ...m, r: 11 }))]) {
      const d = Math.hypot(wrapped(t.x - p.x, 800), wrapped(t.y - p.y, 600));
      if (d < best) {
        best = d;
        aimAt = t;
      }
    }
  }

  let want = p.angle;
  let distance = Infinity;
  if (aimAt) {
    const dx = wrapped(aimAt.x - p.x, 800);
    const dy = wrapped(aimAt.y - p.y, 600);
    distance = Math.hypot(dx, dy);
    const lead = distance / 500;
    want = Math.atan2(
      dy + (aimAt.vy - p.vy * 0.5) * lead,
      dx + (aimAt.vx - p.vx * 0.5) * lead
    );
  }

  const speed = Math.hypot(p.vx, p.vy);
  const pulled =
    w.well && Math.hypot(w.well.x - p.x, w.well.y - p.y) < 200 ? w.well : null;
  if (pulled) {
    // burn away from the well before anything else
    want = Math.atan2(p.y - pulled.y, p.x - pulled.x);
    keys.push('ArrowUp');
  } else if (speed > 110 && soon > 1.2) {
    // no brakes: swing round and burn against the drift
    want = Math.atan2(-p.vy, -p.vx);
    const off = Math.atan2(Math.sin(want - p.angle), Math.cos(want - p.angle));
    keys.push(
      w.upgrades.retro ? 'ArrowDown' : Math.abs(off) < 0.5 ? 'ArrowUp' : ''
    );
  }

  const diff = Math.atan2(Math.sin(want - p.angle), Math.cos(want - p.angle));
  if (diff > 0.07) keys.push('ArrowRight');
  else if (diff < -0.07) keys.push('ArrowLeft');
  if (Math.abs(diff) < 0.22 && distance < 560) keys.push('Space');

  if (threat && soon < 0.55 && p.invulnerable <= 0 && p.shield <= 0) {
    const shootable = things.includes(threat) && Math.abs(diff) < 0.2;
    if (!shootable && p.warpClock <= 0) keys.push('ShiftLeft');
    else if (!shootable) {
      const away = Math.atan2(p.y - threat.y, p.x - threat.x);
      if (Math.cos(away - p.angle) > 0.2) keys.push('ArrowUp');
    }
  }
  return keys.filter(Boolean);
}

/** Refits in the order a sensible pilot would want them. */
export function pickRefit(w: World): number {
  const order = [
    'deflector',
    'hull',
    'twin',
    'pierce',
    'slugs',
    'coils',
    'seeker',
    'retro',
    'cooler',
    'chain',
    'glass',
  ];
  let best = 0;
  let rank = Infinity;
  w.offers.forEach((id, i) => {
    const at = order.indexOf(id);
    if (at >= 0 && at < rank) {
      rank = at;
      best = i;
    }
  });
  return best;
}
