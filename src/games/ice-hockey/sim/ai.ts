// The computer's hockey sense. Each side plays as a unit: with the puck two
// skaters find open ice while one carries; without it one presses, one marks
// and one covers the net.

import type { Attack, Forecheck } from '../content/rules';
import {
  attackDir,
  BLUE_LINE,
  boardContact,
  clamp,
  CX,
  CY,
  dist,
  GOAL_HALF,
  other,
  ownGoalX,
  RINK_W,
  SKATER_R,
  targetGoalX,
  wrapAngle,
  type Side,
} from './rink';
import {
  laneClear,
  pass,
  POKE_REACH,
  shoot,
  chargePower,
  startCheck,
  startPoke,
  inShootingZone,
} from './actions';
import { playSpots, traitsOf, type Spot } from './plays';
import { BASE_SPEED } from './skating';
import { idleCommand, type Command, type Match, type Skater } from './types';

/** Off the puck, a skater tries to keep this much ice from his own side. */
const ROOM = 115;
/** Spots closer than this to the carrier, or to another man's, are poor ones. */
const CLEAR_OF_CARRIER = 140;
const CLEAR_OF_MATE = 150;

const SHOOT_RANGE: Record<Attack, number> = {
  shoot: 265,
  balanced: 230,
  patient: 190,
};
const SHOOT_NEED: Record<Attack, number> = {
  shoot: 0.32,
  balanced: 0.42,
  patient: 0.54,
};
const PASS_MARGIN: Record<Attack, number> = {
  shoot: 0.35,
  balanced: 0.2,
  patient: 0.08,
};

const isRival = (m: Match, s: Skater): boolean =>
  !m.config.human || s.side === 1;

export const thinkEvery = (m: Match, s: Skater): number =>
  isRival(m, s) ? m.tuning.think : 0.13;

/** Seconds for a skater to reach a moving puck. */
export function interceptTime(m: Match, s: Skater): number {
  const { puck } = m;
  const speed = BASE_SPEED * 1.1;
  let px = puck.x;
  let py = puck.y;
  let vx = puck.owner >= 0 ? m.skaters[puck.owner].vx : puck.vx;
  let vy = puck.owner >= 0 ? m.skaters[puck.owner].vy : puck.vy;
  const sx = s.x + s.vx * 0.25;
  const sy = s.y + s.vy * 0.25;
  const step = 0.1;
  for (let t = 0; t <= 2; t += step) {
    if (dist(sx, sy, px, py) <= speed * t + 16)
      return t + (s.stun > 0 ? s.stun : 0);
    px += vx * step;
    py += vy * step;
    vx *= 0.96;
    vy *= 0.96;
    const hit = boardContact(px, py, 6);
    if (hit) {
      px = hit.x;
      py = hit.y;
      if (hit.nx) vx = Math.abs(vx) * Math.sign(hit.nx) * 0.7;
      if (hit.ny) vy = Math.abs(vy) * Math.sign(hit.ny) * 0.7;
    }
  }
  return 2 + dist(sx, sy, px, py) / speed + s.stun;
}

/** How good a place this is to shoot from, about 0 to 1.3. */
export function shotQuality(
  m: Match,
  side: Side,
  x: number,
  y: number,
  range: number
): number {
  const gx = targetGoalX(side);
  const rel = (gx - x) * attackDir(side);
  if (rel < 14) return 0;
  const d = Math.hypot(gx - x, CY - y);
  if (d > range) return 0;
  const angle = Math.abs(y - CY) / Math.max(30, rel);
  const goalie = m.goalies[other(side)];
  const corner = goalie.y > CY ? CY - GOAL_HALF + 15 : CY + GOAL_HALF - 15;
  const lane = laneClear(m, side, x, y, gx, corner);
  return (
    clamp(1.25 - d / range - Math.max(0, angle - 0.55) * 0.6, 0, 1) + lane * 0.4
  );
}

const openness = (m: Match, side: Side, x: number, y: number): number => {
  let best = 130;
  for (const o of m.skaters) {
    if (o.side !== side && o.active)
      best = Math.min(best, dist(o.x, o.y, x, y));
  }
  return best / 130;
};

interface Roles {
  presser: number;
  second: number;
  marker: number;
  cover: number;
  chaser: number;
}

