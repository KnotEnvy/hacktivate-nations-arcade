// Where the upright phone's readouts sit: two fighter panels side by side and a
// strip under them for the crowd and the bout.

import { view } from './view';

export function HUD() {
  const short = view.height < 1100;
  const panel = { y: 10, h: short ? 132 : 176 };
  const strip = { y: panel.y + panel.h + 8, h: short ? 56 : 68 };
  return {
    short,
    panel,
    strip,
    /** A signature's name takes the whole strip for a moment. */
    ribbon: { x: 10, y: strip.y, w: 780, h: strip.h },
  };
}
