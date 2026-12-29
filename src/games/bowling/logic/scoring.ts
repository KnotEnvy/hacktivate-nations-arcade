// Ten-pin rules as pure functions.
//
// `applyRoll` is the running game: how many pins are up, whether the deck is
// re-racked and what a ball is worth with its bonuses. `scoreSheet` turns the
// same list of balls into the marks and running totals on the board.

export interface LaneState {
  /** 0..9, and 10 once the game is over. */
  frame: number;
  /** Ball within the frame: 0, 1 or (tenth only) 2. */
  ball: number;
  /** Pins standing before the next ball. */
  standing: number;
  /** The next ball is the first at a full rack, so clearing it is a strike. */
  fresh: boolean;
  /** Extra times the next ball counts (earlier strikes and spares). */
  next: number;
  /** Extra times the ball after that counts. */
  after: number;
  /** Tenth frame: the first ball was a strike. */
  tenthStrike: boolean;
}

export interface RollOutcome {
  state: LaneState;
  /** What this ball adds to the final score, bonuses included. */
  points: number;
  strike: boolean;
  spare: boolean;
  /** The pinsetter puts up a full rack before the next ball. */
  rerack: boolean;
  frameOver: boolean;
  gameOver: boolean;
}

export const newGame = (): LaneState => ({
  frame: 0,
  ball: 0,
  standing: 10,
  fresh: true,
  next: 0,
  after: 0,
  tenthStrike: false,
});

export function applyRoll(s: LaneState, pins: number): RollOutcome {
  if (s.frame >= 10) throw new Error('The game is over');
  if (!Number.isInteger(pins) || pins < 0 || pins > s.standing) {
    throw new Error(`Cannot knock ${pins} of ${s.standing} pins`);
  }
  const points = pins * (1 + s.next);
  const state: LaneState = { ...s, next: s.after, after: 0 };
  const clearsRack = pins === s.standing;
  let strike = false;
  let spare = false;
  let rerack = false;
  let frameOver = false;

  if (s.frame < 9) {
    if (s.ball === 0 && clearsRack) {
      strike = true;
      state.next += 1;
      state.after += 1;
      frameOver = true;
    } else if (s.ball === 0) {
      state.ball = 1;
      state.standing = s.standing - pins;
    } else {
      spare = clearsRack;
      if (spare) state.next += 1;
      frameOver = true;
    }
    if (frameOver) {
      state.frame = s.frame + 1;
      state.ball = 0;
      state.standing = 10;
      rerack = true;
    }
  } else {
    // Tenth frame: fill balls count once each; they earn no new bonus.
    strike = clearsRack && s.fresh;
    spare = clearsRack && !strike;
    if (s.ball === 0) {
      state.ball = 1;
      state.tenthStrike = strike;
      rerack = clearsRack;
      state.standing = clearsRack ? 10 : s.standing - pins;
    } else if (s.ball === 1 && (s.tenthStrike || clearsRack)) {
      state.ball = 2;
      rerack = clearsRack;
      state.standing = clearsRack ? 10 : s.standing - pins;
    } else {
      frameOver = true;
      state.frame = 10;
      state.standing = 0;
    }
  }
  state.fresh = rerack;
  return { state, points, strike, spare, rerack, frameOver, gameOver: state.frame >= 10 };
}

export interface Frame {
  /** Pins felled by each ball so far. */
  rolls: number[];
  /** 'X', '/', '-' or a digit, one per ball. */
  marks: string[];
  /** Running total once every bonus ball has been thrown, else null. */
  total: number | null;
  strike: boolean;
  spare: boolean;
}

const mark = (pins: number): string => (pins === 0 ? '-' : String(pins));

