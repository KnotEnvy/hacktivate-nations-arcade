// Arena dangers. Every one of them warns on the floor before it bites.

import { strikeFighter, hurtRaw } from './combat';
import { alive } from './fighter';
import type { ArenaId, Fighter, Hazard, HitSpec, World } from './types';

const base = (h: Partial<Hazard> & Pick<Hazard, 'kind'>): Hazard => ({
  x: 0,
  y: 0,
  r: 30,
  t: 0,
  period: 6,
  warn: 1,
  on: 0.8,
  angle: 0,
  vx: 0,
  vy: 0,
  ...h,
});

export function arenaHazards(arena: ArenaId): Hazard[] {
  switch (arena) {
    case 'ring':
      return [0, 1, 2, 3].map(i => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        return base({
          kind: 'spikes',
          x: Math.cos(a) * 150,
          y: Math.sin(a) * 150,
          r: 34,
          t: -(i % 2) * 3.2 - 4,
          period: 6.4,
        });
      });
    case 'brass':
      return [
        base({ kind: 'sweeper', r: 150, angle: 0, on: 1, t: -3, period: 1e9 }),
      ];
    case 'ember':
      return [0, 1, 2, 3, 4].map(i => {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        return base({
          kind: 'vent',
          x: Math.cos(a) * 185,
          y: Math.sin(a) * 185,
          r: 44,
          t: -i * 1.3 - 3,
          period: 6.5,
          on: 1.1,
        });
      });
    case 'salt':
      return [0, 1, 2].flatMap(i => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
        const x = Math.cos(a) * 160;
        const y = Math.sin(a) * 160;
        return [
          base({ kind: 'sink', x, y, r: 62 }),
          base({
            kind: 'geyser',
            x,
            y,
            r: 34,
            t: -i * 2.6 - 4,
            period: 7.8,
            warn: 1.2,
            on: 0.5,
          }),
        ];
      });
    case 'crown':
      return [base({ kind: 'stone', r: 30, t: -6, period: 8.5, warn: 1.5 })];
  }
}

/** 'warn' while the floor marks are up, 'on' while it can hurt. */
export function hazardPhase(h: Hazard): 'idle' | 'warn' | 'on' {
  if (h.kind === 'sink') return 'on';
  if (h.kind === 'sweeper') return h.t < 0 ? 'warn' : 'on';
  if (h.t < 0) return 'idle';
  const p = h.t % h.period;
  if (p < h.warn) return 'warn';
  if (h.kind === 'stone') {
    return Math.hypot(h.x, h.y) < 420 && p < h.warn + 2 ? 'on' : 'idle';
  }
  return p < h.warn + h.on ? 'on' : 'idle';
}

const bite = (w: World, v: Fighter, spec: HitSpec, x: number, y: number) => {
  // The fall is credited to whoever put them in harm's way, if anyone did.
  const shover = w.fighters.find(f => f.id === v.lastHitBy && alive(f));
  const before = v.hp;
  const landed = strikeFighter(w, null, v, spec, {
    source: 'script',
    moveId: 'hazard',
    x,
    y,
    sweet: false,
  });
  if (landed && shover && shover.kind === 'juno' && alive(v)) {
    hurtRaw(w, v, (before - v.hp) * 0.6, 'hazard');
  }
  if (landed) {
    if (shover?.isPlayer && !v.isPlayer) {
      w.events.push({ t: 'trapped', id: v.id });
    }
    v.hazardRest = 1.6;
    v.lastHitBy = shover?.id ?? 0;
    if (!alive(v)) {
      const ko = w.events.filter(e => e.t === 'ko').pop();
      if (ko && ko.t === 'ko') {
        ko.cause = 'hazard';
        ko.by = shover?.id ?? 0;
        ko.byPlayer = !!shover?.isPlayer;
        if (shover?.isPlayer) {
          w.tally.kos += 1;
          w.tally.hazardKos += 1;
        }
      }
    }
  }
};

export function stepHazards(w: World, dt: number): void {
  for (const h of w.hazards) {
    const before = h.t;
    h.t += dt;
    if (h.kind === 'sink') {
      for (const f of w.fighters) {
        if (alive(f) && Math.hypot(f.x - h.x, f.y - h.y) < h.r) f.slow = 0.12;
      }
      continue;
    }
    if (h.kind === 'sweeper') {
      if (h.t < 0) continue;
      const speed = Math.min(1.1, 0.65 + h.t * 0.006);
      h.angle += speed * dt;
      for (const f of w.fighters) {
        if (!alive(f) || f.hazardRest > 0) continue;
        const ax = Math.cos(h.angle);
        const ay = Math.sin(h.angle);
        // The arm sweeps both ways from the post.
        const along = f.x * ax + f.y * ay;
        const side = f.x * -ay + f.y * ax;
        if (Math.abs(along) > h.r + f.radius || Math.abs(side) > f.radius + 7) {
          continue;
        }
        const s = along >= 0 ? 1 : -1;
        bite(
          w,
          f,
          { dmg: 6, poise: 18, push: 430, unblockable: true },
          f.x + ay * s * 20,
          f.y - ax * s * 20
        );
      }
      continue;
    }
    if (h.t < 0) continue;
    const p = h.t % h.period;
    const wrapped = before < 0 || before % h.period > p;
    if (h.kind === 'stone') {
      if (wrapped) {
        const a = w.rng() * Math.PI * 2;
        const off = (w.rng() - 0.5) * w.ringRadius;
        h.angle = a;
        h.x = -Math.cos(a) * 400 - Math.sin(a) * off;
        h.y = -Math.sin(a) * 400 + Math.cos(a) * off;
        h.vx = 0;
        h.vy = 0;
      }
      if (p >= h.warn && p < h.warn + 2) {
        h.vx = Math.cos(h.angle) * 430;
        h.vy = Math.sin(h.angle) * 430;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        for (const f of w.fighters) {
          if (!alive(f) || f.hazardRest > 0) continue;
          if (Math.hypot(f.x - h.x, f.y - h.y) > h.r + f.radius) continue;
          bite(
            w,
            f,
            { dmg: 20, poise: 60, push: 420, down: true, unblockable: true },
            h.x,
            h.y
          );
        }
        if (before % h.period < h.warn) {
          w.events.push({ t: 'hazard', x: h.x, y: h.y, kind: h.kind });
        }
      }
      continue;
    }
    const was = before < 0 ? -1 : before % h.period;
    if (was < h.warn && p >= h.warn) {
      w.events.push({ t: 'hazard', x: h.x, y: h.y, kind: h.kind });
    }
    if (p < h.warn || p >= h.warn + h.on) continue;
    for (const f of w.fighters) {
      if (!alive(f) || f.hazardRest > 0) continue;
      if (Math.hypot(f.x - h.x, f.y - h.y) > h.r + f.radius * 0.4) continue;
      if (h.kind === 'spikes') {
        bite(
          w,
          f,
          { dmg: 13, poise: 40, push: 250, down: true, unblockable: true },
          h.x,
          h.y
        );
      } else if (h.kind === 'vent') {
        bite(
          w,
          f,
          { dmg: 8, poise: 12, push: 190, unblockable: true },
          h.x,
          h.y
        );
        if (f.hazardRest > 0) f.burn = 2.5;
      } else {
        bite(
          w,
          f,
          { dmg: 12, poise: 60, push: 260, down: true, unblockable: true },
          h.x,
          h.y
        );
      }
    }
  }
}
