// The set pieces: mines, the gravity well and the mothership.
import { MINE, MOTHERSHIP, VIEW, WELL } from '../data/constants';
import { threatFor } from '../data/threat';
import { loopOf } from '../data/waves';
import { damageRock } from './rocks';
import { spawnSaucer } from './saucers';
import { drift, limit, near } from './space';
import type { Body, Mine, Mothership, MotherNode } from './types';
import type { World } from './world';

export function spawnMines(w: World, count: number): void {
  for (let i = 0; i < count; i++) {
    let x = 0;
    let y = 0;
    for (let n = 0; n < 16; n++) {
      x = 40 + w.rng() * (VIEW.w - 80);
      y = 40 + w.rng() * (VIEW.h - 80);
      const clear =
        !near(x, y, w.ship.x, w.ship.y, MINE.trigger + 60) &&
        !w.mines.some(m => near(x, y, m.x, m.y, 80));
      if (clear) break;
    }
    w.mines.push({
      id: w.nextId(),
      x,
      y,
      vx: (w.rng() - 0.5) * 30,
      vy: (w.rng() - 0.5) * 30,
      fuse: -1,
      t: w.rng() * 3,
    });
  }
}

export function detonate(w: World, mine: Mine): void {
  const at = w.mines.indexOf(mine);
  if (at < 0) return;
  w.mines.splice(at, 1);
  w.emit({ type: 'blast', x: mine.x, y: mine.y, r: MINE.blast });
  for (const rock of [...w.rocks]) {
    if (near(rock.x, rock.y, mine.x, mine.y, MINE.blast + rock.r)) {
      damageRock(w, rock, 3);
    }
  }
  // a short fuse, so a chain ripples across the field
  for (const other of w.mines) {
    if (near(other.x, other.y, mine.x, mine.y, MINE.blast + 20)) {
      other.fuse = other.fuse < 0 ? 0.14 : Math.min(other.fuse, 0.14);
    }
  }
  if (near(w.ship.x, w.ship.y, mine.x, mine.y, MINE.blast)) w.hit('MINE');
}

export function updateMines(w: World, dt: number): void {
  for (let i = w.mines.length - 1; i >= 0; i--) {
    const m = w.mines[i];
    if (!m) continue;
    m.t += dt;
    drift(m, dt, MINE.r);
    if (m.fuse < 0) {
      if (w.ship.alive && near(m.x, m.y, w.ship.x, w.ship.y, MINE.trigger)) {
        m.fuse = MINE.fuse;
        w.emit({ type: 'armed', x: m.x });
      }
    } else {
      m.fuse -= dt;
      if (m.fuse <= 0) detonate(w, m);
    }
  }
}

/** The well tugs a body toward its centre, harder the closer it is. */
export function pull(w: World, b: Body, dt: number, weight: number): void {
  const well = w.well;
  if (!well) return;
  const dx = well.x - b.x;
  const dy = well.y - b.y;
  const d = Math.hypot(dx, dy);
  if (d < 1 || d > WELL.reach) return;
  const force = threatFor(w.wave).wellPull * weight * (1 - d / WELL.reach) * dt;
  b.vx += (dx / d) * force;
  b.vy += (dy / d) * force;
}

export function updateWell(w: World, dt: number): void {
  if (!w.well) return;
  w.well.t += dt;
  for (const rock of w.rocks) {
    pull(w, rock, dt, 0.45);
    limit(rock, 190);
  }
  for (const s of w.shots) pull(w, s, dt, 1.6);
  for (const d of w.drops) pull(w, d, dt, 0.2);
}