const NO_ROLES: Roles = {
  presser: -1,
  second: -1,
  marker: -1,
  cover: -1,
  chaser: -1,
};

/** Who does what for one side right now. */
function assignRoles(m: Match, side: Side, forecheck: Forecheck): Roles {
  const byTime = m.skaters
    .filter(s => s.side === side && s.active)
    .map(s => ({ s, t: interceptTime(m, s) }))
    .sort((a, b) => a.t - b.t)
    .map(o => o.s);
  const presser = byTime[0]?.id ?? -1;
  const rest = byTime.slice(1);
  const goal = ownGoalX(side);
  // Of the other two, the one nearer home covers.
  const nearHome = [...rest].sort(
    (a, b) => Math.abs(a.x - goal) - Math.abs(b.x - goal)
  );
  const cover = nearHome[0]?.id ?? -1;
  const marker = nearHome[1]?.id ?? -1;
  const deep = (m.puck.x - goal) * attackDir(side) > RINK_W * 0.6;
  return {
    presser,
    chaser: presser,
    second: forecheck === 'press' && deep ? marker : -1,
    marker,
    cover,
  };
}

/** Pick the best open ice for a team-mate of the carrier. */
function supportSpot(
  m: Match,
  s: Skater,
  carrier: { x: number; y: number },
  deepest: boolean
): { x: number; y: number } {
  const dir = attackDir(s.side);
  const gx = targetGoalX(s.side);
  const progress = (carrier.x - ownGoalX(s.side)) * dir;
  const attacking = progress > RINK_W * 0.52;
  const spots: Array<[number, number]> = [];
  if (attacking) {
    if (deepest) {
      for (const back of [50, 95, 140]) {
        for (const dy of [-105, -55, 0, 55, 105])
          spots.push([gx - dir * back, CY + dy]);
      }
    } else {
      for (const back of [180, 240, 300]) {
        for (const dy of [-130, -60, 60, 130])
          spots.push([gx - dir * back, CY + dy]);
      }
    }
  } else {
    const ahead = deepest ? [150, 220] : [-70, 40];
    for (const a of ahead) {
      for (const dy of [-150, -90, 90, 150]) {
        spots.push([clamp(carrier.x + dir * a, 70, RINK_W - 70), CY + dy]);
      }
    }
  }
  let best = { x: s.x, y: s.y };
  let bestScore = -Infinity;
  for (const [x, y] of spots) {
    let score =
      laneClear(m, s.side, carrier.x, carrier.y, x, y) * 1.3 +
      openness(m, s.side, x, y) * 1.1 -
      dist(s.x, s.y, x, y) / 420;
    if (attacking && deepest) score += shotQuality(m, s.side, x, y, 250) * 0.6;
    const toCarrier = dist(x, y, carrier.x, carrier.y);
    if (toCarrier < CLEAR_OF_CARRIER)
      score -= (CLEAR_OF_CARRIER - toCarrier) / 45;
    for (const mate of m.skaters) {
      if (mate.side !== s.side || mate === s || !mate.active) continue;
      if (mate.id === m.puck.owner) continue;
      const d = dist(x, y, mate.plan.x, mate.plan.y);
      if (d < CLEAR_OF_MATE) score -= (CLEAR_OF_MATE - d) / 60;
    }
    // Sticking with the last choice stops them dithering.
    if (dist(x, y, s.plan.x, s.plan.y) < 25) score += 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = { x, y };
    }
  }
  return best;
}

function setPlan(
  s: Skater,
  kind: Skater['plan']['kind'],
  x: number,
  y: number,
  sprint = false,
  mark = -1
): void {
  s.plan.kind = kind;
  s.plan.x = x;
  s.plan.y = y;
  s.plan.sprint = sprint;
  s.plan.mark = mark;
}

/**
 * Take up a place in the side's set play, once the puck is deep enough for
 * one. Two men share two places: whichever pairing is less skating wins.
 */
