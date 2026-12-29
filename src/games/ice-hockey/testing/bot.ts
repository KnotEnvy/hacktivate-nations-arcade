// A stand-in for a person at the keyboard, for tests and balance figures. It
// sees the rink, but it reacts late, aims in eight directions, misjudges and
// only does what its level of player would think to do.

import { createRng } from '@/games/shared/fx/juice';
import { laneClear, POKE_REACH } from '../sim/actions';
import { attackDir, CY, dist, targetGoalX, other } from '../sim/rink';
import {
  idleCommand,
  type Command,
  type Match,
  type Skater,
} from '../sim/types';

export interface BotSkill {
  /** Seconds between looks at the ice. */
  reaction: number;
  /** Chance a look comes to the wrong idea. */
  slip: number;
  passes: boolean;
  /** Aims away from the keeper and picks its moment. */
  aims: boolean;
  oneTimers: boolean;
  defends: boolean;
  sprints: boolean;
}

export const SKILLS = {
  /** First two minutes: skate at the net and mash shoot. */
  beginner: {
    reaction: 0.42,
    slip: 0.3,
    passes: false,
    aims: false,
    oneTimers: false,
    defends: false,
    sprints: false,
  },
  average: {
    reaction: 0.28,
    slip: 0.12,
    passes: true,
    aims: true,
    oneTimers: false,
    defends: true,
    sprints: true,
  },
  expert: {
    reaction: 0.18,
    slip: 0.04,
    passes: true,
    aims: true,
    oneTimers: true,
    defends: true,
    sprints: true,
  },
} satisfies Record<string, BotSkill>;

export type SkillId = keyof typeof SKILLS;

const way = (d: number, dead = 16): number =>
  Math.abs(d) < dead ? 0 : Math.sign(d);

export class Bot {
  private readonly rng: () => number;
  private readonly cmd: Command = idleCommand();
  private wait = 0;
  private steerIn = 0;
  private drawAt = 0.08;
  private charging = -1;
  private hold = 0.3;
  private since = 0;

  constructor(
    private readonly skill: BotSkill,
    seed: number
  ) {
    this.rng = createRng(seed);
  }

  /** The keys for this frame. */
  play(m: Match, dt: number): Command {
    const c = this.cmd;
    c.shootPressed = c.passPressed = c.pokePressed = false;
    this.since += dt;

    if (m.phase === 'faceoff') {
      c.mx = c.my = 0;
      c.shootHeld = c.sprint = false;
      this.charging = -1;
      if (m.faceoff.in <= this.drawAt && m.faceoff.press[0] === null) {
        c.passPressed = true;
        this.drawAt = this.skill.slip * 0.9 * this.rng() + 0.02;
      }
      return c;
    }
    if (m.phase !== 'play' || m.controlled < 0) {
      c.mx = c.my = 0;
      c.shootHeld = c.sprint = false;
      this.charging = -1;
      return c;
    }

    const me = m.skaters[m.controlled];
    if (this.charging >= 0) {
      this.charging += dt;
      if (m.puck.owner !== me.id || this.charging >= this.hold) {
        this.charging = -1;
        c.shootHeld = false;
      }
      return c;
    }
    // Hands steer almost continuously; choosing to do something takes longer.
    this.wait -= dt;
    this.steerIn -= dt;
    const decide = this.wait <= 0;
    if (!decide && this.steerIn > 0) return c;
    if (decide) this.wait = this.skill.reaction * (0.7 + this.rng() * 0.6);
    this.steerIn = 0.05 + this.skill.reaction * 0.25;
    this.think(m, me, decide);
    return c;
  }

  private think(m: Match, me: Skater, decide: boolean): void {
    const c = this.cmd;
    const { puck } = m;
    c.shootHeld = false;
    c.sprint = false;
    if (puck.owner === me.id) this.attack(m, me, decide);
    else this.hunt(m, me, decide);
    if (decide && this.rng() < this.skill.slip) {
      c.mx = Math.floor(this.rng() * 3) - 1;
      c.my = Math.floor(this.rng() * 3) - 1;
      this.steerIn = this.skill.reaction;
    }
  }

