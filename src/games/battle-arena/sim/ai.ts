// Rivals. They only press the same buttons the player does, see swings after a
// reaction delay, and take turns: a fighter may press a target only while
// holding one of that target's few attack tokens. They also keep count of a
// repeated habit, and punish it.

import { BOSSES, REPEL } from '../content/bosses';
import { KITS } from '../content/fighters';
import { inShape } from './combat';
import { alive, reachScale, sigCost, startScript, startupOf } from './fighter';
import { hazardPhase } from './hazards';
import { angleDiff, clamp } from './math';
import { DIFFICULTY } from './tuning';
import {
  emptyIntent,
  type AiMind,
  type Fighter,
  type Intent,
  type PersonaId,
  type World,
} from './types';

interface Temper {
  defend: number;
  parryShare: number;
  heavy: number;
  minString: number;
  maxString: number;
  rest: number;
}

export const TEMPER: Record<PersonaId, Temper> = {
  opportunist: {
    defend: 1,
    parryShare: 0.25,
    heavy: 0.24,
    minString: 2,
    maxString: 3,
    rest: 1,
  },
  duelist: {
    defend: 1.35,
    parryShare: 0.5,
    heavy: 0.22,
    minString: 2,
    maxString: 3,
    rest: 0.9,
  },
  bully: {
    defend: 0.65,
    parryShare: 0.15,
    heavy: 0.4,
    minString: 2,
    maxString: 4,
    rest: 0.75,
  },
  coward: {
    defend: 1.15,
    parryShare: 0.15,
    heavy: 0.14,
    minString: 1,
    maxString: 2,
    rest: 1.4,
  },
  showman: {
    defend: 0.9,
    parryShare: 0.35,
    heavy: 0.34,
    minString: 3,
    maxString: 4,
    rest: 1.1,
  },
};

export const newMind = (persona: PersonaId, orbit: number): AiMind => ({
  persona,
  targetId: 0,
  think: 0,
  token: 0,
  tokenRest: 0.6,
  orbit,
  seen: 0,
  react: null,
  read: 0,
  counter: 0,
  rest: 1,
  turtle: false,
  string: 2,
  wantHeavy: false,
  chargeFor: 0,
  mood: 'circle',
  moodTime: 0,
  emote: 'none',
  emoteTime: 0,
  mx: 0,
  my: 0,
  guard: 1,
});

export const tokenCap = (w: World, target: Fighter): number =>
  target.isPlayer ? DIFFICULTY[w.difficulty].tokens : 2;

export const tokensHeld = (w: World, targetId: number, not?: Fighter) =>
  w.fighters.reduce(
    (n, f) =>
      f !== not &&
      alive(f) &&
      f.ai &&
      f.ai.token > 0 &&
      f.ai.targetId === targetId
        ? n + 1
        : n,
    0
  );

const foes = (a: Fighter, b: Fighter): boolean =>
  a !== b && !(a.team && a.team === b.team);

function emote(m: AiMind, e: AiMind['emote']): void {
  m.emote = e;
  m.emoteTime = 0.9;
}

/** How much this fighter wants to go after `o`. */
function appetite(w: World, f: Fighter, o: Fighter): number {
  const m = f.ai!;
  const d = Math.hypot(o.x - f.x, o.y - f.y);
  const hurt = 1 - o.hp / o.maxHp;
  const busy =
    o.state === 'attack' &&
    Math.abs(angleDiff(Math.atan2(f.y - o.y, f.x - o.x), o.face)) > 1.3;
  let s = -d * 0.28;
  if (o.id === m.targetId) s += 18;
  if (o.id === f.lastHitBy) s += 22;
  switch (m.persona) {
    case 'opportunist':
      if (o.state === 'stagger' || o.state === 'getup') s += 45;
      if (busy) s += 30;
      s += hurt * 40;
      break;
    case 'duelist':
      if (o.id === m.targetId) s += 45;
      if (o.isPlayer) s += 16;
      break;
    case 'bully':
      s += (1 - o.maxHp / 150) * 30 + hurt * 45;
      break;
    case 'coward':
      if (busy) s += 40;
      s -= d * 0.1;
      break;
    case 'showman':
      if (o.isPlayer) s += 22;
      s += (o.hp / o.maxHp) * 14;
      break;
  }
  if (o.isPlayer) s += 26;
  if (f.boss && o.isPlayer) s += 200;
  if (tokensHeld(w, o.id, f) >= tokenCap(w, o)) s -= 55;
  return s;
}

