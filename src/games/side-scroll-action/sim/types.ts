// The whole run lives in plain data: no classes, closures or DOM. That keeps the
// simulation testable and lets a bot copy a world and try a move to see if it
// survives.

export type StageId = 'yard' | 'train' | 'foundry' | 'skyhook';
export type RunnerId = 'juno' | 'holt';
export type DifficultyId = 'rookie' | 'standard' | 'ironline';
export type ModeId = 'campaign' | 'score' | 'rush';
export type WeaponId = 'rivet' | 'scatter' | 'arc' | 'lance' | 'disc';
export type ModId =
  | 'twin'
  | 'tracer'
  | 'choke'
  | 'slag'
  | 'forked'
  | 'grounded'
  | 'overbore'
  | 'coolant'
  | 'return'
  | 'teeth';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Vec {
  x: number;
  y: number;
}

/** What the player wants this step. Edges are true for one step only. */
export interface Intent {
  moveX: -1 | 0 | 1;
  aimY: -1 | 0 | 1;
  jumpPressed: boolean;
  jumpHeld: boolean;
  fireHeld: boolean;
  dashPressed: boolean;
  meleePressed: boolean;
  swapPressed: boolean;
  lockHeld: boolean;
}

export const idleIntent = (): Intent => ({
  moveX: 0,
  aimY: 0,
  jumpPressed: false,
  jumpHeld: false,
  fireHeld: false,
  dashPressed: false,
  meleePressed: false,
  swapPressed: false,
  lockHeld: false,
});

export interface WeaponSlot {
  id: WeaponId;
  mod: ModId | null;
  heat: number;
  overheated: boolean;
  cooldown: number;
  /** Seconds since the last shot, for the cooling delay. */
  sinceShot: number;
}

export interface Loadout {
  runner: RunnerId;
  rivetMod: ModId | null;
  secondary: WeaponId | null;
  secondaryMod: ModId | null;
  /** Mods the player owns, applied to weapons picked up mid-stage. */
  mods: Partial<Record<WeaponId, ModId>>;
  plating: number;
  radiator: number;
  dashCoil: number;
  magnet: number;
  punch: number;
  spare: number;
}

export interface Player {
  x: number;
  /** Feet. */
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  onGround: boolean;
  /** Id of the mover or ledge being stood on. */
  groundId: string | null;
  coyote: number;
  buffer: number;
  jumping: boolean;
  airJumps: number;
  airDash: boolean;
  dashT: number;
  dashCd: number;
  dashDir: 1 | -1;
  dashHits: number[];
  dropT: number;
  dropId: string | null;
  hover: number;
  hovering: boolean;
  crouching: boolean;
  locked: boolean;
  aimX: number;
  aimY: number;
  hp: number;
  maxHp: number;
  invuln: number;
  hurtT: number;
  deadT: number;
  dead: boolean;
  meleeT: number;
  meleeCd: number;
  meleeHits: number[];
  slots: [WeaponSlot, WeaponSlot | null];
  active: 0 | 1;
  safeX: number;
  safeY: number;
  landT: number;
  runPhase: number;
  /** Seconds since last fired, for the arm kick. */
  recoil: number;
}

export type BulletKind =
  | 'rivet'
  | 'pellet'
  | 'lance'
  | 'disc'
  | 'orb'
  | 'parry'
  | 'bomb'
  | 'slag'
  | 'flame'
  | 'beamshot';

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  friendly: boolean;
  kind: BulletKind;
  life: number;
  gravity: number;
  pierce: number;
  bounces: number;
  /** Enemy and part ids already damaged by this shot. */
  hits: number[];
  burn: boolean;
  stun: number;
  returning: boolean;
}

export type EnemyType =
  | 'scrapper'
  | 'picket'
  | 'bulwark'
  | 'lobber'
  | 'gnat'
  | 'turret'
  | 'hopper'
  | 'lamplighter'
  | 'stoker'
  | 'mender'
  | 'tick'
  | 'gyro'
  | 'ramhound'
  | 'cart';

export interface Enemy {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  state: string;
  /** Seconds in the current state. */
  t: number;
  aim: number;
  onGround: boolean;
  stun: number;
  flash: number;
  burn: number;
  homeX: number;
  homeY: number;
  awake: boolean;
  data: number;
  shieldT: number;
  spawnKey: string;
}

