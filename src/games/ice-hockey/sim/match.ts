// The match: one step of hockey, from the draw to the final horn.

import {
  carryPuck,
  gainPuck,
  looseFrom,
  leadPoint,
  passSpeed,
  laneClear,
  resolveCheck,
  resolvePoke,
  shoot,
  skaterContact,
  addTouch,
  type Foul,
} from './actions';
import { aiCommand, resetPlan, wantsOneTimer } from './ai';
import { autoSwitch, driveHuman, setControl } from './control';
import { goalieCovers, goalieSave, stepGoalie, makeGoalie } from './goalie';
import { stepPlays } from './plays';
import { movePuck, restInNet } from './puck';
import {
  attackDir,
  clamp,
  CX,
  CY,
  dist,
  GOAL_HALF,
  GOAL_LINE,
  other,
  ownGoalX,
  PUCK_R,
  RINK_H,
  RINK_W,
  SKATER_R,
  type Side,
} from './rink';
import {
  changeLine,
  changeOnTheFly,
  legsFor,
  tickStamina,
  wantsChange,
} from './roster';
import { keepOnIce, skate } from './skating';
import { surgeFor, tune } from './tuning';
import {
  idleCommand,
  type Command,
  type GoalRecord,
  type Match,
  type Skater,
} from './types';

export { createMatch } from './roster';

/** Game seconds a minor penalty lasts, as a share of a period. */
const PENALTY_SHARE = 0.36;
export const OVERTIME_SECONDS = 45;
const GOAL_PAUSE = 3;
const BREAK_PAUSE = 2.4;

export const faceoffSpots = {
  centre: { x: CX, y: CY },
  zone: (side: Side, top: boolean) => ({
    x: ownGoalX(side) + attackDir(side) * 96,
    y: CY + (top ? -108 : 108),
  }),
};

const command = idleCommand();

/** Line everyone up for a draw. */
export function setupFaceoff(
  m: Match,
  x: number,
  y: number,
  delay = 1.5
): void {
  m.phase = 'faceoff';
  m.phaseTime = 0;
  m.faceoff = { x, y, in: delay, press: [null, null] };
  const { puck } = m;
  puck.x = x;
  puck.y = y;
  puck.vx = puck.vy = 0;
  puck.owner = -1;
  puck.keeper = -1;
  puck.shot = null;
  puck.passTo = -1;
  puck.touches.length = 0;
  m.oneTimerBuffer = 0;
  m.plays = [null, null];

  for (const side of [0, 1] as const) {
    if (wantsChange(m, side)) changeLine(m, side);
    const dir = attackDir(side);
    const mine = m.skaters.filter(s => s.side === side && s.active);
    mine.forEach((s, i) => {
      const spread = mine.length === 2 ? 1 : i === 1 ? 1 : -1;
      s.x = x - dir * (i === 0 ? 22 : 44);
      s.y = i === 0 ? y : clamp(y + spread * 88, 26, RINK_H - 26);
      s.vx = s.vy = 0;
      s.heading = dir > 0 ? 0 : Math.PI;
      s.stun = s.checking = s.poking = s.noPickup = 0;
      s.charge = -1;
      keepOnIce(s);
      resetPlan(s);
    });
    m.goalies[side] = makeGoalie(side);
  }
  if (m.config.human) {
    const taker = m.skaters.find(s => s.side === 0 && s.active);
    if (taker) setControl(m, taker.id);
  }
  m.events.push({ type: 'faceoff', x, y });
}

function nearestDot(x: number, y: number): { x: number; y: number } {
  const dots = [
    faceoffSpots.centre,
    faceoffSpots.zone(0, true),
    faceoffSpots.zone(0, false),
    faceoffSpots.zone(1, true),
    faceoffSpots.zone(1, false),
  ];
  return dots.reduce((a, b) =>
    dist(x, y, a.x, a.y) <= dist(x, y, b.x, b.y) ? a : b
  );
}

