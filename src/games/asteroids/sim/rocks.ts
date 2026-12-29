// Rocks: how they are cut, how they split, what the monolith sheds.
import { DROP, MONOLITH, ROCKS, VIEW, type RockSize } from '../data/constants';
import { loopOf } from '../data/waves';
import { near } from './space';
import type { Rock, RockKind } from './types';
import type { World } from './world';

const NEXT: Record<RockSize, RockSize | null> = {
  large: 'medium',
  medium: 'small',
  small: null,
};

/** Extra speed: quick at first, then a steady climb with every lap. */
export const rockPace = (wave: number): number =>
  Math.min(wave, 10) * 0.035 + loopOf(wave) * 0.3;

function outline(w: World, kind: RockKind): number[] {
  if (kind === 'crystal') {
    return Array.from({ length: 8 }, (_, i) =>
      i % 2 ? 0.66 + w.rng() * 0.1 : 1
    );
  }
  const points = kind === 'monolith' ? 16 : 9 + Math.floor(w.rng() * 4);
  return Array.from({ length: points }, () => 0.72 + w.rng() * 0.36);
}

export function makeRock(
  w: World,
  size: RockSize,
  x: number,
  y: number,
  kind: RockKind = 'stone',
  heading = w.rng() * Math.PI * 2,
  boost = 1
): Rock {
  const spec = ROCKS[size];
  const monolith = kind === 'monolith';
  // the first two sectors drift slowly while the pilot learns the inertia
  const ease = w.wave <= 2 ? 0.82 : 1;
  const speed =
    (monolith ? MONOLITH.speed : spec.speed) *
    (0.8 + w.rng() * 0.4 + rockPace(w.wave)) *
    ease *
    boost;
  // One extra hit from wave three, and one more every other lap: heavy
  // enough to matter, never so much that rocks stop breaking crisply.
  const hp = monolith
    ? MONOLITH.hp + loopOf(w.wave) * 12
    : spec.hp + (w.wave >= 3 ? 1 : 0) + Math.floor(loopOf(w.wave) / 2);
  const rock: Rock = {
    id: w.nextId(),
    kind,
    size,
    x,
    y,
    vx: Math.cos(heading) * speed,
    vy: Math.sin(heading) * speed,
    r: monolith ? MONOLITH.r : spec.r,
    hp,
    maxHp: hp,
    angle: w.rng() * Math.PI * 2,
    spin: (w.rng() - 0.5) * (monolith ? 0.4 : 2),
    shape: outline(w, kind),
    flash: 0,
    meteor: false,
    chipped: 0,
  };
  w.rocks.push(rock);
  return rock;
}

/** A point on the rim of the screen, well away from the ship. */
export function edgePoint(w: World): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (let i = 0; i < 12; i++) {
    const side = Math.floor(w.rng() * 4);
    x = side === 0 ? 0 : side === 1 ? VIEW.w : w.rng() * VIEW.w;
    y = side === 2 ? 0 : side === 3 ? VIEW.h : w.rng() * VIEW.h;
    if (!near(x, y, w.ship.x, w.ship.y, 220)) break;
  }
  return { x, y };
}

export function spawnField(
  w: World,
  count: number,
  size: RockSize,
  kind: RockKind = 'stone'
): void {
  for (let i = 0; i < count; i++) {
    const at = edgePoint(w);
    makeRock(w, size, at.x, at.y, kind);
  }
}

/** One meteor from a side of the screen; it will not wrap. */
export function spawnMeteor(w: World, fromLeft: boolean): void {
  const size: RockSize = w.rng() < 0.45 ? 'medium' : 'small';
  const r = ROCKS[size].r;
  const rock = makeRock(
    w,
    size,
    fromLeft ? -r : VIEW.w + r,
    60 + w.rng() * (VIEW.h - 120),
    'stone',
    fromLeft ? 0 : Math.PI
  );
  rock.meteor = true;
  rock.vx = (fromLeft ? 1 : -1) * (150 + w.rng() * 90 + w.wave * 2);
  rock.vy = (w.rng() - 0.5) * 50;
}

function chip(w: World, rock: Rock): void {
  const a = w.rng() * Math.PI * 2;
  makeRock(
    w,
    'small',
    rock.x + Math.cos(a) * rock.r,
    rock.y + Math.sin(a) * rock.r,
    'stone',
    a
  );
}

export function damageRock(
  w: World,
  rock: Rock,
  damage: number,
  splits = true
): void {
  if (rock.hp <= 0) return;
  rock.hp -= damage;
  rock.flash = 0.1;

  if (rock.kind === 'monolith') {
    rock.chipped += damage;
    while (rock.chipped >= MONOLITH.chipEvery && rock.hp > 0) {
      rock.chipped -= MONOLITH.chipEvery;
      chip(w, rock);
    }
  }
  if (rock.hp > 0) {
    w.emit({ type: 'hit', x: rock.x, y: rock.y });
    return;
  }

  w.rocks.splice(w.rocks.indexOf(rock), 1);
  w.totals.rocks++;

  if (rock.kind === 'monolith') {
    w.totals.monoliths++;
    w.kill(rock.x, rock.y, MONOLITH.score, 8);
    w.emit({ type: 'monolith', x: rock.x, y: rock.y });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + w.rng();
      makeRock(
        w,
        'large',
        rock.x + Math.cos(a) * 36,
        rock.y + Math.sin(a) * 36,
        'stone',
        a
      );
    }
    w.maybeDrop(rock.x, rock.y, 1);
    return;
  }

  w.kill(rock.x, rock.y, ROCKS[rock.size].score, 1);
  w.emit({
    type: 'rock',
    x: rock.x,
    y: rock.y,
    r: rock.r,
    size: rock.size,
    crystal: rock.kind === 'crystal',
  });
  w.maybeDrop(rock.x, rock.y, DROP.rock);

  const next = NEXT[rock.size];
  if (!next || !splits) return;
  const crystal = rock.kind === 'crystal';
  const pieces = crystal ? 3 : 2;
  const heading = Math.atan2(rock.vy, rock.vx);
  for (let i = 0; i < pieces; i++) {
    const turn =
      (i - (pieces - 1) / 2) * (crystal ? 1.6 : 1.9) + (w.rng() - 0.5);
    const child = makeRock(
      w,
      crystal ? 'small' : next,
      rock.x,
      rock.y,
      rock.kind,
      heading + turn,
      crystal ? 1.15 : 1
    );
    if (rock.meteor) {
      child.meteor = true;
      child.vx = rock.vx * (1 + (w.rng() - 0.5) * 0.3);
    }
  }
}
