// Tuning values for Crystal Caverns. Distances are level pixels, times seconds.

export const VIEW_W = 800;
export const VIEW_H = 600;
/** The chamber is drawn closer than one to one, so figures read on a phone. */
export const ZOOM = 1.25;

export const PHYSICS = {
    runSpeed: 170,
    stanceSpeed: 90,
    groundAccel: 1900,
    groundDecel: 2600,
    airAccel: 1300,
    airDecel: 700,
    jumpVelocity: 390,
    gravityRise: 1000,
    gravityApex: 640,
    gravityFall: 1350,
    /** Vertical speed under which a held jump hangs a little longer. */
    apexBand: 70,
    maxFall: 640,
    jumpCut: 0.45,
    coyoteTime: 0.1,
    jumpBuffer: 0.12,
    /** How far a clipped head is nudged sideways around a corner. */
    cornerNudge: 10,
    /** A ledge this close to the feet is simply stepped onto. */
    ledgeSnap: 12,
    /** A ledge this close above the feet is grabbed and climbed. */
    mantleReach: 34,
    mantleTime: 0.2,
    dashSpeed: 420,
    dashTime: 0.16,
    dashCooldown: 0.6,
    /** Impact speed that counts as a heavy landing. */
    hardLanding: 520,
    hardLandingRecovery: 0.14,
    dropThroughTime: 0.2,
} as const;

export const SCORING = {
    GEM_VALUE: 100,
    TIME_VALUE: 10,
    SPEED_THRESHOLD: 60,
    SPEED_MULTIPLIER: 2,
    NO_HIT_BONUS: 500,
    ALL_GEMS_BONUS: 250,
    GUARD_KILL: 200,
    PERFECT_BLOCK: 50,
    COUNTER_ATTACK: 100,
    CAPTAIN_KILL: 500,
    SHADOW_KILL: 2000,
    OWL: 1000,
    TIME_CRYSTAL: 25,
    SECRET: 250,
    /** Blocks against one guard that still score; more still count for Parry Master. */
    SCORED_BLOCKS_PER_GUARD: 8,
} as const;

export const TIMER = {
    start: 180,
    max: 300,
    deathPenalty: 10,
    crystalBonus: 15,
    carrySeeker: 30,
} as const;

/**
 * Spikes forgive a graze: a body whose middle is this close to the lip of the
 * pit catches it, for one heart, where a step further in is the whole bar.
 */
export const SPIKE_GRAZE = 18;

/** Play time (cutscenes and menus excluded) that earns Speedrunner. */
export const SPEEDRUN_SECONDS = 480;
/** Seconds left on the clock that earn Time Lord. */
export const TIME_LORD_SECONDS = 60;