function retarget(w: World, f: Fighter): Fighter | null {
  let best: Fighter | null = null;
  let bestScore = -Infinity;
  for (const o of w.fighters) {
    if (!alive(o) || !foes(f, o)) continue;
    const s = appetite(w, f, o) + w.rng() * 12;
    if (s > bestScore) {
      best = o;
      bestScore = s;
    }
  }
  const m = f.ai!;
  if (best && best.id !== m.targetId) {
    m.targetId = best.id;
    m.token = 0;
    if (best.isPlayer) emote(m, m.persona === 'bully' ? 'angry' : 'alert');
  }
  return best;
}

/** Sees an incoming swing once, and maybe answers it after a delay. */
function watchThreats(w: World, f: Fighter): void {
  const m = f.ai!;
  const tune = DIFFICULTY[w.difficulty];
  const temper = TEMPER[m.persona];
  for (const o of w.fighters) {
    if (!alive(o) || !foes(f, o) || o.swing === m.seen) continue;
    if (o.state !== 'attack' || !o.move) continue;
    const left = startupOf(o, o.move) - o.t;
    if (left < 0) continue;
    if (
      !inShape(
        o.move.shape,
        o.x,
        o.y,
        o.face,
        reachScale(o) * 1.2,
        f.x,
        f.y,
        f.radius + 16
      )
    ) {
      continue;
    }
    m.seen = o.swing;
    const heavy = o.move.id === o.loadout.heavy.id;
    if (o.isPlayer) m.read = clamp(m.read + (heavy ? -1 : 1), 0, 4);
    if (m.react) break;
    // Deeper into a string the rhythm can be read, so the answer comes sooner.
    const rhythm = o.combo > 1 ? 0.4 : 1;
    const habit = o.isPlayer ? Math.max(0, m.read - 1) * tune.read : 0;
    const chance =
      (tune.defend * temper.defend + habit) * m.guard * (f.boss ? 0.35 : 1);
    if (w.rng() > chance) break;
    const away = Math.atan2(f.y - o.y, f.x - o.x);
    const aside = away + (w.rng() < 0.5 ? 1 : -1) * (1.1 + w.rng() * 0.5);
    let kind: 'dodge' | 'parry' | 'guard';
    let delay: number;
    if (
      !heavy &&
      o.isPlayer &&
      m.read >= 2 &&
      !f.boss &&
      m.persona !== 'coward' &&
      f.state === 'free' &&
      w.rng() < 0.75
    ) {
      // A guard must be up before the blow, so it comes from habit.
      kind = 'guard';
      delay = clamp(left - 0.03, 0, tune.react * 0.5);
    } else {
      const parry =
        !o.move.unblockable &&
        w.rng() < temper.parryShare &&
        f.state !== 'hurt';
      kind = parry ? 'parry' : 'dodge';
      delay = Math.max(
        tune.react * rhythm,
        left - (parry ? 0.07 : 0.1) + (w.rng() - 0.5) * 0.04
      );
    }
    // Too slow to help: the swing lands before they can react.
    if (delay > left + o.move.active) break;
    m.react = { at: w.time + delay, kind, dir: aside };
    break;
  }
}

