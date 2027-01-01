// ===== src/games/dungeon-crawl/data/constants.ts =====
// Central tuning for The Ember Depths. Everything gameplay-feel lives here so
// balance passes never require touching entity/system code.

import type { Dice } from './dice';

export const TILE = 32; // world pixels per tile

export const VIEW = {
  WIDTH: 800,
  HEIGHT: 600,
} as const;

// Floor sizing — floors grow slightly with depth, boss floors are one arena.
export const FLOOR_GEN = {
  BASE_COLS: 42,
  BASE_ROWS: 32,
  GROWTH_COLS_PER_FLOOR: 2, // capped below
  MAX_COLS: 56,
  MAX_ROWS: 40,
  ROOM_MIN: 5, // tiles, interior
  ROOM_MAX: 10,
  ROOM_ATTEMPTS: 60,
  TARGET_ROOMS_MIN: 7,
  TARGET_ROOMS_MAX: 10,
  BOSS_ARENA_COLS: 25,
  BOSS_ARENA_ROWS: 19,
  BOSS_EVERY_N_FLOORS: 3,
  TORCH_SPACING: 5, // wall torches roughly every N tiles of room perimeter
} as const;

export const PLAYER = {
  HITBOX: 20, // square, centered
  SPEED: 150, // px/s
  MAX_HP: 6, // pre-pick neutral pool (DEFAULT_KIT only; classes bring hit dice)
  // Wave L — 2e pools: a safety ceiling, not a balance lever. Wave Q1 raised
  // it with the level cap: a god-rolled level-20 fighter is 10 + 19x10 = 200
  // before CON, gear and Toughness, and the ceiling must never be what stops
  // an honest pool.
  HP_CAP: 240,
  LOW_HP_FRAC: 0.25, // Wave L — "bloodied": danger stinger + HUD vignette gate
  REVIVE_FRAC: 0.25, // Wave L — phoenix/survivor/luck return at this share of the pool
  HIT_INVULN: 1.0, // seconds of i-frames after damage
  SWORD_RANGE: 40, // px from player center
  SWORD_ARC_DEG: 100, // total arc width centered on facing
  SWORD_COOLDOWN: 0.34,
  SWORD_ACTIVE: 0.14, // damage window at start of swing
  SWORD_KNOCKBACK: 170,
  DAGGER_SPEED: 340,
  DAGGER_COOLDOWN: 0.28,
  START_DAGGERS: 5,
  DAGGER_CAP: 12,
  // v2 — dodge dash
  DASH_SPEED: 460,
  DASH_DURATION: 0.16,
  DASH_COOLDOWN: 1.1,
  DASH_IFRAME_TAIL: 0.1, // i-frames linger this long after the dash ends
} as const;

export const COMBAT = {
  COMBO_WINDOW: 3.0, // seconds between kills to keep the chain alive
  COMBO_KILLS_PER_STEP: 3, // kills per +1 multiplier step
  MAX_COMBO: 5,
  DEPTH_MULT_PER_FLOOR: 0.25, // score multiplier: 1 + 0.25 * (floor - 1)
  FLOOR_CLEAR_BONUS_BASE: 150, // descent bonus = base + per_floor * floor
  FLOOR_CLEAR_BONUS_PER_FLOOR: 75,
  BOSS_BONUS: 1000,
} as const;

export const PICKUPS = {
  GOLD_VALUE: 1, // pickups counter (arcade coin economy)
  GOLD_SCORE: 15,
  HEART_HEAL: { n: 1, d: 6, plus: 1 } as Dice, // Wave L — rolled at the bite
  DAGGER_BUNDLE: 4,
  POTION_DURATION: 10, // seconds of buff
  MAGNET_RADIUS: 90, // Coin Magnet relic pull radius
  MAGNET_SPEED: 260,
} as const;

// Buff identifiers granted by potions.
export type PotionBuff = 'haste' | 'strength' | 'stoneskin';

// v2 — merchant shop (floor 2+). Prices are spendable gold (the run's gold
// BALANCE, distinct from the cumulative arcade pickups counter).
export const SHOP = {
  FLOOR_MIN: 2,
  ROOM_CHANCE: 0.65,
  PRICE_HEART: 25,
  PRICE_DAGGERS: 20,
  PRICE_POTION: 30,
  PRICE_RELIC_BASE: 60,
  PRICE_RELIC_PER_FLOOR: 10,
  PRICE_SCROLL: 35, // v3 — unidentified scroll

  INTERACT_RADIUS: 26, // px to a pedestal to show the buy prompt
} as const;