function stepFaceoff(m: Match, dt: number, human: Command | null): void {
  const f = m.faceoff;
  f.in -= dt;
  if (
    human &&
    (human.passPressed || human.shootPressed) &&
    f.press[0] === null
  ) {
    f.press[0] = f.in;
  }
  // The puck drops on time; the draw is decided a beat later.
  if (f.in > -0.16) return;

  const press = f.press[0];
  const clean = press !== null && press <= 0.13;
  const early = press !== null && press > 0.13;
  let chance = 1 - m.tuning.faceoff;
  if (!m.config.human) {
    chance = 0.5;
  } else if (clean) {
    chance = Math.min(0.88, chance + 0.26);
  } else if (early) {
    chance *= 0.3;
  }
  const winner: Side = m.rng() < chance ? 0 : 1;
  m.stats[winner].faceoffWins++;

  const mine = m.skaters.filter(s => s.side === winner && s.active);
  const wing =
    mine.length > 1
      ? mine[1 + Math.floor(m.rng() * (mine.length - 1))]
      : mine[0];
  const { puck } = m;
  const angle =
    Math.atan2(wing.y - puck.y, wing.x - puck.x) + (m.rng() - 0.5) * 0.2;
  puck.vx = Math.cos(angle) * 300;
  puck.vy = Math.sin(angle) * 300;
  addTouch(m, mine[0]);
  puck.passTo = wing.id;
  m.phase = 'play';
  m.phaseTime = 0;
  m.events.push({ type: 'drop', winner, clean: clean && winner === 0 });
}

function foul(m: Match, f: Foul): boolean {
  if (!f) return false;
  const s = f.skater;
  // Never fewer than two skaters a side.
  if (m.penalties.some(p => p.side === s.side)) return false;
  const carried = m.puck.owner === s.id;
  s.active = false;
  s.charge = -1;
  if (carried) m.puck.owner = -1;
  m.penalties.push({
    skater: s.id,
    side: s.side,
    left: Math.round(m.config.periodSeconds * PENALTY_SHARE),
    reason: f.reason,
  });
  m.stats[s.side].penalties++;
  s.x = CX + (s.side === 0 ? -26 : 26);
  s.y = RINK_H + 16;
  s.vx = s.vy = 0;
  m.events.push({ type: 'penalty', skater: s.id, reason: f.reason });
  m.events.push({ type: 'whistle' });
  const spot = faceoffSpots.zone(s.side, m.puck.y < CY);
  setupFaceoff(m, spot.x, spot.y, 2.2);
  return true;
}

function releasePenalty(m: Match, index: number): void {
  const [p] = m.penalties.splice(index, 1);
  const s = m.skaters[p.skater];
  s.active = true;
  s.x = CX + (s.side === 0 ? -26 : 26);
  s.y = RINK_H - SKATER_R - 2;
  s.vx = 0;
  s.vy = -120;
  resetPlan(s);
}

function tickPenalties(m: Match, dt: number): void {
  for (let i = m.penalties.length - 1; i >= 0; i--) {
    m.penalties[i].left -= dt;
    if (m.penalties[i].left <= 0) releasePenalty(m, i);
  }
}

/** Skaters a side has on the ice. */
export const strength = (m: Match, side: Side): number =>
  m.skaters.filter(s => s.side === side && s.active).length;

export function scoreGoal(m: Match, side: Side): void {
  const { puck } = m;
  const shot = puck.shot;
  const mine = puck.lastSide === side ? puck.touches : [];
  const scorerId =
    (shot && shot.side === side ? shot.shooter : mine[0]) ??
    m.skaters.find(s => s.side === side && s.active)!.id;
  const scorer = m.skaters[scorerId];
  const assist = mine.find(id => id !== scorerId);
  if (!shot || !shot.counted) {
    m.stats[side].shots++;
    if (shot) shot.counted = true;
  }
  const oneTimer = !!shot && shot.side === side && shot.oneTimer;
  const penalty = m.penalties.findIndex(p => p.side === other(side));
  const powerPlay = penalty >= 0;
  const goal: GoalRecord = {
    side,
    scorer: scorerId,
    scorerName: scorer.profile.name,
    number: scorer.profile.number,
    assistName: assist === undefined ? null : m.skaters[assist].profile.name,
    period: m.period,
    clock: m.clock,
    oneTimer,
    powerPlay,
  };
  m.score[side]++;
  const before = m.surge;
  setSurge(m);
  if (before < ROUSED_AT && m.surge >= ROUSED_AT) {
    m.events.push({ type: 'roused' });
  }
  m.goals.push(goal);
  if (oneTimer) m.stats[side].oneTimerGoals++;
  if (powerPlay) {
    m.stats[side].powerPlayGoals++;
    releasePenalty(m, penalty);
  }
  puck.owner = -1;
  puck.keeper = -1;
  puck.shot = null;
  puck.passTo = -1;
  for (const s of m.skaters) s.charge = -1;
  m.phase = 'goal';
  m.phaseTime = 0;
  m.events.push({ type: 'goal', goal });
}

