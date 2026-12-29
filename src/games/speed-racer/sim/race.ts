/**
 * One run down the coast, as pure state. `step` takes what the driver is doing
 * and returns what happened; nothing here draws, sounds or waits.
 */
import { STAGES, type RivalId, type Stage } from '../content/stages';
import { drive, freshPlayer, type Player } from './player';
import { buildTrack, segmentAt, type Track } from './track';
import {
  AMMO,
  CARS,
  CHOPPER,
  CIVILIAN_LIMIT,
  COMBO_TIME,
  FIRE_EVERY,
  KMH,
  LIFE_SCORES,
  MAX_COMBO,
  MAX_HP,
  MAX_LIVES,
  PLAYER_WIDTH,
  RIVALS,
  ROAD_HALF,
  START_LIVES,
  halfWidth,
  type CarSpec,
} from './tuning';
import {
  emptyStats,
  type Bomb,
  type Car,
  type CarKind,
  type Cause,
  type Chopper,
  type DriveInput,
  type Hazard,
  type RaceEvent,
  type RaceStats,
  type Shot,
  type Weapon,
} from './types';

export type RacePhase = 'ready' | 'race' | 'wreck' | 'over';

export const READY_TIME = 1.8;
export const WRECK_TIME = 1.8;
const LANES = [-0.72, -0.24, 0.24, 0.72];
const WEAPONS: Weapon[] = ['missile', 'oil', 'smoke'];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const specOf = (car: Car): CarSpec => (car.kind === 'rival' ? RIVALS[car.rival!] : CARS[car.kind]);
export const hostile = (car: Car): boolean => car.kind !== 'civilian' && car.kind !== 'van';

export class Race {
  readonly track: Track = buildTrack();
  player: Player = freshPlayer();
  cars: Car[] = [];
  shots: Shot[] = [];
  hazards: Hazard[] = [];
  bombs: Bomb[] = [];
  chopper: Chopper | null = null;
  stats: RaceStats = emptyStats();

  phase: RacePhase = 'ready';
  phaseT = 0;
  time = 0;
  score = 0;
  pickups = 0;
  lives = START_LIVES;
  life = 1;
  stageIndex = 0;
  lap = 1;
  combo = 1;
  comboLeft = 0;
  civiliansThisLife = 0;
  weapon: Weapon | null = null;
  ammo = 0;
  wreckCause: Cause = 'ram';

  private events: RaceEvent[] = [];
  private nextId = 1;
  private visited = new Set<number>([0]);
  private civiliansThisStage = 0;
  private quietRun = 0;
  private metreAcc = 0;
  private lifeIndex = 0;
  private fireIn = 0;
  private barrel = 1;
  private weaponIn = 0;
  private spawnIn = 2.5;
  private vanIn = 7;
  private mineIn = 3;
  private iceIn = 3;
  private rivalAt = Infinity;
  private chopperAt = Infinity;
  private stageStart = 0;
  private noxCalled = false;

  constructor(private readonly rng: () => number) {
    this.enterStage(0);
    // The supply truck pulls away as the run starts, one lane over.
    this.addCar('van', 5, -0.24, 260).paint = 0;
  }

  get stage(): Stage {
    return STAGES[this.stageIndex];
  }

  /** 0..1 through the current section. */
  get progress(): number {
    const end = this.track.starts[this.stageIndex + 1] ?? this.track.length;
    const span = end - this.track.starts[this.stageIndex];
    return clamp((this.player.z - this.stageStart) / span, 0, 1);
  }

  get rival(): Car | undefined {
    return this.cars.find(c => c.kind === 'rival');
  }

  private enterStage(index: number): void {
    this.stageIndex = index;
    this.stageStart = (this.lap - 1) * this.track.length + this.track.starts[index];
    this.rivalAt = this.stage.rival ? this.stageStart + 700 : Infinity;
    this.chopperAt = this.stage.chopper ? this.stageStart + 1500 : Infinity;
    this.civiliansThisStage = 0;
    this.noxCalled = false;
  }

  step(dt: number, input: DriveInput): RaceEvent[] {
    this.time += dt;
    if (this.phase !== 'over') {
      if (this.phase === 'wreck') this.tickWreck(dt);
      else this.tickDriving(dt, input);
    }
    this.sync();
    const out = this.events;
    this.events = [];
    return out;
  }

