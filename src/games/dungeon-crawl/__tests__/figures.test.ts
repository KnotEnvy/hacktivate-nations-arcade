// The cast is drawn larger than its hitboxes, so what has to agree with them is
// the feet: each figure is placed by the line it stands on.

import { BOSS_KITS, UNIQUE_BOSS_KITS } from '@/games/dungeon-crawl/data/bosses';
import { ALL_CLASS_IDS } from '@/games/dungeon-crawl/data/classes';
import { ALL_LINEAGE_IDS } from '@/games/dungeon-crawl/data/lineages';
import { MOBS } from '@/games/dungeon-crawl/rendering/figures';
import { bossFigure } from '@/games/dungeon-crawl/rendering/figures/bosses';
import { PATRONS, SELLSWORD, VENDORS } from '@/games/dungeon-crawl/rendering/figures/folk';
import { heroFigure } from '@/games/dungeon-crawl/rendering/figures/heroes';
import { Act, Figure, FRAMES, Pen, pose } from '@/games/dungeon-crawl/rendering/figures/pen';
import { makeCanvas, makeCtx } from '@/games/shared/gameTestHarness';

const STANDING: Act[] = ['idle', 'walk', 'windup', 'strike', 'hurt'];

const cast: Figure[] = [
  ...ALL_CLASS_IDS.flatMap(c => ALL_LINEAGE_IDS.map(l => heroFigure(c, l))),
  ...Object.values(MOBS),
  ...[...BOSS_KITS, ...UNIQUE_BOSS_KITS].flatMap(kit => [bossFigure(kit, false), bossFigure(kit, true)]),
  ...Object.values(VENDORS),
  ...Object.values(PATRONS),
  SELLSWORD,
];

/** The lowest painted point of one frame, measured from the feet. */
function sole(figure: Figure, act: Act, f: number): number {
  const pen = new Pen(makeCtx(makeCanvas()));
  figure.paint(pen, pose(act, f));
  return pen.bottom;
}

const SLACK = 2.5;

test('everything that walks stands on the line it is placed at', () => {
  const adrift = cast
    .filter(figure => !figure.hover)
    .map(figure => ({
      id: figure.id,
      rest: sole(figure, 'idle', 0),
      // A hop or a raised foot may leave the floor; nothing may sink into it.
      deepest: Math.max(...STANDING.flatMap(act => Array.from({ length: FRAMES[act] }, (_, f) => sole(figure, act, f)))),
    }))
    .filter(({ rest, deepest }) => Math.abs(rest) > SLACK || deepest > SLACK)
    .map(({ id, rest, deepest }) => `${id} rests ${rest.toFixed(1)}, sinks ${deepest.toFixed(1)}`);
  expect(adrift).toEqual([]);
});
