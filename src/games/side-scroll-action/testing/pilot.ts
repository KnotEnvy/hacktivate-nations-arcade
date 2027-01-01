// A player with human limits, for proving stages can be finished. It presses
// keys, sees only what is on screen, notices things late, misjudges distances
// and aim, and learns the ground (not the enemies) well enough to plan jumps.

import { STEP, VIEW_H, VIEW_W } from '../core/constants';
import { STAGES } from '../content';
import { DIFFICULTIES, RUNNERS } from '../meta/runners';
import { bodyRect, overlaps, platforms } from '../sim/physics';
import {
  idleIntent,
  type Boss,
  type BossPart,
  type Bullet,
  type Enemy,
  type Intent,
  type Rect,
  type World,
  type Zone,
} from '../sim/types';
import { stepWorld } from '../sim/world';
import { clone, search, solveStage, type Waypoint } from './bots';

export interface Skill {
  /** Seconds before something new on screen registers. */
  reaction: number;
  /** Chance a new threat is noticed a further quarter second late. */
  lapse: number;
  /** Pixels by which positions are misjudged. */
  noise: number;
  /** Chance of picking the neighbouring aim direction. */
  aimError: number;
  /** Chance an action comes a frame or two late. */
  sloppy: number;
  /** Uses dash, aim lock and melee. */
  full: boolean;
}

export const COMPETENT: Skill = { reaction: 0.22, lapse: 0.12, noise: 5, aimError: 0.1, sloppy: 0.15, full: true };
export const CLUMSY: Skill = { reaction: 0.3, lapse: 0.3, noise: 11, aimError: 0.22, sloppy: 0.35, full: false };

/** One stretch of input: what is held, for how many simulation steps. */
interface Move {
  intent: Intent;
  steps: number;
}

interface Sample {
  time: number;
  enemies: Enemy[];
  bullets: Bullet[];
  zones: Zone[];
  parts: BossPart[];
  boss: Pick<Boss, 'id' | 'state' | 't' | 'x0' | 'x1' | 'floorY'> | null;
}

/** Where something will hurt, `t` seconds from now; null while it will not. */
type Danger = (t: number) => Rect | null;

/** An area live between `from` and `until`, drifting from where it starts. */
const danger = (r: Rect, from = 0, until = 2, vx = 0, vy = 0): Danger => t => {
  if (t < from || t > until) return null;
  const moved = from ? t - from : t;
  return { x: r.x + vx * moved, y: r.y + vy * moved, w: r.w, h: r.h };
};

/** States in which something is on its way down a lane it painted. */
const RUNNING: Partial<Record<string, string[]>> = {
  shunter: ['rev', 'rev2', 'double', 'charge', 'charge2', 'back'],
  gunship: ['mark', 'swoop'],
  talons: ['swoop'],
};

/** Swinging weights follow an arc anyone can learn after a pass or two. */
const PENDULUMS = {
  crane: { length: 330, lift: 62, rate: 2.05, reach: 1.14, delay: () => 0, w: 68, h: 44, state: 'swing' },
  hookmaster: {
    length: 290,
    lift: 36,
    rate: 2.1,
    reach: 1.2,
    delay: (patience: number) => 1.1 * patience,
    w: 46,
    h: 46,
    state: 'hook',
  },
} as const;

interface Point {
  x: number;
  y: number;
}

/** Seconds of thought between decisions. */
const BEAT = 0.1;
const HORIZON = 108;
const DIRS: ReadonlyArray<[number, number]> = [
  [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1],
];

const act = (patch: Partial<Intent>): Intent => ({ ...idleIntent(), ...patch });

const routes = new Map<string, Waypoint[]>();

/** The way through, learnt once per stage and runner, as spots of firm ground. */
function routeFor(world: World): Waypoint[] {
  const key = `${world.stage}:${world.loadout.runner}`;
  let route = routes.get(key);
  if (!route) {
    const stage = STAGES[world.stage];
    const firm = new Set(stage.ledges.filter(l => !l.crumbles).map(l => l.id));
    route = solveStage(world.stage, world.loadout.runner).path.filter(
      p => p.onGround && (p.groundId === null || firm.has(p.groundId))
    );
    routes.set(key, route);
  }
  return route;
}

export class Pilot {
  private world: World | null = null;
  private history: Sample[] = [];
  private late = new Map<number, number>();
  private seen = new Map<number, number>();
  private offsets = new Map<number, Point>();
  private until = 0;
  private intent: Intent = idleIntent();
  private held = new Set<string>();
  private repress: string[] = [];
  private path: Waypoint[] = [];
  private pathGoal = -1;
  private routeAt = 0;
  private groundY = 0;
  private stuckFor = 0;
  private lastSpot: Point = { x: 0, y: 0 };
  private anchor = { x: 0, y: 0, at: 0 };
  private boldUntil = 0;
  private lane: { top: number; bottom: number; boss: string } | null = null;
  private targetId = -1;
  private targetHp = 0;
  private targetFor = 0;
  private ignored = new Map<number, number>();
  private aimSlip = 0;
  private aimSlipUntil = 0;
  private seed: number;

  constructor(
    private readonly skill: Skill,
    seed = 1
  ) {
    this.seed = seed >>> 0;
  }