  private tickDriving(dt: number, input: DriveInput): void {
    const p = this.player;
    this.phaseT += dt;
    if (this.phase === 'ready' && this.phaseT >= READY_TIME) {
      this.phase = 'race';
      this.events.push({ type: 'go', life: this.life });
    }
    const seg = segmentAt(this.track, p.z);
    const result = drive(p, input, seg.curve, this.stage.surface, dt);
    if (result.turbo) {
      if (result.turbo === 3) this.stats.big_drifts++;
      this.events.push({ type: 'turbo', tier: result.turbo });
    }
    if (result.boosted) this.events.push({ type: 'boost' });
    const moved = p.speed * KMH * dt;
    p.z += moved;
    this.travel(moved);
    this.edges();

    if (this.phase === 'race') {
      this.spawn(dt);
      this.fire(dt, input);
    }
    this.tickCars(dt);
    this.tickShots(dt);
    this.tickHazards(dt);
    this.tickChopper(dt);
    if (this.comboLeft > 0 && (this.comboLeft -= dt) <= 0) this.combo = 1;
    this.checkStage();
    this.checkLives();
  }

  private travel(metres: number): void {
    if (this.phase !== 'race') return;
    this.stats.distance += metres;
    this.quietRun += metres;
    this.stats.pacifist_distance = Math.max(this.stats.pacifist_distance, this.quietRun);
    // A point a metre, paid ten at a time so the score ticks and does not blur.
    this.metreAcc += metres;
    const paid = Math.floor(this.metreAcc / 10) * 10;
    this.metreAcc -= paid;
    this.score += paid;
    this.stats.max_speed = Math.max(this.stats.max_speed, Math.round(this.player.speed));
  }

  private edges(): void {
    const p = this.player;
    const bridge = this.stage.surface === 'bridge';
    const limit = bridge ? 0.98 : 1.45;
    if (Math.abs(p.x) <= limit) return;
    const side = Math.sign(p.x);
    p.x = side * limit;
    if (p.vx * side > 0) p.vx = -side * 0.7;
    if (p.speed > 260) this.damage('barrier');
    else p.speed = Math.max(150, p.speed - 60);
  }

  // --- damage and lives ---------------------------------------------------

  private damage(cause: Cause): void {
    const p = this.player;
    if (p.invuln > 0 || this.phase !== 'race') return;
    p.hp--;
    p.invuln = 1.4;
    p.speed *= 0.65;
    p.boosting = false;
    p.turbo = 0;
    p.drifting = 0;
    this.combo = 1;
    this.comboLeft = 0;
    this.events.push({ type: 'damage', cause });
    if (p.hp <= 0) this.wreck(cause);
  }

  private wreck(cause: Cause): void {
    if (this.phase !== 'race') return;
    this.wreckCause = cause;
    this.phase = 'wreck';
    this.phaseT = 0;
    this.player.hp = 0;
    this.events.push({ type: 'wreck', cause });
  }

  private tickWreck(dt: number): void {
    const p = this.player;
    this.phaseT += dt;
    p.speed = Math.max(0, p.speed - 260 * dt);
    p.z += p.speed * KMH * dt;
    if (this.phaseT < WRECK_TIME) return;
    if (this.lives <= 1) {
      this.lives = 0;
      this.phase = 'over';
      this.events.push({ type: 'over' });
      return;
    }
    this.lives--;
    this.life++;
    const nitro = p.nitro;
    this.player = freshPlayer(p.z);
    this.player.nitro = nitro;
    this.player.invuln = 2.6;
    this.cars = [];
    this.shots = [];
    this.hazards = [];
    this.bombs = [];
    this.chopper = null;
    this.civiliansThisLife = 0;
    this.spawnIn = 2.5;
    this.vanIn = 4;
    // An unbeaten rival comes back for another go.
    if (this.stage.rival && this.rivalAt === Infinity) this.rivalAt = p.z + 500;
    this.phase = 'ready';
    this.phaseT = 0;
  }

  private checkLives(): void {
    while (this.lifeIndex < LIFE_SCORES.length && this.score >= LIFE_SCORES[this.lifeIndex]) {
      this.lifeIndex++;
      if (this.lives < MAX_LIVES) {
        this.lives++;
        this.events.push({ type: 'extraLife' });
      }
    }
  }

