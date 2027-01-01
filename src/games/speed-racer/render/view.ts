// The shape of the picture. The desktop one is 800 by 600. An upright phone
// gets the same 800 across and much more height: a deeper road under a bigger
// sky, with the dashboard above and below it instead of in the corners. Only
// the projection and the layout change. The race never reads any of this.

/** The 4:3 camera: where the flat road vanishes, its lens, and how it rides. */
export const HORIZON = 250;
export const FOCAL = 400;
export const PLAYER_DZ = 6.4;
/** Metres the camera rides above the road. */
export const CAM_HEIGHT = 5;

export interface View {
  tall: boolean;
  h: number;
  /** How much larger than the 4:3 picture cars, road and scenery are drawn. */
  zoom: number;
  /** How much the road plane is stretched downward. */
  stretch: number;
  /** Where the flat road vanishes, and where the player's car stands on it. */
  horizon: number;
  foot: number;
  /** The sky and skylines, grown to suit the deeper picture. */
  sky: number;
}

/** Screen units from the road's vanishing line to a level car at `zoom` 1. */
const DROP = (CAM_HEIGHT * FOCAL) / PLAYER_DZ;

export const WIDE: View = { tall: false, h: 600, zoom: 1, stretch: 1, horizon: HORIZON, foot: HORIZON + DROP, sky: 1 };

/** Enough bigger that cars read on a phone, without losing the lanes beside you. */
const ZOOM = 1.12;
/** Steeper than this and the road reads as a map, not a road. */
const STEEPEST = 1.7;
/** Room kept under the car for the dashboard. */
const DASH = 150;
/** The road never starts higher than this: the banners above it must not hide it. */
const SKY = 350;

const views = new Map<number, View>();

export function viewFor(height: number): View {
  if (height <= 600) return WIDE;
  let view = views.get(height);
  if (!view) {
    const foot = height - DASH;
    const stretch = Math.min(STEEPEST, (foot - Math.max(SKY, height * 0.4)) / DROP);
    const horizon = Math.round(foot - DROP * stretch);
    view = {
      tall: true,
      h: height,
      zoom: ZOOM,
      stretch,
      horizon,
      foot,
      sky: Math.min(1.4, Math.max(1.12, horizon / 400)),
    };
    views.set(height, view);
  }
  return view;
}

/** Where a line of the 4:3 picture falls on this one, by its place on the road or sky. */
export function lineOf(view: View, y: number): number {
  if (!view.tall) return y;
  if (y <= WIDE.horizon) return (y * view.horizon) / WIDE.horizon;
  return view.horizon + ((y - WIDE.horizon) * (view.foot - view.horizon)) / (WIDE.foot - WIDE.horizon);
}
