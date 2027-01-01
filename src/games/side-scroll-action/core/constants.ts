export const VIEW_W = 800;
export const VIEW_H = 600;

/** The simulation always advances in steps of this length. */
export const STEP = 1 / 120;
/** A slow frame is dropped, not simulated in one huge burst. */
export const MAX_FRAME = 0.05;

export const GRAVITY_RISE = 2100;
export const GRAVITY_FALL = 2700;
/** Releasing jump early multiplies rising speed by this. */
export const JUMP_CUT = 0.42;
export const APEX_SPEED = 70;
export const APEX_GRAVITY_SCALE = 0.6;
export const MAX_FALL = 780;

export const COYOTE = 0.1;
export const JUMP_BUFFER = 0.11;
/** Pixels a rising head may overlap a corner and still slide past it. */
export const CORNER_NUDGE = 11;
/** Pixels of ledge lip a runner steps up without jumping. */
export const STEP_UP = 10;
/** A dash forgives a taller lip, so a near-miss on a gap still lands. */
export const DASH_STEP_UP = 18;
export const DROP_THROUGH_TIME = 0.22;

export const GROUND_ACCEL = 2600;
export const GROUND_DECEL = 3200;
export const AIR_ACCEL = 1900;
export const AIR_DECEL = 1100;

export const DASH_COOLDOWN = 0.38;
/** Invulnerability continues this long after a dash ends. */
export const DASH_GRACE = 0.07;
export const HURT_INVULN = 1.3;
export const RESPAWN_DELAY = 1.1;

export const CROUCH_HEIGHT = 30;

export const COMBO_WINDOW = 2.6;
