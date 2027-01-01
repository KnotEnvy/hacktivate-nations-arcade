// Where things sit on the canvas. A desktop (or a phone on its side) is the
// 800 x 600 view itself. An upright phone hands over a taller canvas: the view
// keeps its full width, so nothing is hidden sideways, and the extra height
// becomes sky above it and an instrument deck below.

import { VIEW_H } from '../core/constants';

export interface Layout {
  tall: boolean;
  /** Canvas height. */
  height: number;
  /** Canvas y of the top of the 600-high view the simulation frames. */
  top: number;
  /** Canvas y where the view ends and the deck under it begins. */
  deck: number;
}

const WIDE: Layout = { tall: false, height: VIEW_H, top: 0, deck: VIEW_H };

export function layoutFor(height: number): Layout {
  if (!(height > VIEW_H)) return WIDE;
  const foot = Math.max(92, Math.min(190, Math.round((height - VIEW_H) * 0.34)));
  return { tall: true, height, top: height - VIEW_H - foot, deck: height - foot };
}
