// The player's sitting: which farm is open, what has been earned and not yet
// banked, and the one path by which commands reach the rules and the save.

import { earn, newVisit, settleOwed } from '@/games/shared/save/purse';
import type { CropId } from '../content/crops';
import type { ChallengeId, ModeId } from '../content/modes';
import type { SfxName } from '../audio/sfx';
import { showcaseFarm } from '../content/showcase';
import { act } from '../sim/actions';
import { newFarm } from '../sim/newFarm';
import { isRipe, ownedTiles } from '../sim/rules';
import { stageFor } from '../render/stage';
import type { SaveData } from '../sim/save';
import type { Command, Farm, FarmEvent, Result, Tone } from '../sim/types';
import type { App, Lens, Question, ScreenId, SoilChoice, Tool } from './app';

/**
 * Score banked by one run is capped by time actually played. Anything over the
 * cap stays in the save for a later run, so nothing honest is lost and there is
 * nothing to gain by skipping days or reloading.
 */
export const SCORE_HEAD_START = 2000;
export const SCORE_PER_SECOND = 35;

export const runScoreFor = (unpaid: number, seconds: number): number =>
  Math.max(
    0,
    Math.floor(Math.min(unpaid, SCORE_HEAD_START + SCORE_PER_SECOND * seconds))
  );

export interface SaveStore {
  load(): SaveData;
  store(save: SaveData): boolean;
}

export interface SessionHooks {
  events(events: FarmEvent[]): void;
  say(text: string, tone: Tone): void;
  sfx(name: SfxName, rate?: number): void;
  rest(): void;
  sleep(): void;
}

/** A farm that has seen a night is worth a copy; a lost or won challenge is done. */
const worthKeeping = (farm: Farm): boolean =>
  farm.day > farm.start && !(farm.mode === 'challenge' && farm.over);

const hasSomethingGrowing = (farm: Farm): boolean =>
  farm.animals.chicken + farm.animals.cow + farm.animals.sheep > 0 ||
  ownedTiles(farm).some(i => farm.tiles[i].crop && !farm.tiles[i].dead);

export class Session implements App {
  save: SaveData;
  farm: Farm;
  screen: ScreenId = 'title';
  tool: Tool = 'hand';
  seed: CropId | null = null;
  soil: SoilChoice = 'compost';
  lens: Lens = 'none';
  tab = 0;
  page = 0;
  fast = false;
  /** A farm of the player's is open (not the title's picture). */
  playing = false;
  /** The town board has been opened; the last lesson. */
  townSeen = false;
  touch = false;
  /** Set by the game from the shape of its canvas. Never saved. */
  stage = stageFor(600, 0);
  question: Question | null = null;
  private dirty = false;
  /** Names what is earned from here on (see purse.ts). */
  private visit = newVisit();
  private spares: SaveData;

  /**
   * `spareStore` holds the farm each slot had before it was last replaced,
   * apart from the save so three kept copies cannot push it over its limit.
   */
  constructor(
    private readonly store: SaveStore,
    private readonly spareStore: SaveStore,
    private readonly hooks: SessionHooks,
    private readonly newSeed: () => number
  ) {
    this.save = store.load();
    this.spares = spareStore.load();
    this.farm = this.titleFarm();
  }

  /** Back to the title with whatever the save now holds. */
  reset(): void {
    this.save = this.store.load();
    this.visit = newVisit();
    this.spares = this.spareStore.load();
    this.question = null;
    this.farm = this.titleFarm();
    this.playing = false;
    this.screen = 'title';
    this.tool = 'hand';
    this.seed = null;
    this.soil = 'compost';
    this.lens = 'none';
    this.tab = 0;
    this.page = 0;
    this.fast = false;
    this.townSeen = false;
    this.dirty = false;
  }

  private titleFarm(): Farm {
    const own = this.save.farms.campaign ?? this.save.farms.endless;
    const planted = own
      ? own.tiles.filter(t => t.crop && !t.dead).length
      : 0;
    return own && planted >= 8 ? own : showcaseFarm();
  }

  get teaching(): boolean {
    return (
      this.playing && !this.save.taught && this.farm.mode === 'campaign'
    );
  }

  run(cmd: Command): Result {
    const farm = this.farm;
    const before = { ...farm.totals };
    const score = farm.score;
    const wasOver = farm.over !== null;
    const result = act(farm, cmd);
    if (!result.ok) return result;

    this.save.unpaid += farm.score - score;
    earn(this.save.owed, this.visit, farm.score - score);
    const life = this.save.life;
    for (const key of ['harvests', 'orders', 'made', 'goals', 'rotated', 'seasons'] as const) {
      life[key] += Math.max(0, farm.totals[key] - before[key]);
    }
    life.bestSeason = Math.max(life.bestSeason, farm.totals.bestSeason);
    if (farm.report) life.soil = Math.max(life.soil, farm.report.soil);
    if (!wasOver && farm.over) {
      if (farm.challenge) {
        if (farm.over.won && !life.cleared.includes(farm.challenge)) {
          life.cleared.push(farm.challenge);
        }
      } else {
        life.ending = Math.max(life.ending, farm.over.goals);
        life.endings += 1;
      }
    }
    this.dirty = true;
    this.hooks.events(result.events);
    return result;
  }

