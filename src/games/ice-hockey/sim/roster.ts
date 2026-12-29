// Who is on the ice: lines, stamina and the penalty box.

import { createRng } from '@/games/shared/fx/juice';
import { ROTATION_THRESHOLD } from '../content/rules';
import type { Team } from '../content/teams';
import { attackDir, BENCH_X, CY, RINK_H, SKATER_R, type Side } from './rink';
import { BASE_SPEED, type Legs } from './skating';
import { makeGoalie } from './goalie';
import type { Match, MatchConfig, Skater, TeamSide } from './types';

const NO_BOOST: TeamSide['boost'] = {
  skating: 0,
  shooting: 0,
  passing: 0,
  checking: 0,
  goalie: 0,
  stamina: 0,
};

export const createSide = (
  team: Team,
  tactics: TeamSide['tactics'],
  boost: TeamSide['boost'] | null
): TeamSide => ({
  team,
  tactics,
  stamina: team.skaters.map(() => 100),
  line: 0,
  boost: { ...(boost ?? NO_BOOST) },
});

const makeSkater = (
  id: number,
  side: Side,
  slot: number,
  team: Team
): Skater => ({
  id,
  side,
  slot,
  roster: slot,
  profile: team.skaters[slot],
  x: BENCH_X,
  y: CY,
  vx: 0,
  vy: 0,
  heading: side === 0 ? 0 : Math.PI,
  stamina: 100,
  stun: 0,
  noPickup: 0,
  checking: 0,
  checkCooldown: 0,
  poking: 0,
  pokeCooldown: 0,
  deking: -1,
  charge: -1,
  braking: 0,
  sprinting: false,
  stride: slot * 0.7 + side,
  hand: (slot + side) % 2 === 0 ? 1 : -1,
  active: true,
  thinkIn: 0,
  plan: {
    kind: 'idle',
    x: BENCH_X,
    y: CY,
    sprint: false,
    mark: -1,
    patience: 0.3,
    fire: -1,
  },
});

export function createMatch(config: MatchConfig): Match {
  const teams: Match['teams'] = [
    createSide(config.home, config.tactics[0], config.training),
    createSide(config.away, config.tactics[1], null),
  ];
  const skaters: Skater[] = [];
  for (const side of [0, 1] as const) {
    for (let slot = 0; slot < 3; slot++) {
      skaters.push(makeSkater(side * 3 + slot, side, slot, teams[side].team));
    }
  }
  const stats = () => ({
    shots: 0,
    saves: 0,
    hits: 0,
    powerPlayGoals: 0,
    oneTimerGoals: 0,
    faceoffWins: 0,
    penalties: 0,
    possession: 0,
  });
  return {
    config,
    surge: 0,
    plays: [null, null],
    tuning: config.difficulty,
    teams,
    skaters,
    goalies: [makeGoalie(0), makeGoalie(1)],
    puck: {
      x: BENCH_X,
      y: CY,
      vx: 0,
      vy: 0,
      owner: -1,
      keeper: -1,
      touches: [],
      lastSide: 0,
      shot: null,
      passTo: -1,
    },
    score: [0, 0],
    stats: [stats(), stats()],
    goals: [],
    period: 1,
    clock: config.periodSeconds,
    phase: 'faceoff',
    phaseTime: 0,
    faceoff: { x: BENCH_X, y: CY, in: 1.5, press: [null, null] },
    penalties: [],
    events: [],
    controlled: -1,
    sinceSwitch: 9,
    sinceManual: 9,
    oneTimerBuffer: 0,
    sincePassCatch: 9,
    stuck: 0,
    rng: createRng(config.seed),
    time: 0,
  };
}

/** Whether the computer plays this skater (every skater but the driven one). */
export const isRivalSide = (m: Match, side: Side): boolean =>
  !m.config.human || side === 1;

