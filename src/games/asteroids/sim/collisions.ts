// Who touched whom this step.
import { MOTHERSHIP, SHIP, WELL, MINE } from '../data/constants';
import { damageMothership, detonate, nodeAt } from './hazards';
import { damageRock } from './rocks';
import { damageSaucer } from './saucers';
import { near } from './space';
import type { Shot } from './types';
import type { World } from './world';

/** Returns true once the shot is used up. */
function spend(shot: Shot, id: number): boolean {
  shot.hit.push(id);
  if (shot.pierce <= 0) return true;
  shot.pierce--;
  return false;
}

function shotLands(w: World, shot: Shot): boolean {
  for (let i = w.rocks.length - 1; i >= 0; i--) {
    const rock = w.rocks[i];
    if (!rock || shot.hit.includes(rock.id)) continue;
    if (!near(shot.x, shot.y, rock.x, rock.y, rock.r + 3)) continue;
    damageRock(w, rock, shot.damage);
    if (spend(shot, rock.id)) return true;
  }
  for (let i = w.saucers.length - 1; i >= 0; i--) {
    const s = w.saucers[i];
    if (!s || shot.hit.includes(s.id)) continue;
    if (!near(shot.x, shot.y, s.x, s.y, s.r + 4)) continue;
    damageSaucer(w, s, shot.damage);
    if (spend(shot, s.id)) return true;
  }
  for (const mine of w.mines) {
    if (!near(shot.x, shot.y, mine.x, mine.y, MINE.r + 5)) continue;
    w.kill(mine.x, mine.y, MINE.score, 1);
    detonate(w, mine);
    return true;
  }
  const m = w.mothership;
  if (!m) return false;
  for (const node of m.nodes) {
    const at = nodeAt(m, node);
    if (!near(shot.x, shot.y, at.x, at.y, MOTHERSHIP.nodeRadius + 3)) continue;
    damageMothership(w, shot.damage, node);
    return true;
  }
  if (near(shot.x, shot.y, m.x, m.y, MOTHERSHIP.r)) {
    damageMothership(w, shot.damage, null);
    return true;
  }
  return false;
}

function shipCollides(w: World): void {
  const p = w.ship;
  if (!p.alive) return;
  if (w.well && near(p.x, p.y, w.well.x, w.well.y, WELL.core + 6)) {
    w.hit('GRAVITY', true);
    return;
  }
  for (let i = w.foeShots.length - 1; i >= 0; i--) {
    const s = w.foeShots[i];
    if (!s || !near(p.x, p.y, s.x, s.y, SHIP.radius + 3)) continue;
    w.foeShots.splice(i, 1);
    w.hit('SAUCER FIRE');
    if (!p.alive) return;
  }
  for (let i = w.rocks.length - 1; i >= 0; i--) {
    const rock = w.rocks[i];
    if (!rock || rock.birth > 0) continue;
    if (!near(p.x, p.y, rock.x, rock.y, SHIP.radius + rock.r * 0.85)) continue;
    if (p.shield > 0) {
      // the shield rams: the rock breaks and the ship bounces off it
      const a = Math.atan2(p.y - rock.y, p.x - rock.x);
      p.vx = Math.cos(a) * 190;
      p.vy = Math.sin(a) * 190;
      damageRock(w, rock, 3);
    } else {
      w.hit(rock.meteor ? 'METEOR' : 'ROCK');
      if (!p.alive) return;
    }
  }
  for (const s of [...w.saucers]) {
    if (!near(p.x, p.y, s.x, s.y, SHIP.radius + s.r * 0.8)) continue;
    if (p.shield > 0) damageSaucer(w, s, 3);
    else w.hit('SAUCER');
    if (!p.alive) return;
  }
  for (const mine of w.mines) {
    if (near(p.x, p.y, mine.x, mine.y, SHIP.radius + MINE.r)) {
      detonate(w, mine);
      return;
    }
  }
  const m = w.mothership;
  if (m && near(p.x, p.y, m.x, m.y, SHIP.radius + MOTHERSHIP.r)) {
    w.hit('MOTHERSHIP');
  }
}

export function resolveCollisions(w: World): void {
  for (let i = w.shots.length - 1; i >= 0; i--) {
    const shot = w.shots[i];
    if (shot && shotLands(w, shot)) w.shots.splice(i, 1);
  }
  shipCollides(w);
  if (!w.ship.alive) return;
  for (let i = w.drops.length - 1; i >= 0; i--) {
    const d = w.drops[i];
    if (near(w.ship.x, w.ship.y, d.x, d.y, SHIP.radius + 18)) {
      w.drops.splice(i, 1);
      w.collect(d);
    }
  }
}
