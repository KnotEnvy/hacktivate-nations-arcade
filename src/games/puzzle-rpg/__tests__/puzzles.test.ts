import { PUZZLES, type PuzzleDef } from '../content/puzzles';
import { REGIONS } from '../content/regions';
import { solveInk, pour } from '../puzzles/ink';
import { shine, solveLanterns } from '../puzzles/lanterns';
import { mirrorPuzzle, PuzzleSession } from '../puzzles/session';
import { solveWards, wardsSolved, slide } from '../puzzles/wards';

/** Finish a session using only its hints, which lean on the solver. */
function solveByHints(def: PuzzleDef): PuzzleSession {
  const session = new PuzzleSession(def);
  for (let i = 0; i < 60 && !session.solved(); i++) session.hint();
  return session;
}

describe('the room puzzles', () => {
  it('are at least thirty across three families, each placed once on the road', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(30);
    for (const family of ['wards', 'lanterns', 'ink']) {
      expect(PUZZLES.filter(p => p.family === family).length).toBeGreaterThanOrEqual(10);
    }
    const placed = REGIONS.flatMap(r => r.nodes.flatMap(n => (n.puzzle ? [n.puzzle] : [])));
    expect([...placed].sort()).toEqual(PUZZLES.map(p => p.id).sort());
  });

  it.each(PUZZLES.map(p => [p.id, p] as const))('%s opens unsolved and the solver finishes it, mirrored too', (_, def) => {
    for (const version of [def, mirrorPuzzle(def)]) {
      const session = new PuzzleSession(version);
      expect(session.solved()).toBe(false);
      const d = session.data;
      if (d.family === 'wards') {
        const path = solveWards(d.board, d.board.start)!;
        expect(path).not.toBeNull();
        const at = d.board.start.slice();
        for (const m of path) at[m.ward] = slide(d.board, at, m.ward, m.dir);
        expect(wardsSolved(d.board, at)).toBe(true);
      } else if (d.family === 'lanterns') {
        const [answer] = solveLanterns(d.board, 1);
        expect(shine(d.board, answer).solved).toBe(true);
      } else {
        const [answer] = solveInk(d.board, 1);
        expect(pour(d.board, answer).solved).toBe(true);
      }
    }
  });

  it('asks more pushes of the later ward rooms', () => {
    const depth = PUZZLES.filter(p => p.family === 'wards').map(p => {
      const d = new PuzzleSession(p).data;
      return d.family === 'wards' ? solveWards(d.board, d.board.start)!.length : 0;
    });
    expect(depth).toEqual([...depth].sort((a, b) => a - b));
    expect(depth[depth.length - 1]).toBeGreaterThanOrEqual(depth[0] * 4);
  });

  it('can be finished on hints alone: a nudge, a pointer, then moves', () => {
    for (const def of PUZZLES) expect([def.id, solveByHints(def).solved()]).toEqual([def.id, true]);
    const session = new PuzzleSession(PUZZLES[0]);
    expect(session.hint()).toEqual({ text: PUZZLES[0].nudge });
    expect(session.hint().moved).toBeUndefined();
    expect(session.moves).toBe(0);
    expect(session.hint().moved).toBe(true);
    expect(session.moves).toBe(1);
  });

  it('keeps undo and reset through a save and reload', () => {
    for (const id of ['w4', 'l4', 'i4']) {
      const def = PUZZLES.find(p => p.id === id)!;
      const session = new PuzzleSession(def);
      const opening = JSON.stringify(session.state);
      for (let i = 0; i < 4; i++) session.hint();
      const again = new PuzzleSession(def, JSON.parse(JSON.stringify(session.serialize())));
      expect(again.state).toEqual(session.state);
      expect(again.history).toEqual(session.history);
      again.reset();
      expect(JSON.stringify(again.state)).toBe(opening);
      again.undo();
      expect(again.state).toEqual(session.state);
    }
  });

  it('shrugs off a position that never came from the board', () => {
    const def = PUZZLES.find(p => p.family === 'wards')!;
    const clean = new PuzzleSession(def);
    const bad = new PuzzleSession(def, { state: [999, 999], history: ['x', null, [-1]], hints: 2 });
    expect(bad.state).toEqual(clean.state);
    expect(bad.history).toEqual([]);
  });
});
