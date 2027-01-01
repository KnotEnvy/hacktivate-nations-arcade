import type { PowerKind, RockSize, SaucerKind } from '../data/constants';
import type { WaveKind } from '../data/waves';

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Ship extends Body {
  angle: number;
  thrusting: boolean;
  braking: boolean;
  invulnerable: number;
  shield: number;
  rapid: number;
  spread: number;
  warpClock: number;
  fireClock: number;
  /** Deflector: ready when zero and the upgrade is fitted. */
  deflectorClock: number;
  alive: boolean;
}

export interface Shot extends Body {
  id: number;
  life: number;
  damage: number;
  pierce: number;
  hit: number[];
}

export interface FoeShot extends Body {
  life: number;
}

export type RockKind = 'stone' | 'crystal' | 'monolith';

/** Elite rocks: one leaves a live charge, one steers for the ship. */
export type RockTrait = 'plain' | 'volatile' | 'hunting';

export interface Rock extends Body {
  id: number;
  kind: RockKind;
  trait: RockTrait;
  /** Seconds left of fading in, during which it cannot touch the ship. */
  birth: number;
  size: RockSize;
  r: number;
  hp: number;
  maxHp: number;
  angle: number;
  spin: number;
  /** Outline radii around the centre, as fractions of r. */
  shape: number[];
  flash: number;
  /** Meteors cross the screen once instead of wrapping. */
  meteor: boolean;
  chipped: number;
}

export interface Saucer extends Body {
  id: number;
  kind: SaucerKind;
  r: number;
  hp: number;
  clock: number;
  turn: number;
  telegraph: number;
  flash: number;
  t: number;
  /** What a thief is carrying off. */
  loot: PowerKind | null;
  dodge: number;
  /** Came for a loitering ship: it does not miss. */
  stalker: boolean;
  /** Shots still to fire in this volley, and the time to the next. */
  volley: number;
  volleyClock: number;
}

/** Something about to enter from a side, so it can be seen coming. */
export interface Incoming {
  what: SaucerKind | 'meteor';
  left: boolean;
  y: number;
  clock: number;
  stalker: boolean;
}

export interface MotherNode {
  id: number;
  offset: number;
  hp: number;
  flash: number;
}

export interface Mothership extends Body {
  id: number;
  hp: number;
  maxHp: number;
  angle: number;
  nodes: MotherNode[];
  fireClock: number;
  launchClock: number;
  flash: number;
  telegraph: number;
}

export interface Mine extends Body {
  id: number;
  /** Seconds left once armed; negative while asleep. */
  fuse: number;
  t: number;
}

export interface Well {
  x: number;
  y: number;
  t: number;
}

export interface Drop extends Body {
  id: number;
  kind: PowerKind;
  life: number;
  t: number;
}

export interface Controls {
  left: boolean;
  right: boolean;
  thrust: boolean;
  brake: boolean;
  fire: boolean;
  /** True on the step the warp key went down. */
  warp: boolean;
}

export type Phase = 'wave' | 'clear' | 'upgrade' | 'dying' | 'over';

export type Cause =
  | 'ROCK'
  | 'METEOR'
  | 'SAUCER'
  | 'SAUCER FIRE'
  | 'MINE'
  | 'GRAVITY'
  | 'MOTHERSHIP';

export type Tone = 'score' | 'good' | 'bad' | 'power';

export type GameEvent =
  | { type: 'wave'; wave: number; kind: WaveKind }
  | { type: 'fire' }
  | { type: 'hit'; x: number; y: number }
  | {
      type: 'rock';
      x: number;
      y: number;
      r: number;
      size: RockSize;
      crystal: boolean;
    }
  | { type: 'monolith'; x: number; y: number }
  | { type: 'saucer'; x: number; y: number; kind: SaucerKind }
  | { type: 'saucerIn'; kind: SaucerKind }
  | { type: 'nodeDown'; x: number; y: number }
  | { type: 'mothershipDown'; x: number; y: number }
  | { type: 'foeFire'; x: number }
  | { type: 'incoming'; x: number }
  | { type: 'camper'; x: number; y: number }
  | { type: 'armed'; x: number }
  | { type: 'blast'; x: number; y: number; r: number }
  | { type: 'chain'; x: number; y: number; to: { x: number; y: number } }
  | {
      type: 'warp';
      from: { x: number; y: number };
      to: { x: number; y: number };
    }
  | { type: 'deflect'; x: number; y: number }
  | { type: 'death'; x: number; y: number; cause: Cause }
  | { type: 'respawn'; x: number; y: number }
  | { type: 'drop'; x: number; y: number }
  | { type: 'collect'; x: number; y: number; kind: PowerKind }
  | { type: 'stolen'; x: number; y: number }
  | { type: 'bomb'; x: number; y: number }
  | { type: 'extraShip' }
  | { type: 'clear'; wave: number; bonus: number; flawless: boolean }
  | { type: 'popup'; x: number; y: number; text: string; tone: Tone };
