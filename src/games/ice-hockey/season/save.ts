// The account save. The parser rebuilds a whole, valid state from anything it
// is given: older shapes, hand edits or half a file.

import { GameSave } from '@/games/shared/save/GameSave';
import {
  DEFAULT_ASSISTS,
  DEFAULT_TACTICS,
  isAttack,
  isDifficultyId,
  isForecheck,
  isRotation,
  MAX_TRAINING_LEVEL,
  noTraining,
  TRAINING,
  type Assists,
  type CameraChoice,
  type DifficultyId,
  type PeriodChoice,
} from '../content/rules';
import { isTeamId, TEAMS } from '../content/teams';
import {
  ROUNDS,
  type Result,
  type Season,
  type Snapshot,
  type Stage,
} from './season';

export interface Settings {
  assists: Assists;
  length: PeriodChoice;
  camera: CameraChoice;
  difficulty: DifficultyId;
  team: string;
}

export interface Career {
  seasons: number;
  titles: number;
  wins: number;
  losses: number;
  ties: number;
  goals: number;
  shootoutWins: number;
}

export type HintId =
  | 'move'
  | 'pass'
  | 'shoot'
  | 'defend'
  | 'onetimer'
  | 'faceoff'
  | 'sprint';

export interface Profile {
  v: 1;
  settings: Settings;
  season: Season | null;
  career: Career;
  /** Times each league fixture or friendly pairing has paid out. */
  paid: Record<string, number>;
  /** Times each action has been done, to retire its hint. */
  hints: Partial<Record<HintId, number>>;
  /** Seeds league schedules; moves on only when a season is completed. */
  seasonSeed: number;
}

const HINT_IDS: readonly HintId[] = [
  'move',
  'pass',
  'shoot',
  'defend',
  'onetimer',
  'faceoff',
  'sprint',
];

type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : {};