  /** The night itself; the screen has already faded to dark. */
  night(): FarmEvent[] {
    const result = this.run({ c: 'sleep' });
    this.flush();
    if (this.farm.report) {
      this.fast = false;
      this.screen = 'report';
    } else if (this.farm.over) {
      this.fast = false;
      this.screen = 'over';
    }
    return result.events;
  }

  go(screen: ScreenId, tab = 0): void {
    this.screen = screen;
    this.tab = tab;
    this.page = 0;
    if (screen !== 'farm') this.fast = false;
    if (screen === 'town') this.townSeen = true;
  }

  back(): void {
    if (this.screen === 'farm') return;
    if (this.screen === 'confirm' && this.question) {
      this.go(this.question.back);
      return;
    }
    const inFarm =
      this.playing &&
      ['seeds', 'soil', 'market', 'town', 'estate'].includes(this.screen);
    this.go(inFarm ? 'farm' : 'title');
  }

  say(text: string, tone: Tone = 'info'): void {
    this.hooks.say(text, tone);
  }

  sfx(name: SfxName, rate?: number): void {
    this.hooks.sfx(name, rate);
  }

  private open(farm: Farm): void {
    this.farm = farm;
    this.playing = true;
    this.tool = 'hand';
    this.lens = 'none';
    this.seed = null;
    this.fast = false;
    this.townSeen = false;
    this.go(farm.over ? 'over' : farm.report ? 'report' : 'farm');
  }

  ask(question: Question): void {
    this.question = question;
    this.go('confirm');
  }

  spare(mode: ModeId): Farm | null {
    return this.spares.farms[mode];
  }

  private storeSpare(mode: ModeId, farm: Farm | null): boolean {
    const next = { ...this.spares, farms: { ...this.spares.farms, [mode]: farm } };
    if (!this.spareStore.store(next)) return false;
    this.spares = next;
    return true;
  }

  /** Copy a slot before writing over it. False leaves the slot alone. */
  private setAside(mode: ModeId): boolean {
    const old = this.save.farms[mode];
    if (!old || !worthKeeping(old) || this.storeSpare(mode, old)) return true;
    this.say('Could not keep a copy, so nothing changed', 'bad');
    return false;
  }

  /** Swap the kept copy back in; what it displaces is kept in its place. */
  restore(mode: ModeId): void {
    const kept = this.spare(mode);
    if (!kept) return;
    const current = this.save.farms[mode];
    this.save.farms[mode] = kept;
    if (
      !this.store.store(this.save) ||
      !this.storeSpare(mode, current && worthKeeping(current) ? current : null)
    ) {
      this.save.farms[mode] = current;
      this.store.store(this.save);
      this.say('Could not bring it back', 'bad');
    }
    this.farm = this.titleFarm();
    this.go('title');
  }

  start(mode: ModeId, challenge?: ChallengeId): void {
    if (!this.setAside(mode)) return this.go('title');
    const farm = newFarm(mode, this.newSeed(), challenge ?? null);
    this.save.farms[mode] = farm;
    this.dirty = true;
    this.open(farm);
    this.flush();
  }

  resumeFarm(mode: ModeId): void {
    const farm = this.save.farms[mode];
    if (farm) this.open(farm);
    else if (mode !== 'challenge') this.start(mode);
  }

  /** A finished story farm carries on without a deadline. */
  keepFarming(): void {
    if (this.farm.mode !== 'campaign' || !this.setAside('endless')) return;
    this.farm.mode = 'endless';
    this.farm.over = null;
    this.farm.report = null;
    this.save.farms.endless = this.farm;
    this.save.farms.campaign = null;
    this.dirty = true;
    this.open(this.farm);
    this.flush();
  }

  rest(): void {
    this.fast = false;
    if (this.farm.report) this.run({ c: 'closeReport' });
    this.flush();
    this.hooks.rest();
  }

  sleep(): void {
    this.hooks.sleep();
  }

  toggleFast(): void {
    if (this.fast) {
      this.fast = false;
      return;
    }
    if (!hasSomethingGrowing(this.farm)) {
      this.say('Plant something first', 'bad');
    } else if (ownedTiles(this.farm).some(i => isRipe(this.farm.tiles[i]))) {
      this.say('Pick the ripe crops first', 'bad');
    } else {
      this.fast = true;
    }
  }

  changed(): void {
    this.dirty = true;
  }

  flush(): void {
    if (!this.dirty) return;
    this.dirty = !this.store.store(this.save);
  }

  /** The run shell has paid out this much. */
  settle(paid: number): void {
    this.save.unpaid = Math.max(0, this.save.unpaid - paid);
    this.save.owed = settleOwed(this.save.owed, paid);
    this.visit = newVisit();
    this.dirty = true;
    this.flush();
  }

  finishLessons(): void {
    this.save.taught = true;
    this.dirty = true;
  }

  /** Lifetime facts for achievements. */
  metrics(): Record<string, number> {
    const life = this.save.life;
    return {
      sf_harvests: life.harvests,
      sf_orders: life.orders,
      sf_made: life.made,
      sf_goals: life.goals,
      sf_rotated: life.rotated,
      sf_best_season: life.bestSeason,
      sf_seasons: life.seasons,
      sf_soil: life.soil,
      sf_ending: life.ending,
      sf_endings: life.endings,
      sf_cleared: life.cleared.length,
    };
  }
}
