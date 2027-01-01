// The simulation's vocabulary. Nothing in sim/ draws, plays a sound or reads
// input devices: it takes intents, advances a World and reports SimEvents, so
// tests and balance runs can drive exactly what the player plays.

export type KindId = 'vela' | 'brugg' | 'sable' | 'oryx' | 'juno' | 'pell';
export type ArenaId = 'ring' | 'brass' | 'ember' | 'salt' | 'crown';
export type PersonaId =
  | 'opportunist'
  | 'duelist'
  | 'bully'
  | 'coward'
  | 'showman';
export type Difficulty = 'squire' | 'gladiator' | 'champion';
export type BossId =
  | 'ironstag'
  | 'mirage'
  | 'sunqueen'
  | 'quarrylord'
  | 'palefox'
  | 'firstspear'
  | 'breakwater'
  | 'oldthunder';
/** What a champion wears on its head. */
export type Crest = 'antlers' | 'halo' | 'shards';

export type Shape =
  /** A wedge around the facing direction, from the attacker's centre. */
  | { t: 'arc'; reach: number; half: number }
  /** A straight lane out in front. */
  | { t: 'line'; len: number; width: number }
  /** A disc `off` units ahead (negative is behind, 0 is centred). */
  | { t: 'circle'; r: number; off: number };

export interface HitSpec {
  dmg: number;
  /** Stagger damage against the poise meter. */
  poise: number;
  /** Knockback speed in units per second. */
  push: number;
  down?: boolean;
  /** Cannot be parried; drawn with a red warning. */
  unblockable?: boolean;
  /** Drags the victim toward the attacker instead of away. */
  pull?: boolean;
}

export type SwingSound = 'blade' | 'heavy' | 'thrust' | 'chain' | 'punch';

export interface Move extends HitSpec {
  id: string;
  startup: number;
  active: number;
  recovery: number;
  /** Seconds into recovery after which the next attack may start. */
  cancel: number;
  /** Distance stepped forward over startup and active. */
  lunge: number;
  shape: Shape;
  sound: SwingSound;
  /** The step passes through bodies instead of stopping at them. */
  through?: boolean;
  /** Posed like this other move, for alternates. */
  as?: string;
}

export interface Strike {
  /** Seconds into the script when it lands. */
  at: number;
  dur: number;
  /** Seconds of ground warning before `at`. */
  warn?: number;
  shape: Shape;
  /** Where it is centred: on the caster, or fixed when the script begins. */
  anchor: 'self' | 'target' | 'spread';
  hit: HitSpec;
  /** Re-hits the same victim after this many seconds. */
  every?: number;
  /** Offset applied to the facing direction, for sweeps. */
  turn?: number;
}

/** A scripted special: a signature move or a champion's set piece. */
export interface Script {
  id: string;
  name: string;
  duration: number;
  /** Window in which the caster cannot be hit. */
  invuln?: [number, number];
  motion: 'stand' | 'drift' | 'leap' | 'blink' | 'charge';
  /** For leap and charge: when the movement happens. */
  travel?: [number, number];
  /** Charge speed in units per second. */
  speed?: number;
  strikes: Strike[];
  /** Posed like this other script, for alternates. */
  as?: string;
  /** Sets the drum to full tempo for this many seconds. */
  tempo?: number;
}

export interface KitStats {
  hp: number;
  speed: number;
  poise: number;
  /** Divides knockback taken. */
  weight: number;
  dodgeDist: number;
  dodgeTime: number;
  iframes: number;
  charges: number;
  parryWindow: number;
}

export interface Kit {
  id: KindId;
  name: string;
  title: string;
  style: string;
  passive: { name: string; text: string };
  signature: { name: string; text: string };
  stats: KitStats;
  lights: Move[];
  heavy: Move;
  /** Heavy holds to charge up to this many seconds (0 = no charge). */
  charge: number;
  script: Script;
  /** 1..3 for the select screen. */
  rating: { power: number; speed: number; reach: number; ease: number };
}

export interface Intent {
  mx: number;
  my: number;
  attack: boolean;
  heavy: boolean;
  heavyHeld: boolean;
  dodge: boolean;
  parry: boolean;
  sig: boolean;
  /** Raise a guard against light blows. Only rivals have one. */
  block: boolean;
  /** Direction the player wants to face (mouse aim), in radians. */
  aim: number | null;
}

