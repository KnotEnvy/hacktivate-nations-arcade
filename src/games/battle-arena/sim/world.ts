// The arena as a whole: bodies, walls, the closing ring, gifts from the
// stands. stepWorld is the only way time passes.

import { createRng } from '@/games/shared/fx/juice';
import { resolveAttacks, hurtRaw, knockOut } from './combat';
import { favourLevel, setFavour } from './favour';
import {
  alive,
  createFighter,
  has,
  stacks,
  stepFighter,
  type SpawnSpec,
} from './fighter';
import { arenaHazards, stepHazards } from './hazards';
import { ARENA_RADIUS, RING_MIN, RING_SPEED } from './tuning';
import { thinkFor } from './ai';
import type { ArenaId, Difficulty, Fighter, Intent, World } from './types';
import { emptyIntent } from './types';

export interface WorldSpec {
  arena: ArenaId;
  difficulty: Difficulty;
  seed: number;
  lockOn?: boolean;
  damageAssist?: boolean;
  /** Seconds before the ring starts to close. */
  ringDelay?: number;
  hazards?: boolean;
}

/** How much a step up or down the screen counts towards body room. */
const DEPTH = 0.68;

export function createWorld(spec: WorldSpec): World {
  return {
    arena: spec.arena,
    difficulty: spec.difficulty,
    time: 0,
    radius: ARENA_RADIUS,
    ringRadius: ARENA_RADIUS,
    ringDelay: spec.ringDelay ?? 35,
    fighters: [],
    hazards: spec.hazards === false ? [] : arenaHazards(spec.arena),
    gifts: [],
    demand: null,
    relic: null,
    softness: 0,
    events: [],
    rng: createRng(spec.seed),
    favour: 20,
    favourLevel: 0,
    recentMoves: [],
    giftClock: 6,
    nextId: 1,
    swingId: 0,
    tally: {
      damageDealt: 0,
      damageTaken: 0,
      kos: 0,
      parries: 0,
      perfects: 0,
      hazardKos: 0,
      peakFavour: 20,
      score: 0,
    },
    lockOn: spec.lockOn ?? true,
    damageAssist: spec.damageAssist ?? false,
    lockedId: 0,
  };
}

export function addFighter(w: World, spec: SpawnSpec): Fighter {
  const f = createFighter(w.nextId++, spec);
  w.fighters.push(f);
  return f;
}

export const player = (w: World): Fighter | undefined =>
  w.fighters.find(f => f.isPlayer);

export const rivalsLeft = (w: World): number =>
  w.fighters.filter(f => !f.isPlayer && alive(f)).length;

function moveBodies(w: World, dt: number): void {
  const decay = Math.exp(-5.5 * dt);
  for (const f of w.fighters) {
    if (f.freeze > 0) continue;
    if (f.kx || f.ky) {
      f.x += f.kx * dt;
      f.y += f.ky * dt;
      f.kx *= decay;
      f.ky *= decay;
      if (Math.hypot(f.kx, f.ky) < 18) {
        f.kx = 0;
        f.ky = 0;
        f.flying = false;
      }
    }
    const d = Math.hypot(f.x, f.y);
    const limit = w.radius - f.radius;
    if (d > limit) {
      const nx = f.x / d;
      const ny = f.y / d;
      f.x = nx * limit;
      f.y = ny * limit;
      const into = f.kx * nx + f.ky * ny;
      if (into > 0) {
        if (f.flying && into > 190 && alive(f)) {
          f.flying = false;
          const by = w.fighters.find(o => o.id === f.lastHitBy);
          const bonus = by?.kind === 'juno' ? 1.6 : 1;
          w.events.push({
            t: 'wall',
            x: f.x,
            y: f.y,
            id: f.id,
            player: f.isPlayer || !!by?.isPlayer,
          });
          f.freeze = 0.09;
          hurtRaw(w, f, (4 + (into - 190) * 0.035) * bonus, 'wall');
          if (by?.isPlayer) w.tally.damageDealt += 6;
        }
        f.kx -= nx * into * 1.25;
        f.ky -= ny * into * 1.25;
      }
    }
    // The centre post of the sweeper is solid.
    if (w.arena === 'brass' && w.hazards.length && d < 20 + f.radius) {
      const k = (20 + f.radius) / Math.max(1, d);
      f.x = d < 1 ? 20 + f.radius : f.x * k;
      f.y = d < 1 ? 0 : f.y * k;
    }
  }

  const list = w.fighters;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!alive(a) || a.state === 'down') continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!alive(b) || b.state === 'down') continue;
      // Dodges and charges pass through bodies.
      if (a.state === 'dodge' || b.state === 'dodge') {
        const roller = a.state === 'dodge' ? a : b;
        const other = roller === a ? b : a;
        if (
          has(roller, 'gale') &&
          !roller.hit.has(other.id) &&
          Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius
        ) {
          roller.hit.set(other.id, 1);
          other.kx += Math.cos(roller.dodgeDir) * 320;
          other.ky += Math.sin(roller.dodgeDir) * 320;
          other.flying = true;
          other.lastHitBy = roller.id;
          other.poise -= 30;
        }
        continue;
      }
      // Bodies are taken as wider than deep: the sand is seen at a slant, so
      // two standing one behind the other need the extra room to be read.
      let dx = b.x - a.x;
      let dy = (b.y - a.y) * DEPTH;
      let d = Math.hypot(dx, dy);
      const min = (a.radius + b.radius) * (a.isPlayer || b.isPlayer ? 1.12 : 1);
      // Idle rivals keep their elbows out, so a crowd never stacks up.
      const room = min * 1.9;
      if (d >= min && d < room && !a.isPlayer && !b.isPlayer) {
        const loose = a.state === 'free' && b.state === 'free';
        if (loose) {
          const give = ((room - d) / Math.max(1, d)) * Math.min(1, dt * 2.5);
          a.x -= dx * give;
          a.y -= (dy * give) / DEPTH;
          b.x += dx * give;
          b.y += (dy * give) / DEPTH;
        }
        continue;
      }
      if (d >= min) continue;
      if (d < 0.01) {
        dx = 1;
        dy = 0;
        d = 1;
      }
      const overlap = min - d;
      const nx = dx / d;
      const ny = dy / d / DEPTH;
      const wa = b.scale / (a.scale + b.scale);
      a.x -= nx * overlap * wa;
      a.y -= ny * overlap * wa;
      b.x += nx * overlap * (1 - wa);
      b.y += ny * overlap * (1 - wa);
      for (const [from, to, s] of [
        [a, b, 1],
        [b, a, -1],
      ] as const) {
        if (!from.flying || Math.hypot(from.kx, from.ky) < 270) continue;
        if (to.boss || to.invuln > 0) continue;
        to.kx += nx * s * 230;
        to.ky += ny * s * 230;
        from.kx *= 0.55;
        from.ky *= 0.55;
        from.flying = false;
        to.lastHitBy = from.lastHitBy;
        w.events.push({
          t: 'wall',
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          id: to.id,
          player: to.isPlayer,
        });
        hurtRaw(w, to, 5, 'wall');
      }
    }
  }
}