  private checkStage(): void {
    const next = (this.stageIndex + 1) % STAGES.length;
    const end = (this.lap - 1) * this.track.length + (this.track.starts[this.stageIndex + 1] ?? this.track.length);
    if (this.player.z < end || this.phase !== 'race') return;
    const rival = this.rival;
    if (rival) {
      this.events.push({ type: 'rivalFled', rival: rival.rival! });
      this.cars = this.cars.filter(c => c !== rival);
    }
    const perfect = this.civiliansThisStage === 0;
    const bonus = 500 + this.combo * this.lives * 250;
    this.score += bonus;
    this.stats.sections_cleared++;
    if (perfect) this.stats.perfect_sections++;
    this.player.nitro = Math.min(1, this.player.nitro + 0.3);
    this.player.hp = Math.min(MAX_HP, this.player.hp + 1);
    if (next === 0) {
      this.lap++;
      this.events.push({ type: 'lap', lap: this.lap });
    }
    this.chopper = null;
    this.bombs = [];
    this.enterStage(next);
    this.visited.add(next);
    this.vanIn = Math.min(this.vanIn, 3);
    this.events.push({ type: 'stageClear', bonus, next, perfect });
  }

  // --- traffic ------------------------------------------------------------

  private addCar(kind: CarKind, dz: number, x: number, speed: number, rival: RivalId | null = null): Car {
    const spec = rival ? RIVALS[rival] : CARS[kind as Exclude<CarKind, 'rival'>];
    const car: Car = {
      id: this.nextId++,
      kind,
      rival,
      z: this.player.z + dz,
      x,
      speed,
      bump: 0,
      hp: spec.hp,
      maxHp: spec.hp,
      paint: Math.floor(this.rng() * 5),
      age: 0,
      cool: 1.6,
      windup: 0,
      targetX: x,
      alive: true,
      hurt: 0,
      passed: false,
    };
    this.cars.push(car);
    return car;
  }

  private freeLane(dz: number): number | null {
    const z = this.player.z + dz;
    const open = LANES.filter(x => !this.cars.some(c => Math.abs(c.z - z) < 45 && Math.abs(c.x - x) < 0.3));
    return open.length > 1 ? open[Math.floor(this.rng() * open.length)] : null;
  }

  private spawn(dt: number): void {
    const foes = this.stage.foes;
    const p = this.player;
    const heat = Math.pow(0.86, this.lap - 1);
    if ((this.spawnIn -= dt) <= 0) {
      this.spawnIn = foes.every * heat * (0.75 + this.rng() * 0.5);
      const bossy = !!this.rival || !!this.chopper;
      const civil = this.rng() < foes.civilians;
      if (civil) {
        const lane = this.freeLane(320);
        if (lane !== null) this.addCar('civilian', 320, lane, 165 + this.rng() * 40);
      } else if (!(this.stats.distance < 600 && this.lap === 1) && !bossy) {
        const alive = this.cars.filter(hostile).length;
        if (alive < 2 + Math.min(2, this.lap - 1) + (this.stageIndex > 3 ? 1 : 0)) this.spawnHostile();
      }
    }
    if ((this.vanIn -= dt) <= 0 && !this.cars.some(c => c.kind === 'van')) {
      const wanted = !this.weapon || this.ammo <= 1;
      this.vanIn = wanted ? (this.chopper || this.rival ? 9 : 22 + this.rng() * 8) : 6;
      if (wanted) {
        const lane = this.freeLane(170) ?? LANES[1];
        const van = this.addCar('van', 170, lane, p.speed - 60);
        van.paint = Math.floor(this.rng() * WEAPONS.length);
        if ((this.chopper || this.rival) && this.rng() < 0.75) van.paint = 0;
        this.events.push({ type: 'incoming', what: 'van' });
      }
    }
    if (foes.mines && (this.mineIn -= dt) <= 0) {
      this.mineIn = (1.7 + this.rng()) * heat;
      this.hazards.push({ z: p.z + 300, x: LANES[Math.floor(this.rng() * 4)], kind: 'mine', life: 20, alive: true });
    }
    if (this.stage.surface === 'ice' && (this.iceIn -= dt) <= 0) {
      this.iceIn = 2.4 + this.rng() * 2;
      this.hazards.push({ z: p.z + 300, x: LANES[Math.floor(this.rng() * 4)], kind: 'ice', life: 20, alive: true });
    }
    if (p.z >= this.rivalAt) {
      this.rivalAt = Infinity;
      const id = this.stage.rival!;
      this.cars = this.cars.filter(c => !hostile(c));
      this.addCar('rival', 110, 0.24, p.speed - 40, id).cool = 3;
      this.events.push({ type: 'rival', rival: id });
    }
    if (p.z >= this.chopperAt) {
      this.chopperAt = Infinity;
      this.callChopper();
    }
  }