// v2 — hazard tiles (spikes / ember vents) on a telegraphed cycle.
export const HAZARDS = {
  FLOOR_MIN: 2,
  DOWN_TIME: 1.5, // safe
  TELEGRAPH_TIME: 0.45, // points peeking / vent hissing
  UP_TIME: 0.8, // damaging
  DAMAGE: { n: 1, d: 3 } as Dice, // Wave L — rolled when the trap bites
  RADIUS: 13, // damage overlap radius from tile center
  DISARM_RADIUS: 30, // Wave M — px to the plate for a thief's E-disarm
} as const;

// v2 — staged explosions (bomber bombs + volatile elite death).
export const EXPLOSIONS = {
  BOMB_FLIGHT: 0.8,
  BOMB_FUSE: 0.7,
  BOMB_RADIUS: 46,
  VOLATILE_FUSE: 0.6,
  VOLATILE_RADIUS: 54,
  DAMAGE: 1, // staged number vs MONSTERS/urns — the enemy-side economy
  PLAYER_DAMAGE: { n: 1, d: 6 } as Dice, // Wave L — an enemy boom vs the hero
} as const;

// Wave O — THE SELLSWORD, the temple's hired blade (one per expedition).
export const HIRELING = {
  HP: 12,
  FOLLOW_DIST: 40, // px — stands off the hero's shoulder
  REACH: 26, // px — sword reach against a foe's edge
  STRIKE_TIME: 0.8, // s between swings
  DAMAGE: { n: 1, d: 3 } as Dice, // rolled per strike on the live rng
  TOUCH_COOLDOWN: 0.5, // s of grace between bites taken
  SPEED: 150, // px/s — a touch slower than the hero's base stride
} as const;

// v2 — boss shockwave rings (Bone Colossus slam).
export const SHOCKWAVE = {
  SPEED: 210, // px/s radius growth
  MAX_RADIUS: 250,
  THICKNESS: 15, // player is hit while |dist - radius| < this
  DAMAGE: { n: 1, d: 4, plus: 1 } as Dice, // Wave L — rolled as the ring bites
} as const;

/** Lastlight's two buildings, in tiles. Solid wall with one (shut) south door. */
export const TOWN_BUILDINGS = {
  inn: { x0: 2, y0: 2, x1: 8, y1: 5, door: 5 },
  temple: { x0: 19, y0: 2, x1: 23, y1: 4, door: 21 },
} as const;

export const LIGHTING = {
  BASE_TORCH_RADIUS: 190, // px around player
  RADIUS_PER_KEEN_EYE: 55,
  WALL_TORCH_RADIUS: 95,
  STAIRS_GLOW_RADIUS: 80,
  DARKNESS_BASE: 0.86, // overlay alpha on floor 1
  DARKNESS_PER_FLOOR: 0.01,
  DARKNESS_MAX: 0.93,
} as const;

// Wave K — THE SPECTACLE: every impact-feel magnitude in one place. Hit-stop
// freezes ONLY the playing sim (simDt); particles/shake/lighting/banners ride
// real dt so the world stays alive through the freeze.
export const JUICE = {
  // Hit-stop lengths (seconds of frozen sim).
  HITSTOP_HIT: 0.022,
  HITSTOP_KILL: 0.045,
  HITSTOP_BOSS_HIT: 0.03,
  HITSTOP_BOSS_KILL: 0.22,
  HITSTOP_PLAYER_HURT: 0.06,
  HITSTOP_SPELL_IMPACT: 0.05,
  HITSTOP_ENRAGE: 0.08,
  HITSTOP_MAX: 0.3, // stacked freezes never exceed this
  // Transient flash-lights (radius px, life seconds).
  FLASH_EXPLOSION_RADIUS: 130,
  FLASH_EXPLOSION_LIFE: 0.35,
  FLASH_SPELL_RADIUS: 110,
  FLASH_SPELL_LIFE: 0.3,
  FLASH_BOSS_DEATH_RADIUS: 220,
  FLASH_BOSS_DEATH_LIFE: 0.8,
  // A kill and a thrown lid light the dark for a moment (view only).
  FLASH_KILL_RADIUS: 84,
  FLASH_KILL_LIFE: 0.16,
  FLASH_CHEST_RADIUS: 130,
  FLASH_CHEST_LIFE: 0.5,
  FLASH_LEVEL_UP_RADIUS: 150,
  FLASH_LEVEL_UP_LIFE: 0.6,
  // Floor-entry curtain: black scrim fading off after loadFloor.
  CURTAIN_TIME: 0.35,
  // Directional camera kick (px at strength 1) + decay rate.
  KICK_MAGNITUDE: 7,
  KICK_DECAY: 9,
  KICK_MELEE: 0.5,
  KICK_HURT: 0.7,
  KICK_BOSS: 1.0,
  // Hurt vignette / low-HP pulse alphas.
  VIGNETTE_HURT_ALPHA: 0.28,
  VIGNETTE_LOW_HP_ALPHA: 0.16,
} as const;