export const emptyIntent = (): Intent => ({
  mx: 0,
  my: 0,
  attack: false,
  heavy: false,
  heavyHeld: false,
  dodge: false,
  parry: false,
  sig: false,
  block: false,
  aim: null,
});

export type FighterState =
  | 'free'
  | 'attack'
  | 'charge'
  | 'dodge'
  | 'parry'
  | 'guard'
  | 'hurt'
  | 'stagger'
  | 'down'
  | 'getup'
  | 'script'
  | 'taunt'
  | 'ko'
  | 'victory';

export interface AiMind {
  persona: PersonaId;
  targetId: number;
  think: number;
  /** Seconds left holding an attack token (0 = none). */
  token: number;
  tokenRest: number;
  orbit: number;
  /** Attack id already reacted to, so each swing gets one roll. */
  seen: number;
  react: { at: number; kind: 'dodge' | 'parry' | 'guard'; dir: number } | null;
  /** How often the player has repeated themselves at this rival lately. */
  read: number;
  /** Seconds left to answer a blow it has just blocked. */
  counter: number;
  /** Scales the pause between its turns: single combat leaves little. */
  rest: number;
  /** Holds its guard up by habit (training partners). */
  turtle: boolean;
  /** Lights still to throw in the current string. */
  string: number;
  wantHeavy: boolean;
  chargeFor: number;
  mood: 'engage' | 'circle' | 'flee' | 'taunt';
  moodTime: number;
  /** For the reaction icon over their head. */
  emote: 'none' | 'alert' | 'scared' | 'angry' | 'glee';
  emoteTime: number;
  mx: number;
  my: number;
  /** How readily it defends; duellists in single combat are warier. */
  guard: number;
}

export interface Strikezone {
  x: number;
  y: number;
  face: number;
  done: boolean;
}

/** The moves a fighter brought: the kit's own, or mastered alternates. */
export interface Loadout {
  heavy: Move;
  charge: number;
  special: Script;
}

export interface Fighter {
  id: number;
  kind: KindId;
  name: string;
  isPlayer: boolean;
  boss: BossId | null;
  variant: number;
  scale: number;
  radius: number;
  stats: KitStats;
  loadout: Loadout;
  /** Outgoing damage multiplier. */
  power: number;
  /** Stretches startup so rivals telegraph more on easier settings. */
  windup: number;
  /** Least wind-up a rival's opening blow shows, in seconds. */
  tell: number;
  /** Seconds during which the next blow comes off a shortened wind-up. */
  sharp: number;
  /** Rivals sharing a team leave each other alone. 0 = on its own. */
  team: number;
  /** Extra hold on this swing: a seasoned rival does not keep a steady beat. */
  hold: number;
  /** How far a rival's opening wind-up may be drawn out, in seconds. */
  guile: number;
  /** Light blows that have rocked it since it last had a breather. */
  flinch: number;
  /** The current swing has met something. */
  connected: boolean;
  /** The current swing missed, and is paying for it. */
  whiffed: boolean;
  /** Seconds before a parry that caught nothing may be tried again. */
  parryRest: number;
  /** Champion phase, and its place in that phase's pattern. */
  phase: number;
  beat: number;
  enraged: boolean;
  /** A mirage: one blow ends it, and it throws no shadow. */
  image: boolean;
  /** A boon carried openly into the bout. */
  mark: string | null;

  x: number;
  y: number;
  /** Walking velocity, for animation. */
  vx: number;
  vy: number;
  /** Knockback velocity. */
  kx: number;
  ky: number;
  face: number;

  hp: number;
  maxHp: number;
  poise: number;
  calm: number;
  sig: number;

  state: FighterState;
  t: number;
  /** Length of the current timed state. */
  dur: number;
  move: Move | null;
  /** Unique per swing so reactions and multi-hits can be tracked. */
  swing: number;
  combo: number;
  comboGrace: number;
  charge: number;
  dodgeDir: number;
  script: Script | null;
  zones: Strikezone[];
  hit: Map<number, number>;
  /** Seconds into a dodge that already counted as perfect. */
  dodged: boolean;

  invuln: number;
  freeze: number;
  riposte: number;
  empowered: number;
  tempo: number;
  tempoTime: number;
  charges: number;
  recharge: number;
  burn: number;
  slow: number;
  flash: number;
  hazardRest: number;
  /** True while knockback can still slam a wall or bowl someone over. */
  flying: boolean;
  lastHitBy: number;
  secondWind: boolean;
  unshaken: number;
  hitsTaken: number;

