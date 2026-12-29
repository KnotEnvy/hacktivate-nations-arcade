// Whatever is being shot right now, seen as one thing: a single drill, the
// day's three-drill gauntlet or the Midnight Run.

import type { Loadout } from '../content/rifles';
import type { Difficulty } from '../content/rules';
import {
  ENDLESS_DECOY_COST,
  ENDLESS_MISS_COST,
  ENDLESS_START,
  ENDLESS_WAVE_BONUS,
  endlessWave,
  type DailyPlan,
} from '../content/gauntlet';
import type { DrillDef } from '../content/streams';
import { DrillRun, type DrillSummary, type FrameInput } from './drill';
import type { DrillEvent } from './types';

export interface ShowOptions {
  load: Loadout;
  difficulty: Difficulty;
  assist: boolean;
  seed: number;
}

export interface ShowResult {
  mode: 'drill' | 'daily' | 'endless';
  /** The drill, when there is exactly one. */
  def: DrillDef | null;
  summary: DrillSummary;
  /** Endless only: waves cleared. */
  wave: number;
  /** Daily only: drills cleared out of three. */
  cleared: number;
}

export interface Show {
  readonly run: DrillRun;
  readonly over: boolean;
  step(dt: number, input: FrameInput): DrillEvent[];
  /** Score to show while playing. */
  readonly score: number;
  result(): ShowResult;
}

export class DrillShow implements Show {
  readonly run: DrillRun;

  constructor(def: DrillDef, options: ShowOptions) {
    this.run = new DrillRun(def, options);
  }

  get over(): boolean {
    return this.run.status !== 'live';
  }

  get score(): number {
    return Math.max(0, Math.round(this.run.hitScore));
  }

  step(dt: number, input: FrameInput): DrillEvent[] {
    return this.run.step(dt, input);
  }

  result(): ShowResult {
    return {
      mode: 'drill',
      def: this.run.def,
      summary: this.run.summary(),
      wave: 0,
      cleared: 0,
    };
  }
}

const emptyTotals = () => ({
  score: 0,
  hitScore: 0,
  timeBonus: 0,
  accuracyBonus: 0,
  time: 0,
  shots: 0,
  onTarget: 0,
  hits: 0,
  bulls: 0,
  bestCombo: 0,
  strikes: 0,
  perfectReloads: 0,
  banks: 0,
});

type Totals = ReturnType<typeof emptyTotals>;

function bank(totals: Totals, run: DrillRun): void {
  const s = run.summary();
  totals.score += s.score;
  totals.hitScore += s.hitScore;
  totals.timeBonus += s.timeBonus;
  totals.accuracyBonus += s.accuracyBonus;
  totals.time += s.time;
  totals.shots += s.shots;
  totals.onTarget += run.shotsOnTarget;
  totals.hits += s.hits;
  totals.bulls += s.bulls;
  totals.bestCombo = Math.max(totals.bestCombo, s.bestCombo);
  totals.strikes += s.strikes;
  totals.perfectReloads += s.perfectReloads;
  totals.banks += s.banks;
}

const totalled = (
  totals: Totals,
  run: DrillRun,
  won: boolean
): DrillSummary => ({
  won,
  score: totals.score,
  hitScore: totals.hitScore,
  timeBonus: totals.timeBonus,
  accuracyBonus: totals.accuracyBonus,
  time: totals.time,
  accuracy: totals.shots ? totals.onTarget / totals.shots : 0,
  bulls: totals.bulls,
  bestCombo: totals.bestCombo,
  hits: totals.hits,
  shots: totals.shots,
  strikes: totals.strikes,
  perfectReloads: totals.perfectReloads,
  banks: totals.banks,
  kind: run.kind,
  reason: run.reason,
});

export class DailyShow implements Show {
  run: DrillRun;
  index = 0;
  over = false;
  private cleared = 0;
  private readonly totals = emptyTotals();
  /** Seconds left on the card between two drills. */
  between = 0;

  constructor(
    readonly plan: DailyPlan,
    private readonly options: ShowOptions
  ) {
    this.run = this.start(0);
  }

  get score(): number {
    const live =
      this.between > 0 || this.over ? 0 : Math.max(0, this.run.hitScore);
    return Math.round(this.totals.score + live);
  }

