// Plays whole matches on the simulation alone and totals what happened.

import {
  DEFAULT_ASSISTS,
  DIFFICULTIES,
  noTraining,
  tacticsForStyle,
  type DifficultyId,
} from '../content/rules';
import type { Team } from '../content/teams';
import { createMatch, stepMatch } from '../sim/match';
import type { Match } from '../sim/types';
import { Bot, SKILLS, type SkillId } from './bot';

export interface SeriesSetup {
  home: Team;
  away: Team;
  difficulty: DifficultyId;
  periodSeconds?: number;
  /** Who plays the home side: a stand-in person, or the computer. */
  skill: SkillId | null;
  seed: number;
}

export function playMatch(setup: SeriesSetup): Match {
  const m = createMatch({
    home: setup.home,
    away: setup.away,
    difficulty: DIFFICULTIES[setup.difficulty],
    assists: DEFAULT_ASSISTS,
    periodSeconds: setup.periodSeconds ?? 60,
    suddenDeath: false,
    tactics: [
      tacticsForStyle(setup.home.style),
      tacticsForStyle(setup.away.style),
    ],
    training: setup.skill ? noTraining() : null,
    human: setup.skill !== null,
    seed: setup.seed,
  });
  const bot = setup.skill
    ? new Bot(SKILLS[setup.skill], setup.seed * 31 + 7)
    : null;
  const dt = 1 / 60;
  for (let t = 0; t < 900 && m.phase !== 'over'; t += dt) {
    stepMatch(m, dt, bot ? bot.play(m, dt) : null);
    m.events.length = 0;
  }
  return m;
}

export interface Totals {
  games: number;
  wins: number;
  losses: number;
  ties: number;
  goalsFor: number;
  goalsAgainst: number;
  shotsFor: number;
  shotsAgainst: number;
  /** Stopped shots as a share of those on target, both keepers. */
  savePct: number;
  seconds: number;
  /** How often each margin turned up, home side first. */
  margins: Record<number, number>;
}

export function playSeries(setup: SeriesSetup, games: number): Totals {
  const out: Totals = {
    games,
    wins: 0,
    losses: 0,
    ties: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    shotsFor: 0,
    shotsAgainst: 0,
    savePct: 0,
    seconds: 0,
    margins: {},
  };
  for (let i = 0; i < games; i++) {
    const m = playMatch({ ...setup, seed: setup.seed + i * 101 });
    const [a, b] = m.score;
    if (a > b) out.wins++;
    else if (a < b) out.losses++;
    else out.ties++;
    out.goalsFor += a;
    out.goalsAgainst += b;
    out.shotsFor += m.stats[0].shots;
    out.shotsAgainst += m.stats[1].shots;
    out.seconds += m.time;
    const margin = Math.max(-6, Math.min(6, a - b));
    out.margins[margin] = (out.margins[margin] ?? 0) + 1;
  }
  const shots = out.shotsFor + out.shotsAgainst;
  out.savePct = shots ? 1 - (out.goalsFor + out.goalsAgainst) / shots : 0;
  return out;
}