/** A push away from anything on the floor that is about to hurt. */
function avoid(w: World, f: Fighter): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const h of w.hazards) {
    const phase = hazardPhase(h);
    if (h.kind === 'sink' || phase === 'idle') continue;
    if (h.kind === 'sweeper') {
      const d = Math.hypot(f.x, f.y);
      if (d > h.r + 25) continue;
      const a = Math.atan2(f.y, f.x);
      // Arms lie along angle and angle + PI; step ahead of whichever is near.
      let lead = angleDiff(a, h.angle);
      if (lead < 0) lead += Math.PI;
      if (lead < 0.8) {
        x += -Math.sin(a) * 1.4 + Math.cos(a) * 0.8;
        y += Math.cos(a) * 1.4 + Math.sin(a) * 0.8;
      }
      continue;
    }
    if (h.kind === 'stone') {
      const cx = Math.cos(h.angle);
      const cy = Math.sin(h.angle);
      const side = (f.x - h.x) * -cy + (f.y - h.y) * cx;
      const along = (f.x - h.x) * cx + (f.y - h.y) * cy;
      if (along > -30 && Math.abs(side) < h.r + 40) {
        const s = side >= 0 ? 1 : -1;
        x += -cy * s * 2;
        y += cx * s * 2;
      }
      continue;
    }
    const d = Math.hypot(f.x - h.x, f.y - h.y);
    if (d < h.r + 30) {
      x += ((f.x - h.x) / Math.max(1, d)) * 1.6;
      y += ((f.y - h.y) / Math.max(1, d)) * 1.6;
    }
  }
  const d = Math.hypot(f.x, f.y);
  const edge = w.ringRadius - 36;
  if (d > edge) {
    const k = Math.min(2.5, (d - edge) / 20);
    x -= (f.x / d) * k;
    y -= (f.y / d) * k;
  }
  // Ground marks from champions.
  for (const o of w.fighters) {
    if (o === f || o.state !== 'script' || !o.script) continue;
    o.script.strikes.forEach((s, i) => {
      if (o.t > s.at || o.t < s.at - (s.warn ?? 0) || !s.hit.dmg) return;
      if (s.shape.t !== 'circle') return;
      const z = o.zones[i];
      const dz = Math.hypot(f.x - z.x, f.y - z.y);
      const r = s.shape.r * o.scale;
      if (dz < r + 18) {
        x += ((f.x - z.x) / Math.max(1, dz)) * 1.5;
        y += ((f.y - z.y) / Math.max(1, dz)) * 1.5;
      }
    });
  }
  return { x, y };
}

/**
 * A sideways pull away from others closing on the same target, so that they
 * surround it instead of queueing on one side.
 */
function flank(w: World, f: Fighter, target: Fighter) {
  const mine = Math.atan2(f.y - target.y, f.x - target.x);
  let turn = 0;
  for (const o of w.fighters) {
    if (o === f || !alive(o) || !o.ai || o.ai.targetId !== target.id) continue;
    const gap = angleDiff(mine, Math.atan2(o.y - target.y, o.x - target.x));
    if (Math.abs(gap) < 1.6) {
      turn += (gap >= 0 ? 1 : -1) * (1.6 - Math.abs(gap));
    }
  }
  turn = clamp(turn, -1.2, 1.2);
  return { x: -Math.sin(mine) * turn, y: Math.cos(mine) * turn };
}

function bossSpecial(w: World, f: Fighter, target: Fighter): boolean {
  const spec = BOSSES[f.boss!];
  const m = f.ai!;
  if (f.state !== 'free') return false;
  const d = Math.hypot(target.x - f.x, target.y - f.y);
  if (m.read >= 4 && d < 120) {
    m.read = 0;
    startScript(w, f, REPEL, target);
    emote(m, 'angry');
    return true;
  }
  if (m.moodTime > 0 || d > 300) return false;
  const phase = spec.phases[f.phase];
  const script = phase.pattern[f.beat++ % phase.pattern.length];
  f.face = Math.atan2(target.y - f.y, target.x - f.x);
  startScript(w, f, script, target);
  m.moodTime = phase.every + script.duration;
  emote(m, 'angry');
  return true;
}

