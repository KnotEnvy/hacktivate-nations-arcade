import { candidates, playBattle } from '../battle/bot';
import { bossRule, canExtend, createBattle, isValidPath, planStroke, previewStroke, takeTurn } from '../battle/engine';
import { cellAt, enclosed, readShapes, runPower } from '../battle/path';
import type { BattleState, Tile } from '../battle/types';

const fight = (seed = 7): BattleState =>
  createBattle({
    heroes: [
      { id: 'wren', hp: 80, power: 10, mods: {} },
      { id: 'bao', hp: 100, power: 9, mods: {} },
    ],
    foes: ['blot', 'blot'],
    difficulty: 'traveller',
    brush: 'reed',
    seed,
  });

/** Every rune stone, except what a test paints over. */
const blank = (s: BattleState): BattleState => {
  s.tiles = s.tiles.map((): Tile => ({ e: 'stone', k: 'plain', t: 0 }));
  return s;
};
const paint = (s: BattleState, cells: number[], tile: Partial<Tile>) => {
  for (const c of cells) s.tiles[c] = { ...s.tiles[c], ...tile };
};

const row = (y: number, n: number) => Array.from({ length: n }, (_, x) => cellAt(x, y));

describe('the brush path', () => {
  it('reads a line, a hook, a flurry and a ring from their shape', () => {
    expect(readShapes(row(0, 4), 4, 7).line).toBe(true);
    expect(readShapes(row(0, 3), 4, 7).line).toBe(false);
    expect(readShapes([0, 1, 2, 8, 14], 4, 7).hook).toBe(true);
    expect(readShapes([0, 7, 2, 9, 4], 4, 7).zigzag).toBe(true);
    const loop = [0, 1, 2, 8, 14, 13, 12, 6];
    expect(enclosed(loop, 7)).toEqual([7]);
    expect(enclosed(loop.slice(0, -1), 7)).toEqual([]);
  });

  it('pays a long run far more than the same runes in two pieces', () => {
    expect(runPower(6)).toBeGreaterThan(runPower(3) * 2);
  });

  it('refuses jumps, repeats, blots and early chains, and allows backtracking to shorten', () => {
    const s = blank(fight());
    paint(s, [1], { k: 'blot' });
    paint(s, [6], { k: 'chain' });
    expect(canExtend(s, [0], 2)).toBe(false);
    expect(canExtend(s, [0], 1)).toBe(false);
    expect(canExtend(s, [0, 7], 0)).toBe(false);
    expect(canExtend(s, [0], 6)).toBe(false);
    expect(canExtend(s, [0, 7, 12], 6)).toBe(true);
    expect(isValidPath(s, [0])).toBe(false);
  });

  it('wakes only heroes given two or more of their runes', () => {
    const s = blank(fight());
    paint(s, [0, 1], { e: 'ember' });
    const plan = planStroke(s, [0, 1, 2]);
    expect(plan.order.map(o => [o.hero, o.runes, o.wakes])).toEqual([
      [0, 2, true],
      [1, 1, false],
    ]);
  });
});

