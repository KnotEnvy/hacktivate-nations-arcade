import type { RivalId } from '../content/stages';

export interface DriveInput {
  steer: -1 | 0 | 1;
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  fire: boolean;
  boost: boolean;
  weapon: boolean;
}

export type CarKind = 'civilian' | 'ram' | 'shooter' | 'armored' | 'van' | 'rival';
export type Weapon = 'missile' | 'oil' | 'smoke';
export type Cause = 'ram' | 'bullet' | 'bomb' | 'barrier' | 'mine' | 'civilians';

export interface Car {
  id: number;
  kind: CarKind;
  rival: RivalId | null;
  /** Distance down the road, which only grows. */
  z: number;
  /** Road half-widths from the centre; beyond 1 is off the tarmac. */
  x: number;
  /** km/h */
  speed: number;
  /** Sideways shove still being paid off, half-widths per second. */
  bump: number;
  hp: number;
  maxHp: number;
  paint: number;
  age: number;
  /** Seconds to the next attack, and how far into its warning it is. */
  cool: number;
  windup: number;
  targetX: number;
  alive: boolean;
  /** Seconds it keeps flashing after being hit. */
  hurt: number;
  /** Already counted as a near miss. */
  passed: boolean;
}

export interface Shot {
  z: number;
  x: number;
  kind: 'bullet' | 'missile' | 'enemy';
  life: number;
}

export type HazardKind = 'oil' | 'smoke' | 'mine' | 'ice' | 'slick';

export interface Hazard {
  z: number;
  x: number;
  kind: HazardKind;
  life: number;
  alive: boolean;
}

export interface Bomb {
  /** Metres ahead of the player; the mark travels with them. */
  dz: number;
  x: number;
  t: number;
}

export interface Chopper {
  x: number;
  hp: number;
  t: number;
  nextBomb: number;
  leaving: number;
}

export interface RaceStats {
  distance: number;
  speed: number;
  max_speed: number;
  combo: number;
  max_combo: number;
  powerups_used: number;
  enemies_destroyed: number;
  civilians_lost: number;
  van_pickups: number;
  sections_cleared: number;
  pacifist_distance: number;
  choppers_killed: number;
  perfect_sections: number;
  unique_sections_visited: number;
  shots_fired: number;
  rivals_beaten: number;
  nox_beaten: number;
  big_drifts: number;
}

export type RaceEvent =
  | { type: 'go'; life: number }
  | { type: 'gun' }
  | { type: 'hit'; x: number; z: number }
  | { type: 'explode'; x: number; z: number; big: boolean }
  | { type: 'score'; x: number; z: number; points: number; combo: number }
  | { type: 'bump'; x: number; heavy: boolean }
  | { type: 'damage'; cause: Cause }
  | { type: 'civilianLost'; left: number }
  | { type: 'dock'; weapon: Weapon }
  | { type: 'weapon'; weapon: Weapon }
  | { type: 'boost' }
  | { type: 'turbo'; tier: number }
  | { type: 'nearMiss'; points: number }
  | { type: 'incoming'; what: 'ram' | 'van' | 'shot' | 'bomb' | 'mine' }
  | { type: 'chopper' }
  | { type: 'bombBlast'; x: number; dz: number }
  | { type: 'rival'; rival: RivalId }
  | { type: 'rivalDown'; rival: RivalId; points: number }
  | { type: 'rivalFled'; rival: RivalId }
  | { type: 'stageClear'; bonus: number; next: number; perfect: boolean }
  | { type: 'lap'; lap: number }
  | { type: 'extraLife' }
  | { type: 'wreck'; cause: Cause }
  | { type: 'over' };

export const emptyStats = (): RaceStats => ({
  distance: 0,
  speed: 0,
  max_speed: 0,
  combo: 1,
  max_combo: 1,
  powerups_used: 0,
  enemies_destroyed: 0,
  civilians_lost: 0,
  van_pickups: 0,
  sections_cleared: 0,
  pacifist_distance: 0,
  choppers_killed: 0,
  perfect_sections: 0,
  unique_sections_visited: 1,
  shots_fired: 0,
  rivals_beaten: 0,
  nox_beaten: 0,
  big_drifts: 0,
});
