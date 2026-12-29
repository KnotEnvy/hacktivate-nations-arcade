/**
 * A driver with human limits, used to prove the road can be finished and to
 * compare a beginner with someone who has learned it. It only looks at what is
 * on screen and changes its mind every `think` seconds.
 */
import type { Race } from '../sim/race';
import { segmentAt } from '../sim/track';
import type { Car, DriveInput } from '../sim/types';

export interface Skill {
  think: number;
  /** How far ahead dangers are noticed, metres. */
  sight: number;
  /** Uses drift, nitro and special weapons. */
  tricks: boolean;
  /** Chance per decision of doing something silly. */
  careless: number;
}

export const SKILLED: Skill = { think: 0.12, sight: 110, tricks: true, careless: 0 };
export const CASUAL: Skill = { think: 0.36, sight: 55, tricks: false, careless: 0.05 };

const LANES = [-0.72, -0.24, 0.24, 0.72];
const IDLE: DriveInput = { steer: 0, throttle: false, brake: false, drift: false, fire: false, boost: false, weapon: false };

export class DriverBot {
  private wait = 0;
  private held: DriveInput = IDLE;
  private target = 0.24;

  constructor(private readonly skill: Skill, private readonly rng: () => number) {}

  decide(race: Race, dt: number): DriveInput {
    if ((this.wait -= dt) > 0) return this.steerTo(race, { ...this.held, weapon: false });
    this.wait = this.skill.think;
    this.held = this.think(race);
    return this.steerTo(race, this.held);
  }

  private steerTo(race: Race, input: DriveInput): DriveInput {
    const p = race.player;
    const gap = this.target - (p.x + p.vx * 0.12);
    const curve = segmentAt(race.track, p.z).curve;
    // Lean into the bend as well as toward the lane.
    const want = gap + curve * 6 * Math.pow(p.speed / 400, 2);
    return { ...input, steer: want > 0.07 ? 1 : want < -0.07 ? -1 : 0 };
  }

  private think(race: Race): DriveInput {
    const p = race.player;
    const skill = this.skill;
    const ahead = (z: number) => z - p.z;
    const hostiles = race.cars.filter(c => c.kind !== 'civilian' && c.kind !== 'van');
    const danger = LANES.map(lane => {
      let cost = Math.abs(lane - p.x) * 0.6 + Math.abs(lane) * 0.3;
      for (const car of race.cars) {
        const dz = ahead(car.z);
        if (car.kind === 'van' || dz < -8 || dz > skill.sight || Math.abs(car.x - lane) > 0.34) continue;
        cost += (car.kind === 'civilian' || car.kind === 'armored' ? 8 : 3) * (1 - Math.max(0, dz) / (skill.sight + 1));
      }
      for (const h of race.hazards) {
        const dz = ahead(h.z);
        if ((h.kind === 'mine' || h.kind === 'slick' || h.kind === 'ice') && dz > -2 && dz < skill.sight && Math.abs(h.x - lane) < 0.3) cost += h.kind === 'ice' ? 2 : 7;
      }
      for (const shot of race.shots) {
        const dz = ahead(shot.z);
        if (shot.kind === 'enemy' && dz > -3 && dz < skill.sight && Math.abs(shot.x - lane) < 0.22) cost += 10;
      }
      for (const bomb of race.bombs) if (Math.abs(bomb.x - lane) < 0.36) cost += 12;
      return cost;
    });

    const van = race.cars.find(c => c.kind === 'van' && ahead(c.z) > 0 && ahead(c.z) < 120);
    const wantsVan = van && (!race.weapon || race.ammo <= 1);
    const prey = hostiles
      .filter(c => c.kind !== 'armored' && ahead(c.z) > 4 && ahead(c.z) < 140)
      .sort((a, b) => a.z - b.z)[0];

    let best = danger.indexOf(Math.min(...danger));
    this.target = LANES[best];
    // Line up on a target when its lane is no worse than a little risky.
    const near = (x: number) => LANES.reduce((a, lane, i) => (Math.abs(lane - x) < Math.abs(LANES[a] - x) ? i : a), 0);
    if (wantsVan && danger[near(van.x)] < 6) this.target = van.x;
    else if (prey && danger[near(prey.x)] < danger[best] + 2) {
      best = near(prey.x);
      this.target = Math.max(-0.8, Math.min(0.8, prey.x));
    }
    if (this.rng() < skill.careless) this.target = LANES[Math.floor(this.rng() * 4)];

    const lined = (c: Car) => Math.abs(c.x - p.x) < 0.28 && ahead(c.z) > 0 && ahead(c.z) < 150;
    const target = hostiles.filter(lined).sort((a, b) => a.z - b.z)[0];
    const civilian = race.cars.filter(c => (c.kind === 'civilian') && lined(c)).sort((a, b) => a.z - b.z)[0];
    const clearShot = !civilian || (!!target && target.z < civilian.z);
    const overhead = !!race.chopper && Math.abs(race.chopper.x - p.x) < 0.4 && !civilian;
    const fire = clearShot && (!!target || overhead || (skill.careless > 0 && this.rng() < 0.1));

    const curve = segmentAt(race.track, p.z + 30).curve;
    const slammer = hostiles.find(c => c.windup > 0 && Math.abs(ahead(c.z)) < 10 && c.kind !== 'shooter');
    const blocked = race.cars.some(c => c.kind !== 'van' && ahead(c.z) > 0 && ahead(c.z) < 22 && Math.abs(c.x - p.x) < 0.3);
    const tight = Math.abs(curve) > 0.035 && !skill.tricks && p.speed > 280;
    const weapon =
      skill.tricks &&
      !!race.weapon &&
      (race.weapon === 'missile'
        ? !!target || !!race.chopper
        : hostiles.some(c => Math.abs(ahead(c.z)) < 14));

    return {
      steer: 0,
      throttle: false,
      brake: tight || (!!slammer && this.rng() < 0.8) || (blocked && danger[best] > 6),
      drift: skill.tricks && Math.abs(curve) > 0.012 && p.speed > 250 && Math.sign(curve) !== 0,
      boost: skill.tricks && p.nitro > 0.6 && danger[best] < 2 && !blocked,
      fire,
      weapon,
    };
  }
}