function runPlay(m: Match, s: Skater, owner: Skater, mates: Skater[]): boolean {
  const play = m.plays[s.side];
  const dir = attackDir(s.side);
  if (!play || (owner.x - ownGoalX(s.side)) * dir <= RINK_W * 0.55) {
    return false;
  }
  const spots = playSpots(m, s.side, play);
  const reach = (o: Skater, at: Spot) => dist(o.x, o.y, at.x, at.y);
  const mate = mates.find(o => o !== s);
  const toNet =
    !mate ||
    reach(s, spots.net) + reach(mate, spots.help) <=
      reach(mate, spots.net) + reach(s, spots.help);
  const at = toNet ? spots.net : spots.help;
  // A wound-up stick means a rebound is coming: get there now.
  const hurry =
    play.kind === 'rush' || (toNet && owner.charge >= 0) || reach(s, at) > 120;
  const set =
    (play.kind === 'oneTimer' && toNet) || (play.kind === 'point' && !toNet);
  setPlan(s, set ? 'set' : 'move', at.x, at.y, hurry && s.stamina > 30);
  return true;
}

/** Choose where to be. Called every few frames per skater. */
function decide(m: Match, s: Skater): void {
  const { puck } = m;
  const tactics = m.teams[s.side].tactics;
  const dir = attackDir(s.side);
  const goal = ownGoalX(s.side);
  const owner = puck.owner >= 0 ? m.skaters[puck.owner] : null;
  // Only a side without the puck needs to know who is closest to it.
  const roles =
    owner?.side === s.side || puck.keeper >= 0
      ? NO_ROLES
      : assignRoles(m, s.side, tactics.forecheck);
  const far = (x: number, y: number) =>
    dist(s.x, s.y, x, y) > 70 && s.stamina > 30;

  if (puck.keeper === s.side) {
    const y = s.slot === 1 ? 70 : s.slot === 2 ? 354 : CY;
    setPlan(s, 'move', goal + dir * (s.slot === 0 ? 250 : 170), y);
    return;
  }
  if (puck.keeper === other(s.side)) {
    const y = s.slot === 1 ? 110 : s.slot === 2 ? 314 : CY;
    setPlan(s, 'move', CX + dir * 40, y);
    return;
  }

  if (owner && owner.side === s.side) {
    if (owner === s) return;
    const mates = m.skaters.filter(
      o => o.side === s.side && o.active && o !== owner
    );
    if (runPlay(m, s, owner, mates)) return;
    const deepest =
      mates.reduce((a, b) => ((a.x - b.x) * dir >= 0 ? a : b), mates[0]) === s;
    // Some clubs leave a man up the ice for the long pass out.
    if (
      deepest &&
      traitsOf(m, s.side).stretch &&
      (owner.x - goal) * dir < RINK_W * 0.4
    ) {
      const x = dir > 0 ? RINK_W - BLUE_LINE + 24 : BLUE_LINE - 24;
      const y = owner.y < CY ? CY + 110 : CY - 110;
      setPlan(s, 'move', x, y, far(x, y));
      return;
    }
    const spot = supportSpot(m, s, owner, deepest);
    setPlan(
      s,
      'move',
      spot.x,
      spot.y,
      far(spot.x, spot.y) && dist(s.x, s.y, spot.x, spot.y) > 140
    );
    return;
  }

  if (!owner) {
    // Our own shot: somebody goes to the net for what comes off the pads.
    const shot = puck.shot;
    if (shot && shot.side === s.side && shot.shooter !== s.id) {
      const crasher = m.skaters
        .filter(o => o.side === s.side && o.active && o.id !== shot.shooter)
        .sort(
          (a, b) =>
            Math.abs(a.x - targetGoalX(s.side)) -
            Math.abs(b.x - targetGoalX(s.side))
        )[0];
      if (crasher === s) {
        const x = targetGoalX(s.side) - dir * 30;
        const y = CY + (s.y < CY ? -18 : 18);
        setPlan(s, 'chase', x, y, far(x, y));
        return;
      }
    }
    // Loose puck, including a pass in flight.
    const meant = puck.passTo >= 0 ? m.skaters[puck.passTo] : null;
    if (meant === s || (s.id === roles.chaser && meant?.side !== s.side)) {
      const t = Math.min(0.9, interceptTime(m, s));
      const x = puck.x + puck.vx * t * 0.85;
      const y = puck.y + puck.vy * t * 0.85;
      setPlan(s, 'chase', x, y, meant !== s && far(x, y));
      return;
    }
    const lead = s.id === roles.cover ? -120 : 110;
    const x = clamp(puck.x + dir * lead, 70, RINK_W - 70);
    const y = clamp(
      CY + (puck.y - CY) * 0.35 + (s.slot === 1 ? -80 : s.slot === 2 ? 80 : 0),
      40,
      384
    );
    setPlan(s, 'move', x, y);
    return;
  }

  // Their puck.
  const fromHome = (owner.x - goal) * dir;
  const trapped = tactics.forecheck === 'trap' && fromHome > RINK_W * 0.55;
  if (s.id === roles.presser && !trapped) {
    const x = owner.x + owner.vx * 0.22 - dir * 12;
    const y = owner.y + owner.vy * 0.22;
    setPlan(s, 'press', x, y, far(x, y), owner.id);
    return;
  }
  if (s.id === roles.second) {
    setPlan(
      s,
      'press',
      owner.x + owner.vx * 0.4,
      owner.y + owner.vy * 0.4,
      far(owner.x, owner.y),
      owner.id
    );
    return;
  }
  if (trapped) {
    const line = CX - dir * (s.id === roles.presser ? -30 : 60);
    const y =
      s.id === roles.presser
        ? owner.y
        : CY +
          (owner.y - CY) * 0.4 +
          (s.id === roles.marker ? (owner.y > CY ? -95 : 95) : 0);
    setPlan(s, 'cover', line, y);
    return;
  }
  if (s.id === roles.cover) {
    const dx = owner.x - goal;
    const dy = owner.y - CY;
    const d = Math.hypot(dx, dy) || 1;
    const out = clamp(d * 0.45, 62, 165);
    setPlan(
      s,
      'cover',
      goal + (dx / d) * out,
      CY + (dy / d) * out,
      far(goal, CY) && Math.abs(s.x - goal) > 250
    );
    return;
  }
  // Mark the most dangerous man without the puck.
  let threat: Skater | null = null;
  for (const o of m.skaters) {
    if (o.side === s.side || !o.active || o === owner) continue;
    if (!threat || Math.abs(o.x - goal) < Math.abs(threat.x - goal)) threat = o;
  }
  if (!threat) {
    setPlan(s, 'cover', goal + dir * 160, CY);
    return;
  }
  const x = threat.x + (goal - threat.x) * 0.2 + (owner.x - threat.x) * 0.12;
  const y = threat.y + (CY - threat.y) * 0.2 + (owner.y - threat.y) * 0.12;
  setPlan(s, 'mark', x, y, far(x, y) && dist(s.x, s.y, x, y) > 110, threat.id);
}

