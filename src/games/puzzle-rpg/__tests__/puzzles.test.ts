import { PUZZLES, type PuzzleDef } from '../content/puzzles';
import { FAMILIES, puzzleById, stairId } from '../puzzles/generate';
import { REGIONS } from '../content/regions';
import { solveInk, pour } from '../puzzles/ink';
import { shine, solveLanterns } from '../puzzles/lanterns';
import { mirrorPuzzle, PuzzleSession } from '../puzzles/session';
import { solveWards, wardsSolved, slide } from '../puzzles/wards';

/** Ask until the game holds back, then twice more: it must never finish. */
function hintedOut(def: PuzzleDef): PuzzleSession {
  const session = new PuzzleSession(def);
  let held = 0;
  for (let i = 0; i < 60 && held < 3; i++) {
    if (session.hint().text.endsWith('The last move is yours.')) held++;
  }
  return session;
}

/** Whether one slide, or one cell cycled, finishes the room. */
function oneMoveLeft(session: PuzzleSession): boolean {
  const copy = () => new PuzzleSession(session.def, JSON.parse(JSON.stringify(session.serialize())));
  const d = session.data;
  if (d.family === 'wards') {
    return d.board.start.some((_, ward) =>
      ([0, 1, 2, 3] as const).some(dir => {
        const next = copy();
        next.slide(ward, dir);
        return next.solved();
      })
    );
  }
  return d.board.cells.some((_, cell) => {
    const next = copy();
    return [0, 1, 2].some(() => next.tap(cell) && next.solved());
  });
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

  it('gives a nudge, a pointer, then moves, but always leaves the last one', () => {
    for (const def of PUZZLES) {
      const session = hintedOut(def);
      expect([def.id, session.solved(), oneMoveLeft(session)]).toEqual([def.id, false, true]);
    }
    const session = new PuzzleSession(PUZZLES[0]);
    expect(session.hint()).toEqual({ text: PUZZLES[0].nudge });
    expect(session.hint().moved).toBeUndefined();
    expect([session.moves, session.made]).toEqual([0, 0]);
    expect(session.hint().moved).toBe(true);
    expect([session.moves, session.made]).toEqual([1, 1]);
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

  it('grows a different, solvable stair room from every seed', () => {
    const rooms = new Set<string>();
    for (const family of FAMILIES) {
      for (let tier = 0; tier < 4; tier++) {
        for (let seed = 1; seed <= 6; seed++) {
          const def = puzzleById(stairId(family, seed * 7919, tier))!;
          expect(def.family).toBe(family);
          rooms.add(def.rows.join('/'));
          const session = new PuzzleSession(def);
          expect(session.solved()).toBe(false);
          const d = session.data;
          if (d.family === 'wards') expect(solveWards(d.board, d.board.start)).not.toBeNull();
          else if (d.family === 'lanterns') expect(shine(d.board, solveLanterns(d.board, 1)[0]).solved).toBe(true);
          else expect(pour(d.board, solveInk(d.board, 1)[0]).solved).toBe(true);
        }
      }
    }
    expect(rooms.size).toBe(FAMILIES.length * 4 * 6);
  });
});
