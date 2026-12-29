// A pilot with human limits for balance runs: it decides a few times a second,
// follows only the few nearest things, notices them late, mistimes its turns,
// does not always dodge or remember the warp, and flies with the same keys a
// player has. Type imports only, so it can also be injected into a browser.
import type { World } from '../sim/world';

export interface Skill {
  /** Seconds between decisions. */
  think: number;
  /** How long something new goes unseen. */
  notice: number;
  /** How many of the nearest things it keeps track of. */
  attention: number;
  /** Seconds between corrections of the turn keys. */
  hands: number;
  /** Error in how long a turn key is held, as a share. */
  jitter: number;
  /** Chance of stepping aside instead of carrying on shooting. */
  dodge: number;
  /** Chance, each decision, of a burn for no good reason. */
  wander: number;
  /** Chance of burning against a fast drift when nothing is close. */
  brakes: number;
  /** Largest aiming error, radians. */
  aim: number;
  /** Share of decisions missed. */
  lapse: number;
  /** Chance of remembering the warp when cornered. */
  warp: number;
  /** Seconds of danger seen coming. */
  lookahead: number;
  /** Keeps clear of charges and answers the loiter warning. */
  careful: boolean;
}

export const SKILLS: Record<'beginner' | 'casual' | 'strong', Skill> = {
  beginner: {
    think: 0.5,
    notice: 0.55,
    attention: 3,
    hands: 0.32,
    jitter: 0.7,
    dodge: 0.35,
    wander: 0.22,
    brakes: 0.1,
    aim: 0.24,
    lapse: 0.15,
    warp: 0.25,
    lookahead: 0.7,
    careful: false,
  },
  casual: {
    think: 0.3,
    notice: 0.36,
    attention: 5,
    hands: 0.18,
    jitter: 0.35,
    dodge: 0.65,
    wander: 0.1,
    brakes: 0.35,
    aim: 0.11,
    lapse: 0.08,
    warp: 0.65,
    lookahead: 0.9,
    careful: true,
  },
  strong: {
    think: 0.12,
    notice: 0.18,
    attention: 14,
    hands: 0.06,
    jitter: 0.1,
    dodge: 0.97,
    wander: 0,
    brakes: 0.85,
    aim: 0.03,
    lapse: 0.01,
    warp: 1,
    lookahead: 1.3,
    careful: true,
  },
};

interface Thing {
  /** The object in the world, so its age can be remembered. */
  key: object;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  shootable: boolean;
  charge: boolean;
}

interface Goal {
  target: Thing | null;
  /** Burn along this heading instead of aiming. */
  burn: number | null;
  at: number;
  error: number;
}

const wrapped = (d: number, size: number): number =>
  d > size / 2 ? d - size : d < -size / 2 ? d + size : d;

const turnTo = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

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

function everything(w: World): Thing[] {
  const list: Thing[] = [];
  const add = (
    key: object,
    x: number,
    y: number,
    vx: number,
    vy: number,
    r: number,
    shootable = true,
    charge = false
  ) => list.push({ key, x, y, vx, vy, r, shootable, charge });
  for (const o of w.rocks) {
    if (o.birth > 0.3) continue;
    add(o, o.x, o.y, o.vx, o.vy, o.r, true, o.trait === 'volatile');
  }
  for (const s of w.saucers) add(s, s.x, s.y, s.vx, s.vy, s.r);
  for (const s of w.foeShots) add(s, s.x, s.y, s.vx, s.vy, 4, false);
  for (const m of w.mines) {
    // a lit mine is a thing to leave; a sleeping one can be shot from afar
    add(m, m.x, m.y, m.vx, m.vy, m.fuse >= 0 ? 90 : 70, m.fuse < 0, true);
  }
  if (w.well) add(w.well, w.well.x, w.well.y, 0, 0, 105, false);
  const m = w.mothership;
  if (m) {
    add(m, m.x, m.y, 0, 0, 62, m.nodes.length === 0);
    for (const n of m.nodes) {
      const a = m.angle + n.offset;
      add(
        n,
        m.x + Math.cos(a) * 104,
        m.y + Math.sin(a) * 104,
        -Math.sin(a) * 60,
        Math.cos(a) * 60,
        15
      );
    }
  }
  return list;
}