/** With the puck: wind up, pass, or keep carrying. */
function carry(m: Match, s: Skater, dt: number): void {
  const attack = m.teams[s.side].tactics.attack;
  const traits = traitsOf(m, s.side);
  const play = m.plays[s.side];
  s.plan.patience -= dt;

  if (s.charge >= 0) {
    if (s.plan.fire < 0) s.plan.fire = 0.25;
    if (s.charge >= s.plan.fire) {
      shoot(m, s, chargePower(m, s, s.charge), 0, 0);
      s.plan.fire = -1;
    }
    return;
  }
  if (s.plan.patience > 0) return;
  s.plan.patience = 0.1 + m.rng() * 0.2;

  const dir = attackDir(s.side);
  const range = SHOOT_RANGE[attack] + traits.range;
  const need = SHOOT_NEED[attack] + traits.need;
  // The man the play is for gets the puck as soon as he can take it.
  const target = m.skaters.find(
    o =>
      o.side === s.side &&
      o !== s &&
      o.active &&
      o.stun <= 0 &&
      o.plan.kind === 'set' &&
      dist(o.x, o.y, o.plan.x, o.plan.y) < 34
  );
  if (
    target &&
    laneClear(m, s.side, s.x, s.y, target.x, target.y) > 0.55 &&
    m.rng() < 0.7
  ) {
    pass(m, s, target.x - s.x, target.y - s.y, target);
    return;
  }
  const progress = (x: number) =>
    clamp((x - ownGoalX(s.side)) * dir, 0, RINK_W) / RINK_W;
  const worth = (o: Skater) =>
    shotQuality(m, s.side, o.x, o.y, range) * 0.75 +
    openness(m, s.side, o.x, o.y) * 0.45 +
    progress(o.x) * 0.5;
  const quality = shotQuality(m, s.side, s.x, s.y, range);
  const pressure = openness(m, s.side, s.x, s.y) * 130;

  const corner = m.goalies[other(s.side)].y > CY ? -1 : 1;
  const sight = laneClear(
    m,
    s.side,
    s.x,
    s.y,
    targetGoalX(s.side),
    CY + corner * (GOAL_HALF - 15)
  );
  // A clean look: take it, with a longer wind-up when there is room.
  if (
    inShootingZone(s) &&
    sight > 0.3 &&
    quality >= need &&
    // Working for the one-timer means passing up an ordinary look.
    m.rng() < (play?.kind === 'oneTimer' && quality < 0.8 ? 0.3 : 0.85)
  ) {
    s.charge = 0;
    s.plan.fire = pressure > 70 ? 0.2 + m.rng() * 0.35 : 0.04 + m.rng() * 0.1;
    return;
  }

  let mate: Skater | null = null;
  let value = -Infinity;
  for (const o of m.skaters) {
    if (o.side !== s.side || o === s || !o.active || o.stun > 0) continue;
    const lane = laneClear(m, s.side, s.x, s.y, o.x, o.y);
    if (lane < 0.5) continue;
    const v = worth(o) + lane * 0.15;
    if (v > value) {
      value = v;
      mate = o;
    }
  }
  const squeezed = pressure < 48;
  if (
    mate &&
    (value > worth(s) + PASS_MARGIN[attack] - traits.pass ||
      (squeezed && m.rng() < 0.75) ||
      ((attack === 'patient' || play?.kind === 'cycle') && m.rng() < 0.09))
  ) {
    pass(m, s, mate.x - s.x, mate.y - s.y, mate);
    return;
  }
  // Nothing on and in trouble at home: chip it off the boards and out.
  if (squeezed && progress(s.x) < 0.35 && m.rng() < 0.4) {
    pass(m, s, dir, s.y < CY ? -0.55 : 0.55);
    return;
  }
  // Too long held and nothing better: put it on net.
  if (progress(s.x) > 0.64 && quality > 0.45 && m.rng() < 0.08) {
    s.charge = 0;
    s.plan.fire = 0.1;
  }
}

