// Set plays and club temperament: what a side does with the puck once it has
// it, and how hard it goes at yours. This is what makes clubs feel different.

import type { TeamStyle } from '../content/teams';
import { attackDir, CY, targetGoalX, type Side } from './rink';
import type { Match, SidePlay } from './types';

export type PlayId =
  | 'cycle'
  | 'crash'
  | 'screen'
  | 'oneTimer'
  | 'point'
  | 'rush';

export interface Traits {
  /** How often each play is called. */
  book: Partial<Record<PlayId, number>>;
  /** Added to shooting range, and to how good a look must be. */
  range: number;
  need: number;
  /** Eagerness to move the puck: lowers what a pass has to beat. */
  pass: number;
  /** Multiply body checks and poke checks. */
  hit: number;
  poke: number;
  /** Sends a man up the ice for the long pass out. */
  stretch: boolean;
}

export const TRAITS: Record<TeamStyle, Traits> = {
  possession: {
    book: { cycle: 6, oneTimer: 3, screen: 1 },
    range: -35,
    need: 0.1,
    pass: 0.18,
    hit: 0.6,
    poke: 1.2,
    stretch: false,
  },
  bruisers: {
    book: { crash: 5, screen: 3, cycle: 2 },
    range: 0,
    need: 0,
    pass: -0.02,
    hit: 2.4,
    poke: 0.6,
    stretch: false,
  },
  speed: {
    book: { rush: 6, oneTimer: 2, crash: 1 },
    range: 0,
    need: -0.03,
    pass: 0.06,
    hit: 0.4,
    poke: 1.2,
    stretch: true,
  },
  trap: {
    book: { rush: 3, cycle: 3, point: 1 },
    range: -20,
    need: 0.06,
    pass: 0.02,
    hit: 1,
    poke: 1.5,
    stretch: true,
  },
  gunners: {
    book: { point: 5, screen: 3, crash: 2 },
    range: 60,
    need: -0.14,
    pass: 0,
    hit: 1,
    poke: 0.7,
    stretch: false,
  },
  snipers: {
    book: { oneTimer: 7, screen: 2, cycle: 1 },
    range: 15,
    need: 0.08,
    pass: 0.14,
    hit: 0.7,
    poke: 1,
    stretch: false,
  },
  forecheck: {
    book: { crash: 4, cycle: 3, point: 1 },
    range: 0,
    need: -0.03,
    pass: 0.04,
    hit: 1.4,
    poke: 1.6,
    stretch: false,
  },
  balanced: {
    book: { cycle: 1, crash: 1, screen: 1, oneTimer: 1, point: 1, rush: 1 },
    range: 0,
    need: 0,
    pass: 0.04,
    hit: 1,
    poke: 1,
    stretch: false,
  },
};

export const traitsOf = (m: Match, side: Side): Traits =>
  TRAITS[m.teams[side].team.style];

function call(m: Match, side: Side): PlayId {
  const { book } = traitsOf(m, side);
  const { attack } = m.teams[side].tactics;
  const weight = (id: PlayId): number => {
    const base = book[id] ?? 0;
    // The bench's instructions lean on the book.
    const shoot = id === 'crash' || id === 'screen' || id === 'point';
    const work = id === 'cycle' || id === 'oneTimer';
    if (attack === 'shoot' && shoot) return base * 2 + 1;
    if (attack === 'patient' && work) return base * 2 + 1;
    return base;
  };
  const ids: PlayId[] = [
    'cycle',
    'crash',
    'screen',
    'oneTimer',
    'point',
    'rush',
  ];
  let roll = m.rng() * ids.reduce((sum, id) => sum + weight(id), 0);
  for (const id of ids) {
    roll -= weight(id);
    if (roll < 0) return id;
  }
  return 'cycle';
}

/** The side with the puck on a stick, or on its way to one of theirs. */
function holder(m: Match): { side: Side; y: number } | null {
  const { puck } = m;
  const id = puck.owner >= 0 ? puck.owner : puck.passTo;
  if (id < 0) return null;
  const s = m.skaters[id];
  return { side: s.side, y: s.y };
}

/** Keep each side's play current. */
export function stepPlays(m: Match, dt: number): void {
  const has = holder(m);
  for (const side of [0, 1] as const) {
    if (has && has.side !== side) {
      m.plays[side] = null;
      continue;
    }
    const play = m.plays[side];
    if (play) play.ttl -= dt;
    // A shot or a rebound in the air keeps the play that made it.
    if (!has) continue;
    if (!play || play.ttl <= 0) {
      m.plays[side] = {
        kind: call(m, side),
        ttl: 2.6 + m.rng() * 1.8,
        wing: has.y >= CY ? 1 : -1,
      };
    }
  }
}

export interface Spot {
  x: number;
  y: number;
}

export interface PlaySpots {
  /** Where the man going to the dangerous place goes. */
  net: Spot;
  /** Where the other one offers an outlet. */
  help: Spot;
  /** Where the carrier takes it. */
  carry: Spot;
}

export function playSpots(m: Match, side: Side, play: SidePlay): PlaySpots {
  const dir = attackDir(side);
  const gx = targetGoalX(side);
  const goalie = m.goalies[side === 0 ? 1 : 0];
  const w = play.wing;
  const at = (back: number, across: number): Spot => ({
    x: gx - dir * back,
    y: CY + w * across,
  });
  // Right on the keeper's toes, where he cannot see round him.
  const screen = { x: goalie.x - dir * 24, y: goalie.y };
  switch (play.kind) {
    case 'cycle':
      return { net: at(34, 12), help: at(170, 110), carry: at(44, 148) };
    case 'crash':
      return { net: at(32, -8), help: at(128, -118), carry: at(118, 62) };
    case 'screen':
      return { net: screen, help: at(196, -64), carry: at(148, 44) };
    case 'oneTimer':
      return { net: at(104, -94), help: at(222, 14), carry: at(122, 84) };
    case 'point':
      return { net: screen, help: at(214, -28), carry: at(72, 128) };
    case 'rush':
      return { net: at(66, -66), help: at(188, 122), carry: at(108, 36) };
  }
}
