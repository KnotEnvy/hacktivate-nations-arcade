// Rocks: how they are cut, how they split, what the monolith sheds.
import { DROP, MONOLITH, ROCKS, VIEW, type RockSize } from '../data/constants';
import { threatFor } from '../data/threat';
import { loopOf } from '../data/waves';
import { near } from './space';
import type { Rock, RockKind } from './types';
import type { World } from './world';

const NEXT: Record<RockSize, RockSize | null> = {
  large: 'medium',
  medium: 'small',
  small: null,
};

const BIRTH_SECONDS = 0.9;
/** A charge left by a volatile rock burns this long before it goes off. */
const CHARGE_FUSE = 0.75;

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
  const threat = threatFor(w.wave);
  const speed =
    (monolith ? MONOLITH.speed : spec.speed) *
    (0.85 + w.rng() * 0.3) *
    threat.rockPace *
    boost;
  const hp = monolith
    ? MONOLITH.hp + loopOf(w.wave) * 12
    : Math.max(1, spec.hp + threat.rockHp);
  const rock: Rock = {
    id: w.nextId(),
    kind,
    trait: 'plain',
    birth: 0,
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

/** Anywhere on the field that is not close to the ship. */
function openPoint(w: World): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (let i = 0; i < 24; i++) {
    x = w.rng() * VIEW.w;
    y = w.rng() * VIEW.h;
    if (!near(x, y, w.ship.x, w.ship.y, 210)) break;
  }
  return { x, y };
}

function rollTrait(w: World, rock: Rock): void {
  if (rock.kind !== 'stone' || rock.size === 'small') return;
  const threat = threatFor(w.wave);
  const roll = w.rng();
  if (roll < threat.volatile) rock.trait = 'volatile';
  else if (roll < threat.volatile + threat.hunting) rock.trait = 'hunting';
}

/** A field fades in across the screen, heading to cross its middle. */
export function spawnField(
  w: World,
  count: number,
  size: RockSize,
  kind: RockKind = 'stone'
): void {
  for (let i = 0; i < count; i++) {
    const at = openPoint(w);
    const a = w.rng() * Math.PI * 2;
    // the opening sectors pass wider of the middle, where the ship waits
    const reach = (w.wave <= 2 ? 200 : 130) + w.rng() * 100;
    const heading = Math.atan2(
      VIEW.h / 2 + Math.sin(a) * reach - at.y,
      VIEW.w / 2 + Math.cos(a) * reach - at.x
    );
    const rock = makeRock(w, size, at.x, at.y, kind, heading);
    rock.birth = BIRTH_SECONDS;
    rollTrait(w, rock);
  }
}

/** One meteor from a side of the screen; it will not wrap. */
export function spawnMeteor(w: World, fromLeft: boolean, y: number): void {
  const size: RockSize = w.rng() < 0.45 ? 'medium' : 'small';
  const r = ROCKS[size].r;
  const rock = makeRock(
    w,
    size,
    fromLeft ? -r : VIEW.w + r,
    y,
    'stone',
    fromLeft ? 0 : Math.PI
  );
  rock.meteor = true;
  const pace = Math.min(1.8, threatFor(w.wave).rockPace);
  rock.vx = (fromLeft ? 1 : -1) * (150 + w.rng() * 90) * pace;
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
  // the charge is seen and heard before it goes off
  if (rock.trait === 'volatile' && splits) {
    w.mines.push({
      id: w.nextId(),
      x: rock.x,
      y: rock.y,
      vx: 0,
      vy: 0,
      fuse: CHARGE_FUSE,
      t: 0,
    });
    w.emit({ type: 'armed', x: rock.x });
  }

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
    if (rock.trait === 'hunting' && child.size !== 'small') {
      child.trait = 'hunting';
    }
    if (rock.meteor) {
      child.meteor = true;
      child.vx = rock.vx * (1 + (w.rng() - 0.5) * 0.3);
    }
  }
}