/** Where a carrier skates: where the play wants it, around whoever is there. */
function carryTarget(m: Match, s: Skater): { x: number; y: number } {
  const dir = attackDir(s.side);
  const gx = targetGoalX(s.side);
  const wing = s.y > CY ? 1 : -1;
  let x = gx - dir * 105;
  let y = CY + wing * 42;
  const play = m.plays[s.side];
  if (play && (s.x - ownGoalX(s.side)) * dir > RINK_W * 0.55) {
    ({ x, y } = playSpots(m, s.side, play).carry);
  } else if ((s.x - x) * dir > 30) {
    // Past the slot: cut back across instead of running into the corner.
    y = CY - wing * 30;
  }
  for (const o of m.skaters) {
    if (o.side === s.side || !o.active) continue;
    const ahead = (o.x - s.x) * dir;
    const dx = s.x - o.x;
    const dy = s.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d > 110 || ahead < -15) continue;
    const push = (110 - d) * 1.5;
    y += (dy >= 0 ? 1 : -1) * push;
    x += dir * push * 0.3;
  }
  return { x: clamp(x, 40, RINK_W - 40), y: clamp(y, 34, 390) };
}

/** One computer skater's controls for this step. */
export function aiCommand(
  m: Match,
  s: Skater,
  dt: number,
  out: Command = idleCommand()
): Command {
  const { puck } = m;
  out.mx = out.my = 0;
  out.sprint = false;
  if (m.phase !== 'play') return out;

  s.thinkIn -= dt;
  if (s.thinkIn <= 0) {
    s.thinkIn = thinkEvery(m, s) * (0.8 + m.rng() * 0.4);
    decide(m, s);
  }

  const carrying = puck.owner === s.id;
  let tx = s.plan.x;
  let ty = s.plan.y;
  if (carrying) {
    carry(m, s, dt);
    const t = carryTarget(m, s);
    tx = t.x;
    ty = t.y;
    const open = openness(m, s.side, s.x, s.y);
    out.sprint = open > 0.7 && s.stamina > 45 && s.charge < 0;
  } else {
    out.sprint = s.plan.sprint && s.stamina > 22;
  }

  let dx = tx - s.x;
  let dy = ty - s.y;
  const d = Math.hypot(dx, dy);
  const arrive = s.plan.kind === 'press' || carrying ? 1 : clamp(d / 70, 0, 1);
  if (d > 7) {
    // Aim past the current drift so they settle instead of orbiting.
    dx = (dx / d) * arrive * BASE_SPEED - s.vx * 0.42;
    dy = (dy / d) * arrive * BASE_SPEED - s.vy * 0.42;
  } else {
    dx = dy = 0;
  }
  // Going for the puck or the man, only avoid a collision; otherwise hold ice
  const holding =
    !carrying && s.plan.kind !== 'press' && s.plan.kind !== 'chase';
  for (const mate of m.skaters) {
    if (mate === s || mate.side !== s.side || !mate.active) continue;
    const gap = dist(s.x, s.y, mate.x, mate.y);
    if (gap === 0) continue;
    const push =
      Math.max(0, 44 - gap) * 4 + (holding ? Math.max(0, ROOM - gap) * 1.8 : 0);
    dx += ((s.x - mate.x) / gap) * push;
    dy += ((s.y - mate.y) / gap) * push;
  }
  const len = Math.hypot(dx, dy);
  if (len > 26) {
    out.mx = dx / len;
    out.my = dy / len;
  } else if (!carrying) {
    // Standing: keep facing the play.
    const face = Math.atan2(puck.y - s.y, puck.x - s.x);
    s.heading += clamp(wrapAngle(face - s.heading), -5 * dt, 5 * dt);
  }

  if (!carrying) defend(m, s, dt);
  return out;
}