// Overlay timing (house style: fade-in / hold / fade-out banners, recap lockout)
export const OVERLAY = {
  BANNER_FADE_IN: 0.4,
  BANNER_HOLD: 1.5,
  BANNER_FADE_OUT: 0.5,
  RECAP_INPUT_LOCKOUT: 1.2,
  RECAP_AUTO_DISMISS: 12,
  // v4 Wave C — saga interlude: brief lockout so the prose gets a beat.
  INTERLUDE_LOCKOUT: 1.0,
} as const;

// v4 Wave C — secret rooms behind cracked walls: counts, stock, and the nests
// that may stir inside. The blast that opens the door should pay for itself.
export const SECRETS = {
  MAX_PER_FLOOR: 2, // rng.int(0, MAX) rooms per floor
  ROOM_MIN: 3, // interior tiles per side
  ROOM_MAX: 4,
  PLACE_ATTEMPTS: 24, // tries per room before giving up
  GOLD_MIN: 3,
  GOLD_MAX: 5,
  URNS_MIN: 1,
  URNS_MAX: 2,
  SHRINE_CHANCE: 0.5, // else an unidentified scroll
  NEST_CHANCE: 0.5,
  NEST_PACK_MIN: 3,
  NEST_PACK_MAX: 5,
  NEST_REWARD_BASE: 25, // run-wallet gold on clearing a nest...
  NEST_REWARD_PER_FLOOR: 10, // ...plus this per floor
  CHEST_CHANCE: 0.35, // Wave M — a secret room may hold a locked chest
} as const;

// Wave M — locked chests: the rogue's trade. The generator seeds POSITIONS
// only; contents (and every skill roll) come off the live run rng at game
// level. A key turns any lock; only a thief picks one for free.
export const CHESTS = {
  FLOOR_MIN: 2, // floor 1 stays gentle
  FLOOR_CHANCE: 0.7, // chance a rooms-floor hides exactly one chest
  INTERACT_RADIUS: 30, // px to the chest to show the prompt
  GOLD_MIN: 4, // gold pickups scattered on opening...
  GOLD_MAX: 7,
  BONUS_SCROLL: 0.35, // one bonus roll: a scroll...
  BONUS_POTION: 0.25, // ...else a potion...
  BONUS_ITEM: 0.2, // ...else an equipment find...
  GOLD_EXTRA_MIN: 2, // ...else a little more gold
  GOLD_EXTRA_MAX: 3,
} as const;

// Wave N — THE LIVING DEPTHS: the stairs camp. On a CLEARED floor the hero may
// make camp beside the stairs to heal — but every tick in the dark feeds a
// wandering-monster roll that climbs the longer the fire burns. The gamble is
// TIME, not math: nothing rolled here ever reaches the screen as dice.
export const REST = {
  STAIRS_RADIUS: 48, // px from the stairs center where camp may be pitched
  TICK_TIME: 1.6, // seconds between each heal + wander roll
  HEAL_DICE: { n: 1, d: 4 } as Dice, // rolled per tick down the canonical heal path
  WANDER_BASE: 0.12, // floor odds the dark answers on any one tick...
  WANDER_RAMP: 0.04, // ...climbing this much per tick this camp...
  WANDER_CAP: 0.5, // ...never past this
  PACK_MIN: 2, // a wandering pack is this many of one type...
  PACK_MAX: 4,
  SPAWN_MIN_DIST: 300, // ...arriving at least this far from the campfire
} as const;