  private spawnHostile(): void {
    const foes = this.stage.foes;
    const p = this.player;
    const total = foes.ram + foes.shooter + foes.armored;
    let roll = this.rng() * total;
    const kind: CarKind = (roll -= foes.ram) < 0 ? 'ram' : (roll -= foes.shooter) < 0 ? 'shooter' : 'armored';
    if (kind === 'ram' && this.rng() < 0.5 && this.stats.distance > 2000) {
      this.addCar('ram', -34, p.x > 0 ? -0.5 : 0.5, p.speed + 70);
      this.events.push({ type: 'incoming', what: 'ram' });
      return;
    }
    const lane = this.freeLane(230);
    if (lane !== null) this.addCar(kind, 230, lane, p.speed - 90);
  }

  private callChopper(): void {
    this.chopper = { x: 0, hp: CHOPPER.hp, t: 0, nextBomb: 2.4, leaving: 0 };
    this.vanIn = Math.min(this.vanIn, 4);
    this.events.push({ type: 'chopper' });
  }

  private tickCars(dt: number): void {
    const p = this.player;
    for (const car of this.cars) {
      if (!car.alive) continue;
      const before = car.z - p.z;
      car.age += dt;
      car.hurt = Math.max(0, car.hurt - dt);
      this.think(car, before, dt);
      car.z += car.speed * KMH * dt;
      car.x += car.bump * dt;
      car.bump *= Math.exp(-2.4 * dt);
      this.leaveRoad(car);
      if (!car.alive) continue;
      const after = car.z - p.z;
      this.contact(car, after);
      this.nearMiss(car, before, after);
    }
    this.cars = this.cars.filter(c => c.alive && c.z - p.z > -90 && c.z - p.z < 520);
  }

  private think(car: Car, dz: number, dt: number): void {
    const p = this.player;
    const chase = (target: number, limit: number) => {
      car.speed = p.speed + clamp((target - dz) * 3, -limit, limit);
    };
    const slide = (x: number, rate: number) => {
      car.x += clamp(x - car.x, -rate * dt, rate * dt);
    };
    if (car.kind === 'civilian') {
      if (Math.abs(car.bump) < 0.2 && Math.abs(car.x) < 1) slide(car.targetX, 0.3);
    } else if (car.kind === 'van') {
      if (this.phase === 'ready') car.speed = p.speed + 80;
      else car.speed = p.speed - (dz > 40 ? 70 : dz > -2 ? 28 : 110);
    } else if (car.kind === 'ram') {
      // Once it has flashed it commits, so braking or flooring it gets away.
      const committed = car.windup > 0 || Math.abs(car.bump) > 0.5;
      if (car.age > 18) return chase(-70, 60);
      if (!committed) {
        if (dz > 9) car.speed = p.speed - 80;
        else if (dz < -9) car.speed = p.speed + 65;
        else chase(0, 30);
      }
      if (Math.abs(dz) < 10) this.slam(car, dt);
      // It draws up beside the player, never across their nose.
      else if (dz > 0) slide(p.x + (car.x >= p.x ? 0.46 : -0.46), 0.3);
    } else if (car.kind === 'shooter') {
      if (car.age > 15) return chase(-70, 90);
      chase(46, 90);
      // Aim follows the player onto the verge, so there is nowhere free of fire.
      slide(clamp(p.x, -1.12, 1.12), 0.32);
      if (dz > 14 && dz < 120) this.aimAndFire(car, dt, 0.6, this.stageIndex > 3 || this.lap > 1 ? 1.2 : 1.6);
    } else if (car.kind === 'armored') {
      if (car.age > 19) return chase(-70, 70);
      chase(24, 70);
      slide(car.targetX + Math.sin(car.age * 0.9) * 0.4, 0.45);
    } else {
      this.rivalMind(car, dz, dt);
    }
  }

  /** A rammer pulls alongside, flashes, then throws itself sideways. */
  private slam(car: Car, dt: number): void {
    const p = this.player;
    const side = car.x >= p.x ? 1 : -1;
    if (car.windup > 0) {
      car.windup -= dt;
      if (car.windup <= 0) {
        car.bump = -side * 2.3;
        car.cool = 2.8;
        car.windup = 0;
      }
      return;
    }
    if (Math.abs(car.bump) < 0.3) car.x += clamp(p.x + side * 0.5 - car.x, -0.7 * dt, 0.7 * dt);
    if ((car.cool -= dt) <= 0) {
      car.windup = 0.6;
      this.events.push({ type: 'incoming', what: 'ram' });
    }
  }

