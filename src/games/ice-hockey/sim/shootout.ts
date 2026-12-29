// One attempt of a shoot-out: a skater alone against a goalie. Either can be
// played by a person.

import {
  DEFAULT_ASSISTS,
  DIFFICULTIES,
  tacticsForStyle,
  type Assists,
  type DifficultyId,
} from '../content/rules';
import type { Team } from '../content/teams';
import { bladePoint, carryPuck, chargePower, gainPuck, shoot } from './actions';
import { goalieCovers, goalieSave, makeGoalie, stepGoalie } from './goalie';
import { createMatch } from './match';
import { movePuck, restInNet } from './puck';
import {
  attackDir,
  clamp,
  CX,
  CY,
  GOAL_HALF,
  other,
  ownGoalX,
  PUCK_R,
  targetGoalX,
  type Side,
} from './rink';
import { legsFor } from './roster';
import { skate } from './skating';
import { idleCommand, type Command, type Match } from './types';

export const ATTEMPT_SECONDS = 7;
const MAX_HOLD = 1.2;
const KEEP_SPEED = 160;
/** How the computer shooter's aim wanders, and how often it reads the keeper. */
const AIM: Record<DifficultyId, { spread: number; reads: number }> = {
  rookie: { spread: 0.24, reads: 0.2 },
  pro: { spread: 0.17, reads: 0.45 },
  elite: { spread: 0.11, reads: 0.7 },
};

export interface Attempt {
  match: Match;
  /** The side shooting. */
  side: Side;
  shooter: number;
  age: number;
  /** null while live. */
  result: 'goal' | 'save' | 'miss' | null;
  shotTaken: boolean;
  /** Keeper controls when a person is in the net. */
  dive: number;
  diveCooldown: number;
  plan: { depth: number; weave: number; side: 1 | -1; fire: number };
}

export interface ShootoutConfig {
  home: Team;
  away: Team;
  difficulty: DifficultyId;
  assists: Assists;
  seed: number;
}

export function createAttempt(
  config: ShootoutConfig,
  side: Side,
  round: number
): Attempt {
  const match = createMatch({
    home: config.home,
    away: config.away,
    difficulty: DIFFICULTIES[config.difficulty],
    assists: { ...DEFAULT_ASSISTS, ...config.assists },
    periodSeconds: 60,
    suddenDeath: false,
    tactics: [
      tacticsForStyle(config.home.style),
      tacticsForStyle(config.away.style),
    ],
    training: null,
    human: true,
    seed: config.seed + round * 7 + side,
  });
  const shooter = side * 3 + (round % 3);
  for (const s of match.skaters) s.active = s.id === shooter;
  const s = match.skaters[shooter];
  const dir = attackDir(side);
  s.x = CX - dir * 40;
  s.y = CY;
  s.heading = dir > 0 ? 0 : Math.PI;
  match.phase = 'play';
  match.controlled = side === 0 ? shooter : -1;
  match.puck.x = s.x + dir * 20;
  match.puck.y = s.y;
  gainPuck(match, s);
  match.events.length = 0;
  match.goalies[0] = makeGoalie(0);
  match.goalies[1] = makeGoalie(1);
  const rng = match.rng;
  return {
    match,
    side,
    shooter,
    age: 0,
    result: null,
    shotTaken: false,
    dive: 0,
    diveCooldown: 0,
    plan: {
      depth: 100 + rng() * 90,
      weave: rng() * Math.PI * 2,
      side: rng() < 0.5 ? 1 : -1,
      fire: 0.12 + rng() * 0.3,
    },
  };
}

const command = idleCommand();

/** The computer's run at the net: a weave, a look, then a corner. */
function shooterAi(a: Attempt): Command {
  const m = a.match;
  const s = m.skaters[a.shooter];
  command.mx = command.my = 0;
  command.sprint = false;
  if (m.puck.owner !== s.id) return command;
  const dir = attackDir(s.side);
  const gx = targetGoalX(s.side);
  const ahead = (gx - s.x) * dir;
  const sway =
    Math.sin(a.age * 3.3 + a.plan.weave) * (ahead > a.plan.depth ? 0.75 : 0.35);
  command.mx = dir;
  command.my = clamp(sway + (CY - s.y) / 130, -1, 1);
  if (ahead < a.plan.depth && s.charge < 0 && a.age > 0.6) s.charge = 0;
  if (s.charge >= 0 && (s.charge >= a.plan.fire || ahead < 70)) {
    const aim = AIM[m.config.difficulty.id];
    const goalie = m.goalies[other(s.side)];
    // Better shooters find the side the keeper has left.
    const open = goalie.y > CY ? -1 : 1;
    const pick = m.rng() < aim.reads ? open : a.plan.side;
    shoot(m, s, chargePower(m, s, s.charge), 0, pick);
    const off = (m.rng() - 0.5) * aim.spread;
    const { vx, vy } = m.puck;
    m.puck.vx = vx * Math.cos(off) - vy * Math.sin(off);
    m.puck.vy = vx * Math.sin(off) + vy * Math.cos(off);
    a.shotTaken = true;
  }
  return command;
}

