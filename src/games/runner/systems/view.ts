// Where the run is drawn on the canvas. Nothing here is a rule.
//
// The run is always played on the same 800x600 world: the runner stands on a
// ground line at y = 550 and sees 800 units of road. A 4:3 canvas shows that
// world as it is. An upright phone's canvas is taller and no wider, so the
// world keeps its scale and its width (what is coming is seen exactly as early)
// and the extra height becomes more of the place: a taller sky with the
// scenery drawn larger behind the road, and the earth under it.
//
// A closer camera was not used. At top speed (620 units a second) the 668
// units of road ahead of the runner are 1.08 seconds of warning, 0.74 in a
// speed zone; a camera 1.25 times closer would show 508 units, which is 0.82
// and 0.56 seconds.

/** The world every screen plays on. */
export const WORLD_WIDTH = 800;
export const WORLD_HEIGHT = 600;
export const GROUND_Y = 550;

/** The backdrop is never drawn larger than this. */
export const MAX_SCENE = 1.9;

export interface View {
  /** The canvas's height. */
  height: number;
  tall: boolean;
  /** Canvas y of a world y: add this. */
  lift: number;
  /** Canvas y of the ground line. */
  ground: number;
  /** Earth drawn under the ground line, in canvas units. */
  deck: number;
  /** How much larger than life the backdrop is drawn. */
  scene: number;
}

export const WIDE: View = {
  height: WORLD_HEIGHT,
  tall: false,
  lift: 0,
  ground: GROUND_Y,
  deck: WORLD_HEIGHT - GROUND_Y,
  scene: 1,
};

const cache = new Map<number, View>();

/** The view for a canvas this tall. */
export function viewFor(height: number): View {
  if (!(height > WORLD_HEIGHT)) return WIDE;
  let view = cache.get(height);
  if (view) return view;
  const deck = Math.round(Math.max(130, Math.min(200, height * 0.15)));
  const ground = height - deck;
  view = {
    height,
    tall: true,
    lift: ground - GROUND_Y,
    ground,
    deck,
    scene: Math.max(1, Math.min(MAX_SCENE, ground / 560)),
  };
  cache.set(height, view);
  return view;
}