  private aimAndFire(car: Car, dt: number, warn: number, every: number): void {
    if (car.windup > 0) {
      car.windup -= dt;
      if (car.windup <= 0) {
        car.windup = 0;
        this.shots.push({ z: car.z - 3, x: car.x, kind: 'enemy', life: 4 });
      }
    } else if ((car.cool -= dt) <= 0) {
      car.cool = every;
      car.windup = warn;
      this.events.push({ type: 'incoming', what: 'shot' });
    }
  }

  private rivalMind(car: Car, dz: number, dt: number): void {
    const p = this.player;
    const id = car.rival!;
    const health = car.hp / car.maxHp;
    let target = id === 'brutus' ? 26 : 32;
    let x = Math.sin(car.age * (id === 'vesper' ? 1.25 : 0.7)) * 0.66;
    let rate = id === 'vesper' ? 0.85 : 0.5;
    const charging = id === 'brutus' || (id === 'nox' && health < 0.34);
    if (charging) {
      // Every few seconds it drops back beside the player and leans in.
      const cycle = car.age % 6;
      if (cycle > 3.2 && cycle < 4.1) {
        x = car.x;
        if (car.windup === 0) this.events.push({ type: 'incoming', what: 'ram' });
        car.windup = 4.1 - cycle;
      } else if (cycle >= 4.1) {
        car.windup = 0;
        target = 0;
        x = p.x + (car.x >= p.x ? 0.22 : -0.22);
        rate = 0.9;
      }
    }
    car.speed = p.speed + clamp((target - dz) * 2.6, -90, 90);
    car.x += clamp(x - car.x, -rate * dt, rate * dt);
    car.x = clamp(car.x, -0.9, 0.9);

    if (id === 'vesper' && (car.cool -= dt) <= 0) {
      car.cool = 2.6;
      this.hazards.push({ z: car.z - 5, x: car.x, kind: 'slick', life: 12, alive: true });
      this.events.push({ type: 'incoming', what: 'mine' });
    }
    if (id === 'nox') {
      if (health >= 0.66) this.volley(car, dt, 2.4);
      else if (health >= 0.34) {
        if ((car.cool -= dt) <= 0) {
          car.cool = 1.5;
          this.hazards.push({ z: car.z - 5, x: car.x, kind: 'mine', life: 12, alive: true });
          this.events.push({ type: 'incoming', what: 'mine' });
          if (!this.chopper && !this.noxCalled) {
            this.noxCalled = true;
            this.callChopper();
          }
        }
      } else if (car.age % 6 < 3) this.volley(car, dt, 1.8);
    }
    if (car.age > (id === 'nox' ? 120 : 60)) {
      car.alive = false;
      this.events.push({ type: 'rivalFled', rival: id });
    }
  }

  /** Three shots with one lane left open, marked in `targetX` while it winds up. */
  private volley(car: Car, dt: number, every: number): void {
    if (car.windup > 0) {
      car.windup -= dt;
      if (car.windup <= 0) {
        car.windup = 0;
        for (const x of LANES) {
          if (x !== car.targetX) this.shots.push({ z: car.z - 3, x, kind: 'enemy', life: 4 });
        }
      }
    } else if ((car.cool -= dt) <= 0) {
      car.cool = every;
      car.windup = 0.9;
      const near = LANES.filter(x => Math.abs(x - this.player.x) < 0.8);
      car.targetX = near[Math.floor(this.rng() * near.length)] ?? LANES[1];
      this.events.push({ type: 'incoming', what: 'shot' });
    }
  }

  private leaveRoad(car: Car): void {
    const edge = this.stage.surface === 'bridge' ? 1.0 : 1.14;
    if (Math.abs(car.x) <= edge) return;
    if (Math.abs(car.bump) < 0.35 || car.kind === 'van') {
      car.x = clamp(car.x, -edge, edge);
      return;
    }
    if (car.kind === 'rival') {
      car.x = Math.sign(car.x) * 0.85;
      car.bump = 0;
      this.hitCar(car, 5);
    } else if (car.kind === 'civilian') this.loseCivilian(car);
    else this.destroy(car, false);
  }

  private nearMiss(car: Car, before: number, after: number): void {
    if (car.passed || before <= 0 || after > 0 || this.player.speed < 300) return;
    const gap = Math.abs(car.x - this.player.x) - halfWidth(PLAYER_WIDTH) - halfWidth(specOf(car).width);
    if (gap < 0 || gap > 0.2 || this.phase !== 'race') return;
    car.passed = true;
    const points = 50 * this.combo;
    this.score += points;
    this.player.nitro = Math.min(1, this.player.nitro + 0.12);
    this.events.push({ type: 'nearMiss', points });
  }