export type ZoneKind =
  | 'mortar'
  | 'slam'
  | 'beam'
  | 'column'
  | 'floor'
  | 'cargo'
  | 'steam'
  | 'sweep'
  | 'shock';

/** A telegraphed danger: it warns for `warn` seconds, then hurts for `live`. */
export interface Zone {
  id: number;
  kind: ZoneKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  warn: number;
  warnTotal: number;
  live: number;
  liveTotal: number;
  dmg: number;
}

export interface BossPart {
  id: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Own health; 0 means the part shares the boss bar. */
  hp: number;
  maxHp: number;
  open: boolean;
  /** Touching it hurts. */
  solid: boolean;
  dead: boolean;
  flash: number;
}

export type BossId =
  | 'crane'
  | 'shunter'
  | 'gunship'
  | 'warden'
  | 'ladle'
  | 'crucible'
  | 'talons'
  | 'hookmaster';

export interface Boss {
  id: BossId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  phase: number;
  phases: number;
  state: string;
  t: number;
  /** Position in the current attack rotation. */
  step: number;
  count: number;
  aim: number;
  facing: 1 | -1;
  flash: number;
  dying: number;
  parts: BossPart[];
  floorY: number;
  x0: number;
  x1: number;
}

export type PickupKind = 'weapon' | 'tag' | 'health' | 'scrap';

export interface Pickup {
  id: number;
  x: number;
  y: number;
  vy: number;
  kind: PickupKind;
  weapon: WeaponId | null;
  value: number;
  /** Authored pickups carry their index so they stay taken after a respawn. */
  key: string;
  life: number;
  floorY: number;
}

export type SimEventType =
  | 'shot'
  | 'enemyShot'
  | 'arc'
  | 'hit'
  | 'clank'
  | 'kill'
  | 'explode'
  | 'hurt'
  | 'death'
  | 'respawn'
  | 'jump'
  | 'airjump'
  | 'land'
  | 'dash'
  | 'melee'
  | 'reflect'
  | 'overheat'
  | 'vented'
  | 'swap'
  | 'pickup'
  | 'checkpoint'
  | 'telegraph'
  | 'bossStart'
  | 'bossPhase'
  | 'bossDown'
  | 'clear'
  | 'over'
  | 'crumble'
  | 'slam'
  | 'warning'
  | 'hover';

export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  /** Free-form detail: weapon id, enemy type, direction. */
  tag: string;
  value: number;
  x2: number;
  y2: number;
}

export interface Crumble {
  id: string;
  /** Seconds since first stood on; -1 while untouched. */
  t: number;
}

export interface RunStats {
  kills: number;
  shots: number;
  hits: number;
  damageTaken: number;
  deaths: number;
  reflects: number;
  dashThroughs: number;
  bosses: number;
  flawlessBosses: number;
  maxCombo: number;
  tags: number;
  scrap: number;
}

/** What landed the last blow, so a lost run can say why. */
export type HitCause = 'shot' | 'blast' | 'body' | 'hazard' | 'fall' | 'rising' | 'boss';

export interface World {
  lastHit: HitCause;
  /** Score safe from a respawn: what was held at the last checkpoint. */
  banked: number;
  /** Scrap picked up this stage that is already written to the save. */
  scrapBanked: number;
  stage: StageId;
  difficulty: DifficultyId;
  mode: ModeId;
  loadout: Loadout;
  assists: { autoFire: boolean; extraHealth: boolean };
  /** Geometry only: no enemies, bosses or gates. For reachability proofs. */
  peaceful: boolean;
  time: number;
  rng: number;
  nextId: number;
  player: Player;
  enemies: Enemy[];
  bullets: Bullet[];
  zones: Zone[];
  pickups: Pickup[];
  crumbles: Crumble[];
  boss: Boss | null;
  cam: Vec;
  lock: { x0: number; x1: number } | null;
  /** Keys of one-shot things already done: spawn groups, arenas, pickups. */
  done: string[];
  /** Set-piece start times by key. */
  timers: Record<string, number>;
  checkpoint: number;
  lives: number;
  score: number;
  combo: number;
  comboT: number;
  stats: RunStats;
  bossDamageTaken: number;
  status: 'playing' | 'cleared' | 'over';
  statusT: number;
  events: SimEvent[];
}