const int = (v: unknown, fallback: number, min = 0, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.max(min, Math.min(max, Math.floor(v)))
    : fallback;

const bool = (v: unknown, fallback: boolean): boolean =>
  typeof v === 'boolean' ? v : fallback;

function parseSettings(raw: unknown): Settings {
  const s = bag(raw);
  const a = bag(s.assists);
  return {
    assists: {
      passAim: bool(a.passAim, DEFAULT_ASSISTS.passAim),
      shotAim: bool(a.shotAim, DEFAULT_ASSISTS.shotAim),
      slowPuck: bool(a.slowPuck, DEFAULT_ASSISTS.slowPuck),
    },
    length: s.length === 'short' || s.length === 'long' ? s.length : 'normal',
    camera: s.camera === 'rink' || s.camera === 'close' ? s.camera : 'auto',
    difficulty: isDifficultyId(s.difficulty) ? s.difficulty : 'rookie',
    team: isTeamId(s.team) ? s.team : TEAMS[0].id,
  };
}

const pair = (v: unknown, max: number): [number, number] => {
  const list = Array.isArray(v) ? v : [];
  return [int(list[0], 0, 0, max), int(list[1], 0, 0, max)];
};

function parseSnapshot(raw: unknown): Snapshot | null {
  const s = bag(raw);
  if (!Array.isArray(s.score)) return null;
  const stamina = Array.isArray(s.stamina) ? s.stamina : [];
  const legs = (list: unknown) =>
    Array.from({ length: 6 }, (_, i) =>
      int(Array.isArray(list) ? list[i] : null, 100, 0, 100)
    );
  return {
    score: pair(s.score, 99),
    shots: pair(s.shots, 999),
    saves: pair(s.saves, 999),
    hits: pair(s.hits, 999),
    period: int(s.period, 1, 1, 30),
    clock:
      typeof s.clock === 'number' && Number.isFinite(s.clock)
        ? Math.max(1, Math.min(120, s.clock))
        : 30,
    stamina: [legs(stamina[0]), legs(stamina[1])],
    lines: pair(s.lines, 1),
    penalties: (Array.isArray(s.penalties) ? s.penalties : [])
      .slice(0, 2)
      .map(bag)
      .map(p => ({
        side: (p.side === 1 ? 1 : 0) as 0 | 1,
        slot: int(p.slot, 0, 0, 2),
        left: int(p.left, 10, 1, 60),
      })),
    goals: (Array.isArray(s.goals) ? s.goals : [])
      .slice(0, 99)
      .map(bag)
      .map(g => ({
        side: (g.side === 1 ? 1 : 0) as 0 | 1,
        roster: int(g.roster, 0, 0, 5),
        oneTimer: bool(g.oneTimer, false),
        powerPlay: bool(g.powerPlay, false),
      })),
    seed: int(s.seed, 1),
  };
}

const STAGES: readonly Stage[] = ['regular', 'semi', 'final', 'done'];

function parseResult(raw: unknown): Result | null {
  const r = bag(raw);
  if (!isTeamId(r.home) || !isTeamId(r.away) || r.home === r.away) return null;
  const stage = r.stage === 'semi' || r.stage === 'final' ? r.stage : 'regular';
  return {
    stage,
    round: int(r.round, 0, 0, 20),
    home: r.home,
    away: r.away,
    homeGoals: int(r.homeGoals, 0, 0, 99),
    awayGoals: int(r.awayGoals, 0, 0, 99),
    overtime: bool(r.overtime, false),
  };
}

function parseSeason(raw: unknown): Season | null {
  const s = bag(raw);
  if (!isTeamId(s.team) || !isDifficultyId(s.difficulty)) return null;
  const stage = STAGES.includes(s.stage as Stage)
    ? (s.stage as Stage)
    : 'regular';
  const t = bag(s.tactics);
  const levels = noTraining();
  const trained = bag(s.training);
  for (const track of TRAINING) {
    levels[track.id] = int(trained[track.id], 0, 0, MAX_TRAINING_LEVEL);
  }
  const results = (Array.isArray(s.results) ? s.results : [])
    .slice(0, 60)
    .map(parseResult)
    .filter((r): r is Result => r !== null);
  const round = int(s.round, 0, 0, stage === 'regular' ? ROUNDS - 1 : 4);
  // A playoff without its earlier rounds cannot be rebuilt.
  const regular = results.filter(r => r.stage === 'regular').length;
  const semis = results.filter(r => r.stage === 'semi').length;
  if (
    (stage !== 'regular' && regular < ROUNDS * 4) ||
    (stage === 'final' && semis < 2)
  ) {
    return null;
  }
  return {
    seed: int(s.seed, 1),
    team: s.team,
    difficulty: s.difficulty,
    stage,
    round,
    results,
    tactics: {
      forecheck: isForecheck(t.forecheck)
        ? t.forecheck
        : DEFAULT_TACTICS.forecheck,
      attack: isAttack(t.attack) ? t.attack : DEFAULT_TACTICS.attack,
      rotation: isRotation(t.rotation) ? t.rotation : DEFAULT_TACTICS.rotation,
    },
    training: levels,
    points: int(s.points, 0, 0, 99),
    champion: isTeamId(s.champion) ? s.champion : null,
    suspended: parseSnapshot(s.suspended),
  };
}

export function parseProfile(raw: unknown): Profile {
  const p = bag(raw);
  const c = bag(p.career);
  const paid: Record<string, number> = {};
  for (const [key, value] of Object.entries(bag(p.paid)).slice(-300)) {
    if (key.length < 48) paid[key] = int(value, 0, 0, 999);
  }
  const hints: Profile['hints'] = {};
  const seen = bag(p.hints);
  for (const id of HINT_IDS) {
    if (seen[id] !== undefined) hints[id] = int(seen[id], 0, 0, 99);
  }
  return {
    v: 1,
    settings: parseSettings(p.settings),
    season: parseSeason(p.season),
    career: {
      seasons: int(c.seasons, 0),
      titles: int(c.titles, 0),
      wins: int(c.wins, 0),
      losses: int(c.losses, 0),
      ties: int(c.ties, 0),
      goals: int(c.goals, 0),
      shootoutWins: int(c.shootoutWins, 0),
    },
    paid,
    hints,
    seasonSeed: int(p.seasonSeed, 1, 1),
  };
}

export const profileStore = new GameSave<Profile>('ice-hockey', parseProfile);