  private contact(car: Car, dz: number): void {
    const p = this.player;
    if (this.phase !== 'race') return;
    const spec = specOf(car);
    const length = (4.6 + spec.length) / 2;
    const width = halfWidth(PLAYER_WIDTH) + halfWidth(spec.width);
    const dx = car.x - p.x;
    if (car.kind === 'van') {
      if (dz > 0 && dz < length + 1.5 && Math.abs(dx) < 0.24) return this.dock(car);
    }
    if (Math.abs(dz) >= length || Math.abs(dx) >= width) return;
    const side = dx >= 0 ? 1 : -1;
    const lateral = (width - Math.abs(dx)) * ROAD_HALF;
    const along = length - Math.abs(dz);
    const ratio = clamp((p.speed - 170) / 470, 0, 1);
    if (lateral < along * 0.95) {
      // A side swipe: both are shoved, and a lighter car can be run off.
      const slamming = Math.abs(car.bump) > 1 && Math.sign(car.bump) === -side;
      car.bump = (side * (1.1 + 2.6 * ratio + (p.boosting ? 1 : 0))) / spec.weight * 1.4;
      car.x = p.x + side * width;
      p.vx = -side * (slamming ? 2.1 : 0.45 + spec.weight * 0.16);
      this.events.push({ type: 'bump', x: (p.x + car.x) / 2, heavy: slamming || spec.weight > 2 });
      if (slamming) this.damage('ram');
      return;
    }
    if (dz < 0) {
      // Rear-ended: it bounces off and the player is nudged on.
      car.z = p.z - length;
      car.speed = p.speed - 20;
      this.events.push({ type: 'bump', x: p.x, heavy: false });
      return;
    }
    car.z = p.z + length;
    if (car.kind === 'civilian' || car.kind === 'van') {
      p.speed = Math.max(150, Math.min(p.speed, car.speed * 0.85));
      car.bump = side * 1.1;
      this.events.push({ type: 'bump', x: p.x, heavy: true });
      return;
    }
    if (p.boosting) {
      // Nitro goes straight through.
      if (car.kind === 'rival') {
        this.hitCar(car, 7);
        car.z += 8;
      } else this.destroy(car, false);
      this.events.push({ type: 'bump', x: p.x, heavy: true });
      return;
    }
    if (p.invuln <= 0) this.damage('ram');
    if (car.kind === 'rival') car.z = p.z + length + 5;
    else {
      car.alive = false;
      this.events.push({ type: 'explode', x: car.x, z: car.z, big: false });
    }
  }

  private dock(van: Car): void {
    van.alive = false;
    this.weapon = WEAPONS[van.paint % WEAPONS.length];
    this.ammo = AMMO[this.weapon];
    this.stats.van_pickups++;
    this.events.push({ type: 'dock', weapon: this.weapon });
  }

  private bumpCombo(): void {
    this.combo = Math.min(MAX_COMBO, this.combo + 1);
    this.comboLeft = COMBO_TIME;
    this.stats.max_combo = Math.max(this.stats.max_combo, this.combo);
  }

  private reward(x: number, z: number, score: number, coins: number): void {
    const points = score * this.combo;
    this.score += points;
    this.pickups += coins;
    this.stats.enemies_destroyed++;
    this.player.nitro = Math.min(1, this.player.nitro + 0.1);
    this.bumpCombo();
    this.events.push({ type: 'score', x, z, points, combo: this.combo });
  }

  private destroy(car: Car, big: boolean): void {
    if (!car.alive) return;
    car.alive = false;
    const spec = specOf(car);
    this.events.push({ type: 'explode', x: car.x, z: car.z, big: big || car.kind === 'rival' });
    this.reward(car.x, car.z, spec.score, spec.coins);
    if (car.kind === 'rival') {
      this.stats.rivals_beaten++;
      if (car.rival === 'nox') this.stats.nox_beaten++;
      this.player.nitro = 1;
      this.events.push({ type: 'rivalDown', rival: car.rival!, points: spec.score });
    }
  }

  private hitCar(car: Car, damage: number): void {
    car.hurt = 0.12;
    car.hp -= damage;
    if (car.hp <= 0) this.destroy(car, false);
    else this.events.push({ type: 'hit', x: car.x, z: car.z });
  }

  private loseCivilian(car: Car): void {
    car.alive = false;
    this.events.push({ type: 'explode', x: car.x, z: car.z, big: false });
    this.stats.civilians_lost++;
    this.civiliansThisStage++;
    this.civiliansThisLife++;
    this.combo = 1;
    this.comboLeft = 0;
    this.events.push({ type: 'civilianLost', left: CIVILIAN_LIMIT - this.civiliansThisLife });
    if (this.civiliansThisLife >= CIVILIAN_LIMIT) this.wreck('civilians');
  }

