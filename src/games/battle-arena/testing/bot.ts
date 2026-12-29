// A player with human limits, for balance and completion proofs. It sees what
// the others are doing a fifth of a second late, knows its own body at once,
// and can only press the buttons a player has.
//
// Types only are imported, so this file can also be transpiled on its own and
// driven from a browser.

import type { Intent, World } from '../sim/types';

export type Style = 'sharp' | 'novice' | 'masher';

export interface BotGoal {
  /** A trial's goal, when the bot is running a drill. */
  goal?: string;
}

const STEP = 1 / 60;

interface Profile {
  /** Frames between something happening and the bot seeing it. */
  delay: number;
  parry: number;
  dodge: number;
  /** Chance of noticing a swing at all. */
  notice: number;
  /** Spread of its button timing, in seconds. */
  jitter: number;
  /** Lights thrown before it stops to look. */
  string: number;
  /** Frames between attack presses. */
  tap: number;
}

const PROFILES: Record<Style, Profile> = {
  // 14 frames is 233 ms.
  sharp: {
    delay: 14,
    parry: 0.55,
    dodge: 0.9,
    notice: 0.86,
    jitter: 0.11,
    string: 2,
    tap: 3,
  },
  novice: {
    delay: 24,
    parry: 0.06,
    dodge: 0.3,
    notice: 0.6,
    jitter: 0.16,
    string: 9,
    tap: 11,
  },
  masher: {
    delay: 14,
    parry: 0,
    dodge: 0,
    notice: 0,
    jitter: 0,
    string: 99,
    tap: 5,
  },
};

interface Seen {
  id: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  state: string;
  swing: number;
  /** Seconds until the seen swing lands. */
  lands: number;
  reach: number;
  half: number;
  red: boolean;
  face: number;
  boss: boolean;
  image: boolean;
  whiffed: boolean;
}

interface Mark {
  x: number;
  y: number;
  r: number;
  /** Lane marks: length and direction. */
  len: number;
  face: number;
  lands: number;
}

interface Snapshot {
  foes: Seen[];
  marks: Mark[];
}

type Shape =
  | { t: 'arc'; reach: number; half: number }
  | { t: 'line'; len: number; width: number }
  | { t: 'circle'; r: number; off: number };

const reachOf = (s: Shape): number =>
  s.t === 'arc' ? s.reach : s.t === 'line' ? s.len : s.off + s.r;

const halfOf = (s: Shape): number =>
  s.t === 'arc' ? s.half : s.t === 'line' ? 0.25 : 0.9;