/** Returns a function to call every frame; it answers with the keys held. */
export function createPilot(
  skill: Skill,
  seed = 1
): (w: World, dt: number) => string[] {
  let state = seed >>> 0 || 1;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const seen = new WeakMap<object, number>();
  let clock = 0;
  let next = 0;
  let goal: Goal = { target: null, burn: null, at: 0, error: 0 };
  let warpNow = false;
  let turning = 0;
  let turnFor = 0;
  let correct = 0;

  function decide(w: World, things: Thing[]): void {
    const p = w.ship;
    let soon = Infinity;
    let threat: Thing | null = null;
    for (const t of things) {
      const at = impact(w, t);
      if (at < soon) {
        soon = at;
        threat = t;
      }
    }
    goal = {
      target: null,
      burn: null,
      at: clock,
      error: (random() * 2 - 1) * skill.aim,
    };
    const distance = (t: Thing) =>
      Math.hypot(wrapped(t.x - p.x, 800), wrapped(t.y - p.y, 600));
    const danger = threat && soon < skill.lookahead ? threat : null;
    const canShoot =
      danger &&
      danger.shootable &&
      soon > 0.3 &&
      !(skill.careful && danger.charge && distance(danger) < 140);

    if (danger && canShoot) goal.target = danger;
    else if (danger && random() < skill.dodge) {
      // step out of its path, on the side it is already missing by
      const dx = wrapped(danger.x - p.x, 800);
      const dy = wrapped(danger.y - p.y, 600);
      const vx = danger.vx - p.vx;
      const vy = danger.vy - p.vy;
      const speed2 = vx * vx + vy * vy || 1;
      const along = (dx * vx + dy * vy) / speed2;
      let nx = -(dx - vx * along);
      let ny = -(dy - vy * along);
      if (Math.hypot(nx, ny) < 1) [nx, ny] = [-vy, vx];
      if (!vx && !vy) [nx, ny] = [-dx, -dy];
      goal.burn = Math.atan2(ny, nx);
    } else {
      let best = Infinity;
      for (const t of things) {
        if (!t.shootable) continue;
        // saucers first: they shoot back
        const score = distance(t) - ('kind' in t.key && t.r < 30 ? 90 : 0);
        if (score < best) {
          best = score;
          goal.target = t;
        }
      }
      // no brakes: swing round and burn against a fast drift
      if (
        Math.hypot(p.vx, p.vy) > 140 &&
        soon > 1.4 &&
        random() < skill.brakes
      ) {
        goal.burn = Math.atan2(-p.vy, -p.vx);
        goal.target = null;
      }
    }
    if (random() < skill.wander) {
      goal.burn = p.angle;
      goal.target = null;
    }
    if (skill.careful && w.loitering > 0.6) {
      goal.burn = p.angle;
    }
    warpNow =
      soon < 0.35 &&
      p.invulnerable <= 0 &&
      p.shield <= 0 &&
      p.warpClock <= 0 &&
      !canShoot &&
      random() < skill.warp;
  }

  return (w, dt) => {
    clock += dt;
    const p = w.ship;
    if (!p.alive) return [];
    const known = everything(w).filter(t => {
      const first = seen.get(t.key);
      if (first === undefined) {
        seen.set(t.key, clock);
        return false;
      }
      return clock - first >= skill.notice;
    });
    warpNow = false;
    if (clock >= next) {
      next = clock + skill.think;
      // attention is narrow: only what is closest gets followed
      const nearest = known
        .map(t => ({
          t,
          d: Math.hypot(wrapped(t.x - p.x, 800), wrapped(t.y - p.y, 600)) - t.r,
        }))
        .sort((a, b) => a.d - b.d)
        .slice(0, skill.attention)
        .map(n => n.t);
      if (random() >= skill.lapse) decide(w, nearest);
    }

    const keys: string[] = [];
    let want = goal.burn ?? p.angle;
    let fire = true;
    const t = goal.target;
    if (t && goal.burn === null) {
      const since = clock - goal.at;
      const dx = wrapped(t.x + t.vx * since - p.x, 800);
      const dy = wrapped(t.y + t.vy * since - p.y, 600);
      const d = Math.hypot(dx, dy);
      const flight = d / 500;
      want =
        Math.atan2(
          dy + (t.vy - p.vy * 0.5) * flight,
          dx + (t.vx - p.vx * 0.5) * flight
        ) + goal.error;
      // do not set off a charge in your own face
      fire = !(skill.careful && t.charge && d < 120);
    }
    const off = turnTo(p.angle, want);
    // press for as long as the turn seems to need, then look again
    if (clock >= correct) {
      correct = clock + skill.hands;
      turning = Math.abs(off) > 0.05 ? Math.sign(off) : 0;
      const rate = 4.5 * (1 + w.upgrades.burner * 0.25);
      turnFor =
        (Math.abs(off) / rate) * (1 + (random() * 2 - 1) * skill.jitter);
    }
    if (turnFor > 0 && turning) {
      keys.push(turning > 0 ? 'ArrowRight' : 'ArrowLeft');
      turnFor -= dt;
    }
    if (goal.burn !== null && Math.abs(off) < 0.9) keys.push('ArrowUp');
    if (goal.burn !== null && w.upgrades.retro) {
      // braking is the other way to get out of a drift
      if (Math.abs(off) > 2.2) keys.push('ArrowDown');
    }
    if (fire) keys.push('Space');
    if (warpNow) keys.push('ShiftLeft');
    return keys;
  };
}

/** Refits in the order a sensible pilot would want them. */
export const SENSIBLE = [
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

export function pickRefit(w: World, order: string[] = SENSIBLE): number {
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