  // --- weapons ------------------------------------------------------------

  private fire(dt: number, input: DriveInput): void {
    const p = this.player;
    this.fireIn = Math.max(0, this.fireIn - dt);
    this.weaponIn = Math.max(0, this.weaponIn - dt);
    if (input.fire && this.fireIn === 0) {
      this.fireIn = FIRE_EVERY;
      this.barrel = -this.barrel;
      // A little help: lean toward a hostile that is nearly lined up.
      const target = this.aim(0.3, 150);
      this.shots.push({ z: p.z + 3, x: target?.x ?? p.x + this.barrel * 0.07, kind: 'bullet', life: 0.6 });
      this.stats.shots_fired++;
      this.quietRun = 0;
      this.events.push({ type: 'gun' });
    }
    if (input.weapon && this.weapon && this.weaponIn === 0) this.useWeapon();
  }

  private aim(reach: number, range: number): Car | undefined {
    const p = this.player;
    return this.cars
      .filter(c => hostile(c) && c.z - p.z > 2 && c.z - p.z < range && Math.abs(c.x - p.x) < reach)
      .sort((a, b) => a.z - b.z)[0];
  }

  private useWeapon(): void {
    const p = this.player;
    const weapon = this.weapon!;
    this.weaponIn = 0.6;
    this.ammo--;
    this.stats.powerups_used++;
    this.events.push({ type: 'weapon', weapon });
    if (weapon === 'missile') {
      this.shots.push({ z: p.z + 3, x: p.x, kind: 'missile', life: 2 });
      this.quietRun = 0;
    } else if (weapon === 'oil') {
      this.hazards.push({ z: p.z - 5, x: p.x, kind: 'oil', life: 8, alive: true });
      // The spray also takes the legs from anything running alongside.
      for (const car of this.cars) {
        const dz = car.z - p.z;
        if (car.alive && (car.kind === 'ram' || car.kind === 'shooter') && dz < 12 && Math.abs(car.x - p.x) < 0.8) {
          this.destroy(car, false);
        } else if (car.kind === 'rival' && dz < 40) this.hitCar(car, 6);
      }
    } else {
      this.hazards.push({ z: p.z - 3, x: p.x, kind: 'smoke', life: 2.5, alive: true });
      // Everything nearby loses sight of the player and falls away.
      for (const car of this.cars) {
        if (!hostile(car) || Math.abs(car.z - p.z) > 90) continue;
        car.windup = 0;
        car.cool = 4;
        if (car.kind !== 'rival') car.age = Math.max(car.age, 30);
        else this.hitCar(car, 4);
      }
      this.shots = this.shots.filter(s => s.kind !== 'enemy');
    }
    if (this.ammo <= 0) {
      this.weapon = null;
      this.vanIn = Math.min(this.vanIn, 6);
    }
  }

  private tickShots(dt: number): void {
    const p = this.player;
    for (const s of this.shots) {
      s.life -= dt;
      if (s.kind === 'enemy') {
        s.z += (p.speed * KMH - 46) * dt;
        const dz = s.z - p.z;
        if (Math.abs(dz) < 2.6 && Math.abs(s.x - p.x) < halfWidth(PLAYER_WIDTH) + 0.02) {
          s.life = 0;
          this.damage('bullet');
        }
        if (dz < -8) s.life = 0;
        continue;
      }
      const from = s.z;
      s.z += (p.speed * KMH + (s.kind === 'missile' ? 120 : 260)) * dt;
      if (s.kind === 'missile') {
        const car = this.cars.filter(c => hostile(c) && c.z > from).sort((a, b) => a.z - b.z)[0];
        const want = car ? car.x : this.chopper ? this.chopper.x : s.x;
        s.x += clamp(want - s.x, -3 * dt, 3 * dt);
        // With no car to chase, a missile climbs to the chopper.
        if (!car && this.chopper && s.z - p.z > 45) {
          s.life = 0;
          this.hurtChopper(3);
          continue;
        }
      }
      this.strike(s, from);
    }
    this.shots = this.shots.filter(s => s.life > 0);
  }

