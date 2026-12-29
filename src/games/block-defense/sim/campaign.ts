// Progress across sheets: what is saved, what a sheet was worth and what a run
// may bank. No drawing and no input, so tests can play it straight.

import { earn, newVisit } from '@/games/shared/save/purse';
import { BLUEPRINTS, type BlueprintId } from '../content/blueprints';
import { MAPS, mapIndex } from '../content/maps';
import { freeStars, openMaps, packRun, unpackRun, type SaveData } from './save';
import { endlessPoints, sheetPoints, starsFor } from './score';
import type { Difficulty } from './types';
import { createWorld, type Outcome, type World } from './world';

export interface Store {
  load(): SaveData;
  store(save: SaveData): boolean;
}

export interface SheetResult {
  won: boolean;
  endless: boolean;
  stars: number;
  /** Points this attempt added to the run. */
  gained: number;
  newStars: number;
  wavesCleared: number;
}

export class Campaign {
  save: SaveData;
  /** Names what is earned from here on (see purse.ts). */
  private visit = newVisit();

  constructor(private readonly store: Store) {
    this.save = store.load();
  }

  reload(): void {
    this.save = this.store.load();
    this.visit = newVisit();
  }

  persist(): void {
    this.store.store(this.save);
  }

  /** The hardest thing: has this sheet been won at any difficulty? */
  isWon(index: number): boolean {
    return (this.save.stars[MAPS[index].id] ?? [0]).some(s => s > 0);
  }

  isOpen(index: number): boolean {
    return index <= openMaps(this.save);
  }

  /** Which sheet has a half-built layout waiting, or -1. */
  savedSheet(): number {
    return this.save.run ? mapIndex(this.save.run.map) : -1;
  }

  start(
    index: number,
    difficulty: Difficulty,
    endless: boolean,
    seed: number
  ): World | null {
    if (!this.isOpen(index) || (endless && !this.isWon(index))) return null;
    const world = createWorld({
      mapIndex: index,
      difficulty,
      endless,
      blueprints: this.save.blueprints,
      reach: openMaps(this.save),
      seed,
    });
    this.save.difficulty = difficulty;
    this.save.run = packRun(world);
    this.persist();
    return world;
  }

  resume(): World | null {
    if (!this.save.run) return null;
    try {
      return unpackRun(this.save.run);
    } catch {
      this.save.run = null;
      this.persist();
      return null;
    }
  }

  /** Between waves only: a march is resumed from where it was built. */
  checkpoint(world: World): void {
    if (world.phase !== 'build') return;
    this.save.run = packRun(world);
    this.persist();
  }

  /** Damage sticks even if the player walks away mid-wave. */
  leaked(world: World): void {
    const run = this.save.run;
    if (!run || run.map !== MAPS[world.mapIndex].id) return;
    run.keepHp = Math.max(0, Math.min(run.keepHp, world.keepHp));
    this.persist();
  }

  /** Move the sheet's running counts into the lifetime totals. */
  private harvest(world: World): void {
    this.save.life.kills += world.tally.kills;
    this.save.life.bosses += world.tally.bosses;
    this.save.life.bastions += world.tally.bastions;
    world.tally.kills = 0;
    world.tally.bosses = 0;
    world.tally.bastions = 0;
    // What has been counted cannot be undone and made again.
    world.history = [];
  }

  marched(world: World): void {
    this.harvest(world);
    if (this.save.run) this.save.run.tally = { ...world.tally };
    this.persist();
  }

  private wavesCleared(world: World): number {
    return world.phase === 'won' ? world.wave + 1 : world.wave;
  }

  private owe(score: number, stars: number): void {
    this.save.unpaid += score;
    this.save.unpaidStars += stars;
    earn(this.save.owed, this.visit, score, stars);
  }

  /** Credit improvement over this sheet's best, never the same ground twice. */
  private credit(world: World, stars: number): number {
    const id = MAPS[world.mapIndex].id;
    const d = world.difficulty;
    const cleared = this.wavesCleared(world);
    if (world.endless) {
      const row = (this.save.endless[id] ??= [0, 0, 0]);
      const beyond = Math.max(0, cleared - MAPS[world.mapIndex].waves.length);
      if (beyond <= row[d]) return 0;
      const gained = endlessPoints(d, beyond) - endlessPoints(d, row[d]);
      row[d] = beyond;
      this.owe(gained, 0);
      return gained;
    }
    const row = (this.save.best[id] ??= [0, 0, 0]);
    const points = sheetPoints(world.mapIndex, d, cleared, stars);
    if (points <= row[d]) return 0;
    const gained = points - row[d];
    row[d] = points;
    this.owe(gained, 0);
    return gained;
  }

  /** Call after a wave is beaten and the sheet goes on. Returns points. */
  waveCleared(world: World): number {
    this.harvest(world);
    const gained = this.credit(world, 0);
    this.checkpoint(world);
    return gained;
  }

  /** The sheet is won or lost: stars, points, and the layout is put away. */
  finished(world: World): SheetResult {
    this.harvest(world);
    const won = world.phase === 'won';
    const stars = won && !world.endless ? starsFor(world) : 0;
    const gained = this.credit(world, stars);
    let newStars = 0;
    if (stars > 0) {
      const id = MAPS[world.mapIndex].id;
      const row = (this.save.stars[id] ??= [0, 0, 0]);
      newStars = Math.max(0, stars - row[world.difficulty]);
      row[world.difficulty] = Math.max(row[world.difficulty], stars);
      this.owe(0, newStars);
      if (world.keepHp >= world.keepMax) this.save.flawless++;
    }
    this.save.run = null;
    this.persist();
    return {
      won,
      endless: world.endless,
      stars,
      gained,
      newStars,
      wavesCleared: this.wavesCleared(world),
    };
  }

  scrap(): void {
    this.save.run = null;
    this.persist();
  }

  buy(id: BlueprintId): Outcome {
    const def = BLUEPRINTS.find(b => b.id === id);
    if (!def) return { ok: false, why: 'No such blueprint' };
    if (this.save.blueprints.includes(id)) {
      return { ok: false, why: 'Already yours' };
    }
    if (freeStars(this.save) < def.cost) {
      return { ok: false, why: 'Earn more stars' };
    }
    this.save.blueprints.push(id);
    this.persist();
    return { ok: true };
  }

  /** Hand the run what it earned. Each point is only ever paid once. */
  bank(): { score: number; pickups: number } {
    const paid = { score: this.save.unpaid, pickups: this.save.unpaidStars };
    this.save.unpaid = 0;
    this.save.unpaidStars = 0;
    this.save.owed = [];
    this.visit = newVisit();
    this.persist();
    return paid;
  }
}