/** A person in the crease: slide, step out, and throw the pads. */
function keep(a: Attempt, cmd: Command, dt: number): void {
  const m = a.match;
  const g = m.goalies[other(a.side)];
  const home = ownGoalX(g.side);
  const out = attackDir(g.side);
  const depth = clamp((g.x - home) * out + cmd.mx * out * 70 * dt, 10, 54);
  g.x = home + out * depth;
  // Left alone, the keeper squares up to the puck; you only have to beat that.
  const rel = Math.max(depth, (m.puck.x - home) * out);
  const square = CY + ((m.puck.y - CY) * depth * 1.15) / rel;
  const step = cmd.my
    ? cmd.my * KEEP_SPEED * dt
    : a.shotTaken
      ? 0
      : clamp(square - g.y, -80 * dt, 80 * dt);
  g.y = clamp(g.y + step, CY - GOAL_HALF + 6, CY + GOAL_HALF - 6);
  a.diveCooldown = Math.max(0, a.diveCooldown - dt);
  if (cmd.shootPressed && a.diveCooldown <= 0) {
    a.dive = cmd.my || Math.sign(m.puck.y - g.y) || 1;
    a.diveCooldown = 0.9;
  }
  const want = a.diveCooldown > 0.35 ? a.dive * 1.6 : 0;
  g.reach += clamp(want - g.reach, -10 * dt, 10 * dt);
  if (a.diveCooldown > 0.55) {
    g.y = clamp(g.y + a.dive * 90 * dt, CY - GOAL_HALF + 4, CY + GOAL_HALF - 4);
  }
}

function finish(a: Attempt, result: NonNullable<Attempt['result']>): void {
  a.result = result;
}

/** Step a live attempt. `human` drives the shooter or the keeper. */
export function stepAttempt(a: Attempt, dt: number, human: Command): void {
  const m = a.match;
  const { puck } = m;
  if (a.result) {
    if (a.result === 'goal') restInNet(puck, a.side, dt);
    return;
  }
  a.age += dt;
  const s = m.skaters[a.shooter];
  const ours = a.side === 0;
  const carrying = puck.owner === s.id;

  if (s.charge >= 0) s.charge += dt;
  s.deking = Math.max(-1, s.deking - dt);
  s.noPickup = Math.max(0, s.noPickup - dt);
  if (ours && carrying) {
    if (human.pokePressed && s.deking <= -0.3) s.deking = 0.34;
    if (human.shootPressed && s.charge < 0) s.charge = 0;
    if (s.charge >= 0 && (!human.shootHeld || s.charge >= MAX_HOLD)) {
      shoot(m, s, chargePower(m, s, s.charge), human.mx, human.my);
      a.shotTaken = true;
    }
  }
  const cmd = ours ? human : shooterAi(a);
  skate(s, cmd, legsFor(m, s), puck.owner === s.id, dt);
  if (ours) stepGoalie(m, m.goalies[other(a.side)], dt);
  else keep(a, human, dt);

  const goalie = m.goalies[other(a.side)];
  const gx = targetGoalX(a.side);
  const dir = attackDir(a.side);

  if (puck.owner === s.id) {
    carryPuck(m, dt);
    const blade = bladePoint(s);
    if (
      goalieCovers(goalie, puck.x, puck.y) ||
      goalieCovers(goalie, blade.x, blade.y)
    ) {
      puck.owner = -1;
      m.events.push({
        type: 'save',
        x: puck.x,
        y: puck.y,
        side: goalie.side,
        held: true,
      });
      finish(a, 'save');
      return;
    }
    // No walking it past the line, and no second go from behind.
    if ((puck.x - gx) * dir > -PUCK_R) {
      puck.x = gx - dir * PUCK_R;
      finish(a, 'miss');
      return;
    }
  } else if (puck.keeper < 0) {
    if (puck.shot) puck.shot.age += dt;
    let saved = false;
    const scorer = movePuck(puck, dt, m.events, () => {
      if (!goalieCovers(goalie, puck.x, puck.y)) return false;
      goalieSave(m, goalie);
      saved = true;
      return true;
    });
    if (scorer !== null) {
      m.events.push({
        type: 'goal',
        goal: {
          side: a.side,
          scorer: s.id,
          scorerName: s.profile.name,
          number: s.profile.number,
          assistName: null,
          period: 4,
          clock: 0,
          oneTimer: false,
          powerPlay: false,
        },
      });
      finish(a, 'goal');
      return;
    }
    if (saved) {
      finish(a, 'save');
      return;
    }
    const speed = Math.hypot(puck.vx, puck.vy);
    const behind = (puck.x - gx) * dir > 4;
    if (a.shotTaken && (puck.vx * dir < -20 || behind || speed < 40)) {
      finish(a, 'miss');
      return;
    }
  }
  if (a.age > ATTEMPT_SECONDS) finish(a, 'miss');
}

/** Whether a shoot-out is settled, and for whom. */
export function shootoutWinner(
  goals: ReadonlyArray<ReadonlyArray<boolean>>,
  rounds = 5
): Side | null {
  const [us, them] = goals.map(list => list.filter(Boolean).length);
  const left = goals.map(list => Math.max(0, rounds - list.length));
  if (goals[0].length <= rounds && goals[1].length <= rounds) {
    if (us > them + left[1]) return 0;
    if (them > us + left[0]) return 1;
  }
  // Sudden death: decided once both have had the same number of goes.
  if (
    goals[0].length >= rounds &&
    goals[0].length === goals[1].length &&
    us !== them
  ) {
    return us > them ? 0 : 1;
  }
  return null;
}