  buf: {
    attack: number;
    heavy: number;
    dodge: number;
    parry: number;
    sig: number;
  };

  boons: Map<string, number>;
  ai: AiMind | null;
}

export interface Hazard {
  kind: 'spikes' | 'sweeper' | 'vent' | 'sink' | 'geyser' | 'stone';
  x: number;
  y: number;
  r: number;
  t: number;
  period: number;
  warn: number;
  on: number;
  angle: number;
  /** Rolling stone velocity. */
  vx: number;
  vy: number;
}

export interface Gift {
  kind: 'gourd' | 'drum';
  x: number;
  y: number;
  /** Seconds until it lands. */
  fall: number;
  life: number;
}

export type SimEvent =
  | {
      t: 'swing';
      x: number;
      y: number;
      sound: SwingSound;
      player: boolean;
      heavy: boolean;
    }
  | {
      t: 'hit';
      x: number;
      y: number;
      by: number;
      to: number;
      dmg: number;
      heavy: boolean;
      sweet: boolean;
      player: boolean;
      angle: number;
      /** From a signature or set piece. */
      script: boolean;
      riposte: boolean;
      /** Struck from behind. */
      back: boolean;
      swing: number;
    }
  | {
      t: 'block';
      x: number;
      y: number;
      by: number;
      to: number;
      player: boolean;
    }
  | { t: 'break'; x: number; y: number; id: number; player: boolean }
  | { t: 'trapped'; id: number }
  | { t: 'phase'; x: number; y: number; id: number }
  | {
      t: 'banner';
      text: string;
      tone: 'cream' | 'red' | 'teal' | 'rose';
    }
  | {
      t: 'parry';
      x: number;
      y: number;
      by: number;
      to: number;
      player: boolean;
    }
  | { t: 'dodge'; x: number; y: number; player: boolean }
  | { t: 'perfect'; x: number; y: number; player: boolean }
  | { t: 'stagger'; x: number; y: number; id: number; player: boolean }
  | { t: 'down'; x: number; y: number; id: number; player: boolean }
  | {
      t: 'ko';
      x: number;
      y: number;
      id: number;
      by: number;
      player: boolean;
      byPlayer: boolean;
      cause: 'blow' | 'hazard' | 'ring' | 'wall' | 'burn';
    }
  | { t: 'wall'; x: number; y: number; id: number; player: boolean }
  | { t: 'hazard'; x: number; y: number; kind: Hazard['kind'] }
  | { t: 'script'; x: number; y: number; id: number; player: boolean }
  | { t: 'strike'; x: number; y: number; r: number; player: boolean }
  | { t: 'charge'; x: number; y: number; player: boolean }
  | { t: 'taunt'; x: number; y: number; id: number; player: boolean }
  | { t: 'gift'; x: number; y: number; kind: Gift['kind']; taken: boolean }
  | { t: 'ring' }
  | { t: 'favour'; level: number };

export type DemandId = 'parry' | 'heavy' | 'perfect' | 'taunt' | 'slam';

/** Something the stands call for, against the clock. */
export interface Demand {
  id: DemandId;
  have: number;
  need: number;
  left: number;
}

/** A prize on the sand: stand in its circle uncontested to take it. */
export interface Relic {
  x: number;
  y: number;
  r: number;
  /** -1 (rivals have it) .. 1 (yours). */
  hold: number;
}

export interface Tally {
  damageDealt: number;
  damageTaken: number;
  kos: number;
  parries: number;
  perfects: number;
  hazardKos: number;
  peakFavour: number;
  /** Favour-weighted score earned in this bout. */
  score: number;
}

export interface World {
  arena: ArenaId;
  difficulty: Difficulty;
  time: number;
  radius: number;
  ringRadius: number;
  ringDelay: number;
  fighters: Fighter[];
  hazards: Hazard[];
  gifts: Gift[];
  demand: Demand | null;
  relic: Relic | null;
  /** Quiet easing of the harm the player takes after a run of losses. */
  softness: number;
  events: SimEvent[];
  rng: () => number;
  favour: number;
  favourLevel: number;
  recentMoves: string[];
  giftClock: number;
  nextId: number;
  swingId: number;
  tally: Tally;
  /** Player-facing assists. */
  lockOn: boolean;
  damageAssist: boolean;
  lockedId: number;
}