/** The board: ten frames from the balls thrown so far. */
export function scoreSheet(rolls: readonly number[]): Frame[] {
  const frames: Frame[] = [];
  let at = 0;
  let running: number | null = 0;
  for (let f = 0; f < 10; f++) {
    const frame: Frame = { rolls: [], marks: [], total: null, strike: false, spare: false };
    frames.push(frame);
    const a = rolls[at];
    if (a === undefined) {
      running = null;
      continue;
    }
    let value: number | null = null;
    if (f < 9) {
      if (a === 10) {
        frame.strike = true;
        frame.rolls = [10];
        frame.marks = ['X'];
        if (rolls[at + 2] !== undefined) value = 10 + rolls[at + 1] + rolls[at + 2];
        at += 1;
      } else {
        const b = rolls[at + 1];
        frame.rolls = [a];
        frame.marks = [mark(a)];
        if (b !== undefined) {
          frame.rolls.push(b);
          frame.spare = a + b === 10;
          frame.marks.push(frame.spare ? '/' : mark(b));
          if (!frame.spare) value = a + b;
          else if (rolls[at + 2] !== undefined) value = 10 + rolls[at + 2];
        }
        at += 2;
      }
    } else {
      const b = rolls[at + 1];
      const c = rolls[at + 2];
      frame.strike = a === 10;
      frame.spare = !frame.strike && b !== undefined && a + b === 10;
      frame.rolls = [a, b, c].filter((r): r is number => r !== undefined);
      frame.marks.push(a === 10 ? 'X' : mark(a));
      if (b !== undefined) {
        frame.marks.push(frame.strike ? (b === 10 ? 'X' : mark(b)) : frame.spare ? '/' : mark(b));
      }
      if (c !== undefined) {
        let third: string;
        if (frame.strike && b !== 10) third = b + c === 10 ? '/' : mark(c);
        else third = c === 10 ? 'X' : mark(c);
        frame.marks.push(third);
      }
      const needsThree = frame.strike || frame.spare;
      if (needsThree ? c !== undefined : b !== undefined) value = a + b + (needsThree ? c : 0);
    }
    if (running !== null && value !== null) {
      running += value;
      frame.total = running;
    } else {
      running = null;
    }
  }
  return frames;
}

/** The last posted total: what the board shows as the score. */
export function postedScore(frames: readonly Frame[]): number {
  let score = 0;
  for (const frame of frames) if (frame.total !== null) score = frame.total;
  return score;
}

/** Pins felled so far plus bonuses already earned: the live count. */
export function liveScore(rolls: readonly number[]): number {
  let state = newGame();
  let sum = 0;
  for (const pins of rolls) {
    const out = applyRoll(state, pins);
    sum += out.points;
    state = out.state;
  }
  return sum;
}

/** The most this game can still reach by striking out. */
export function maxPossible(rolls: readonly number[]): number {
  let state = newGame();
  let sum = 0;
  for (const pins of rolls) {
    const out = applyRoll(state, pins);
    sum += out.points;
    state = out.state;
  }
  while (state.frame < 10) {
    const out = applyRoll(state, state.standing);
    sum += out.points;
    state = out.state;
  }
  return sum;
}

// ------------------------------------------------------------- splits ----

/** Pins are numbered 1..10; this is each one's lateral column. */
const COLUMN = [0, 0, -1, 1, -2, 0, 2, -3, -1, 1, 3];

/**
 * A split: head pin down after the first ball and a gap across what is left
 * (a pin down between, or directly ahead of, standing pins).
 */
export function isSplit(standing: readonly number[]): boolean {
  if (standing.length < 2 || standing.includes(1)) return false;
  const columns = [...new Set(standing.map(p => COLUMN[p]))].sort((a, b) => a - b);
  return columns.some((c, i) => i > 0 && c - columns[i - 1] > 1);
}

const NAMES: Record<string, string> = {
  '7-10': '7-10 split',
  '4-6': '4-6 split',
  '2-7': 'Baby split',
  '3-10': 'Baby split',
  '4-6-7-10': 'Big Four',
  '4-6-7-9-10': 'Greek Church',
  '4-6-7-8-10': 'Greek Church',
  '5-7-10': 'Lily',
  '8-10': 'Cincinnati',
  '7-9': 'Cincinnati',
};

export function splitName(standing: readonly number[]): string | null {
  if (!isSplit(standing)) return null;
  const key = [...standing].sort((a, b) => a - b).join('-');
  return NAMES[key] ?? `${key} split`;
}