// Floor flavor names cycle as the player descends.
export const FLOOR_NAMES: readonly string[] = [
  'THE EMBER DEPTHS',
  'BONE GALLERIES',
  'THE SUNKEN CRYPT',
  'HALLS OF CINDER',
  'THE WYRM WARRENS',
  'VAULTS OF ASH',
  'THE BLACK STACKS',
  'ROOTS OF THE MOUNTAIN',
];

export const BOSS_FLOOR_NAME = "THE GUARDIAN'S ARENA";

// v2 — biome palettes recolor tiles/torches per floor. Chosen by floor-name
// index so descent cycles Ember -> Bone -> Sunken -> Ash and repeats.
export type HazardStyle = 'spikes' | 'vent';

export interface BiomePalette {
  id: string;
  floorA: string;
  floorB: string;
  floorCrack: string;
  wallTop: string;
  wallFace: string;
  wallEdge: string;
  flameOuter: string;
  flameInner: string;
  hazardStyle: HazardStyle;
  /**
   * Wave Q2 — how the solid tiles READ. 'stone' (the default, and every
   * dungeon biome) is masonry. 'void' is the edge of the world: the tile is
   * still solid in every way that matters — collision, line of sight, the
   * stairs/key BFS, secret-room seals — it simply is not a wall any more, it
   * is where the plane stops. A RENDERING choice only.
   */
  style?: 'stone' | 'void';
  /**
   * Wave Q2 — overrides the floor-derived darkness. The dungeon leaves this
   * absent and keeps its torchlit dark; a plane may be lit by its own nature
   * (the Silver Void has no night to fall).
   */
  darkness?: number;
  /** "r, g, b" of the unlit dark here; torchlight is tinted by the flame. */
  shade?: string;
  /** A cold place: iron and slate where a warm one has wood and clay. */
  cold?: boolean;
}

/**
 * Wave P — mix two #rrggbb colors, `t` of the way from `a` to `b`. Pure and
 * total: anything that does not parse comes back as `a`, so a bad data edit
 * dulls a tint instead of painting the town black.
 */
export function mixHex(a: string, b: string, t: number): string {
  const parse = (hex: string): [number, number, number] | null => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const from = parse(a);
  const to = parse(b);
  if (!from || !to) return a;
  const k = Math.max(0, Math.min(1, t));
  const channel = (i: number) => Math.round(from[i] + (to[i] - from[i]) * k);
  return `#${((channel(0) << 16) | (channel(1) << 8) | channel(2)).toString(16).padStart(6, '0')}`;
}

export const BIOMES: readonly BiomePalette[] = [
  {
    // Rust-warm flagstones under orange flame; the dark between is violet.
    id: 'ember',
    floorA: '#5e4433',
    floorB: '#553c2d',
    floorCrack: '#2e1f17',
    wallTop: '#94704f',
    wallFace: '#6e4c36',
    wallEdge: '#21140d',
    flameOuter: '#ff7a1a',
    flameInner: '#ffc94d',
    hazardStyle: 'vent',
    shade: '9, 7, 26',
  },
  {
    // Pale ossuary tile under amber candles.
    id: 'bone',
    floorA: '#746c56',
    floorB: '#69624d',
    floorCrack: '#3a3527',
    wallTop: '#b5ab8c',
    wallFace: '#8b8167',
    wallEdge: '#27231a',
    flameOuter: '#ffa04d',
    flameInner: '#ffe08a',
    hazardStyle: 'spikes',
    shade: '13, 9, 26',
  },
  {
    // Wet green courses under witch-light.
    id: 'sunken',
    floorA: '#35554f',
    floorB: '#2e4a45',
    floorCrack: '#172b28',
    wallTop: '#5a8f84',
    wallFace: '#3d665e',
    wallEdge: '#0e1f1d',
    flameOuter: '#3edb9e',
    flameInner: '#b4ffd9',
    hazardStyle: 'spikes',
    shade: '2, 8, 26',
    cold: true,
  },
  {
    // Slate and cinder under cold blue flame.
    id: 'ash',
    floorA: '#4b4a60',
    floorB: '#424156',
    floorCrack: '#252436',
    wallTop: '#8585a0',
    wallFace: '#5c5c76',
    wallEdge: '#171722',
    flameOuter: '#8f9dff',
    flameInner: '#dbe2ff',
    hazardStyle: 'vent',
    shade: '6, 5, 24',
    cold: true,
  },
];

