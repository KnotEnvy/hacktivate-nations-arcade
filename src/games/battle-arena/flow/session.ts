// What one visit to the cabinet has earned. A run picked up from a checkpoint
// counts only what is played now toward score and coins, while its metrics
// stay those of the whole run.

import {
  countsOf,
  noCounts,
  toCheckpoint,
  type Counts,
} from '../save/checkpoint';
import type { Progress } from '../save/progress';
import type { ModeId, Run } from '../sim/run';
import type { Tally } from '../sim/types';

export class Session {
  run: Run | null = null;
  /** The current bout's tally, until it is folded into the run. */
  live: Tally | null = null;
  private base: Counts = noCounts();
  private banked = { score: 0, pickups: 0 };

  reset(): void {
    this.run = null;
    this.live = null;
    this.base = noCounts();
    this.banked = { score: 0, pickups: 0 };
  }

  begin(run: Run, resumed: boolean): void {
    this.banked = { score: this.score, pickups: this.pickups };
    this.run = run;
    this.live = null;
    this.base = resumed ? countsOf(run) : noCounts();
  }

  get score(): number {
    const run = this.run;
    if (!run) return this.banked.score;
    return this.banked.score + this.runScore - this.base.score;
  }

  /** The whole run's score, as shown on the sand. */
  get runScore(): number {
    return (this.run?.score ?? 0) + (this.live?.score ?? 0);
  }

  /** Champions felled; drills pay no coins. */
  get pickups(): number {
    const run = this.run;
    if (!run || run.mode === 'trials') return this.banked.pickups;
    return this.banked.pickups + run.champions - this.base.champions;
  }

  metrics(p: Progress): Record<string, number> | null {
    const run = this.run;
    if (!run) return null;
    const live = this.live;
    const craft = {
      arenaParries: run.parries + (live?.parries ?? 0),
      arenaPeakFavour: Math.round(
        Math.max(run.peakFavour, live?.peakFavour ?? 0)
      ),
      arenaTrials: p.trials.length,
    };
    if (run.mode === 'trials') return craft;
    const kos = run.kos + (live?.kos ?? 0);
    return {
      ...craft,
      arenaBoutsWon: run.boutsWon,
      arenaKos: kos,
      arenaChampions: run.champions,
      arenaBiggestMelee: run.biggestMelee,
      arenaFlawless: run.flawless,
      arenaGauntletClears: run.mode === 'gauntlet' && run.victory ? 1 : 0,
      arenaTournamentWins: run.mode === 'tournament' && run.victory ? 1 : 0,
      arenaSurvivalKos: run.mode === 'survival' ? kos : 0,
      arenaFightersWon: p.wonWith.length,
    };
  }
}

export function keepCheckpoint(p: Progress, run: Run, drafting: boolean): void {
  const cp = toCheckpoint(run, drafting);
  if (cp) p.checkpoint = cp;
}

export function dropCheckpoint(p: Progress, mode: ModeId): void {
  if (p.checkpoint?.mode === mode) p.checkpoint = null;
}
