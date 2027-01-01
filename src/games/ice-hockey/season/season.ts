// The Quayside Winter League: seven rounds, then the top four play off for the
// Harbour Cup. Pure data; matches between computer clubs are settled on paper.

import { createRng } from '@/games/shared/fx/juice';
import {
  DEFAULT_TACTICS,
  noTraining,
  type DifficultyId,
  type Tactics,
  type TrainingLevels,
} from '../content/rules';
import { teamById, teamRating, TEAMS } from '../content/teams';

export const ROUNDS = TEAMS.length - 1;
export const FINAL_WINS = 2;

export type Stage = 'regular' | 'semi' | 'final' | 'done';

export interface Result {
  stage: Exclude<Stage, 'done'>;
  round: number;
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
  overtime: boolean;
}

/** A league match left unfinished, enough to pick it up at the next draw. */
export interface Snapshot {
  score: [number, number];
  shots: [number, number];
  saves: [number, number];
  hits: [number, number];
  period: number;
  clock: number;
  stamina: [number[], number[]];
  lines: [number, number];
  penalties: Array<{ side: 0 | 1; slot: number; left: number }>;
  goals: Array<{
    side: 0 | 1;
    roster: number;
    oneTimer: boolean;
    powerPlay: boolean;
  }>;
  seed: number;
}

export interface Season {
  seed: number;
  team: string;
  difficulty: DifficultyId;
  stage: Stage;
  /** Regular round 0 to 6, or the game number of a playoff series. */
  round: number;
  results: Result[];
  tactics: Tactics;
  training: TrainingLevels;
  points: number;
  champion: string | null;
  suspended: Snapshot | null;
}

export function newSeason(
  seed: number,
  team: string,
  difficulty: DifficultyId
): Season {
  return {
    seed,
    team,
    difficulty,
    stage: 'regular',
    round: 0,
    results: [],
    tactics: { ...DEFAULT_TACTICS },
    training: noTraining(),
    points: 2,
    champion: null,
    suspended: null,
  };
}