/**
 * Wave Q2 — THE PLANES' palettes. They live BESIDE the biome table and are
 * deliberately NOT in it: `biomeForFloor` cycles BIOMES by floor number, so
 * appending a plane there would silently re-shuffle which dungeon biome every
 * floor lands in (pinned by test from both sides). Planar floors are reached
 * only by a quest that names one, which resolves through `paletteById`.
 *
 * Every one of them is `style: 'void'` — past the gate the world stops having
 * walls and starts having edges — and each carries its own light, because a
 * plane is lit by what it IS, not by torches someone hung.
 */
export const PLANE_PALETTES: readonly BiomePalette[] = [
  {
    // Endless silver day over drifting islands. Nothing to hide behind.
    id: 'silver-void',
    floorA: '#3a4152',
    floorB: '#343b4b',
    floorCrack: '#2a3040',
    wallTop: '#0b0d18',
    wallFace: '#070812',
    wallEdge: '#05060e',
    flameOuter: '#cfe3ff',
    flameInner: '#ffffff',
    hazardStyle: 'spikes',
    style: 'void',
    darkness: 0.14,
    shade: '24, 34, 64',
    cold: true,
  },
  {
    // Machined plains under a brass sky, ruled and ruled again.
    id: 'brass-marches',
    floorA: '#4a3c22',
    floorB: '#43361e',
    floorCrack: '#332818',
    wallTop: '#12100a',
    wallFace: '#0d0b07',
    wallEdge: '#080705',
    flameOuter: '#ffc24a',
    flameInner: '#ffe9a8',
    hazardStyle: 'vent',
    style: 'void',
    darkness: 0.42,
    shade: '30, 20, 2',
  },
  {
    // Raw possibility. The ground is a rumour and it changes its mind.
    id: 'churning',
    floorA: '#3d2a4e',
    floorB: '#372447',
    floorCrack: '#2a1a38',
    wallTop: '#0f0818',
    wallFace: '#0b0612',
    wallEdge: '#07040d',
    flameOuter: '#b96bff',
    flameInner: '#f0c8ff',
    hazardStyle: 'spikes',
    style: 'void',
    darkness: 0.5,
    shade: '18, 4, 38',
    cold: true,
  },
  {
    // Ordered cruelty, terraced downward. The legion keeps the stairs.
    id: 'the-pit',
    floorA: '#40201c',
    floorB: '#391c19',
    floorCrack: '#2a1310',
    wallTop: '#140705',
    wallFace: '#0e0504',
    wallEdge: '#080302',
    flameOuter: '#ff5a2a',
    flameInner: '#ffb066',
    hazardStyle: 'vent',
    style: 'void',
    darkness: 0.6,
    shade: '34, 2, 0',
  },
];

/**
 * The dungeon's four-biome cycle, by floor number. Wave Q2 — this reads BIOMES
 * and only BIOMES, forever: the planes are never part of the rotation.
 */
export function biomeForFloor(floor: number): BiomePalette {
  const idx = (((floor - 1) % BIOMES.length) + BIOMES.length) % BIOMES.length;
  return BIOMES[idx];
}

/** Wave Q2 — a palette by id, dungeon or planar. Null when nothing matches. */
export function paletteById(id: string | null | undefined): BiomePalette | null {
  if (!id) return null;
  return BIOMES.find(b => b.id === id) ?? PLANE_PALETTES.find(p => p.id === id) ?? null;
}

// Retro palette — deep stone + ember accents. Tile renderer and HUD share it.
export const PALETTE = {
  voidBlack: '#050308',
  floorA: '#2b241e',
  floorB: '#272019',
  floorCrack: '#1e1812',
  wallTop: '#4a3c30',
  wallFace: '#382c23',
  wallEdge: '#15100c',
  doorWood: '#6b4a2a',
  doorLocked: '#8a6a1e',
  stairs: '#c98a2e',
  stairsGlow: '#ffb84d',
  ember: '#ff7a1a',
  emberBright: '#ffc94d',
  blood: '#c22f2f',
  gold: '#ffd24a',
  heart: '#ff4d5e',
  dagger: '#cfd6e0',
  keyGold: '#ffe08a',
  potion: '#7ae0ff',
  hudPanel: 'rgba(10, 7, 5, 0.78)',
  hudBorder: '#a56a2b',
  textWarm: '#ffe8c8',
  textDim: '#b09a7e',
} as const;