const angle = (a: number, b: number): number => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export class Bot {
  private readonly profile: Profile;
  private readonly seen: Snapshot[] = [];
  private readonly judged = new Set<number>();
  private seed: number;
  private frame = 0;
  private tapped = -99;
  private thrown = 0;
  private restUntil = 0;
  private plan: { at: number; kind: 'parry' | 'dodge'; dir: number } | null =
    null;
  private lastSwing = 0;
  /** A floor mark under the bot's feet is about to bite. */
  private threatened = false;

  constructor(
    readonly style: Style,
    seed = 1,
    private readonly options: BotGoal = {}
  ) {
    this.profile = PROFILES[style];
    this.seed = seed;
  }

  private rand(): number {
    this.seed = (this.seed * 48271) % 2147483647;
    return this.seed / 2147483647;
  }

  private look(w: World): Snapshot {
    const foes: Seen[] = [];
    const marks: Mark[] = [];
    for (const f of w.fighters) {
      if (f.isPlayer || f.state === 'ko') continue;
      const m = f.state === 'attack' ? f.move : null;
      // The opening length of the swing, as a watcher would learn it.
      const startup = m
        ? Math.max(
            m.startup * f.windup,
            f.tell * (f.combo > 1 ? 0.62 : 1) * (f.sharp > 0 ? 0.72 : 1)
          )
        : 0;
      foes.push({
        id: f.id,
        x: f.x,
        y: f.y,
        radius: f.radius,
        hp: f.hp,
        state: f.state,
        swing: m ? f.swing : 0,
        lands: m ? startup - f.t : 9,
        reach: m ? reachOf(m.shape) * 1.12 * f.scale + m.lunge : 0,
        half: m ? halfOf(m.shape) : 0,
        red: !!m?.unblockable,
        face: f.face,
        boss: !!f.boss,
        image: f.image,
        whiffed: f.whiffed,
      });
      if (f.state === 'script' && f.script) {
        f.script.strikes.forEach((s, i) => {
          const warned = !s.hit.dmg && s.shape.t === 'line';
          if (!s.hit.dmg && !warned) return;
          if (f.t > s.at + (warned ? 0.6 : s.dur)) return;
          if (f.t < s.at - (s.warn ?? 0.3)) return;
          const zone = f.zones[i];
          const line = s.shape.t === 'line';
          marks.push({
            x: s.anchor === 'self' ? f.x : zone.x,
            y: s.anchor === 'self' ? f.y : zone.y,
            r:
              s.shape.t === 'circle'
                ? (s.shape.r + Math.abs(s.shape.off)) * f.scale
                : s.shape.t === 'arc'
                  ? s.shape.reach * f.scale
                  : (s.shape.width * f.scale) / 2,
            len: line && s.shape.t === 'line' ? s.shape.len * f.scale : 0,
            face: (s.anchor === 'self' ? f.face : zone.face) + (s.turn ?? 0),
            lands: s.at - f.t,
          });
        });
      }
    }
    return { foes, marks };
  }

  act(w: World): Intent {
    this.frame += 1;
    this.seen.push(this.look(w));
    if (this.seen.length > 40) this.seen.shift();
    const late = this.profile.delay;
    const view = this.seen[Math.max(0, this.seen.length - 1 - late)];
    const age = Math.min(late, this.seen.length - 1) * STEP;

    const out: Intent = {
      mx: 0,
      my: 0,
      attack: false,
      heavy: false,
      heavyHeld: false,
      dodge: false,
      parry: false,
      sig: false,
      block: false,
      aim: null,
    };
    const me = w.fighters.find(f => f.isPlayer);
    if (!me || me.state === 'ko') return out;
    this.think(w, view, age, me, out);
    if (!out.dodge && this.style !== 'masher') this.mindTheFloor(w, me, out);
    return out;
  }

  private think(
    w: World,
    view: Snapshot,
    age: number,
    me: World['fighters'][number],
    out: Intent
  ): void {
    if (this.style !== 'masher') this.defend(view, age, me, out);
    if (out.dodge || out.parry) return;

    const foes = view.foes.filter(f => f.state !== 'ko');
    if (!foes.length) return;
    let target = foes[0];
    let best = Infinity;
    for (const f of foes) {
      let score = Math.hypot(f.x - me.x, f.y - me.y);
      if (this.style === 'sharp') {
        if (f.image) score += 200;
        if (f.state === 'stagger') score -= 90;
        score += f.hp * 0.12;
        if (f.state === 'down') score += 140;
      }
      if (score < best) {
        best = score;
        target = f;
      }
    }
    const dx = target.x - me.x;
    const dy = target.y - me.y;
    const d = Math.hypot(dx, dy) || 1;
    const gap = d - me.radius - target.radius;
    const kit = me.loadout;
    const lightReach = LIGHT_REACH[me.kind] * 1.12;
    const drill = this.options.goal;

    let mx = 0;
    let my = 0;
    const towards = () => {
      mx = dx / d;
      my = dy / d;
    };

    const crowd = foes.filter(
      f => Math.hypot(f.x - me.x, f.y - me.y) < 95
    ).length;
    const full = me.sig >= (me.boons.has('encore') ? 75 : 100);
    if (
      full &&
      me.state === 'free' &&
      (drill === 'burst' ? crowd >= 3 : crowd >= 2 || (crowd && target.boss))
    ) {
      out.sig = true;
      return;
    }
    if (full && this.style !== 'sharp' && me.state === 'free' && gap < 70) {
      out.sig = true;
      return;
    }

    // Lights in the current string, counted from the bot's own swings.
    if (me.state === 'attack' && me.swing !== this.lastSwing) {
      this.lastSwing = me.swing;
      this.thrown += 1;
    }
    if (me.state === 'free' && me.comboGrace === 0) this.thrown = 0;

    // No swinging into a blow already on its way.
    const incoming =
      this.style === 'sharp' &&
      (this.plan !== null ||
        this.threatened ||
        foes.some(f => {
          const lands = f.lands - age;
          return (
            f.swing > 0 &&
            lands > 0 &&
            lands < 0.34 &&
            Math.hypot(f.x - me.x, f.y - me.y) - me.radius < f.reach + 8
          );
        }));
    const inReach = gap < lightReach - 16;
    if (gap > lightReach - 26) towards();

    const tap = () => this.frame - this.tapped >= this.profile.tap;
    const press = (what: 'attack' | 'heavy') => {
      if (!tap() || incoming) return;
      this.tapped = this.frame;
      out[what] = true;
      out.aim = Math.atan2(dy, dx);
    };

    if (this.style !== 'sharp') {
      if (gap < lightReach - 4) {
        if (this.style === 'novice' && this.rand() < 0.01) press('heavy');
        else press('attack');
      }
      out.mx = mx;
      out.my = my;
      return;
    }

    // Drills ask for particular things.
    if (drill === 'parry' || drill === 'perfect') {
      if (gap < 34) {
        mx = -dx / d;
        my = -dy / d;
      } else if (gap > 70) towards();
      else mx = my = 0;
      out.mx = mx;
      out.my = my;
      return;
    }
    if (drill === 'riposte') {
      if (me.riposte > 0 && inReach) press('attack');
      out.mx = mx;
      out.my = my;
      return;
    }
    if (drill === 'hold') {
      const away = Math.atan2(me.y - target.y, me.x - target.x);
      const edge = Math.hypot(me.x, me.y) / w.ringRadius;
      const turn = edge > 0.6 ? 1.4 : 0;
      if (gap < 120) {
        out.mx = Math.cos(away + turn);
        out.my = Math.sin(away + turn);
      }
      return;
    }

    const open =
      target.state === 'stagger' ||
      target.state === 'hurt' ||
      target.whiffed ||
      target.state === 'taunt';
    if (target.state === 'guard') {
      // A guard is answered with the heavy.
      if (gap < lightReach) press('heavy');
    } else if (drill === 'break') {
      // Wait for the guard to go up.
      if (gap < 40) mx = my = 0;
    } else if (drill === 'sweet') {
      const want = lightReach - 4;
      if (gap < want - 26) {
        mx = -dx / d;
        my = -dy / d;
      } else if (gap > want) towards();
      else mx = my = 0;
      if (gap < want + 6 && gap > want - 30 && this.frame >= this.restUntil) {
        press('attack');
      }
      if (gap < want - 34 && this.frame >= this.restUntil) press('attack');
    } else if (drill === 'back') {
      const behind = Math.atan2(-dy, -dx);
      const off = Math.abs(angle(behind, target.face));
      if (off < 1.9) {
        const to = target.face + Math.PI;
        const bx = target.x + Math.cos(to) * 46 - me.x;
        const by = target.y + Math.sin(to) * 46 - me.y;
        const bd = Math.hypot(bx, by) || 1;
        mx = bx / bd;
        my = by / bd;
        if (gap < 50 && me.charges > 0 && this.rand() < 0.05) {
          out.dodge = true;
        }
      } else if (inReach) press('attack');
    } else if (drill === 'trap' || drill === 'wall') {
      if (inReach || (drill === 'trap' && gap < 140)) press('heavy');
    } else if (inReach && this.frame >= this.restUntil) {
      if (drill === 'tempo') press('attack');
      else if (this.thrown >= this.profile.string && !open) {
        // End the string on the heavy, which a raised guard cannot stop.
        press('heavy');
        this.restUntil = this.frame + 26;
        this.thrown = 0;
      } else if (target.state !== 'down') press('attack');
    } else if (inReach && this.frame < this.restUntil) {
      mx = my = 0;
    }
    // Heavies held for the quarryman are let go at once.
    if (me.state === 'charge') out.heavyHeld = me.charge < kit.charge * 0.3;
    out.mx = mx;
    out.my = my;
    return;
  }

  /** The traps and the closing ring are plain to see. */
  private mindTheFloor(
    w: World,
    me: World['fighters'][number],
    out: Intent
  ): void {
    let fx = 0;
    let fy = 0;
    for (const h of w.hazards) {
      if (h.kind === 'sink' || h.t < -0.6) continue;
      if (h.kind === 'sweeper') {
        const mine = Math.atan2(me.y, me.x);
        let lead = angle(mine, h.angle);
        if (lead < 0) lead += Math.PI;
        // Roll through the arm, against its turn.
        if (
          lead < 0.34 &&
          me.charges > 0 &&
          Math.hypot(me.x, me.y) < h.r + 20
        ) {
          out.dodge = true;
          out.mx = Math.sin(mine);
          out.my = -Math.cos(mine);
          return;
        }
        continue;
      }
      const p = ((h.t % h.period) + h.period) % h.period;
      if (h.kind !== 'stone' && p > h.warn + h.on) continue;
      const dx = me.x - h.x;
      const dy = me.y - h.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < h.r + 24) {
        fx += dx / d;
        fy += dy / d;
      }
    }
    const d = Math.hypot(me.x, me.y);
    if (d > w.ringRadius - 34) {
      fx -= (me.x / d) * 1.5;
      fy -= (me.y / d) * 1.5;
    }
    if (fx || fy) {
      const len = Math.hypot(fx, fy);
      out.mx = fx / len;
      out.my = fy / len;
    }
  }

  /** Answers the swings and floor marks seen, after the usual delay. */
  private defend(
    view: Snapshot,
    age: number,
    me: World['fighters'][number],
    out: Intent
  ): void {
    for (const foe of view.foes) {
      if (!foe.swing || this.judged.has(foe.swing)) continue;
      const lands = foe.lands - age;
      const dx = me.x - foe.x;
      const dy = me.y - foe.y;
      const d = Math.hypot(dx, dy);
      if (d - me.radius > foe.reach + 12) continue;
      if (Math.abs(angle(Math.atan2(dy, dx), foe.face)) > foe.half + 0.5) {
        continue;
      }
      this.judged.add(foe.swing);
      if (lands < -0.02 || lands > 1) continue;
      if (this.rand() > this.profile.notice) continue;
      const roll = this.rand();
      const parry =
        !foe.red && roll < this.profile.parry && me.parryRest < lands;
      if (!parry && this.rand() > this.profile.dodge) continue;
      // Human hands are not frame exact.
      const jitter = (this.rand() - 0.5) * this.profile.jitter;
      this.plan = {
        at: this.frame + Math.max(0, (lands - 0.09 + jitter) / STEP),
        kind: parry ? 'parry' : 'dodge',
        dir: Math.atan2(dy, dx) + (this.rand() < 0.5 ? 1.2 : -1.2),
      };
    }
    let fx = 0;
    let fy = 0;
    let soon = 9;
    this.threatened = false;
    for (const m of view.marks) {
      const lands = m.lands - age;
      if (lands < -0.12) continue;
      let dx = me.x - m.x;
      let dy = me.y - m.y;
      if (m.len) {
        const cx = Math.cos(m.face);
        const cy = Math.sin(m.face);
        const along = dx * cx + dy * cy;
        const side = -dx * cy + dy * cx;
        if (along < -20 || along > m.len + 20) continue;
        if (Math.abs(side) > m.r + me.radius + 8) continue;
        const s = side >= 0 ? 1 : -1;
        dx = -cy * s;
        dy = cx * s;
      } else if (Math.hypot(dx, dy) > m.r + me.radius + 6) continue;
      const d = Math.hypot(dx, dy) || 1;
      fx += dx / d;
      fy += dy / d;
      soon = Math.min(soon, lands);
    }
    this.threatened = soon < 0.55;
    if (soon < 9 && (fx || fy)) {
      const len = Math.hypot(fx, fy);
      out.mx = fx / len;
      out.my = fy / len;
      if (soon < 0.24 && me.charges > 0 && this.rand() < this.profile.dodge) {
        out.dodge = true;
      }
    }
    if (this.plan && this.frame >= this.plan.at) {
      if (this.plan.kind === 'parry') out.parry = true;
      else {
        out.dodge = true;
        out.mx = Math.cos(this.plan.dir);
        out.my = Math.sin(this.plan.dir);
      }
      this.plan = null;
    }
  }
}

const LIGHT_REACH: Record<string, number> = {
  vela: 56,
  brugg: 58,
  sable: 50,
  oryx: 78,
  juno: 82,
  pell: 52,
};