/** Surge at which the bench lets the person know. */
const ROUSED_AT = 0.75;

/** Match the computer's effort to the score. Call whenever the score moves. */
export function setSurge(m: Match): void {
  m.surge = m.config.human ? surgeFor(m.score[0] - m.score[1]) : 0;
  m.tuning = tune(m.config.difficulty, m.surge);
}

export const isOvertime = (m: Match): boolean => m.period > 3;

/** Nothing left to play for, even if the horn has not gone yet. */
export function isDecided(m: Match): boolean {
  if (m.phase === 'over') return true;
  if (m.phase === 'goal' && isOvertime(m)) return true;
  const timeUp = m.phase === 'break' || (m.phase === 'goal' && m.clock <= 0);
  if (!timeUp || m.period < 3) return false;
  return m.score[0] !== m.score[1] || (m.period > 3 && !m.config.suddenDeath);
}

function endPeriod(m: Match): void {
  m.clock = 0;
  m.phase = 'break';
  m.phaseTime = 0;
  m.events.push({ type: 'periodEnd', period: m.period });
}

function finish(m: Match): void {
  m.phase = 'over';
  m.phaseTime = 0;
  m.events.push({ type: 'end' });
}

function nextPeriod(m: Match): void {
  const tied = m.score[0] === m.score[1];
  if (m.period >= 3) {
    if (!tied || (m.period > 3 && !m.config.suddenDeath)) {
      finish(m);
      return;
    }
  }
  m.period++;
  m.clock = m.period > 3 ? OVERTIME_SECONDS : m.config.periodSeconds;
  // Legs come back a long way in the break.
  for (const s of m.skaters) s.stamina = Math.min(100, s.stamina + 45);
  for (const team of m.teams) {
    team.stamina = team.stamina.map(v => Math.min(100, v + 45));
  }
  setupFaceoff(m, CX, CY, 1.8);
}