  private random(): number {
    this.seed = (Math.imul(this.seed ^ (this.seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    return this.seed / 4294967296;
  }

  private reset(world: World): void {
    this.world = world;
    this.history = [];
    this.late.clear();
    this.seen.clear();
    this.offsets.clear();
    this.ignored.clear();
    this.until = 0;
    this.intent = idleIntent();
    this.path = [];
    this.pathGoal = -1;
    this.routeAt = 0;
    this.groundY = world.player.y;
    this.stuckFor = 0;
    this.anchor = { x: world.player.x, y: world.player.y, at: world.time };
    this.boldUntil = 0;
    this.lane = null;
  }

  /** The keys held this frame. Call once per frame, before the game updates. */
  keys(world: World): Set<string> {
    if (world !== this.world) this.reset(world);
    this.observe(world);
    if (this.repress.length) {
      for (const code of this.repress) this.held.add(code);
      this.repress = [];
      return this.held;
    }
    if (world.time + 1e-6 < this.until) return this.held;
    const p = world.player;
    if (p.dead || world.status !== 'playing') {
      this.path = [];
      this.until = world.time;
      return (this.held = new Set());
    }
    this.intent = this.decide(world);
    this.until = world.time + BEAT + (this.random() < this.skill.sloppy ? STEP * (2 + Math.floor(this.random() * 3)) : 0);
    return this.press(this.intent);
  }

  private press(i: Intent): Set<string> {
    const next = new Set<string>();
    if (i.moveX) next.add(i.moveX > 0 ? 'KeyD' : 'KeyA');
    if (i.aimY) next.add(i.aimY > 0 ? 'KeyS' : 'KeyW');
    if (i.jumpHeld) next.add('Space');
    if (i.fireHeld) next.add('KeyJ');
    if (i.lockHeld) next.add('KeyF');
    const taps: Array<[boolean, string]> = [
      [i.jumpPressed, 'Space'],
      [i.dashPressed, 'KeyL'],
      [i.meleePressed, 'KeyK'],
      [i.swapPressed, 'KeyQ'],
    ];
    for (const [wanted, code] of taps) {
      if (!wanted) continue;
      // Already down: let go for a frame so it can be pressed afresh.
      if (this.held.has(code)) {
        next.delete(code);
        this.repress.push(code);
      } else {
        next.add(code);
      }
    }
    return (this.held = next);
  }

  // ---- what the player sees ------------------------------------------------

  private onScreen(world: World, x: number, y: number, pad = 0): boolean {
    return (
      x > world.cam.x - pad &&
      x < world.cam.x + VIEW_W + pad &&
      y > world.cam.y - pad &&
      y < world.cam.y + VIEW_H + pad
    );
  }

  private observe(world: World): void {
    const notice = (id: number) => {
      if (this.seen.has(id)) return;
      this.seen.set(id, world.time);
      if (this.random() < this.skill.lapse) this.late.set(id, 0.25);
    };
    const enemies = world.enemies.filter(e => e.hp > 0 && e.awake && this.onScreen(world, e.x, e.y - e.h / 2, 10));
    const bullets = world.bullets.filter(b => !b.friendly && this.onScreen(world, b.x, b.y, 10));
    const zones = world.zones.filter(z => this.onScreen(world, z.x + z.w / 2, z.y + z.h / 2, 420));
    const boss = world.boss && world.boss.dying <= 0 ? world.boss : null;
    const parts = boss ? boss.parts.filter(p => !p.dead && this.onScreen(world, p.x, p.y, 40)) : [];
    for (const list of [enemies, bullets, zones]) for (const item of list) notice(item.id);
    this.history.push({
      time: world.time,
      enemies: enemies.map(e => ({ ...e })),
      bullets: bullets.map(b => ({ ...b, hits: [...b.hits] })),
      zones: zones.map(z => ({ ...z })),
      parts: parts.map(p => ({ ...p })),
      boss: boss ? { id: boss.id, state: boss.state, t: boss.t, x0: boss.x0, x1: boss.x1, floorY: boss.floorY } : null,
    });
    while (this.history.length > 2 && this.history[1].time < world.time - 1) this.history.shift();
  }

  /** What the player believes is out there now: old news, carried forward. */
  private perceive(world: World): Sample {
    let i = this.history.length - 1;
    while (i > 0 && this.history[i].time > world.time - this.skill.reaction) i--;
    const sample = this.history[i];
    const before = this.history[Math.max(0, i - 4)];
    const age = world.time - sample.time;
    const aware = (id: number) =>
      world.time - (this.seen.get(id) ?? world.time) >= this.skill.reaction + (this.late.get(id) ?? 0);
    const off = (id: number): Point => {
      let o = this.offsets.get(id);
      if (!o) {
        const n = this.skill.noise;
        o = { x: (this.random() - 0.5) * 2 * n, y: (this.random() - 0.5) * n };
        this.offsets.set(id, o);
      }
      return o;
    };
    const span = Math.max(STEP, sample.time - before.time);
    return {
      time: world.time,
      boss: sample.boss && { ...sample.boss, t: sample.boss.t + age },
      enemies: sample.enemies.filter(e => aware(e.id)).map(e => ({
        ...e,
        x: e.x + e.vx * age + off(e.id).x,
        y: e.y + (e.onGround ? 0 : e.vy * age) + off(e.id).y,
        t: e.t + age,
      })),
      bullets: sample.bullets.filter(b => aware(b.id) && b.life > age).map(b => ({
        ...b,
        x: b.x + b.vx * age + off(b.id).x,
        y: b.y + b.vy * age + (b.gravity * age * age) / 2 + off(b.id).y,
        vy: b.vy + b.gravity * age,
        life: b.life - age,
        hits: [...b.hits],
      })),
      zones: sample.zones.filter(z => aware(z.id)).map(z => {
        const warn = z.warn - age;
        return {
          ...z,
          x: z.x + (warn < 0 ? z.vx * age : 0),
          y: z.y + (warn < 0 ? z.vy * age : 0),
          warn: Math.max(0, warn),
          live: warn < 0 ? z.live + warn : z.live,
        };
      }).filter(z => z.warn > 0 || z.live > 0),
      parts: sample.parts.map(p => {
        const was = before.parts.find(o => o.id === p.id) ?? p;
        const vx = (p.x - was.x) / span;
        const vy = (p.y - was.y) / span;
        // Kept on the part so the danger can be carried on into the future.
        return Object.assign({}, p, { x: p.x + vx * age, y: p.y + vy * age, vx, vy });
      }),
    };
  }

  /** Attacks a player reads from their wind-up, and bodies not to walk into. */
  private dangers(world: World, seen: Sample): Danger[] {
    const patience = DIFFICULTIES[world.difficulty].patience;
    const out: Danger[] = [];
    const add = (r: Rect, from = 0, until = 2, vx = 0, vy = 0) => out.push(danger(r, from, until, vx, vy));
    const p = world.player;
    for (const e of seen.enemies) {
      const body = bodyRect(e);
      const front = (w: number, h: number) => ({ x: e.facing > 0 ? e.x : e.x - w, y: e.y - h - 2, w, h });
      const soon = (after: number) => Math.max(0, after * patience - e.t);
      const shot = (ax: number, ay: number, speed: number, after: number) =>
        add(
          { x: ax - 8, y: ay - 8, w: 16, h: 16 },
          soon(after),
          soon(after) + 1.4,
          Math.cos(e.aim) * speed,
          Math.sin(e.aim) * speed
        );
      switch (e.type) {
        case 'scrapper':
          add(body, 0, 2, e.vx);
          if (e.state === 'wind') add(front(46, 46), soon(0.36), soon(0.36) + 0.14);
          if (e.state === 'swing' && e.t < 0.12) add(front(46, 46), 0, 0.1);
          break;
        case 'bulwark':
          add(body, 0, 2, e.state === 'bash' ? e.facing * 300 : e.vx);
          if (e.state === 'brace') add(front(100, 50), soon(0.55), soon(0.55) + 0.26);
          break;
        case 'ramhound':
          add(body, 0, 2, e.state === 'charge' ? e.facing * 430 : 0);
          if (e.state === 'paw') add(body, soon(0.6), soon(0.6) + 1, e.facing * 430);
          break;
        case 'stoker':
          add(body);
          if (e.state === 'wind') add(front(170, 60), soon(0.6), soon(0.6) + 1);
          if (e.state === 'burn') add(front(170, 60), 0, Math.max(0, 1 - e.t));
          break;
        case 'tick':
          if (e.state === 'arm') add({ x: e.x - 34, y: e.y - 40, w: 68, h: 42 }, soon(0.55), soon(0.55) + 0.15);
          break;
        case 'gnat': {
          add(body, 0, 2, e.vx, e.vy);
          if (e.state === 'mark') {
            const d = Math.hypot(p.x - e.x, p.y - 30 - e.y) || 1;
            add(body, soon(0.45), soon(0.45) + 0.55, ((p.x - e.x) / d) * 380, ((p.y - 30 - e.y) / d) * 380);
          }
          break;
        }
        case 'picket':
          if (e.state === 'aim' && e.t > 0.42 * patience) shot(e.x, e.y - 34, 350 * DIFFICULTIES[world.difficulty].bulletSpeed, 0.72);
          break;
        case 'lamplighter':
          if (e.state === 'lock') shot(e.x, e.y - 44, 980 * DIFFICULTIES[world.difficulty].bulletSpeed, 0.34 / patience);
          break;
        case 'turret':
          if (e.state === 'charge') shot(e.x, e.y - e.h / 2, 330 * DIFFICULTIES[world.difficulty].bulletSpeed, 0.5);
          break;
        case 'hopper':
        case 'gyro':
        case 'cart':
          add(body, 0, 2, e.vx, e.type === 'hopper' ? e.vy : 0);
          break;
        default:
          break;
      }
    }
    const swing = seen.boss && (seen.boss.id === 'crane' || seen.boss.id === 'hookmaster') ? PENDULUMS[seen.boss.id] : null;
    const swinging = swing && seen.boss!.state === swing.state ? seen.boss! : null;
    if (swing && swinging) {
      const mid = (swinging.x0 + swinging.x1) / 2;
      const delay = swing.delay(patience);
      out.push(t => {
        const run = swinging.t + t - delay;
        if (run < 0) return null;
        const theta = -Math.cos(run * swing.rate) * swing.reach;
        const x = mid + Math.sin(theta) * swing.length;
        const y = swinging.floorY - swing.lift - swing.length + Math.cos(theta) * swing.length;
        return { x: x - swing.w / 2, y: y - swing.h / 2, w: swing.w, h: swing.h };
      });
    }
    // A painted lane says what is coming along it, and when.
    const lane = seen.zones.find(z => z.dmg === 0 && z.kind === 'sweep' && z.warn > 0);
    if (lane && seen.boss) {
      const mid = (seen.boss.x0 + seen.boss.x1) / 2;
      const rush = { shunter: ['hull', 520], gunship: ['body', 560], talons: ['', 560] } as const;
      const known = seen.boss.id in rush ? rush[seen.boss.id as keyof typeof rush] : null;
      if (known) {
        const runners = known[0] ? seen.parts.filter(q => q.name === known[0]) : seen.parts;
        for (const q of runners) {
          // The talon that dives is the one that has dropped into the lane.
          if (!known[0] && Math.abs(q.y - (lane.y + lane.h / 2)) > 40) continue;
          add({ x: q.x - q.w / 2, y: q.y - q.h / 2, w: q.w, h: q.h }, lane.warn, lane.warn + 1.6, Math.sign(mid - q.x) * known[1], 0);
        }
      }
    }
    for (const part of seen.parts as Array<BossPart & { vx?: number; vy?: number }>) {
      if (swinging && (part.name === 'magnet' || part.name === 'hook')) continue;
      if (part.solid) add({ x: part.x - part.w / 2, y: part.y - part.h / 2, w: part.w, h: part.h }, 0, 1.2, part.vx ?? 0, part.vy ?? 0);
    }
    // A painted landing spot is as good as the thing that lands on it.
    for (const z of seen.zones) if (z.dmg === 0 && z.kind === 'slam') add(z, z.warn, z.warn + 0.15);
    return out;
  }

  // ---- thinking ahead ------------------------------------------------------

  private trialWorld(world: World, seen: Sample): World {
    const stage = STAGES[world.stage];
    const trial = clone(world);
    trial.events = [];
    trial.enemies = [];
    trial.pickups = [];
    trial.bullets = seen.bullets.map(b => ({ ...b }));
    trial.zones = seen.zones.map(z => ({ ...z }));
    trial.assists = { ...trial.assists, autoFire: false };
    // Nothing new may appear in an imagined future.
    trial.done = [
      ...world.done,
      ...stage.groups.map((_, i) => `group:${i}`),
      ...stage.arenas.map(a => `arena:${a.key}`),
    ];
    // A sleeping stand-in keeps the arena gates shut.
    if (trial.boss) Object.assign(trial.boss, { state: 'enter', t: -1e9, parts: [], dying: 0, hp: 1 });
    return trial;
  }

  /** Plays a plan out in the imagination. Returns when it first gets hurt. */
  private imagine(base: World, dangers: Danger[], moves: Move[]): { hits: number; first: number; end: World } {
    const world = clone(base);
    const taken = world.stats.damageTaken;
    let step = 0;
    let first = HORIZON;
    let extra = 0;
    for (const move of moves) {
      const intent = { ...move.intent, fireHeld: false, meleePressed: false };
      // A leap still in the air at the horizon is followed until it comes down.
      for (let i = 0; i < move.steps && (step < HORIZON || (!world.player.onGround && step < HORIZON * 2)); i++, step++) {
        stepWorld(world, intent, STEP);
        world.events.length = 0;
        intent.jumpPressed = intent.dashPressed = false;
        const p = world.player;
        if (p.dead) return { hits: 9, first: Math.min(first, step), end: world };
        if (p.invuln <= 0 && step < HORIZON) {
          const now = step * STEP;
          const core = { x: p.x - p.w / 2 + 3, y: p.y - p.h + 3, w: p.w - 6, h: p.h - 4 };
          for (const d of dangers) {
            const area = d(now);
            if (area && overlaps(core, area)) {
              extra++;
              p.invuln = 1.3;
              break;
            }
          }
        }
        if (first === HORIZON && world.stats.damageTaken - taken + extra > 0) first = step;
      }
    }
    return { hits: world.stats.damageTaken - taken + extra, first, end: world };
  }

  /** Is there anything under the runner to land on? */
  private footing(world: World): boolean {
    const stage = STAGES[world.stage];
    const p = world.player;
    if (p.onGround) return true;
    const under = [...stage.solids, ...platforms(stage, world)].filter(
      s => p.x + 8 > s.x && p.x - 8 < s.x + s.w && s.y >= p.y - 4
    );
    const floor = Math.min(...under.map(s => s.y));
    if (!under.length) return false;
    return !stage.hazards.some(
      h => (h.kind === 'slag' || h.kind === 'rising') && p.x > h.x && p.x < h.x + h.w && h.y < floor
    );
  }

  // ---- what to try ---------------------------------------------------------

  private options(world: World): Move[][] {
    const p = world.player;
    const down = this.held.has('Space');
    const then = (first: Intent, rest: Intent, steps = 12): Move[] => [
      { intent: first, steps },
      { intent: rest, steps: HORIZON },
    ];
    const out: Move[][] = [
      then(act({}), act({})),
      then(act({ moveX: 1 }), act({ moveX: 1 })),
      then(act({ moveX: -1 }), act({ moveX: -1 })),
      then(act({ aimY: 1 }), act({ aimY: 1 })),
    ];
    const jumpers: Array<-1 | 0 | 1> = [0, 1, -1];
    for (const moveX of jumpers) {
      const leap = act({ moveX, jumpPressed: true, jumpHeld: true });
      out.push(then(leap, act({ moveX, jumpHeld: true })));
      if (down) out.push(then(act({ moveX, jumpHeld: true }), act({ moveX, jumpHeld: true })));
      if (this.skill.full && RUNNERS[world.loadout.runner].airJumps > 0) {
        out.push([
          { intent: leap, steps: 30 },
          { intent: leap, steps: 12 },
          { intent: act({ moveX, jumpHeld: true }), steps: HORIZON },
        ]);
      }
    }
    if (this.skill.full && p.dashCd <= 0) {
      for (const moveX of [1, -1] as const) {
        out.push(then(act({ moveX, dashPressed: true }), act({ moveX })));
        out.push(then(act({ moveX, dashPressed: true }), act({})));
      }
    }
    // Biding a moment and then jumping is often the right answer.
    for (const wait of [18, 36]) {
      for (const moveX of jumpers) {
        const leap = act({ moveX, jumpPressed: true, jumpHeld: true });
        out.push([
          { intent: act({}), steps: wait },
          { intent: leap, steps: 12 },
          { intent: act({ moveX, jumpHeld: true }), steps: HORIZON },
        ]);
      }
    }
    if (p.onGround && p.groundId) out.push(then(act({ aimY: 1, jumpPressed: true, jumpHeld: true }), act({})));
    return out;
  }

  private decide(world: World): Intent {
    const p = world.player;
    const seen = this.perceive(world);
    const dangers = this.dangers(world, seen);
    const goal = this.goal(world, seen);
    // Hopping on the spot to get a shot in is done with eyes open.
    if (goal.insist) return goal.intent;
    // Letting go mid-leap cuts it short, so a thumb stays down on the way up.
    if (!p.onGround && this.held.has('Space') && (p.jumping || (RUNNERS[world.loadout.runner].hover > 0 && !goal.ahead))) {
      goal.intent = { ...goal.intent, jumpHeld: true };
    }
    const base = this.trialWorld(world, seen);
    // Imagine the whole plan, not just its first press; a route ends on firm ground.
    const rest = goal.ahead?.map(w => ({ intent: w.intent, steps: 12 }));
    const wanted: Move[] = rest
      ? [{ intent: goal.intent, steps: 12 }, ...rest, { intent: act({}), steps: HORIZON }]
      : [
          { intent: goal.intent, steps: 12 },
          // A step can be taken back: on foot, only the next tenth of a second is committed.
          {
            intent: { ...goal.intent, jumpPressed: false, dashPressed: false, moveX: goal.intent.jumpHeld || !p.onGround ? goal.intent.moveX : 0 },
            steps: HORIZON,
          },
        ];
    const plain = this.imagine(base, dangers, wanted);
    let intent = goal.intent;
    // Standing about for long enough, anyone takes the risk and goes.
    if (Math.abs(p.x - this.anchor.x) + Math.abs(p.y - this.anchor.y) > 60 || world.boss) {
      this.anchor = { x: p.x, y: p.y, at: world.time };
    }
    const fedUp = world.time - this.anchor.at > 5;
    // Longer still, and the hit is taken on purpose: jump at whatever holds the far side.
    if (world.time - this.anchor.at > 9 && !world.boss) this.boldUntil = world.time + 1.5;
    const bold = world.time < this.boldUntil;
    if (bold || plain.hits > 0 || !this.footing(plain.end)) {
      const quiet = seen.enemies.length + seen.bullets.length + seen.zones.length + seen.parts.length === 0;
      // With nothing about, a planned jump is trusted past the end of the look-ahead.
      if (bold || (!(quiet && rest) && !(fedUp && plain.hits === 0))) {
        const score = (r: ReturnType<Pilot['imagine']>, moves: Move[]) =>
          -r.hits * (bold ? 1 : 1000) +
          r.first * 2 -
          (this.footing(r.end) ? 0 : 1500) +
          (r.end.player.onGround ? 20 : 0) +
          (bold ? (r.end.player.x - p.x) * 4 : -Math.abs(r.end.player.x - plain.end.player.x) * 0.25) -
          Math.abs(r.end.player.y - plain.end.player.y) * 0.1 -
          (moves[0].intent.dashPressed ? 15 : 0) -
          (moves[0].intent.jumpPressed ? 8 : 0) +
          this.random() * 4;
        let best = score(plain, wanted);
        for (const moves of this.options(world)) {
          const value = score(this.imagine(base, dangers, moves), moves);
          if (value <= best) continue;
          best = value;
          const pick = moves[0].intent;
          // Keep shooting while getting out of the way.
          intent = { ...pick, fireHeld: goal.intent.fireHeld, aimY: pick.aimY || (pick.moveX ? goal.intent.aimY : 0) };
        }
        if (intent !== goal.intent) this.path = [];
      }
    }
    this.reflexes(world, seen, intent);
    return intent;
  }

  /** Cut what is within reach, and bat back what can be batted. */
  private reflexes(world: World, seen: Sample, intent: Intent): void {
    const p = world.player;
    if (!this.skill.full || p.meleeCd > 0) return;
    const def = RUNNERS[world.loadout.runner];
    const near = (x: number, y: number, reach: number) =>
      Math.abs(x - p.x) < reach && Math.abs(y - (p.y - p.h / 2)) < 44;
    const parry = seen.bullets.some(
      b => (b.kind === 'parry' || (def.id === 'holt' && b.kind === 'orb')) && near(b.x + b.vx * 0.08, b.y + b.vy * 0.08, def.meleeReach)
    );
    const foe = seen.enemies.some(e => near(e.x, e.y - e.h / 2, def.meleeReach + e.w / 2));
    const part = seen.parts.some(q => q.open && near(q.x, q.y, def.meleeReach + q.w / 2));
    if (parry || foe || part) intent.meleePressed = true;
  }

  // ---- what to do when nothing is in the way -------------------------------

  private goal(world: World, seen: Sample): { intent: Intent; ahead?: Waypoint[]; insist?: boolean } {
    const stage = STAGES[world.stage];
    const p = world.player;
    const slot = p.slots[p.active] ?? p.slots[0];
    const hot = slot.overheated || slot.heat > 0.86;
    const cy = p.y - p.h * 0.72;
    const climbing = stage.hazards.some(h => h.kind === 'rising' && world.timers[h.key] !== undefined && p.x < h.x + h.w);
    const reach = slot.id === 'scatter' ? 270 : slot.id === 'arc' ? 260 : slot.id === 'disc' ? 420 : 500;

    interface Aimed {
      id: number;
      x: number;
      y: number;
      w: number;
      h: number;
      hp: number;
      rank: number;
    }
    const open: Aimed[] = [];
    for (const e of seen.enemies) {
      const y = e.y - e.h / 2;
      if ((this.ignored.get(e.id) ?? 0) > world.time) continue;
      // A shield turned this way only wastes heat.
      const shielded = e.type === 'bulwark' && e.shieldT <= 0 && Math.sign(p.x - e.x || 1) === e.facing && slot.id !== 'lance';
      if (shielded) continue;
      const rank = Math.hypot(e.x - p.x, y - cy) - (e.type === 'mender' ? 220 : 0) - (e.type === 'tick' ? 80 : 0);
      open.push({ id: e.id, x: e.x, y, w: e.w, h: e.h, hp: e.hp, rank });
    }
    for (const part of seen.parts) {
      if (!part.open) continue;
      const rank = Math.hypot(part.x - p.x, part.y - cy) - (part.maxHp ? 500 : 300);
      open.push({ id: part.id, x: part.x, y: part.y, w: part.w, h: part.h, hp: world.boss?.hp ?? 0, rank });
    }
    open.sort((a, b) => a.rank - b.rank);

    if (world.time > this.aimSlipUntil) {
      this.aimSlipUntil = world.time + 0.5;
      this.aimSlip = this.random() < this.skill.aimError ? (this.random() < 0.5 ? -1 : 1) : 0;
    }

    /** Nothing solid between the gun and the mark: shots die on crates. */
    const clear = (x: number, y: number, t: Aimed): boolean => {
      const steps = Math.ceil(Math.hypot(t.x - x, t.y - y) / 16);
      for (let i = 1; i < steps; i++) {
        const at = { x: x + ((t.x - x) * i) / steps - 2, y: y + ((t.y - y) * i) / steps - 2, w: 4, h: 4 };
        const blocked = stage.solids.some(s => overlaps(at, s) && !overlaps(at, { x: t.x - t.w / 2, y: t.y - t.h / 2, w: t.w, h: t.h }));
        if (blocked) return false;
      }
      return true;
    };

    /** The direction to shoot the target from (x, y), if one lines up. */
    const lineFrom = (x: number, y: number, t: Aimed): number => {
      let best = -1;
      let off = Math.max(t.w, t.h) / 2 + 8;
      DIRS.forEach(([dx, dy], i) => {
        if (dy > 0 && p.onGround && dx === 0) return;
        const len = Math.hypot(dx, dy);
        const along = ((t.x - x) * dx + (t.y - y) * dy) / len;
        const across = Math.abs((t.x - x) * dy - (t.y - y) * dx) / len;
        if (along > 0 && across < off) {
          off = across;
          best = i;
        }
      });
      return best < 0 || clear(x, y, t) ? best : -1;
    };

    /** Too low to hit standing, but a ducked shot would take it. */
    const under = (t: Aimed): boolean => {
      const chest = p.y - 18;
      return p.onGround && lineFrom(p.x, cy, t) < 0 && Math.abs(t.y - chest) < t.h / 2 + 8 && clear(p.x, chest, t);
    };

    const target = open.find(t => lineFrom(p.x, cy, t) >= 0 || under(t)) ?? open[0];
    const duck = target ? under(target) : false;
    const aimIndex = target ? (duck ? (target.x >= p.x ? 0 : 4) : lineFrom(p.x, cy, target)) : -1;
    const dir = aimIndex < 0 ? null : DIRS[(aimIndex + (duck ? 0 : this.aimSlip) + 8) % 8];
    const inReach = target ? Math.hypot(target.x - p.x, target.y - cy) < reach : false;
    const shoot = !hot && !world.assists.autoFire && inReach && (dir !== null || Math.hypot(target!.x - p.x, target!.y - cy) < 130);

    /** Feet planted, gun on the target (or, without aim lock, the best it can). */
    const standAndFire = (t: Aimed): Intent => {
      if (duck) {
        const side = t.x >= p.x ? 1 : -1;
        return side === p.facing ? act({ aimY: 1, fireHeld: shoot }) : act({ moveX: side });
      }
      const d = dir ?? [Math.sign(t.x - p.x) || 1, 0];
      const moveX = d[0] as -1 | 0 | 1;
      const aimY = d[1] as -1 | 0 | 1;
      if (this.skill.full) return act({ moveX, aimY, lockHeld: true, fireHeld: shoot });
      // Without lock: turning is a tap, and only forward or straight up work.
      const turn = moveX !== 0 && moveX !== p.facing ? moveX : 0;
      return act({ moveX: turn as -1 | 0 | 1, aimY: moveX === 0 || turn ? (aimY as -1 | 0 | 1) : aimY < 0 ? -1 : 0, fireHeld: shoot });
    };

    if (world.boss && world.lock) {
      this.path = [];
      const lock = world.lock;
      const answer = this.answerLane(world, seen, shoot, target ? Math.sign(target.x - p.x) : 0);
      if (answer) return { intent: answer };
      if (!target) return { intent: act({ moveX: p.x > (lock.x0 + lock.x1) / 2 + 40 ? -1 : p.x < (lock.x0 + lock.x1) / 2 - 40 ? 1 : 0 }) };
      // Perched above everything worth shooting: get back down.
      if (p.groundId && aimIndex < 0 && target.y - cy > 60) {
        return { intent: act({ aimY: 1, jumpPressed: !this.held.has('Space'), jumpHeld: true }) };
      }
      const side = target.x >= p.x ? 1 : -1;
      // Somewhere the gun lines up: under it, on the diagonal, or level with it.
      const rise = cy - target.y;
      // Above the level shot, stand where the diagonal meets it; without aim
      // lock, simply walk underneath and shoot up.
      const distance = rise > 36 ? (this.skill.full || rise < 80 ? rise : 0) : 200;
      const spot = Math.max(lock.x0 + 50, Math.min(lock.x1 - 50, target.x - side * distance));
      const crowding = this.skill.full && Math.abs(target.x - p.x) < 110;
      if (Math.abs(spot - p.x) > 36 && (aimIndex < 0 || crowding || Math.abs(target.x - p.x) > reach)) {
        const moveX = spot > p.x ? 1 : -1;
        const ahead = dir && (dir[0] === moveX || dir[0] === 0) ? (dir[1] as -1 | 0 | 1) : 0;
        return { intent: act({ moveX: moveX as -1 | 1, aimY: ahead < 0 ? -1 : 0, fireHeld: shoot }) };
      }
      return { intent: standAndFire(target) };
    }

    // Stop and clear what is in the way, unless it cannot be hit from here.
    const blocking = target && inReach && aimIndex >= 0 && !climbing && Math.abs(target.x - p.x) < 430 && (p.onGround || !this.skill.full);
    if (target && blocking && !world.lock) {
      if (target.id !== this.targetId) {
        this.targetId = target.id;
        this.targetHp = target.hp;
        this.targetFor = world.time;
      } else if (target.hp < this.targetHp) {
        this.targetHp = target.hp;
        this.targetFor = world.time;
      } else if (world.time - this.targetFor > 2.5) {
        this.ignored.set(target.id, world.time + 6);
      }
      this.path = [];
      const intent = standAndFire(target);
      return { intent };
    }

    // Held up by something just above the gun for seconds on end: hop and shoot level.
    const perched = target && inReach && !world.boss && world.time - this.anchor.at > 5 && cy - target.y > -20 && cy - target.y < 130;
    if (target && perched) {
      this.path = [];
      const side = target.x >= p.x ? 1 : -1;
      // Turn in the air: a step on the ground could be a step off the edge.
      const moveX = side !== p.facing && !p.onGround ? side : 0;
      return { intent: act({ moveX, jumpPressed: p.onGround && !this.held.has('Space'), jumpHeld: true, fireHeld: !hot }), insist: true };
    }

    const intent = this.navigate(world);
    const ahead = [...this.path];
    // Shoot on the move when the line is there.
    if (shoot && dir) {
      if (dir[0] === intent.moveX && dir[1] !== 0 && !(dir[1] > 0 && intent.moveX === 0)) intent.aimY = dir[1] as -1 | 1;
      if (dir[0] === 0 && dir[1] < 0 && !intent.jumpHeld) intent.aimY = -1;
      if (dir[0] === intent.moveX || (dir[0] === 0 && intent.aimY < 0) || (intent.moveX === 0 && dir[0] === p.facing)) intent.fireHeld = true;
    } else if (!world.assists.autoFire && !hot && target && inReach && Math.sign(target.x - p.x) === p.facing) {
      intent.fireHeld = true;
    }
    return { intent, ahead };
  }

  /**
   * A painted lane, or an engine still running along one: duck it if there is
   * room underneath, otherwise get up on something above it.
   */
  private answerLane(world: World, seen: Sample, shoot: boolean, toward: number): Intent | null {
    const boss = seen.boss;
    if (!boss) return null;
    const lane = seen.zones.find(z => z.dmg === 0 && z.kind === 'sweep');
    // The paint fades as the thing sets off; the lane is remembered until it has passed.
    const running = (RUNNING[boss.id] ?? []).includes(boss.state);
    if (lane) this.lane = { top: lane.y, bottom: lane.y + lane.h, boss: boss.id };
    if (!lane && !(running && this.lane?.boss === boss.id)) return null;
    const p = world.player;
    const { top, bottom } = this.lane!;
    if (bottom <= p.y - 32) return p.onGround ? act({ aimY: 1, fireHeld: shoot }) : null;
    if (top >= p.y && p.onGround) return null;
    const perches = STAGES[world.stage].ledges.filter(
      l => l.x + l.w > boss.x0 && l.x < boss.x1 && l.y <= top + 6 && boss.floorY - l.y <= 118
    );
    if (!perches.length) return null;
    const near = (l: (typeof perches)[number]) => Math.abs(Math.max(l.x + 24, Math.min(l.x + l.w - 24, p.x)) - p.x);
    const perch = perches.reduce((a, b) => (near(a) <= near(b) ? a : b));
    const x = Math.max(perch.x + 40, Math.min(perch.x + perch.w - 40, p.x));
    const moveX = Math.abs(x - p.x) < 14 ? 0 : x > p.x ? 1 : -1;
    if (p.onGround && p.y <= perch.y + 2) {
      return moveX ? act({ moveX: moveX as -1 | 1 }) : act({ moveX: (toward || 0) as -1 | 0 | 1, lockHeld: true, fireHeld: shoot });
    }
    const under = Math.abs(x - p.x) < 70;
    const leap = under && p.onGround && !this.held.has('Space');
    const again = !p.onGround && p.airJumps > 0 && p.vy > 0 && p.y > perch.y && !this.held.has('Space');
    return act({
      moveX: moveX as -1 | 0 | 1,
      jumpPressed: leap || again,
      jumpHeld: leap || again || (!p.onGround && this.held.has('Space') && p.y > perch.y - 4),
    });
  }

  /** The inputs for the next hop: to the spot, or first onto a ride that leads there. */
  private plan(world: World, spot: Waypoint | undefined): Waypoint[] {
    const p = world.player;
    const options = { maxNodes: 2500, hold: 12, jumpDown: this.held.has('Space') };
    const found = search(world, spot ? { x: spot.x, y: spot.y, near: 30 } : { x: p.x + 250, y: null }, options);
    if (found.reached || !spot) return found.path;
    const rides = STAGES[world.stage].movers
      .filter(m => m.id !== p.groundId && m.x > p.x + 20 && m.x < Math.min(spot.x, p.x + 420))
      .sort((a, b) => a.x - b.x);
    for (const ride of rides) {
      const hop = search(world, { x: ride.x, y: ride.y, ride: ride.id }, options);
      if (hop.reached) return hop.path;
    }
    return found.path;
  }

  /** Follows the learnt way forward, planning the next few jumps from here. */
  private navigate(world: World): Intent {
    const p = world.player;
    const route = routeFor(world);
    const distance = (w: Waypoint) => Math.abs(w.x - p.x) + Math.abs(w.y - p.y) * 2;

    let nearest = -1;
    let best = 90;
    for (let i = Math.max(0, this.routeAt - 40); i < Math.min(route.length, this.routeAt + 30); i++) {
      const d = distance(route[i]);
      if (d < best) {
        best = d;
        nearest = i;
      }
    }
    if (nearest < 0 && p.onGround) {
      // Somewhere unfamiliar: make for the nearest bit of the way that lies ahead.
      const closest = (ok: (w: Waypoint) => boolean) =>
        route.reduce((found, w, i) => (ok(w) && (found < 0 || distance(w) < distance(route[found])) ? i : found), -1);
      nearest = closest(w => w.x >= p.x + 20 && w.y > p.y - 120);
      if (nearest < 0) nearest = closest(() => true);
    }
    if (nearest >= 0) this.routeAt = nearest;

    // A step up is its own hop: aiming past it can ask for more than one jump gives.
    let goal = this.routeAt;
    if (p.onGround) this.groundY = p.y;
    while (goal < route.length - 1 && distance(route[goal]) < 170 && route[goal].y >= this.groundY - 40) goal++;
    // Out among the moving platforms the way is onward, whatever was last passed.
    const riding = STAGES[world.stage].movers.find(m => p.x > m.x - m.dx - 40 && p.x < m.x + m.w + m.dx + 40);
    if (riding) while (goal < route.length - 1 && route[goal].x < riding.x + riding.w + riding.dx) goal++;

    const expected = this.path[0];
    const astray = expected && (Math.abs(expected.x - p.x) > 46 || Math.abs(expected.y - p.y) > 40);
    if (!this.path.length || astray || goal !== this.pathGoal) {
      if (!this.path.length || astray) {
        this.path = this.plan(world, route[goal]);
        this.pathGoal = goal;
      }
    }
    if (Math.abs(p.x - this.lastSpot.x) + Math.abs(p.y - this.lastSpot.y) < 3) this.stuckFor += BEAT;
    else this.stuckFor = 0;
    this.lastSpot = { x: p.x, y: p.y };

    const next = this.path.shift();
    if (!next || this.stuckFor > 1.5) {
      this.path = [];
      const leap = this.stuckFor > 0.3 || !p.onGround;
      return act({ moveX: route[goal] && route[goal].x < p.x ? -1 : 1, jumpHeld: leap, jumpPressed: leap && this.random() < 0.6 });
    }
    return { ...next.intent };
  }
}
