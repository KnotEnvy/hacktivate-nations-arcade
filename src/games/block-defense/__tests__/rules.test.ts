import { ENEMIES } from '../content/enemies';
import { MAPS } from '../content/maps';
import { WALL_SHAPES } from '../content/pieces';
import { startWave, stepBattle } from '../sim/battle';
import { cellAt, readLayout, route } from '../sim/board';
import { effectiveStats } from '../sim/effective';
import { parseWave } from '../sim/waves';
import {
  buildTower,
  checkCells,
  chooseCrest,
  createWorld,
  DIFFICULTIES,
  difficultyHp,
  layPiece,
  refreshField,
  reroll,
  shelve,
  undo,
  upgradeTower,
  type World,
} from '../sim/world';

const world = (mapIndex = 0, seed = 3): World =>
  createWorld({ mapIndex, difficulty: 1, seed, reach: 9 });

/** Put a known straight block in the drawer. */
function deal(w: World, shape: string, rot = 0): number {
  const uid = w.nextId++;
  w.hand = [{ uid, shape, paint: 'coral', rot }];
  w.lays = 4;
  return uid;
}

describe('the ten sheets', () => {
  it('are whole, reachable and only send known toys', () => {
    expect(MAPS).toHaveLength(10);
    expect(new Set(MAPS.map(m => m.id)).size).toBe(10);
    MAPS.forEach((map, i) => {
      expect(map.layout).toHaveLength(11);
      map.layout.forEach(line => expect(line).toHaveLength(14));
      const w = world(i);
      const { entries, keep } = readLayout(map);
      expect(entries.length).toBeGreaterThan(0);
      for (const door of entries) {
        const path = route(w.field, door);
        expect(path[path.length - 1]).toBe(keep);
      }
      for (const wave of map.waves) {
        for (const group of parseWave(wave)) {
          expect(ENEMIES[group.kind]).toBeDefined();
          expect(group.door).toBeLessThan(entries.length);
        }
      }
    });
  });

  it('introduce at least twelve kinds of toy and three bosses', () => {
    const sent = new Set(
      MAPS.flatMap(m => m.waves.flatMap(w => parseWave(w).map(g => g.kind)))
    );
    expect(sent.size).toBeGreaterThanOrEqual(12);
    expect([...sent].filter(k => ENEMIES[k].boss).length).toBeGreaterThan(2);
  });
});

describe('laying blocks', () => {
  it('lengthens the way and can be taken back before the wave', () => {
    const w = world();
    const door = w.layout.entries[0];
    const before = w.field[door];
    const uid = deal(w, 'i4', 1);
    const bag = [...w.bag];
    expect(layPiece(w, uid, 6, 3).ok).toBe(true);
    expect(w.field[door]).toBeGreaterThan(before);
    expect(w.blocks.filter(Boolean)).toHaveLength(4);

    expect(undo(w).ok).toBe(true);
    expect(w.blocks.filter(Boolean)).toHaveLength(0);
    expect(w.field[door]).toBe(before);
    expect(w.hand[0].uid).toBe(uid);
    expect(w.bag).toEqual(bag);
  });

  it('never lets the way be sealed', () => {
    const w = world();
    // A wall down column 6 with one gap left at the bottom.
    for (let r = 0; r < 10; r++) {
      w.blocks[cellAt(6, r)] = { piece: 1, paint: 'pine', h: 0, v: 0 };
    }
    refreshField(w);
    const check = checkCells(w, [cellAt(6, 10)]);
    expect(check).toEqual({ ok: false, why: 'That would seal the way' });
  });

  it('fuses six in a line into a bastion that strengthens its towers', () => {
    const w = world();
    let uid = deal(w, 'i3');
    layPiece(w, uid, 2, 0);
    w.cogs = 500;
    buildTower(w, 'pegger', cellAt(2, 0));
    const plain = effectiveStats(w, w.towers[0]);

    uid = deal(w, 'i3');
    expect(layPiece(w, uid, 5, 0).ok).toBe(true);
    expect(w.bastions).toHaveLength(1);
    expect(w.pending).not.toBeNull();
    // Nothing else happens until the crest is chosen.
    expect(startWave(w).ok).toBe(false);
    expect(chooseCrest(w, w.pending!.offers[0]).ok).toBe(true);
    const fused = effectiveStats(w, w.towers[0]);
    expect(fused.damage).toBeGreaterThan(plain.damage);
    expect(fused.range).toBeGreaterThan(plain.range);
  });
});