export function createMothership(w: World): Mothership {
  const hp = MOTHERSHIP.hp + loopOf(w.wave) * 12;
  const nodes: MotherNode[] = Array.from({ length: 4 }, (_, i) => ({
    id: w.nextId(),
    offset: (i / 4) * Math.PI * 2,
    hp: MOTHERSHIP.nodeHp + loopOf(w.wave) * 2,
    flash: 0,
  }));
  return {
    id: w.nextId(),
    x: VIEW.w / 2,
    y: -MOTHERSHIP.orbit,
    vx: 0,
    vy: 70,
    hp,
    maxHp: hp,
    angle: 0,
    nodes,
    fireClock: 3,
    launchClock: 5,
    flash: 0,
    telegraph: 0,
  };
}

export const nodeAt = (
  m: Mothership,
  node: MotherNode
): { x: number; y: number } => ({
  x: m.x + Math.cos(m.angle + node.offset) * MOTHERSHIP.orbit,
  y: m.y + Math.sin(m.angle + node.offset) * MOTHERSHIP.orbit,
});

function volley(w: World, m: Mothership, count: number, from: number): void {
  for (let i = 0; i < count; i++) {
    const a = from + (i / count) * Math.PI * 2;
    w.foeShots.push({
      x: m.x + Math.cos(a) * MOTHERSHIP.r,
      y: m.y + Math.sin(a) * MOTHERSHIP.r,
      vx: Math.cos(a) * 150,
      vy: Math.sin(a) * 150,
      life: 4,
    });
  }
  w.emit({ type: 'foeFire', x: m.x });
}

export function updateMothership(w: World, dt: number): void {
  const m = w.mothership;
  if (!m) return;
  m.flash = Math.max(0, m.flash - dt);
  for (const n of m.nodes) n.flash = Math.max(0, n.flash - dt);
  m.angle += dt * (m.nodes.length > 2 ? 0.55 : 0.9);
  if (m.y < 180) {
    m.y += m.vy * dt;
    return;
  }
  m.x += (VIEW.w / 2 + Math.sin(m.angle * 0.45) * 210 - m.x) * Math.min(1, dt);
  m.y += (210 + Math.sin(m.angle * 0.8) * 60 - m.y) * Math.min(1, dt);
  if (!w.ship.alive) return;

  const rage = 1 + loopOf(w.wave) * 0.3;
  m.fireClock -= dt * rage;
  m.telegraph = m.fireClock < 0.7 ? 1 - Math.max(0, m.fireClock) / 0.7 : 0;
  if (m.fireClock <= 0) {
    const open = m.nodes.length === 0;
    // the first one fires a little thinner and slower
    const lap = loopOf(w.wave);
    m.fireClock = (open ? 1.8 : 3.2) * (lap ? 1 : 1.2);
    volley(w, m, (open ? 12 : 7) + lap * 4, m.angle * 1.7);
  }
  m.launchClock -= dt * rage;
  if (m.launchClock <= 0) {
    m.launchClock = 9;
    if (w.saucers.length < 2) {
      const s = spawnSaucer(w, loopOf(w.wave) ? 'hunter' : 'drifter');
      s.x = m.x;
      s.y = m.y;
    }
  }
}

export function damageMothership(
  w: World,
  damage: number,
  node: MotherNode | null
): void {
  const m = w.mothership;
  if (!m) return;
  if (node) {
    node.hp -= damage;
    node.flash = 0.1;
    if (node.hp > 0) return;
    const at = nodeAt(m, node);
    m.nodes.splice(m.nodes.indexOf(node), 1);
    w.kill(at.x, at.y, 300, 2);
    w.emit({ type: 'nodeDown', x: at.x, y: at.y });
    return;
  }
  // the core is sealed while any node still turns
  if (m.nodes.length) return;
  m.hp -= damage;
  m.flash = 0.1;
  if (m.hp > 0) return;
  w.mothership = null;
  w.totals.motherships++;
  w.foeShots.length = 0;
  w.kill(m.x, m.y, MOTHERSHIP.score, MOTHERSHIP.pickups);
  w.emit({ type: 'mothershipDown', x: m.x, y: m.y });
  // the spare ship comes with the first mothership only
  if (!loopOf(w.wave)) w.addLife();
  w.drop(m.x, m.y, 'rapid');
}
