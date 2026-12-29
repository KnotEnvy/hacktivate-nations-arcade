import { applyRoll, isSplit, maxPossible, newGame, postedScore, scoreSheet, type LaneState } from '../logic/scoring';
import { createRng } from '@/games/shared/fx/juice';

/** How many ways each number of further points can be scored from `state`. */
function outcomes(state: LaneState, memo: Map<string, Map<number, bigint>>): Map<number, bigint> {
  const key = `${state.frame},${state.ball},${state.standing},${+state.fresh},${state.next},${state.after},${+state.tenthStrike}`;
  let found = memo.get(key);
  if (found) return found;
  found = new Map();
  if (state.frame >= 10) {
    found.set(0, BigInt(1));
  } else {
    for (let pins = 0; pins <= state.standing; pins++) {
      const roll = applyRoll(state, pins);
      for (const [rest, ways] of outcomes(roll.state, memo)) {
        const total = rest + roll.points;
        found.set(total, (found.get(total) ?? BigInt(0)) + ways);
      }
    }
  }
  memo.set(key, found);
  return found;
}

const play = (rolls: number[]) => {
  let state = newGame();
  let total = 0;
  const flags: string[] = [];
  for (const pins of rolls) {
    const roll = applyRoll(state, pins);
    total += roll.points;
    flags.push(roll.strike ? 'X' : roll.spare ? '/' : '.');
    state = roll.state;
  }
  return { state, total, flags };
};

/** The board and the running game must tell the same story. */
function expectAgreement(rolls: number[]): void {
  const { state, total, flags } = play(rolls);
  const frames = scoreSheet(rolls);
  expect(state.frame).toBe(10);
  expect(frames[9].total).toBe(total);
  expect(postedScore(frames)).toBe(total);
  const marks = frames.flatMap(f => f.marks).map(m => (m === 'X' || m === '/' ? m : '.'));
  expect(marks).toEqual(flags);
}

describe('ten-pin scoring', () => {
  it('matches the known distribution of every possible game', () => {
    const all = outcomes(newGame(), new Map());
    let games = BigInt(0);
    for (const ways of all.values()) games += ways;
    expect(games).toBe(BigInt('5726805883325784576'));
    expect(all.get(300)).toBe(BigInt(1));
    expect(all.get(0)).toBe(BigInt(1));
    expect(all.get(77)).toBe(BigInt('172542309343731946'));
    expect(Math.max(...all.keys())).toBe(300);
    expect(all.size).toBe(301);
  });

  it('agrees with the board for every possible tenth frame', () => {
    const lead = new Array(18).fill(0);
    let tenths = 0;
    const walk = (rolls: number[], state: LaneState) => {
      if (state.frame === 10) {
        expectAgreement([...lead, ...rolls]);
        tenths++;
        return;
      }
      for (let pins = 0; pins <= state.standing; pins++) walk([...rolls, pins], applyRoll(state, pins).state);
    };
    walk([], play(lead).state);
    expect(tenths).toBe(241);
  });

  it('agrees with the board over thousands of random games', () => {
    const rng = createRng(12);
    for (let game = 0; game < 1500; game++) {
      let state = newGame();
      const rolls: number[] = [];
      while (state.frame < 10) {
        const pins = rng() < 0.35 ? state.standing : Math.floor(rng() * (state.standing + 1));
        rolls.push(pins);
        state = applyRoll(state, pins).state;
      }
      expectAgreement(rolls);
    }
  });

  it('holds a frame open until its bonus balls arrive', () => {
    expect(scoreSheet([10])[0].total).toBeNull();
    expect(scoreSheet([10, 3])[0].total).toBeNull();
    expect(scoreSheet([10, 3, 4])[0].total).toBe(17);
    expect(scoreSheet([6, 4])[0].total).toBeNull();
    expect(scoreSheet([6, 4, 5])[0].total).toBe(15);
    expect(maxPossible([])).toBe(300);
    expect(maxPossible([9, 0])).toBe(279);
  });

  it('leaves a partial rack for the third ball of the tenth', () => {
    const afterStrike = play([...new Array(18).fill(0), 10, 4]).state;
    expect(afterStrike.standing).toBe(6);
    expect(() => applyRoll(afterStrike, 7)).toThrow();
  });

  it('marks clearing a stood-up rack of ten after a miss as a spare', () => {
    const { flags } = play([...new Array(18).fill(0), 10, 0, 10]);
    expect(flags.slice(-3)).toEqual(['X', '.', '/']);
  });

  it.each([
    [[7, 10], true],
    [[3, 10], true],
    [[2, 7], true],
    [[4, 5], true],
    [[5, 6], true],
    [[7, 9], true],
    [[2, 8], false],
    [[4, 7], false],
    [[3, 6, 10], false],
    [[2, 4, 5, 8], false],
    [[1, 2, 10], false],
    [[7], false],
  ])('reads %j as split: %s', (pins, split) => {
    expect(isSplit(pins)).toBe(split);
  });
});
