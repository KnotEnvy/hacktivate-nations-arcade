// The brawl to watch behind the menus.

import { createRng } from '@/games/shared/fx/juice';
import { KIND_IDS } from '../content/fighters';
import { makeEntrants } from '../content/rivals';
import type { Scene } from '../render/scene';
import { alive } from '../sim/fighter';
import { spawnRival } from '../sim/run';
import { STEP } from '../sim/tuning';
import { emptyIntent, type ArenaId, type World } from '../sim/types';
import { createWorld, stepWorld } from '../sim/world';

const ARENA_IDS: ArenaId[] = ['ring', 'brass', 'ember', 'salt', 'crown'];

export class Attract {
  world!: World;
  private acc = 0;

  constructor(
    private readonly scene: Scene,
    private readonly seed: () => number
  ) {}

  start(): void {
    const seed = this.seed();
    const rng = createRng(seed);
    this.world = createWorld({
      arena: ARENA_IDS[Math.floor(rng() * ARENA_IDS.length)],
      difficulty: 'gladiator',
      seed,
      ringDelay: 24,
    });
    const entrants = makeEntrants(6, KIND_IDS, rng);
    entrants.forEach((entrant, i) => {
      const a = (i / entrants.length) * Math.PI * 2;
      spawnRival(
        this.world,
        { entrant, hpScale: 0.8 },
        Math.cos(a) * 190,
        Math.sin(a) * 190
      );
    });
    this.scene.reset();
    this.acc = 0;
  }

  update(dt: number): void {
    this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      stepWorld(this.world, emptyIntent(), STEP);
      for (const e of this.world.events) this.scene.react(e, this.world);
      this.world.events.length = 0;
    }
    this.scene.update(dt, this.world);
    const standing = this.world.fighters.filter(alive).length;
    if (standing <= 1 || this.world.time > 50) this.start();
  }
}
