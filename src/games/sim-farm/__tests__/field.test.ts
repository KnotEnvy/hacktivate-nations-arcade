// The field's resting picture is costly to paint, so it must be kept.

import { breezeAt, stillKey, type FieldLook } from '../render/field';
import { newFarm } from '../sim/newFarm';
import { ownedTiles } from '../sim/rules';

it('repaints the kept field twice a breeze, however wide the field', () => {
  const farm = newFarm('endless', 7);
  farm.sky[0].w = 'sun';
  for (const i of ownedTiles(farm)) {
    farm.tiles[i].tilled = true;
    farm.tiles[i].crop = 'carrot';
  }
  const look: FieldLook = {
    lens: 'none',
    seed: null,
    time: 0,
    pop: new Float32Array(farm.tiles.length),
  };
  let changes = 0;
  let breezes = 0;
  let key = stillKey(farm, look);
  let blowing = breezeAt(0) > 0;
  for (let time = 0; time < 65; time += 1 / 60) {
    const now = stillKey(farm, { ...look, time });
    if (now !== key) changes++;
    key = now;
    if (!blowing && breezeAt(time) > 0) breezes++;
    blowing = breezeAt(time) > 0;
  }
  expect(breezes).toBeGreaterThan(5);
  expect(changes).toBeLessThanOrEqual(breezes * 2);
});