  private strike(s: Shot, from: number): void {
    const car = this.cars
      .filter(c => c.alive && c.z > from - 2.5 && c.z < s.z + 2.5 && Math.abs(c.x - s.x) < halfWidth(specOf(c).width) + 0.03)
      .sort((a, b) => a.z - b.z)[0];
    if (car) {
      s.life = 0;
      if (car.kind === 'van') return;
      if (car.kind === 'armored') {
        if (s.kind === 'missile') this.destroy(car, true);
        else this.events.push({ type: 'hit', x: s.x, z: car.z });
      } else if (car.kind === 'civilian') {
        car.hp -= s.kind === 'missile' ? car.hp : 1;
        car.hurt = 0.12;
        if (car.hp <= 0) this.loseCivilian(car);
        else this.events.push({ type: 'hit', x: car.x, z: car.z });
      } else this.hitCar(car, s.kind === 'missile' ? 9 : 1);
      return;
    }
    const mine = this.hazards.find(h => h.alive && h.kind === 'mine' && h.z > from - 2 && h.z < s.z + 2 && Math.abs(h.x - s.x) < 0.2);
    if (mine) {
      s.life = 0;
      mine.alive = false;
      this.events.push({ type: 'explode', x: mine.x, z: mine.z, big: false });
      return;
    }
    // Bullets that run out near the chopper chip it, so it can always be beaten.
    if (this.chopper && s.kind === 'bullet' && s.z - this.player.z > 70 && Math.abs(s.x - this.chopper.x) < 0.3) {
      s.life = 0;
      this.hurtChopper(0.2);
    }
  }

  private tickHazards(dt: number): void {
    const p = this.player;
    for (const h of this.hazards) {
      h.life -= dt;
      if (h.life <= 0) h.alive = false;
      if (!h.alive) continue;
      const near = Math.abs(h.z - p.z) < 2.8 && Math.abs(h.x - p.x) < 0.27;
      if (h.kind === 'mine' && near && p.invuln <= 0) {
        h.alive = false;
        this.events.push({ type: 'explode', x: h.x, z: h.z, big: false });
        this.damage('mine');
      } else if (h.kind === 'ice' && near) p.slip = 0.7;
      else if (h.kind === 'slick' && near && p.invuln <= 0) {
        h.alive = false;
        p.spin = 0.8;
        p.speed *= 0.82;
        this.events.push({ type: 'bump', x: p.x, heavy: false });
      } else if (h.kind === 'oil') {
        for (const car of this.cars) {
          if (car.alive && (car.kind === 'ram' || car.kind === 'shooter') && Math.abs(car.z - h.z) < 4 && Math.abs(car.x - h.x) < 0.32) {
            this.destroy(car, false);
          }
        }
      }
    }
    this.hazards = this.hazards.filter(h => h.alive && h.z - p.z > -40);
  }

  private hurtChopper(damage: number): void {
    const c = this.chopper;
    if (!c || c.leaving > 0) return;
    c.hp -= damage;
    this.events.push({ type: 'hit', x: c.x, z: this.player.z + 90 });
    if (c.hp > 0.001) return;
    this.chopper = null;
    this.bombs = [];
    this.stats.choppers_killed++;
    this.events.push({ type: 'explode', x: c.x, z: this.player.z + 60, big: true });
    this.reward(c.x, this.player.z + 60, CHOPPER.score, CHOPPER.coins);
  }

  private tickChopper(dt: number): void {
    const p = this.player;
    for (const b of this.bombs) {
      b.t -= dt;
      if (b.t > 0) continue;
      this.events.push({ type: 'bombBlast', x: b.x, dz: b.dz });
      if (Math.abs(p.x - b.x) < 0.3) this.damage('bomb');
    }
    this.bombs = this.bombs.filter(b => b.t > 0);
    const c = this.chopper;
    if (!c) return;
    c.t += dt;
    c.x += clamp(p.x * 0.7 + Math.sin(c.t * 1.1) * 0.35 - c.x, -0.6 * dt, 0.6 * dt);
    if (c.t > CHOPPER.stays) {
      c.leaving += dt;
      if (c.leaving > 2) this.chopper = null;
      return;
    }
    if ((c.nextBomb -= dt) <= 0 && this.phase === 'race') {
      c.nextBomb = CHOPPER.bombEvery * (c.hp < CHOPPER.hp / 2 ? 0.75 : 1);
      this.bombs.push({ dz: 0, x: clamp(p.x + p.vx * 0.25, -1.4, 1.4), t: CHOPPER.fuse });
      this.events.push({ type: 'incoming', what: 'bomb' });
    }
  }

  private sync(): void {
    const s = this.stats;
    s.speed = s.max_speed;
    s.combo = s.max_combo;
    s.unique_sections_visited = this.visited.size;
  }
}