describe('a turn', () => {
  it('previews exactly what the party then does, without touching the fight', () => {
    const s = blank(fight());
    paint(s, row(0, 4), { e: 'ember' });
    // Stout enough to outlast the stroke, so the turn goes on to the foes.
    for (const foe of s.foes) foe.hp = foe.maxHp = 500;
    const path = row(0, 4);
    const before = JSON.stringify(s);
    const preview = previewStroke(s, path).events.filter(e => e.t === 'hit');
    expect(JSON.stringify(s)).toBe(before);
    const real = takeTurn(s, path).filter(e => e.t === 'hit');
    expect(real.slice(0, preview.length)).toEqual(preview);
    expect(s.turn).toBe(2);
  });

  it('doubles what follows a stroke opened on a fear, and halves it after a ward', () => {
    const heads = (first: 'ember' | 'stone') => {
      const s = fight();
      s.tiles = s.tiles.map((): Tile => ({ e: 'moon', k: 'plain', t: 0 }));
      for (const foe of s.foes) foe.hp = foe.maxHp = 500;
      const second = first === 'ember' ? 'stone' : 'ember';
      paint(s, row(0, 2), { e: first });
      paint(s, [cellAt(2, 0), cellAt(3, 0)], { e: second });
      return takeTurn(s, row(0, 4)).flatMap(e => (e.t === 'hit' ? [[s.heroes[e.hero].element, e.dmg]] : []));
    };
    const of = (hits: (string | number)[][], element: string) => hits.find(h => h[0] === element)![1] as number;
    // A blot fears ember, so opening on ember doubles the stone that follows.
    const opened = heads('ember');
    const plain = heads('stone');
    expect(of(opened, 'stone')).toBeGreaterThanOrEqual(of(plain, 'stone') * 2 - 1);
    // A reed turns tide aside: opened on it, the stone behind lands at half.
    const reed = (first: 'tide' | 'moon') => {
      const s = fight();
      s.heroes[1].element = first;
      for (const foe of s.foes) Object.assign(foe, { id: 'reed', hp: 500, maxHp: 500 });
      s.tiles = s.tiles.map((): Tile => ({ e: 'wind', k: 'plain', t: 0 }));
      paint(s, row(0, 2), { e: first });
      paint(s, [cellAt(2, 0), cellAt(3, 0)], { e: 'ember' });
      return takeTurn(s, row(0, 4)).flatMap(e => (e.t === 'hit' && s.heroes[e.hero].element === 'ember' ? [e.dmg] : []))[0];
    };
    expect(reed('tide')).toBeLessThanOrEqual(reed('moon') / 2 + 1);
  });

  it('washes a blot beside the stroke and ignores an illegal path', () => {
    const s = blank(fight());
    paint(s, [8], { k: 'blot' });
    expect(takeTurn(s, [0, 2])).toEqual([]);
    const events = takeTurn(s, [0, 1]);
    const clear = events.find(e => e.t === 'clear');
    expect(clear?.t === 'clear' && clear.washed).toContain(8);
  });

  it('turns a great foe at half health, after which only its shape bites', () => {
    const heron = () => {
      const s = blank(createBattle({ heroes: [{ id: 'wren', hp: 200, power: 10, mods: {} }], foes: ['heron'], difficulty: 'traveller', brush: 'reed', seed: 3 }));
      paint(s, [...row(0, 4), cellAt(2, 1)], { e: 'ember' });
      s.foes[0].hp = s.foes[0].maxHp * 0.5 + 1;
      return s;
    };
    const s = heron();
    const events = takeTurn(s, row(0, 2));
    expect(events.some(e => e.t === 'phase')).toBe(true);
    expect(bossRule(s.foes[0])).toBe('line');

    const hit = (path: number[]) => {
      const turned = heron();
      turned.foes[0].phase = 2;
      const blow = previewStroke(turned, path).events.find(e => e.t === 'hit');
      return blow?.t === 'hit' ? { dmg: blow.dmg, glanced: blow.glanced } : null;
    };
    const bent = hit([0, 1, cellAt(2, 1)])!;
    const straight = hit(row(0, 4))!;
    expect(bent.glanced).toBe(true);
    expect(straight.glanced).toBe(false);
    expect(straight.dmg).toBeGreaterThan(bent.dmg * 2);
  });

  it('is repeatable from the same seed', () => {
    const a = fight(99);
    const b = fight(99);
    const path = candidates(a, 8)[0];
    expect(takeTurn(b, path)).toEqual(takeTurn(a, path));
    expect(b).toEqual(a);
  });

  it('rewards planning over scribbling', () => {
    const turns = (policy: 'scribble' | 'planner') =>
      [1, 2, 3].reduce((n, seed) => n + playBattle(fight(seed), policy, seed, 12, 60).turns, 0);
    expect(turns('planner') * 1.4).toBeLessThan(turns('scribble'));
  });
});
