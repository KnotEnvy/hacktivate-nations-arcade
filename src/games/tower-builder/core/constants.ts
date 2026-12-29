// Geometry and tuning. Heights are px above the street; x is canvas px.

export const WIDTH = 800;
export const HEIGHT = 600;
export const CENTER = WIDTH / 2;
export const GROUND_Y = 540;
export const FLOOR_H = 34;

/** Screen y of the top edge of a block hanging from the hook. */
export const HANG_Y = 168;
/** The hook travels this far either side of the plumb line. */
export const SWING_RANGE = 230;
/** The camera keeps this much tower below the top floor on screen. */
export const CAMERA_LEAD = 170;

export const BASE_WIDTH = 200;
export const PERFECT_WINDOW = 6;
export const GOOD_WINDOW = 16;
/** A thinner sliver than this slides off. */
export const MIN_OVERLAP = 6;

export const SWING_SPEED = 185;
export const SWING_SPEED_PER_FLOOR = 8;
export const SWING_SPEED_MAX = 420;
/** Past the stars the crane only gets quicker. */
export const HIGH_ALTITUDE = 36;
export const HIGH_SPEED_PER_FLOOR = 9;
export const HIGH_SPEED_MAX = 760;
/** Free extra width thins out with the air. */
export const GROWTH_HALF_FROM = 30;
export const GROWTH_END = 45;

export const GRAVITY = 2000;
export const DROP_SPEED = 150;
export const RELEASE_TIME = 0.06;
export const SETTLE_TIME = 0.2;
export const BUFFER_TIME = 0.15;

export const SLOWMO_SCALE = 0.4;
export const SLOWMO_TIME = 5;
export const WIDEN_AMOUNT = 40;
export const BALLOON_CHANCE = 0.15;

export const STREAK_GROWTH = 16;
export const GARDEN_GROWTH = 26;
export const GLASS_SHATTER = 10;
export const PERFECT_STRAIGHTEN = 6;
export const STEEL_STRAIGHTEN = 10;

export const SWAY_PERIOD = 2.8;
export const COINS_PER_PERFECT = 5;
export const MAX_PICKUPS = 150;
