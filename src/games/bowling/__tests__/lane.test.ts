import { createRng } from '@/games/shared/fx/juice';
import { TRICKS } from '../content/tricks';
import { RIVALS, type Rival } from '../content/rivals';
import { bowl, newMatch, finalScore } from '../logic/match';
import { OilLane, PATTERNS } from '../logic/oil';
import { ALL_PINS, rack, simulate } from '../logic/physics';
import { ballUnlocked, parseSave, bowlSave } from '../logic/save';
import { boardX } from '../logic/boards';
import { scoreSheet } from '../logic/scoring';
import { RivalTurn } from '../state/rivalTurn';

const house = () => new OilLane(PATTERNS.house);
const straight = { stance: 0, target: 0, hook: 0, power: 0.6 };

// Each found by search, using only boards and hook steps a player can set.
const SOLUTIONS = [
  { ball: 'house', stance: 36, target: 25, hook: 3, power: 1 },
  { ball: 'house', stance: 35, target: 32, hook: 2, power: 0.65 },
  { ball: 'owl', stance: 14, target: 14, hook: 3, power: 0.9 },
  { ball: 'spare', stance: 13, target: 17, hook: -4, power: 0.7 },
  { ball: 'spare', stance: 27, target: 26, hook: 1, power: 0.45 },
  { ball: 'spare', stance: 36, target: 31, hook: -4, power: 0.5 },
  { ball: 'owl', stance: 5, target: 3, hook: 2, power: 0.7 },
  { ball: 'owl', stance: 16, target: 9, hook: 4, power: 0.55 },
  { ball: 'spare', stance: 37, target: 34, hook: 2, power: 0.95 },
  { ball: 'spare', stance: 8, target: 12, hook: 4, power: 0.4 },
  { ball: 'owl', stance: 34, target: 30, hook: 0, power: 0.7 },
  { ball: 'spare', stance: 10, target: 14, hook: -4, power: 0.85 },
] as const;

describe('the lane', () => {
  it('rolls the same ball the same way twice', () => {
    const a = simulate(straight, 'house', rack(ALL_PINS), house());
    const b = simulate(straight, 'house', rack(ALL_PINS), house());
    expect(a.felled).toEqual(b.felled);
    expect(a.felled.length).toBeGreaterThan(0);
  });

  it('hooks the way it was spun, and plastic barely at all', () => {
    const at = (hook: number, ball: 'house' | 'spare') => simulate({ ...straight, hook }, ball, [], house()).ball.x;
    expect(at(4, 'house')).toBeLessThan(at(0, 'house') - 8);
    expect(at(-4, 'house')).toBeGreaterThan(8);
    expect(Math.abs(at(4, 'spare'))).toBeLessThan(Math.abs(at(4, 'house')) / 3);
  });

  it('fells nothing from the gutter', () => {
    const shot = simulate({ stance: 17, target: 24, hook: 0, power: 0.6 }, 'house', rack(ALL_PINS), house());
    expect(shot.gutter).toBe(true);
    expect(shot.felled).toEqual([]);
  });

  it('strips oil from the track a ball takes', () => {
    const lane = house();
    const before = lane.at(0, 200);
    lane.wear([{ x: 0, z: 200 }], 0.1);
    expect(lane.at(0, 200)).toBeCloseTo(before - 0.1);
  });

  it('can clear every trick shot with settings the player has', () => {
    expect(SOLUTIONS).toHaveLength(TRICKS.length);
    TRICKS.forEach((trick, i) => {
      const s = SOLUTIONS[i];
      const shot = simulate(
        { stance: boardX(s.stance), target: boardX(s.target), hook: s.hook, power: s.power },
        s.ball,
        rack(trick.pins),
        house(),
        trick.posts
      );
      expect([trick.name, shot.standing]).toEqual([trick.name, []]);
    });
  });
});

describe('a match', () => {
  it('pays and counts a perfect game', () => {
    const match = newMatch();
    for (let i = 0; i < 12; i++) bowl(match, [], false);
    expect(finalScore(match.rolls)).toBe(300);
    expect(match.tally).toMatchObject({ strikes: 12, maxStreak: 12, cleanFrames: 10, spares: 0 });
    // 10 a strike, 25 for the turkey, 15 for each one after it.
    expect(match.pickups).toBe(120 + 25 + 9 * 15);
  });

  it('notices a split and its conversion', () => {
    const match = newMatch();
    expect(bowl(match, [7, 10], false).kind).toBe('split');
    const spare = bowl(match, [], false);
    expect(spare.detail).toBe('SPLIT CONVERTED');
    expect(match.tally).toMatchObject({ spares: 1, splitsConverted: 1, cleanFrames: 1 });
  });

  it('does not call a second ball a split, and counts gutters', () => {
    const match = newMatch();
    expect(bowl(match, ALL_PINS, true).kind).toBe('gutter');
    expect(bowl(match, [7, 10], false).kind).toBe('pins');
    expect(match.tally.gutterBalls).toBe(1);
  });
});

describe('a rival on the other lane', () => {
  const frames = (rival: Rival, seed: number, watched: boolean): number[] => {
    const turn = new RivalTurn(createRng(seed));
    const match = newMatch();
    turn.open(rival);
    while (match.rivalState.frame < 10) {
      turn.begin(match);
      if (watched) for (let i = 0; i < 3000 && turn.step !== 'done'; i++) turn.update(1 / 30, match);
      else turn.finish(match);
    }
    return match.rivalRolls;
  };

  it('bowls a whole legal game with real balls, whoever they are', () => {
    for (const rival of RIVALS) {
      const rolls = frames(rival, 5, false);
      const sheet = scoreSheet(rolls);
      expect([rival.short, sheet.length, finalScore(rolls) > 60]).toEqual([rival.short, 10, true]);
      expect(rolls.every(pins => pins >= 0 && pins <= 10)).toBe(true);
    }
  });

  it('scores the same whether you watch or skip', () => {
    expect(frames(RIVALS[2], 9, true)).toEqual(frames(RIVALS[2], 9, false));
  });
});

describe('the save', () => {
  it('survives damage', () => {
    for (const raw of [null, 7, 'x', [], { beaten: -4, trickStars: 'no', ball: 'crown', bestByRival: [1e9] }]) {
      const save = parseSave(raw);
      expect(save.beaten).toBe(0);
      expect(save.ball).toBe('house');
      expect(save.trickStars).toHaveLength(TRICKS.length);
      expect(save.bestByRival).toHaveLength(RIVALS.length);
      expect(save.bestByRival[0]).toBeLessThanOrEqual(300);
    }
  });

  it('round-trips and unlocks balls up the ladder', () => {
    const save = parseSave(null);
    expect(ballUnlocked(save, 'atomic')).toBe(false);
    save.beaten = 1;
    save.ball = 'atomic';
    bowlSave.store(save);
    expect(bowlSave.load()).toMatchObject({ beaten: 1, ball: 'atomic' });
    expect(ballUnlocked(save, 'atomic')).toBe(true);
    expect(ballUnlocked(save, 'crown')).toBe(false);
  });
});
