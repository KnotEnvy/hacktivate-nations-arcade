// Every monster draws, and none borrows another family's outline.

import { TileRenderer } from '@/games/dungeon-crawl/rendering/TileRenderer';
import { ENEMY_CONFIGS, EnemyTypeId } from '@/games/dungeon-crawl/data/enemies';
import { Enemy } from '@/games/dungeon-crawl/entities/Enemy';
import { makeCanvas, makeCtx } from '@/games/shared/gameTestHarness';

/** The calls a sprite makes, with colours left out: its outline. */
function outline(type: EnemyTypeId): string {
  const calls: string[] = [];
  const ctx = new Proxy(makeCtx(makeCanvas()), {
    get: (target, key) => {
      const value = Reflect.get(target, key) as unknown;
      if (typeof value !== 'function') return value;
      return (...args: number[]) => calls.push(`${String(key)}(${args.map(a => Math.round(a)).join()})`);
    },
    set: () => true,
  });
  const enemy = new Enemy(type, 100, 100, null, 1);
  Object.assign(enemy, { id: 1, dormant: false, windup: 0 });
  new TileRenderer().drawEnemy(ctx, enemy, 1.234);
  return calls.join(';');
}

/** Big and small of one ooze family are meant to look alike. */
const KIN = new Set(['slime-mini', 'ooze-mini', 'deep-ooze']);

test('no two monsters share an outline', () => {
  const types = (Object.keys(ENEMY_CONFIGS) as EnemyTypeId[]).filter(type => !KIN.has(type));
  const seen = new Map<string, EnemyTypeId>();
  const clashes: string[] = [];
  for (const type of types) {
    const shape = outline(type);
    expect(shape.length).toBeGreaterThan(0);
    const other = seen.get(shape);
    if (other) clashes.push(`${type} = ${other}`);
    seen.set(shape, type);
  }
  expect(clashes).toEqual([]);
});