/** A goalie with the puck throws it to the open man, or holds for a whistle. */
function goalieDistribute(m: Match, side: Side, dt: number): void {
  const g = m.goalies[side];
  const { puck } = m;
  g.holding -= dt;
  puck.x = g.x + attackDir(side) * 6;
  puck.y = g.y;
  puck.vx = puck.vy = 0;
  const crowded = m.skaters.some(
    s => s.side !== side && s.active && dist(s.x, s.y, g.x, g.y) < 56
  );
  if (crowded && g.holding < 0.4) {
    m.events.push({ type: 'whistle' });
    const spot = faceoffSpots.zone(side, g.y < CY);
    setupFaceoff(m, spot.x, spot.y, 1.6);
    return;
  }
  if (g.holding > 0) return;

  let best: Skater | null = null;
  let bestScore = -Infinity;
  for (const s of m.skaters) {
    if (s.side !== side || !s.active || s.stun > 0) continue;
    const score =
      laneClear(m, side, puck.x, puck.y, s.x, s.y) * 2 +
      Math.min(300, dist(puck.x, puck.y, s.x, s.y)) * 0.002;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  puck.keeper = -1;
  puck.x = g.x + attackDir(side) * 16;
  if (!best) {
    puck.vx = attackDir(side) * 200;
    return;
  }
  const speed = 400;
  const at = leadPoint(puck.x, puck.y, best, speed);
  const a = Math.atan2(at.y - puck.y, at.x - puck.x);
  puck.vx = Math.cos(a) * passSpeed(m, best, dist(puck.x, puck.y, at.x, at.y));
  puck.vy = Math.sin(a) * passSpeed(m, best, dist(puck.x, puck.y, at.x, at.y));
  puck.lastSide = side;
  puck.touches.length = 0;
  puck.passTo = best.id;
  m.events.push({ type: 'pass', x: puck.x, y: puck.y, to: best.id, side });
}

/** A skater has just taken the puck: maybe straight into a one-timer. */
function received(m: Match, s: Skater, wasPass: boolean): void {
  if (!wasPass) return;
  const human = m.config.human && s.side === 0 && s.id === m.controlled;
  if (m.config.human && s.side === 0) m.sincePassCatch = 0;
  if (human) {
    if (m.oneTimerBuffer > 0) {
      m.oneTimerBuffer = 0;
      shoot(m, s, 0.92, 0, 0, true);
    }
  } else if (wantsOneTimer(m, s)) {
    shoot(m, s, 0.8, 0, 0, true);
  }
}

function moveFreePuck(m: Match, dt: number): void {
  const { puck } = m;
  if (puck.shot) puck.shot.age += dt;
  let caught: Skater | null = null;
  let wasPass = false;
  const scorer = movePuck(puck, dt, m.events, () => {
    for (const g of m.goalies) {
      if (goalieCovers(g, puck.x, puck.y)) {
        // A goalie only stops what is coming at him or sitting at his feet.
        const coming = puck.vx * attackDir(g.side) < 40;
        if (coming || Math.hypot(puck.vx, puck.vy) < 120) {
          goalieSave(m, g);
          return true;
        }
      }
    }
    const hit = skaterContact(m);
    if (hit === 'deflected') return true;
    if (hit) {
      caught = hit;
      wasPass = puck.passTo === hit.id;
      return true;
    }
    return false;
  });
  if (scorer !== null) {
    scoreGoal(m, scorer);
    return;
  }
  if (caught) {
    gainPuck(m, caught);
    received(m, caught, wasPass);
  }
}

/** A carried puck can be smothered by the goalie, never walked into the net. */
function keepPuckOut(m: Match): void {
  const { puck } = m;
  const inMouth = Math.abs(puck.y - CY) < GOAL_HALF + PUCK_R;
  if (inMouth) {
    if (puck.x < GOAL_LINE + PUCK_R && puck.x > GOAL_LINE - 30)
      puck.x = GOAL_LINE + PUCK_R;
    const right = RINK_W - GOAL_LINE;
    if (puck.x > right - PUCK_R && puck.x < right + 30) puck.x = right - PUCK_R;
  }
  const carrier = m.skaters[puck.owner];
  for (const g of m.goalies) {
    if (g.side === carrier.side || !goalieCovers(g, puck.x, puck.y)) continue;
    // Stuffing it into the pads: the goalie takes it or knocks it away.
    if (m.rng() < 0.45) {
      puck.owner = -1;
      carrier.noPickup = 0.6;
      carrier.charge = -1;
      puck.vx = attackDir(g.side) * 30;
      puck.vy = 0;
      goalieSave(m, g);
    } else {
      looseFrom(
        m,
        carrier,
        attackDir(g.side) * 190,
        (m.rng() - 0.5) * 260,
        0.6
      );
    }
    return;
  }
}

function collideSkaters(m: Match): void {
  const list = m.skaters;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (!a.active || !b.active) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = SKATER_R * 2 - 2;
      if (d >= min || d === 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing > 0) {
        const share = closing * 0.55;
        a.vx -= nx * share;
        a.vy -= ny * share;
        b.vx += nx * share;
        b.vy += ny * share;
      }
    }
  }
  // Goalies hold their ground.
  for (const g of m.goalies) {
    for (const s of list) {
      if (!s.active) continue;
      const d = dist(s.x, s.y, g.x, g.y);
      const min = SKATER_R + 9;
      if (d >= min || d === 0) continue;
      s.x = g.x + ((s.x - g.x) / d) * min;
      s.y = g.y + ((s.y - g.y) / d) * min;
      s.vx *= 0.8;
      s.vy *= 0.8;
    }
  }
}

function stepSkaters(m: Match, dt: number, human: Command | null): void {
  for (const s of m.skaters) {
    if (!s.active) continue;
    s.stun = Math.max(0, s.stun - dt);
    s.noPickup = Math.max(0, s.noPickup - dt);
    s.checking = Math.max(0, s.checking - dt);
    s.checkCooldown = Math.max(0, s.checkCooldown - dt);
    s.poking = Math.max(0, s.poking - dt);
    s.pokeCooldown = Math.max(0, s.pokeCooldown - dt);
    s.deking = Math.max(-1, s.deking - dt);
    if (s.charge >= 0) s.charge += dt;

    const mine = human && s.id === m.controlled;
    const cmd = mine ? human : aiCommand(m, s, dt, command);
    const carrying = m.puck.owner === s.id;
    const out = skate(s, cmd, legsFor(m, s), carrying, dt);
    if (out.spray) {
      m.events.push({ type: 'spray', x: s.x, y: s.y, dx: s.vx, dy: s.vy });
    }
  }
}