  private attack(m: Match, me: Skater, decide: boolean): void {
    const c = this.cmd;
    const { skill } = this;
    const dir = attackDir(0);
    const gx = targetGoalX(0);
    const ahead = (gx - me.x) * dir;
    const foes = m.skaters.filter(s => s.side === 1 && s.active);
    let nearest = Infinity;
    let block: Skater | null = null;
    for (const f of foes) {
      const d = dist(me.x, me.y, f.x, f.y);
      nearest = Math.min(nearest, d);
      if (d < 74 && (f.x - me.x) * dir > 0) block = f;
    }
    const lane = laneClear(m, 0, me.x, me.y, gx, CY);
    const range = skill.aims ? 230 : 200;
    const inZone = ahead > 34 && ahead < range && Math.abs(me.y - CY) < 150;

    if (
      decide &&
      inZone &&
      (!skill.aims || lane > 0.3 || ahead < 90) &&
      this.rng() < (skill.aims ? 0.85 : 0.7)
    ) {
      const goalie = m.goalies[other(0)];
      c.mx = dir;
      c.my = skill.aims ? (goalie.y > CY ? -1 : 1) : 0;
      c.shootPressed = true;
      c.shootHeld = true;
      this.charging = 0;
      this.hold = skill.aims ? 0.2 + this.rng() * 0.4 : 0.05 + this.rng() * 0.8;
      return;
    }

    if (
      decide &&
      skill.passes &&
      this.since > 0.7 &&
      (nearest < 52 || this.rng() < 0.12)
    ) {
      let best: Skater | null = null;
      let bestValue = 0.45;
      for (const mate of m.skaters) {
        if (mate.side !== 0 || mate === me || !mate.active) continue;
        const open = laneClear(m, 0, me.x, me.y, mate.x, mate.y);
        const value = open + ((mate.x - me.x) * dir) / 500;
        if (value > bestValue) {
          bestValue = value;
          best = mate;
        }
      }
      if (best) {
        c.mx = way(best.x - me.x, 40);
        c.my = way(best.y - me.y, 40);
        c.passPressed = true;
        this.since = 0;
        return;
      }
    }

    // Up the ice, round whoever is in the way.
    const tx = gx - dir * 140;
    const ty = CY + Math.sin(m.time * 0.9) * 70;
    c.mx = way(tx - me.x) || dir;
    c.my = block && skill.aims ? (block.y > me.y ? -1 : 1) : way(ty - me.y);
    c.sprint = skill.sprints && ahead > 260 && me.stamina > 35;
  }

  private hunt(m: Match, me: Skater, decide: boolean): void {
    const c = this.cmd;
    const { skill } = this;
    const { puck } = m;
    const carrier = puck.owner >= 0 ? m.skaters[puck.owner] : null;
    const theirs = carrier && carrier.side === 1 ? carrier : null;
    const lead = skill.aims ? 0.25 : 0;
    const tx = theirs
      ? theirs.x + theirs.vx * lead - (skill.defends ? 18 : 0)
      : puck.x + puck.vx * lead;
    const ty = theirs ? theirs.y + theirs.vy * lead : puck.y + puck.vy * lead;
    c.mx = way(tx - me.x, 8);
    c.my = way(ty - me.y, 8);
    const d = dist(me.x, me.y, tx, ty);
    c.sprint = skill.sprints && d > 90 && me.stamina > 30;

    if (puck.passTo === me.id && skill.oneTimers) {
      const ahead = (targetGoalX(0) - me.x) * attackDir(0);
      if (ahead > 30 && ahead < 200) {
        c.shootPressed = c.shootHeld = true;
        return;
      }
    }
    if (theirs && decide) {
      const reach = dist(me.x, me.y, theirs.x, theirs.y);
      if (
        reach < POKE_REACH + 14 &&
        this.rng() < (skill.defends ? 0.55 : 0.15)
      ) {
        c.pokePressed = true;
      } else if (skill.defends && reach < 40 && this.rng() < 0.3) {
        c.shootPressed = true;
      }
      if (skill.defends && d > 180 && m.sinceSwitch > 1.2) c.passPressed = true;
    }
  }
}