export function thinkFor(w: World, f: Fighter, dt: number): Intent {
  const m = f.ai!;
  const intent = emptyIntent();
  const tune = DIFFICULTY[w.difficulty];
  const temper = TEMPER[m.persona];

  m.think -= dt;
  m.tokenRest = Math.max(0, m.tokenRest - dt);
  m.emoteTime = Math.max(0, m.emoteTime - dt);
  if (m.emoteTime === 0) m.emote = 'none';
  m.moodTime = Math.max(0, m.moodTime - dt);
  m.counter = Math.max(0, m.counter - dt);
  m.read = Math.max(0, m.read - dt * 0.55);
  if (m.token > 0) {
    m.token -= dt;
    if (m.token <= 0) {
      m.token = 0;
      m.tokenRest = tune.rest * temper.rest * m.rest;
    }
  }
  if (f.state === 'ko' || f.state === 'victory') return intent;

  let target = w.fighters.find(o => o.id === m.targetId) ?? null;
  if (m.think <= 0 || !target || !alive(target)) {
    target = retarget(w, f);
    m.think = 0.5 + w.rng() * 0.5;
  }

  watchThreats(w, f);
  if (m.react && w.time >= m.react.at) {
    const r = m.react;
    m.react = null;
    if (r.kind === 'parry') intent.parry = true;
    else if (r.kind === 'guard') {
      intent.block = true;
      if (target) intent.aim = Math.atan2(target.y - f.y, target.x - f.x);
    } else {
      intent.dodge = true;
      intent.mx = Math.cos(r.dir);
      intent.my = Math.sin(r.dir);
    }
    return intent;
  }
  if (!target) return intent;

  if (f.boss && !f.image && bossSpecial(w, f, target)) return intent;

  const dx = target.x - f.x;
  const dy = target.y - f.y;
  const d = Math.hypot(dx, dy) || 1;
  const gap = d - f.radius - target.radius;
  const nx = dx / d;
  const ny = dy / d;
  const kit = KITS[f.kind];
  const first = kit.lights[0].shape;
  const reach =
    (first.t === 'arc'
      ? first.reach
      : first.t === 'line'
        ? first.len
        : first.off + first.r) * reachScale(f);
  const range = Math.max(12, reach - 26);

  // A coward in trouble runs, and only turns on a distracted back.
  const scared = m.persona === 'coward' && f.hp < f.maxHp * 0.4;
  if (scared && m.mood !== 'flee') {
    m.mood = 'flee';
    emote(m, 'scared');
  }

  // Openings: a blow just blocked, or a swing that met only air.
  const opening =
    f.state === 'free' &&
    gap < reach + 40 &&
    (m.counter > 0 ||
      (target.whiffed &&
        target.state === 'attack' &&
        w.rng() < tune.punish * dt * 16));
  if (opening && (m.token > 0 || tokensHeld(w, target.id, f) < 2)) {
    m.token = Math.max(m.token, 1.4);
    m.string = Math.max(m.string, 2);
    m.counter = 0;
    f.sharp = 0.9;
  }

  if (
    m.token === 0 &&
    m.tokenRest === 0 &&
    gap < 175 &&
    !(scared && target.state === 'free') &&
    tokensHeld(w, target.id, f) < tokenCap(w, target)
  ) {
    m.token = 2.8;
    m.string =
      temper.minString +
      Math.floor(w.rng() * (temper.maxString - temper.minString + 1));
    m.wantHeavy = w.rng() < temper.heavy;
    m.chargeFor = f.loadout.charge * (0.35 + w.rng() * 0.65);
  }

  let mx = 0;
  let my = 0;
  if (scared) {
    mx = -nx;
    my = -ny;
    // Slide along the wall instead of pinning against it.
    const edge = Math.hypot(f.x, f.y) / w.ringRadius;
    if (edge > 0.7) {
      mx = -f.y / w.ringRadius + -nx * 0.3;
      my = f.x / w.ringRadius + -ny * 0.3;
      mx *= m.orbit;
      my *= m.orbit;
    }
  }

  if (m.token > 0) {
    if (gap > range) {
      const side = flank(w, f, target);
      const far = gap > range + 30 ? 0.8 : 0.3;
      mx = nx + side.x * far;
      my = ny + side.y * far;
    } else {
      intent.aim = Math.atan2(dy, dx);
    }
    if (f.state === 'free' && gap <= range + 6) {
      intent.aim = Math.atan2(dy, dx);
      if (f.sig >= sigCost(f) && w.rng() < 0.6 && !f.boss) intent.sig = true;
      else if (m.wantHeavy) {
        intent.heavy = true;
        m.wantHeavy = false;
      } else if (target.state !== 'down') intent.attack = true;
    } else if (f.state === 'attack' && f.move) {
      if (f.combo >= m.string) {
        m.token = 0;
        m.tokenRest = tune.rest * temper.rest * m.rest;
      } else if (f.t > startupOf(f, f.move) + f.move.active * 0.5) {
        intent.aim = Math.atan2(dy, dx);
        intent.attack = true;
      }
    }
  } else if (!scared) {
    // Circle at the edge of the fight, on a side nobody else holds.
    const want = (target.isPlayer ? 112 : 96) + (f.id % 3) * 18;
    const radial = clamp((d - want) / 40, -1, 1);
    const side = flank(w, f, target);
    mx = nx * radial - ny * m.orbit * 0.3 + side.x;
    my = ny * radial + nx * m.orbit * 0.3 + side.y;
    if (w.rng() < dt * 0.25) m.orbit = -m.orbit;
    if (
      m.persona === 'showman' &&
      f.state === 'free' &&
      gap > 110 &&
      f.sig < sigCost(f) &&
      w.rng() < dt * 0.2
    ) {
      intent.sig = true;
      emote(m, 'glee');
    }
    // The hungry ones leave the circle for the prize.
    const relic = w.relic;
    if (relic && !f.boss && f.id % 2 === 0) {
      const rx = relic.x - f.x;
      const ry = relic.y - f.y;
      const rd = Math.hypot(rx, ry);
      if (rd > relic.r * 0.6) {
        mx = rx / rd;
        my = ry / rd;
      } else mx = my = 0;
    }
    if (m.turtle && f.state === 'free' && gap < 90) {
      intent.block = true;
      intent.aim = Math.atan2(dy, dx);
    }
  }

  // Someone who only drums on it meets a raised guard before they swing.
  if (
    target.isPlayer &&
    !f.boss &&
    f.state === 'free' &&
    m.read >= 2.5 &&
    gap < reach + 24 &&
    w.rng() < tune.brace * dt * 7
  ) {
    intent.block = true;
    intent.aim = Math.atan2(dy, dx);
    return intent;
  }

  // Specials that reach further than a light are used from range.
  if (
    !f.boss &&
    f.state === 'free' &&
    f.sig >= sigCost(f) &&
    gap < 80 &&
    w.rng() < dt * 1.5
  ) {
    intent.aim = Math.atan2(dy, dx);
    intent.sig = true;
  }

  // Seasoned rivals mind the floor more than green ones.
  const care = w.difficulty === 'squire' ? 0.55 : 1;
  const dodge = avoid(w, f);
  mx += dodge.x * care;
  my += dodge.y * care;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  // Ease toward the new heading so feet do not twitch.
  m.mx += (mx - m.mx) * Math.min(1, dt * 9);
  m.my += (my - m.my) * Math.min(1, dt * 9);
  intent.mx = Math.abs(m.mx) < 0.08 ? 0 : m.mx;
  intent.my = Math.abs(m.my) < 0.08 ? 0 : m.my;

  if (f.state === 'charge') {
    intent.heavyHeld = f.charge < m.chargeFor && gap < reach + 50;
    intent.aim = Math.atan2(dy, dx);
    intent.mx = nx;
    intent.my = ny;
  }
  return intent;
}