function stepRing(w: World, dt: number): void {
  if (w.time < w.ringDelay) return;
  if (w.time - dt < w.ringDelay) w.events.push({ t: 'ring' });
  w.ringRadius = Math.max(RING_MIN, w.ringRadius - RING_SPEED * dt);
  // After a long stalemate the sun takes everyone.
  const harsh = 7 + Math.max(0, w.time - w.ringDelay - 40) * 0.5;
  for (const f of w.fighters) {
    if (!alive(f)) continue;
    if (Math.hypot(f.x, f.y) > w.ringRadius) {
      hurtRaw(w, f, harsh * dt, 'ring');
    }
  }
}

function stepBurnAndGifts(w: World, dt: number): void {
  for (const f of w.fighters) {
    if (!alive(f) || f.burn <= 0) continue;
    f.burn -= dt;
    const by = w.fighters.find(o => o.id === f.lastHitBy);
    const hot = by && has(by, 'wildfire') ? 2 : 1;
    hurtRaw(w, f, 3.5 * hot * dt, 'burn');
    if (by && has(by, 'wildfire')) {
      for (const o of w.fighters) {
        if (
          o !== f &&
          o !== by &&
          alive(o) &&
          o.burn <= 0 &&
          Math.hypot(o.x - f.x, o.y - f.y) < o.radius + f.radius + 6
        ) {
          o.burn = 2.5;
          o.lastHitBy = by.id;
        }
      }
    }
  }

  const me = player(w);
  if (!me || !alive(me)) return;
  if (has(me, 'adored') && w.favour >= 67) {
    me.hp = Math.min(me.maxHp, me.hp + 2 * stacks(me, 'adored') * dt);
  }
  if (favourLevel(w.favour) >= 2) {
    w.giftClock -= dt;
    if (w.giftClock <= 0 && w.gifts.length < 2) {
      w.giftClock = 11;
      const a = w.rng() * Math.PI * 2;
      const d = Math.sqrt(w.rng()) * w.ringRadius * 0.7;
      w.gifts.push({
        kind: me.hp < me.maxHp * 0.65 ? 'gourd' : 'drum',
        x: Math.cos(a) * d,
        y: Math.sin(a) * d,
        fall: 1.1,
        life: 9,
      });
    }
  }
  w.gifts = w.gifts.filter(g => {
    if (g.fall > 0) {
      g.fall -= dt;
      return true;
    }
    g.life -= dt;
    for (const f of w.fighters) {
      if (!alive(f) || (!f.isPlayer && f.ai?.persona !== 'coward')) continue;
      if (Math.hypot(f.x - g.x, f.y - g.y) > f.radius + 16) continue;
      if (g.kind === 'gourd') f.hp = Math.min(f.maxHp, f.hp + 22);
      else f.sig = 100;
      w.events.push({ t: 'gift', x: g.x, y: g.y, kind: g.kind, taken: true });
      return false;
    }
    return g.life > 0;
  });
}

export function stepWorld(w: World, input: Intent, dt: number): void {
  w.time += dt;
  for (const f of w.fighters) {
    let intent = input;
    if (!f.isPlayer) {
      intent = f.ai ? thinkFor(w, f, dt) : emptyIntent();
    }
    stepFighter(w, f, intent, dt);
  }
  moveBodies(w, dt);
  resolveAttacks(w);
  stepHazards(w, dt);
  stepRing(w, dt);
  stepBurnAndGifts(w, dt);
  // The crowd forgets.
  if (w.favour > 0) setFavour(w, w.favour - 1.1 * dt);
  for (const f of w.fighters) {
    if (alive(f) && f.hp <= 0) knockOut(w, f, null, 'blow');
  }
}