/** Everyone meets everyone once, by the circle method, in a seeded order. */
export function schedule(seed: number): Array<Array<[string, string]>> {
  const rng = createRng(seed * 31 + 7);
  const ids = TEAMS.map(t => t.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const [fixed, ...rest] = ids;
  const rounds: Array<Array<[string, string]>> = [];
  for (let r = 0; r < ids.length - 1; r++) {
    const ring = [fixed, ...rest.slice(r), ...rest.slice(0, r)];
    const games: Array<[string, string]> = [];
    for (let i = 0; i < ids.length / 2; i++) {
      games.push([ring[i], ring[ids.length - 1 - i]]);
    }
    rounds.push(games);
  }
  return rounds;
}

export interface Row {
  team: string;
  played: number;
  wins: number;
  ties: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export function standings(season: Season): Row[] {
  const rows = new Map<string, Row>(
    TEAMS.map(t => [
      t.id,
      {
        team: t.id,
        played: 0,
        wins: 0,
        ties: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0,
      },
    ])
  );
  for (const r of season.results) {
    if (r.stage !== 'regular') continue;
    for (const [id, mine, theirs] of [
      [r.home, r.homeGoals, r.awayGoals],
      [r.away, r.awayGoals, r.homeGoals],
    ] as const) {
      const row = rows.get(id);
      if (!row) continue;
      row.played++;
      row.goalsFor += mine;
      row.goalsAgainst += theirs;
      if (mine > theirs) {
        row.wins++;
        row.points += 2;
      } else if (mine === theirs) {
        row.ties++;
        row.points += 1;
      } else {
        row.losses++;
        // Losing in overtime is worth something.
        if (r.overtime) row.points += 1;
      }
    }
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.points - a.points ||
      b.wins - a.wins ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      b.goalsFor - a.goalsFor ||
      a.team.localeCompare(b.team)
  );
}

export const placeOf = (season: Season, team: string): number =>
  standings(season).findIndex(r => r.team === team) + 1;

const poisson = (mean: number, rng: () => number): number => {
  const limit = Math.exp(-mean);
  let product = rng();
  let n = 0;
  while (product > limit && n < 12) {
    product *= rng();
    n++;
  }
  return n;
};

/** A computer match settled from the clubs' strengths. */
export function simulateGame(
  home: string,
  away: string,
  rng: () => number,
  decisive: boolean
): { homeGoals: number; awayGoals: number; overtime: boolean } {
  const edge = teamRating(teamById(home)) - teamRating(teamById(away));
  let homeGoals = poisson(2.3 * Math.exp(edge * 0.55), rng);
  let awayGoals = poisson(2.3 * Math.exp(-edge * 0.55), rng);
  let overtime = false;
  if (homeGoals === awayGoals && (decisive || rng() < 0.6)) {
    overtime = true;
    if (rng() < 0.5 + edge * 0.35) homeGoals++;
    else awayGoals++;
  }
  return { homeGoals, awayGoals, overtime };
}

export interface Fixture {
  stage: Exclude<Stage, 'done'>;
  round: number;
  /** The person's opponent. */
  opponent: string;
}

/** The top four, in seed order, once the regular rounds are done. */
export const playoffTeams = (season: Season): string[] =>
  standings(season)
    .slice(0, 4)
    .map(r => r.team);

const semiPairs = (season: Season): Array<[string, string]> => {
  const [a, b, c, d] = playoffTeams(season);
  return [
    [a, d],
    [b, c],
  ];
};

const winnerOf = (r: Result): string =>
  r.homeGoals > r.awayGoals ? r.home : r.away;

export function finalists(season: Season): [string, string] | null {
  const semis = season.results.filter(r => r.stage === 'semi');
  if (semis.length < 2) return null;
  const order = playoffTeams(season);
  const [a, b] = semis.map(winnerOf);
  // The higher seed hosts.
  return order.indexOf(a) <= order.indexOf(b) ? [a, b] : [b, a];
}

export function seriesScore(season: Season): [number, number] {
  const pair = finalists(season);
  if (!pair) return [0, 0];
  const wins: [number, number] = [0, 0];
  for (const r of season.results) {
    if (r.stage === 'final') wins[winnerOf(r) === pair[0] ? 0 : 1]++;
  }
  return wins;
}

/** The person's next match, or null when their season is over. */
export function nextFixture(season: Season): Fixture | null {
  const me = season.team;
  if (season.stage === 'regular') {
    const game = schedule(season.seed)[season.round]?.find(g => g.includes(me));
    if (!game) return null;
    return {
      stage: 'regular',
      round: season.round,
      opponent: game[0] === me ? game[1] : game[0],
    };
  }
  if (season.stage === 'done') return null;
  const pair =
    season.stage === 'semi'
      ? semiPairs(season).find(p => p.includes(me))
      : finalists(season);
  if (!pair || !pair.includes(me)) return null;
  return {
    stage: season.stage,
    round: season.round,
    opponent: pair[0] === me ? pair[1] : pair[0],
  };
}

const gameRng = (season: Season, salt: number) =>
  createRng(season.seed * 977 + salt * 131 + 5);

/** Play on without the person until the season has a champion. */
function finishWithoutPlayer(season: Season): void {
  let guard = 0;
  while (season.stage !== 'done' && guard++ < 8) {
    if (season.stage === 'semi') playSemis(season, null);
    else if (season.stage === 'final') playFinalGame(season, null);
  }
}

function playSemis(season: Season, mine: Result | null): void {
  const rng = gameRng(season, 40);
  for (const [home, away] of semiPairs(season)) {
    if (mine && (mine.home === home || mine.home === away)) {
      season.results.push(mine);
    } else {
      season.results.push({
        stage: 'semi',
        round: 0,
        home,
        away,
        ...simulateGame(home, away, rng, true),
      });
    }
  }
  season.stage = 'final';
  season.round = 0;
}

function playFinalGame(season: Season, mine: Result | null): void {
  const pair = finalists(season)!;
  season.results.push(
    mine ?? {
      stage: 'final',
      round: season.round,
      home: pair[0],
      away: pair[1],
      ...simulateGame(
        pair[0],
        pair[1],
        gameRng(season, 60 + season.round),
        true
      ),
    }
  );
  const [a, b] = seriesScore(season);
  if (a >= FINAL_WINS || b >= FINAL_WINS) {
    season.stage = 'done';
    season.champion = a > b ? pair[0] : pair[1];
  } else {
    season.round++;
  }
}

/**
 * Record the person's result and settle the rest of the round. Returns the
 * training points earned.
 */
export function recordResult(
  season: Season,
  mine: number,
  theirs: number,
  overtime: boolean
): number {
  const fixture = nextFixture(season);
  if (!fixture) return 0;
  const me = season.team;
  const result: Result = {
    stage: fixture.stage,
    round: fixture.round,
    home: me,
    away: fixture.opponent,
    homeGoals: mine,
    awayGoals: theirs,
    overtime,
  };
  const earned = (mine > theirs ? 3 : 1) + (theirs === 0 ? 1 : 0);
  season.points += earned;
  season.suspended = null;

  if (fixture.stage === 'regular') {
    const rng = gameRng(season, season.round);
    for (const [home, away] of schedule(season.seed)[season.round]) {
      if (home === me || away === me) {
        season.results.push(result);
      } else {
        season.results.push({
          stage: 'regular',
          round: season.round,
          home,
          away,
          ...simulateGame(home, away, rng, false),
        });
      }
    }
    season.round++;
    if (season.round >= ROUNDS) {
      season.stage = 'semi';
      season.round = 0;
      if (!playoffTeams(season).includes(me)) finishWithoutPlayer(season);
    }
  } else if (fixture.stage === 'semi') {
    playSemis(season, result);
    if (mine < theirs) finishWithoutPlayer(season);
  } else {
    playFinalGame(season, result);
  }
  return earned;
}