const toward = idleCommand();

/** Stick and body work when near the puck. */
function defend(m: Match, s: Skater, dt: number): void {
  const { puck } = m;
  if (puck.keeper >= 0 || s.plan.kind !== 'press') return;
  const owner = puck.owner >= 0 ? m.skaters[puck.owner] : null;
  if (!owner || owner.side === s.side) return;
  const d = dist(s.x, s.y, owner.x, owner.y);
  if (d > 64) return;
  const facing =
    Math.abs(wrapAngle(Math.atan2(puck.y - s.y, puck.x - s.x) - s.heading)) <
    0.8;
  const keen = isRival(m, s) ? m.tuning.aggression : 0.85;
  const { hit, poke } = traitsOf(m, s.side);
  toward.mx = owner.x - s.x;
  toward.my = owner.y - s.y;
  const len = Math.hypot(toward.mx, toward.my) || 1;
  toward.mx /= len;
  toward.my /= len;
  if (d < SKATER_R * 2 + 20 && m.rng() < 0.65 * keen * hit * dt) {
    startCheck(s, toward);
  } else if (
    d < POKE_REACH + 12 &&
    facing &&
    m.rng() < 1.3 * keen * poke * dt
  ) {
    startPoke(s, toward);
  }
}

/** True if the computer's receiver should fire a pass straight away. */
export function wantsOneTimer(m: Match, s: Skater): boolean {
  if (!inShootingZone(s)) return false;
  const attack = m.teams[s.side].tactics.attack;
  const range = SHOOT_RANGE[attack] + traitsOf(m, s.side).range;
  // The man set up for it lets fly; from the point, through whatever is there.
  if (s.plan.kind === 'set') {
    return (
      shotQuality(m, s.side, s.x, s.y, range + 40) > 0.25 && m.rng() < 0.85
    );
  }
  return (
    shotQuality(m, s.side, s.x, s.y, range) > 0.55 &&
    m.rng() < (attack === 'shoot' ? 0.7 : 0.45)
  );
}

/** Forget the last play after a stoppage. */
export const resetPlan = (s: Skater): void => {
  s.plan = {
    kind: 'idle',
    x: s.x,
    y: s.y,
    sprint: false,
    mark: -1,
    patience: 0.3,
    fire: -1,
  };
  s.thinkIn = 0;
};
