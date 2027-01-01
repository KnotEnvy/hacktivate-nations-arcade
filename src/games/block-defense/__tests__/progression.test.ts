import { Campaign, type Store } from '../sim/campaign';
import {
  freeStars,
  freshSave,
  lifetimeMetrics,
  openMaps,
  packRun,
  parseSave,
  unpackRun,
  type SaveData,
} from '../sim/save';
import { buildTower, layPiece, shelve, type World } from '../sim/world';

function campaign(initial: SaveData = freshSave()) {
  let kept = JSON.stringify(initial);
  const store: Store = {
    load: () => parseSave(JSON.parse(kept)),
    store: save => {
      kept = JSON.stringify(save);
      return true;
    },
  };
  return { it: new Campaign(store), reopen: () => new Campaign(store) };
}

/** Stand a sheet at its last moment and call it won. */
function win(w: World): World {
  w.wave = 7;
  w.phase = 'won';
  return w;
}

describe('progress', () => {
  it('pays a sheet once, however often it is replayed', () => {
    const { it: c } = campaign();
    const first = c.finished(win(c.start(0, 1, false, 1)!));
    expect(first).toMatchObject({ won: true, stars: 3, newStars: 3 });
    expect(c.bank()).toEqual({ score: first.gained, pickups: 3 });
    expect(openMaps(c.save)).toBe(1);

    const again = c.finished(win(c.start(0, 1, false, 2)!));
    expect(again).toMatchObject({ gained: 0, newStars: 0 });
    expect(c.bank()).toEqual({ score: 0, pickups: 0 });

    // A harder setting is new ground.
    expect(c.finished(win(c.start(0, 2, false, 3)!)).gained).toBeGreaterThan(0);
  });

  it('pays only the improvement when a lost sheet is later won', () => {
    const { it: c } = campaign();
    const lost = c.start(0, 1, false, 1)!;
    lost.wave = 4;
    lost.phase = 'lost';
    const part = c.finished(lost).gained;
    const full = c.finished(win(c.start(0, 1, false, 1)!)).gained;
    const clean = campaign().it;
    const whole = clean.finished(win(clean.start(0, 1, false, 1)!)).gained;
    expect(part).toBeGreaterThan(0);
    expect(part + full).toBe(whole);
  });

  it('keeps sheets shut until the one before is won, and endless too', () => {
    const { it: c } = campaign();
    expect(c.start(1, 1, false, 1)).toBeNull();
    expect(c.start(0, 1, true, 1)).toBeNull();
  });

  it('spends stars on blueprints and reports lifetime metrics', () => {
    const { it: c } = campaign();
    expect(c.buy('nailer').ok).toBe(false);
    c.finished(win(c.start(0, 1, false, 1)!));
    expect(c.buy('nailer').ok).toBe(true);
    expect(c.buy('nailer').ok).toBe(false);
    expect(freeStars(c.save)).toBe(0);
    expect(lifetimeMetrics(c.save)).toMatchObject({
      bd_sheets: 1,
      bd_stars: 3,
      bd_blueprints: 1,
      bd_flawless: 1,
    });
  });
});

describe('the save', () => {
  it('brings a half-built sheet back exactly', () => {
    const { it: c, reopen } = campaign();
    const w = c.start(0, 1, false, 9)!;
    const piece = w.hand[0];
    for (let col = 2; col < 10; col++) {
      if (layPiece(w, piece.uid, col, 1).ok) break;
    }
    const cell = w.blocks.findIndex(Boolean);
    buildTower(w, 'pegger', cell);
    c.checkpoint(w);

    const back = reopen().resume()!;
    expect(packRun(back)).toEqual(packRun(w));
    expect(back.towers[0].cell).toBe(cell);
    expect(Array.from(back.field)).toEqual(Array.from(w.field));
    expect(packRun(unpackRun(packRun(back)))).toEqual(packRun(back));
  });

  it('remembers damage taken mid-wave', () => {
    const { it: c, reopen } = campaign();
    const w = c.start(0, 1, false, 9)!;
    w.phase = 'wave';
    w.keepHp = 11;
    c.leaked(w);
    expect(reopen().resume()!.keepHp).toBe(11);
  });

  it('keeps the shelf, and reads a run saved before there was one', () => {
    const { it: c, reopen } = campaign();
    const w = c.start(0, 1, false, 9)!;
    expect(shelve(w, w.hand[0].uid).ok).toBe(true);
    c.checkpoint(w);
    expect(reopen().resume()!.shelf).toEqual(w.shelf);

    const old = JSON.parse(JSON.stringify(packRun(w)));
    delete old.shelf;
    const run = parseSave({ run: old }).run!;
    expect(run.shelf).toBeNull();
    expect(unpackRun(run).hand).toEqual(w.hand);
  });

  it('shrugs off damaged data', () => {
    const junk: unknown[] = [
      null,
      7,
      'x',
      [],
      { stars: 'lots', blueprints: [1, 'nope', 'nailer'], unpaid: -5 },
      { run: { map: 'draft', hand: [{ shape: 'zz' }] } },
      { run: { map: 'draft', hand: [], bag: 1 } },
      { stars: { draft: [99, -1, 'a'] }, life: { kills: Infinity } },
    ];
    for (const raw of junk) {
      const save = parseSave(raw);
      expect(save.version).toBe(1);
      expect(save.run).toBeNull();
      expect(save.unpaid).toBeGreaterThanOrEqual(0);
    }
    expect(parseSave(junk[4]).blueprints).toEqual(['nailer']);
    expect(parseSave(junk[7]).stars.draft).toEqual([3, 0, 0]);
  });
});