/** Advance the match by `dt`. `human` drives the controlled home skater. */
export function stepMatch(m: Match, dt: number, human: Command | null): void {
  m.time += dt;
  m.phaseTime += dt;

  if (m.phase === 'over') return;
  if (m.phase === 'faceoff') {
    stepFaceoff(m, dt, human);
    return;
  }
  if (m.phase === 'break') {
    if (m.phaseTime >= BREAK_PAUSE) nextPeriod(m);
    return;
  }
  if (m.phase === 'goal') {
    celebrate(m, dt);
    if (m.phaseTime >= GOAL_PAUSE) {
      if (isOvertime(m)) finish(m);
      else if (m.clock <= 0) nextPeriod(m);
      else setupFaceoff(m, CX, CY);
    }
    return;
  }

  m.oneTimerBuffer = Math.max(0, m.oneTimerBuffer - dt);
  m.sincePassCatch += dt;
  m.sinceSwitch += dt;
  m.sinceManual += dt;

  stepPlays(m, dt);
  const driven = human && m.controlled >= 0 ? m.skaters[m.controlled] : null;
  if (driven && driven.active && driven.stun <= 0)
    driveHuman(m, driven, human!);
  stepSkaters(m, dt, human);
  collideSkaters(m);

  for (const s of m.skaters) {
    if (!s.active) continue;
    if (s.poking > 0 && foul(m, resolvePoke(m, s))) return;
    if (s.checking > 0 && foul(m, resolveCheck(m, s))) return;
  }

  for (const g of m.goalies) stepGoalie(m, g, dt);

  const { puck } = m;
  if (puck.owner >= 0) {
    carryPuck(m, dt);
    m.stats[m.skaters[puck.owner].side].possession += dt;
    keepPuckOut(m);
  } else if (puck.keeper >= 0) {
    goalieDistribute(m, puck.keeper as Side, dt);
  } else {
    moveFreePuck(m, dt);
  }
  // A goal or a whistle may have changed the phase.
  if ((m.phase as Match['phase']) !== 'play') return;

  tickStamina(m, dt);
  tickPenalties(m, dt);
  changeOnTheFly(m, 0);
  changeOnTheFly(m, 1);
  if (human) autoSwitch(m);
  unstick(m, dt);

  m.clock -= dt;
  // A shot already on its way is allowed to finish.
  if (m.clock <= 0 && !(puck.shot && m.clock > -0.6)) endPeriod(m);
}

/** Safety net: a puck nobody can get to is whistled back to a dot. */
function unstick(m: Match, dt: number): void {
  const { puck } = m;
  const lost =
    !Number.isFinite(puck.x) ||
    !Number.isFinite(puck.y) ||
    puck.x < -20 ||
    puck.x > RINK_W + 20 ||
    puck.y < -20 ||
    puck.y > RINK_H + 20;
  const still =
    puck.owner < 0 && puck.keeper < 0 && Math.hypot(puck.vx, puck.vy) < 14;
  m.stuck = still ? m.stuck + dt : 0;
  if (!lost && m.stuck < 3.5) return;
  m.stuck = 0;
  const spot = lost ? faceoffSpots.centre : nearestDot(puck.x, puck.y);
  m.events.push({ type: 'whistle' });
  setupFaceoff(m, spot.x, spot.y);
}

/** After a goal the scorers gather and everyone else drifts. */
function celebrate(m: Match, dt: number): void {
  const goal = m.goals[m.goals.length - 1];
  const hero = m.skaters[goal.scorer];
  for (const s of m.skaters) {
    if (!s.active) continue;
    s.stun = 0;
    s.checking = 0;
    command.mx = command.my = 0;
    command.sprint = false;
    if (s.side === goal.side && s !== hero) {
      const d = dist(s.x, s.y, hero.x, hero.y);
      if (d > 34) {
        command.mx = (hero.x - s.x) / d;
        command.my = (hero.y - s.y) / d;
      }
    } else if (s === hero) {
      // A lap toward the boards with the stick up.
      const tx = hero.x + (CX - hero.x) * 0.2;
      command.mx = clamp((tx - s.x) / 80, -1, 1);
      command.my = s.y < CY ? -0.8 : 0.8;
    }
    skate(s, command, legsFor(m, s), false, dt);
  }
  collideSkaters(m);
  restInNet(m.puck, goal.side, dt);
}

/** Finish an AI-only or abandoned match on paper, for tests and simulations. */
export function playOut(m: Match, dt = 1 / 60, limit = 1200): void {
  for (let t = 0; t < limit && m.phase !== 'over'; t += dt) {
    stepMatch(m, dt, null);
    m.events.length = 0;
  }
}