  private start(index: number): DrillRun {
    return new DrillRun(this.plan.drills[index], {
      ...this.options,
      seed: this.plan.seed + index * 31,
      modifiers: this.plan.modifiers,
    });
  }

  step(dt: number, input: FrameInput): DrillEvent[] {
    if (this.over) return [];
    if (this.between > 0) {
      this.between -= dt;
      if (this.between <= 0) {
        this.index += 1;
        this.run = this.start(this.index);
      }
      return [];
    }
    const events = this.run.step(dt, input);
    if (this.run.status !== 'live') {
      bank(this.totals, this.run);
      if (this.run.status === 'won') this.cleared += 1;
      if (this.index + 1 >= this.plan.drills.length) this.over = true;
      else this.between = 2.2;
    }
    return events;
  }

  result(): ShowResult {
    return {
      mode: 'daily',
      def: null,
      summary: totalled(
        this.totals,
        this.run,
        this.cleared === this.plan.drills.length
      ),
      wave: 0,
      cleared: this.cleared,
    };
  }
}

export class EndlessShow implements Show {
  run: DrillRun;
  wave = 1;
  waveName = '';
  clock = ENDLESS_START;
  over = false;
  private readonly totals = emptyTotals();
  private readonly announce: DrillEvent[] = [];
  private lastShots = 0;
  private lastOnTarget = 0;
  private lastStrikes = 0;

  constructor(private readonly options: ShowOptions) {
    this.run = this.start(1);
  }

  /** Later waves pay more, so staying alive is worth it. */
  private get multiplier(): number {
    return 1 + (this.wave - 1) * 0.08;
  }

  get score(): number {
    const live = this.over
      ? 0
      : Math.max(0, this.run.hitScore) * this.multiplier;
    return Math.round(this.totals.score + live);
  }

  private start(wave: number): DrillRun {
    const made = endlessWave(wave, this.options.seed);
    this.waveName = made.name;
    const carry =
      wave > 1 ? { rifle: this.run.rifle, combo: this.run.combo } : undefined;
    const run = new DrillRun(made.def, {
      ...this.options,
      seed: this.options.seed + wave * 101,
      carry,
      strikeLimit: Infinity,
    });
    if (carry) {
      run.aim = { ...this.run.aim };
      run.kind = this.run.kind;
    }
    this.lastShots = this.lastOnTarget = this.lastStrikes = 0;
    return run;
  }

  step(dt: number, input: FrameInput): DrillEvent[] {
    if (this.over) return [];
    const run = this.run;
    const events = [...this.announce, ...run.step(dt, input)];
    this.announce.length = 0;
    // A finger or a key gets the same head start the drills give it.
    this.clock -= dt / run.timeFactor;

    const missed =
      run.shots - this.lastShots - (run.shotsOnTarget - this.lastOnTarget);
    const decoys = run.strikes - this.lastStrikes;
    if (missed > 0) this.clock -= missed * ENDLESS_MISS_COST;
    if (decoys > 0) this.clock -= decoys * ENDLESS_DECOY_COST;
    this.lastShots = run.shots;
    this.lastOnTarget = run.shotsOnTarget;
    this.lastStrikes = run.strikes;

    if (run.status === 'won') {
      this.bankWave();
      this.wave += 1;
      const seconds = ENDLESS_WAVE_BONUS;
      this.clock += seconds;
      this.run = this.start(this.wave);
      this.announce.push({ type: 'wave', wave: this.wave });
      events.push({ type: 'bonus-time', seconds });
    } else if (this.clock <= 0) {
      this.clock = 0;
      this.bankWave();
      this.over = true;
      events.push({ type: 'lose', reason: 'time' });
    }
    // A cleared wave is not the end of anything.
    return events.filter(e => e.type !== 'win');
  }

  private bankWave(): void {
    const multiplier = this.multiplier;
    const s = this.run.summary();
    bank(this.totals, this.run);
    // Endless pays for hits only: no par or accuracy purse per wave.
    this.totals.score += Math.round(s.hitScore * multiplier) - s.score;
    this.totals.timeBonus = 0;
    this.totals.accuracyBonus = 0;
  }

  result(): ShowResult {
    return {
      mode: 'endless',
      def: null,
      summary: totalled(this.totals, this.run, this.wave > 1),
      wave: this.wave - 1,
      cleared: 0,
    };
  }
}
