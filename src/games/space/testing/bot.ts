// A pilot with human limits for balance runs: it looks a third of a second
// ahead, steers with the same eight directions a keyboard has, and is only
// consulted every few frames. Type imports only, so it can also be injected
// into a browser to play the real thing.
import type { World } from '../sim/world';

const MOVES: Array<[number, number]> = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

function target(w: World): [number, number] {
  const p = w.player;
  const item = w.items.find(i => i.y > 220);
  if (item) return [item.x, item.y];
  const b = w.boss;
  if (b?.entered) {
    const open = b.parts.find(o => o.hp > 0);
    return open ? [b.x + open.dx, 500] : [b.x, 500];
  }
  let best: [number, number] = [400, 500];
  let score = -Infinity;
  for (const e of w.enemies) {
    if (e.delay > 0 || e.y < -10 || e.y > p.y - 70) continue;
    const s = e.y - Math.abs(e.x - p.x) * 0.6;
    if (s > score) {
      score = s;
      best = [e.x + e.vx * 0.15, 500];
    }
  }
  return best;
}

function danger(w: World, dx: number, dy: number): number {
  const p = w.player;
  let total = 0;
  for (const t of [0.08, 0.18, 0.3, 0.44]) {
    // The ship eases toward its cruising speed, so carry what it already has.
    const cruise = dx && dy ? 283 : 400;
    const ease = 0.125 * (1 - Math.exp(-t / 0.125));
    const vx = dx * cruise;
    const vy = dy * cruise;
    const x = Math.max(24, Math.min(776, p.x + vx * t + (p.vx - vx) * ease));
    const y = Math.max(60, Math.min(576, p.y + vy * t + (p.vy - vy) * ease));
    const weight = 1 / (1 + t * 4);
    for (const s of w.foeShots) {
      const d = Math.hypot(s.x + s.vx * t - x, s.y + s.vy * t - y);
      if (d < 17 + s.r) total += weight;
    }
    for (const e of w.enemies) {
      if (e.delay > 0) continue;
      const d = Math.hypot(e.x + e.vx * t - x, e.y - y);
      if (d < e.r + 30) total += weight;
    }
    for (const h of w.hazards) {
      if (h.warn < t + 0.25 && Math.abs(x - h.x) < h.width / 2 + 14) {
        if (y > h.fromY) total += weight;
      }
    }
    const b = w.boss;
    if (b?.entered && Math.abs(x - b.x) < 120 && y < b.y + 110) total += weight;
  }
  return total;
}

export function planSpace(w: World): string[] {
  const p = w.player;
  const [tx, ty] = target(w);
  let best: [number, number] = [0, 0];
  let cost = Infinity;
  let bestDanger = 0;
  for (const [dx, dy] of MOVES) {
    const risk = danger(w, dx, dy);
    const c =
      risk * 2000 +
      Math.abs(p.x + dx * 40 - tx) +
      Math.abs(p.y + dy * 40 - ty) * 0.6;
    if (c < cost) {
      cost = c;
      best = [dx, dy];
      bestDanger = risk;
    }
  }
  const keys = ['Space'];
  if (best[0] < 0) keys.push('ArrowLeft');
  if (best[0] > 0) keys.push('ArrowRight');
  if (best[1] < 0) keys.push('ArrowUp');
  if (best[1] > 0) keys.push('ArrowDown');
  if (bestDanger > 0.5 && p.bombs > 0 && p.invulnerable <= 0) keys.push('KeyB');
  return keys;
}
