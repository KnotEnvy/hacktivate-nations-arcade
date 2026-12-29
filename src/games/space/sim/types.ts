export type WeaponPath = 'spread' | 'lance' | 'swarm';

export type EnemyKind =
  | 'basic'
  | 'sine'
  | 'shooter'
  | 'diver'
  | 'spinner'
  | 'tanker'
  | 'freighter'
  | 'mine'
  | 'turret'
  | 'drone';

export type PickupKind =
  | WeaponPath
  | 'wingman'
  | 'rapid'
  | 'speed'
  | 'shield'
  | 'bomb'
  | 'heal';

export type Formation =
  | 'line'
  | 'v'
  | 'arc'
  | 'random'
  | 'column'
  | 'pincer'
  | 'sweep'
  | 'hulk';

export type BossKind = 'ironclad' | 'queen' | 'stormwhale' | 'gatekeeper';

export interface Controls {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fire: boolean;
  /** True only on the step the bomb was asked for. */
  bomb: boolean;
  /** Finger movement this step, in canvas pixels. */
  dragX: number;
  dragY: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hull: number;
  maxHull: number;
  bombs: number;
  path: WeaponPath;
  level: number;
  invulnerable: number;
  shield: number;
  rapid: number;
  speed: number;
  fireClock: number;
  volley: number;
  bank: number;
}

export interface Wingman {
  side: -1 | 1;
  x: number;
  y: number;
}

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  r: number;
  pierce: boolean;
  kind: 'bolt' | 'lance' | 'missile' | 'escort';
  life: number;
  /** Targets a piercing shot has already passed through. */
  hit: number[];
}

export interface FoeShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  style: 'orb' | 'dart' | 'heavy';
  t: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  r: number;
  value: number;
  elite: boolean;
  shield: number;
  shieldClock: number;
  squad: number;
  t: number;
  /** Seconds before it flies in. */
  delay: number;
  flash: number;
  mode: number;
  clock: number;
  volleys: number;
  baseX: number;
  angle: number;
  aimX: number;
  aimY: number;
  /** 0..1 warning glow before it attacks. */
  telegraph: number;
  dir: -1 | 1;
}

export interface BossPart {
  id: number;
  role: 'core' | 'turret' | 'claw' | 'node';
  dx: number;
  dy: number;
  r: number;
  hp: number;
  maxHp: number;
  flash: number;
  telegraph: number;
}

export interface Boss {
  kind: BossKind;
  name: string;
  x: number;
  y: number;
  core: BossPart;
  parts: BossPart[];
  phase: 1 | 2 | 3;
  t: number;
  clocks: [number, number, number];
  entered: boolean;
  angle: number;
  targetX: number;
  /** Recent head positions, for bosses drawn as a chain. */
  trail: Array<{ x: number; y: number }>;
}

/** A lightning column or beam: warns first, then strikes. */
export interface Hazard {
  x: number;
  width: number;
  warn: number;
  live: number;
  /** Set for a beam fired from a point rather than the whole height. */
  fromY: number;
}

export interface Pickup {
  x: number;
  y: number;
  kind: PickupKind;
  t: number;
}

export interface Hulk {
  x: number;
  y: number;
  t: number;
}

export interface Upgrades {
  maxHp: number;
  fireRate: number;
  moveSpeed: number;
  startingBombs: number;
  coinMagnet: number;
  critChance: number;
  shieldDuration: number;
  startingWeapon: number;
}

export interface StageStats {
  salvage: number;
  kills: number;
  damageTaken: number;
  powerUps: number;
  maxCombo: number;
  bossTime: number;
  groupClears: number;
}

export type Phase =
  | 'wave'
  | 'boss-warning'
  | 'boss'
  | 'boss-down'
  | 'debrief'
  | 'hangar'
  | 'dying'
  | 'over';

export type GameEvent =
  | { type: 'fire'; path: WeaponPath }
  | { type: 'hit'; x: number; y: number; armoured: boolean }
  | {
      type: 'kill';
      x: number;
      y: number;
      r: number;
      elite: boolean;
      kind: EnemyKind;
    }
  | { type: 'popup'; x: number; y: number; text: string; tone: PopupTone }
  | { type: 'hurt'; x: number; y: number }
  | { type: 'shielded'; x: number; y: number }
  | { type: 'wingLost'; x: number; y: number }
  | { type: 'pickup'; kind: PickupKind; x: number; y: number }
  | { type: 'bomb'; x: number; y: number }
  | { type: 'wave'; stage: number; wave: number }
  | { type: 'groupClear'; x: number; y: number; bonus: number }
  | { type: 'enemyFire'; x: number; heavy: boolean }
  | { type: 'warn'; x: number }
  | { type: 'strike'; x: number }
  | { type: 'bossWarning'; name: string }
  | { type: 'bossPhase'; x: number; y: number; phase: number }
  | { type: 'partDown'; x: number; y: number }
  | { type: 'bossDown'; x: number; y: number }
  | { type: 'blast'; x: number; y: number; r: number }
  | { type: 'death'; x: number; y: number };

export type PopupTone = 'score' | 'elite' | 'good' | 'combo' | 'bad';