describe('the drawer', () => {
  it('always holds a shape a wall can grow from', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const w = world(seed % 10, seed);
      for (let draw = 0; draw < 12; draw++) {
        expect(w.hand.some(p => WALL_SHAPES.has(p.shape))).toBe(true);
        w.cogs = 100;
        w.lays = 1;
        expect(reroll(w).ok).toBe(true);
      }
    }
  });

  it('sets one block aside, swaps it back and can undo that', () => {
    const w = world();
    const [first, second] = w.hand;
    expect(shelve(w, first.uid).ok).toBe(true);
    expect(w.shelf?.uid).toBe(first.uid);
    expect(w.hand).toHaveLength(3);
    expect(w.hand.map(p => p.uid)).not.toContain(first.uid);

    expect(shelve(w, second.uid).ok).toBe(true);
    expect(w.shelf?.uid).toBe(second.uid);
    expect(w.hand.map(p => p.uid)).toContain(first.uid);

    expect(undo(w).ok).toBe(true);
    expect(w.shelf?.uid).toBe(first.uid);
    expect(undo(w).ok).toBe(true);
    expect(w.shelf).toBeNull();
    expect(w.hand[0].uid).toBe(first.uid);
  });

  it('lays a block straight from the shelf', () => {
    const w = world();
    const uid = deal(w, 'i4', 1);
    expect(shelve(w, uid).ok).toBe(true);
    expect(layPiece(w, uid, 6, 3).ok).toBe(true);
    expect(w.shelf).toBeNull();
    expect(w.blocks.filter(Boolean)).toHaveLength(4);
  });
});

describe('difficulty and support', () => {
  it('opens gently and comes to full strength by the eighth wave', () => {
    DIFFICULTIES.forEach((d, i) => {
      const at = (wave: number) => difficultyHp(i as 0 | 1 | 2, wave);
      expect([at(0), at(1), at(2)]).toEqual([d.opening, d.opening, d.opening]);
      expect(at(7)).toBeCloseTo(d.hp);
      expect(at(30)).toBeCloseTo(d.hp);
    });
    expect(DIFFICULTIES[2].opening).toBeLessThan(1.1);
  });

  it('pays more for a chalked toy', () => {
    const pay = (marked: boolean) => {
      const w = world();
      w.phase = 'wave';
      w.queue = [{ at: 0, kind: 'oilcan', entry: 0 }];
      stepBattle(w, 1 / 60);
      const toy = w.enemies[0];
      if (marked) {
        toy.markT = 5;
        toy.mark = 0.4;
      }
      // Glue's slow burn finishes it off.
      toy.hp = 0.01;
      toy.dot = 10;
      toy.dotT = 1;
      const before = w.cogs;
      stepBattle(w, 1 / 60);
      return w.cogs - before;
    };
    expect(pay(true)).toBeGreaterThan(pay(false));
  });
});

describe('a wave', () => {
  it('leaks from an undefended sheet and is beaten by a defended one', () => {
    const bare = world();
    startWave(bare);
    for (let i = 0; i < 60 * 40 && bare.phase === 'wave'; i++) {
      stepBattle(bare, 1 / 60);
    }
    expect(bare.keepHp).toBeLessThan(bare.keepMax);

    const held = world();
    held.cogs = 1000;
    for (const col of [3, 5, 7, 9]) {
      held.blocks[cellAt(col, 4)] = { piece: 1, paint: 'coral', h: 0, v: 0 };
      refreshField(held);
      buildTower(held, 'pegger', cellAt(col, 4));
      upgradeTower(held, held.towers[held.towers.length - 1].id);
    }
    startWave(held);
    for (let i = 0; i < 60 * 40 && held.phase === 'wave'; i++) {
      stepBattle(held, 1 / 60);
    }
    expect(held.phase).toBe('build');
    expect(held.wave).toBe(1);
    expect(held.keepHp).toBe(held.keepMax);
    // Undo cannot reach back into a wave that has been fought.
    expect(undo(held).ok).toBe(false);
  });
});
