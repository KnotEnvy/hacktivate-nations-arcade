// A guard on the point of the fighting: mashing must lose, reading must pay.
// Seeded, so the same build always plays the same matches.

import { KIND_IDS } from '../content/fighters';
import type { Style } from '../testing/bot';
import { playRun } from '../testing/harness';

const crowns = (style: Style): number =>
  KIND_IDS.flatMap(kind =>
    [11, 112, 213].map(
      seed => playRun('tournament', kind, 'gladiator', style, seed).run.victory
    )
  ).filter(Boolean).length;

it('keeps Gladiator tournaments out of reach of a masher', () => {
  // Of eighteen tries.
  expect(crowns('masher')).toBeLessThanOrEqual(2);
  const read = crowns('sharp');
  expect(read).toBeGreaterThanOrEqual(6);
  expect(read).toBeLessThanOrEqual(15);
});