export function legsFor(m: Match, s: Skater): Legs {
  const { boost } = m.teams[s.side];
  const spd = s.profile.ratings.spd;
  const pace = isRivalSide(m, s.side) ? m.tuning.speed : 1;
  const fresh = 0.76 + 0.24 * Math.min(1, s.stamina / 45);
  return {
    max:
      BASE_SPEED *
      (0.86 + 0.047 * spd) *
      (1 + boost.skating * 0.035) *
      pace *
      fresh,
    agility: 0.9 + spd * 0.033 + boost.skating * 0.04,
  };
}

/** Legs tire on the ice and come back on the bench. */
export function tickStamina(m: Match, dt: number): void {
  for (const side of [0, 1] as const) {
    const team = m.teams[side];
    const save = 1 + team.boost.stamina * 0.16;
    const work = team.tactics.forecheck === 'press' ? 1.18 : 1;
    const out = new Set<number>();
    for (const s of m.skaters) {
      if (s.side !== side) continue;
      out.add(s.roster);
      if (!s.active) {
        s.stamina = Math.min(100, s.stamina + 6 * dt);
      } else {
        const speed = Math.hypot(s.vx, s.vy);
        const drain = s.sprinting ? 9.5 : speed > 70 ? 2.2 : -2.5;
        s.stamina = Math.max(
          0,
          Math.min(
            100,
            s.stamina - (drain > 0 ? (drain * work) / save : drain) * dt
          )
        );
      }
      team.stamina[s.roster] = s.stamina;
    }
    for (let i = 0; i < team.stamina.length; i++) {
      if (!out.has(i))
        team.stamina[i] = Math.min(100, team.stamina[i] + 8 * dt);
    }
  }
}

const lineAverage = (team: TeamSide, line: number): number =>
  (team.stamina[line * 3] +
    team.stamina[line * 3 + 1] +
    team.stamina[line * 3 + 2]) /
  3;

export function wantsChange(m: Match, side: Side, margin = 0): boolean {
  const team = m.teams[side];
  const on = lineAverage(team, team.line);
  const bench = lineAverage(team, 1 - team.line);
  const limit = ROTATION_THRESHOLD[team.tactics.rotation] - margin;
  // Riding the stars, they come back as soon as they have their wind.
  if (team.tactics.rotation === 'stars' && team.line === 1 && bench > 62) {
    return true;
  }
  return on < limit && bench > on + 10;
}

function seat(m: Match, s: Skater, roster: number): void {
  const team = m.teams[s.side];
  team.stamina[s.roster] = s.stamina;
  s.roster = roster;
  s.profile = team.team.skaters[roster];
  s.stamina = team.stamina[roster];
}

/** Swap the whole line at a stoppage. */
export function changeLine(m: Match, side: Side): void {
  const team = m.teams[side];
  team.line = 1 - team.line;
  for (const s of m.skaters) {
    if (s.side !== side || !s.active) continue;
    seat(m, s, team.line * 3 + s.slot);
  }
  m.events.push({ type: 'change', side });
}

/**
 * On the fly: one tired skater away from the puck hops the boards and a fresh
 * one comes on by the bench.
 */
export function changeOnTheFly(m: Match, side: Side): void {
  const team = m.teams[side];
  if (!wantsChange(m, side, 14)) return;
  const carrier = m.puck.owner >= 0 ? m.skaters[m.puck.owner] : null;
  if (!carrier || carrier.side !== side) return;
  // Only when the puck is safely up the ice.
  if ((carrier.x - BENCH_X) * attackDir(side) < 60) return;
  const next = 1 - team.line;
  const tired = m.skaters.find(
    s =>
      s.side === side &&
      s.active &&
      s !== carrier &&
      s.id !== m.controlled &&
      s.id !== m.puck.passTo &&
      Math.floor(s.roster / 3) === team.line
  );
  if (tired) {
    seat(m, tired, next * 3 + tired.slot);
    tired.x = BENCH_X - attackDir(side) * 60;
    tired.y = RINK_H - SKATER_R - 2;
    tired.vx = attackDir(side) * 60;
    tired.vy = -90;
  }
  const stillOn = m.skaters.some(
    s => s.side === side && s.active && Math.floor(s.roster / 3) === team.line
  );
  if (!stillOn) team.line = next;
  m.events.push({ type: 'change', side });
}
