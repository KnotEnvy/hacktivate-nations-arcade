import type { Difficulty, Assists, Tactics } from '../content/rules';
import type { SkaterProfile, Team } from '../content/teams';
import type { Side } from './rink';

/** What a skater is asked to do this step, by a person or by the computer. */
export interface Command {
  mx: number;
  my: number;
  sprint: boolean;
  shootHeld: boolean;
  shootPressed: boolean;
  passPressed: boolean;
  pokePressed: boolean;
}

export const idleCommand = (): Command => ({
  mx: 0,
  my: 0,
  sprint: false,
  shootHeld: false,
  shootPressed: false,
  passPressed: false,
  pokePressed: false,
});

export interface Skater {
  id: number;
  side: Side;
  /** 0 centre, 1 and 2 wings. */
  slot: number;
  /** Index into the team's six skaters. */
  roster: number;
  profile: SkaterProfile;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  stamina: number;
  stun: number;
  noPickup: number;
  checking: number;
  checkCooldown: number;
  poking: number;
  pokeCooldown: number;
  deking: number;
  /** Seconds the shot has been wound up; negative when not. */
  charge: number;
  braking: number;
  sprinting: boolean;
  stride: number;
  hand: 1 | -1;
  /** False while sitting in the penalty box. */
  active: boolean;
  /** Seconds until the computer thinks again. */
  thinkIn: number;
  plan: Plan;
}

/** What a side with the puck is trying to do. */
export interface SidePlay {
  kind: import('./plays').PlayId;
  /** Seconds before the side thinks of something else. */
  ttl: number;
  /** The half of the ice it runs on: -1 the top, 1 the bottom. */
  wing: 1 | -1;
}

export type PlanKind =
  | 'idle'
  | 'move'
  /** Waiting, stick back, for the pass to fire first time. */
  | 'set'
  | 'carry'
  | 'chase'
  | 'press'
  | 'mark'
  | 'cover';

export interface Plan {
  kind: PlanKind;
  x: number;
  y: number;
  sprint: boolean;
  /** Skater being marked or pressed, or -1. */
  mark: number;
  /** Seconds the carrier still waits before it may pass or shoot. */
  patience: number;
  /** Charge the computer releases its shot at; negative when not shooting. */
  fire: number;
}

export interface Goalie {
  side: Side;
  x: number;
  y: number;
  vy: number;
  /** How far the pads are thrown to one side, -1 to 1. */
  reach: number;
  /** Seconds until the current shot is read. */
  reading: number;
  targetY: number;
  /** Seconds left holding a caught puck. */
  holding: number;
}

export interface Shot {
  shooter: number;
  side: Side;
  /** 0 to 1. */
  power: number;
  oneTimer: boolean;
  /** Seconds since it was taken. */
  age: number;
  /** Set once it has counted as a shot on goal. */
  counted: boolean;
}

export interface Puck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Skater carrying it, or -1. */
  owner: number;
  /** Goalie holding it, or -1. */
  keeper: -1 | Side;
  /** Last and previous skaters of one side to touch it, for goals and assists. */
  touches: number[];
  lastSide: Side;
  shot: Shot | null;
  /** Intended receiver of a pass in flight, or -1. */
  passTo: number;
}

export interface Penalty {
  skater: number;
  side: Side;
  left: number;
  reason: PenaltyReason;
}

export type PenaltyReason =
  | 'Tripping'
  | 'Boarding'
  | 'Interference'
  | 'Slashing';

export type Phase = 'faceoff' | 'play' | 'goal' | 'break' | 'over';

export interface Faceoff {
  x: number;
  y: number;
  /** Seconds until the puck drops. */
  in: number;
  /** When each side committed to the draw, in seconds before the drop. */
  press: [number | null, number | null];
}

export interface GoalRecord {
  side: Side;
  scorer: number;
  scorerName: string;
  number: number;
  assistName: string | null;
  period: number;
  clock: number;
  oneTimer: boolean;
  powerPlay: boolean;
}

export type MatchEvent =
  | { type: 'pass'; x: number; y: number; to: number; side: Side }
  | {
      type: 'shot';
      x: number;
      y: number;
      power: number;
      oneTimer: boolean;
      side: Side;
    }
  | { type: 'pickup'; x: number; y: number; skater: number }
  | { type: 'board'; x: number; y: number; speed: number }
  | { type: 'post'; x: number; y: number }
  | { type: 'save'; x: number; y: number; side: Side; held: boolean }
  | { type: 'block'; x: number; y: number }
  | { type: 'tip'; x: number; y: number }
  | { type: 'check'; x: number; y: number; power: number; hitter: number }
  | { type: 'poke'; x: number; y: number; won: boolean }
  | { type: 'spray'; x: number; y: number; dx: number; dy: number }
  | { type: 'penalty'; skater: number; reason: PenaltyReason }
  | { type: 'whistle' }
  | { type: 'faceoff'; x: number; y: number }
  | { type: 'drop'; winner: Side; clean: boolean }
  | { type: 'goal'; goal: GoalRecord }
  | { type: 'change'; side: Side }
  | { type: 'periodEnd'; period: number }
  | { type: 'roused' }
  | { type: 'end' };

export interface SideStats {
  shots: number;
  saves: number;
  hits: number;
  powerPlayGoals: number;
  oneTimerGoals: number;
  faceoffWins: number;
  penalties: number;
  /** Seconds the puck was carried. */
  possession: number;
}

export interface TeamSide {
  team: Team;
  tactics: Tactics;
  /** Stamina of all six skaters, on the ice or on the bench. */
  stamina: number[];
  /** 0 or 1: which line of three is out. */
  line: number;
  /** Extra rating points from training. */
  boost: {
    skating: number;
    shooting: number;
    passing: number;
    checking: number;
    goalie: number;
    stamina: number;
  };
}

export interface MatchConfig {
  home: Team;
  away: Team;
  difficulty: Difficulty;
  assists: Assists;
  periodSeconds: number;
  /** Playoff games play sudden death until someone scores. */
  suddenDeath: boolean;
  tactics: [Tactics, Tactics];
  training: TeamSide['boost'] | null;
  /** True when a person plays the home side. */
  human: boolean;
  seed: number;
}

export interface Match {
  config: MatchConfig;
  /** 0 to 1: how far the computer has raised its game to the person's lead. */
  surge: number;
  plays: [SidePlay | null, SidePlay | null];
  /** The difficulty as it is being played right now. */
  tuning: Difficulty;
  teams: [TeamSide, TeamSide];
  skaters: Skater[];
  goalies: [Goalie, Goalie];
  puck: Puck;
  score: [number, number];
  stats: [SideStats, SideStats];
  goals: GoalRecord[];
  /** 1 to 3, then 4 and up for overtime. */
  period: number;
  clock: number;
  phase: Phase;
  phaseTime: number;
  faceoff: Faceoff;
  penalties: Penalty[];
  events: MatchEvent[];
  /** Skater the person is driving, or -1. */
  controlled: number;
  /** Seconds since control last moved. */
  sinceSwitch: number;
  /** Seconds since the person asked for a particular skater. */
  sinceManual: number;
  /** Seconds a held or buffered shot still counts as a one-timer. */
  oneTimerBuffer: number;
  /** Seconds since the person's skater took a pass. */
  sincePassCatch: number;
  /** Seconds the puck has been loose and nearly still. */
  stuck: number;
  rng: () => number;
  time: number;
}
