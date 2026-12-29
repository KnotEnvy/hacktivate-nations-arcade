export const VIEW = { w: 800, h: 600 };

export const SHIP = {
  radius: 11,
  thrust: 300,
  turn: 4.5,
  maxSpeed: 400,
  brake: 240,
  lives: 3,
  maxLives: 5,
  invulnerable: 3,
  /** The first extra ship; the gap to each later one triples. */
  extraLifeEvery: 30000,
};

export const GUN = {
  interval: 0.15,
  rapidInterval: 0.06,
  speed: 500,
  /** Share of the ship's own velocity a shot inherits. */
  inherit: 0.5,
  life: 1.1,
};

export const WARP = { grace: 0.45, tries: 14 };

/** Where the corner readouts sit, as [left, top, right, bottom]. A warp never lands under them. */
export const HUD_CORNERS: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [0, 0, 210, 135], // score, ships and chain
  [570, 0, 800, 85], // sector name
  [0, 530, 160, 600], // warp gauge
  [640, 500, 800, 600], // power timers
];

export const TIMERS = { rapid: 8, spread: 10, combo: 2, drop: 12 };

export const DROP = { rock: 0.15, saucer: 0.4 };

export type RockSize = 'large' | 'medium' | 'small';

export const ROCKS: Record<
  RockSize,
  { r: number; speed: number; score: number; hp: number }
> = {
  large: { r: 45, speed: 60, score: 20, hp: 3 },
  medium: { r: 25, speed: 100, score: 50, hp: 2 },
  small: { r: 12, speed: 150, score: 100, hp: 1 },
};

export const MONOLITH = { r: 88, hp: 26, speed: 26, score: 1500, chipEvery: 6 };

export type SaucerKind = 'drifter' | 'hunter' | 'thief';

export const SAUCERS: Record<
  SaucerKind,
  { r: number; hp: number; speed: number; score: number; pickups: number }
> = {
  drifter: { r: 22, hp: 2, speed: 80, score: 200, pickups: 2 },
  hunter: { r: 14, hp: 1, speed: 125, score: 1000, pickups: 5 },
  thief: { r: 16, hp: 2, speed: 165, score: 500, pickups: 3 },
};

export const MOTHERSHIP = {
  r: 58,
  hp: 30,
  nodeHp: 5,
  nodeRadius: 15,
  orbit: 104,
  score: 3000,
  pickups: 15,
};

export const MINE = { r: 11, trigger: 130, fuse: 1.1, blast: 90, score: 80 };

export const WELL = { core: 22, reach: 330 };

export type PowerKind = 'rapid' | 'spread' | 'shield' | 'life' | 'bomb';

/** Drop weights and the letter each one wears. */
export const POWERS: Record<
  PowerKind,
  { weight: number; letter: string; label: string }
> = {
  rapid: { weight: 0.34, letter: 'R', label: 'RAPID FIRE' },
  spread: { weight: 0.28, letter: 'S', label: 'SPREAD SHOT' },
  shield: { weight: 0.25, letter: 'O', label: 'SHIELD' },
  life: { weight: 0.03, letter: '+', label: 'EXTRA SHIP' },
  bomb: { weight: 0.1, letter: 'B', label: 'NOVA BOMB' },
};
