// One run: levels in turn until the moves run out short of a goal.

import { createRng } from '@/games/shared/fx/juice';
import { Dispenser, NO_COLOR, findMoves, type Grid, type Pos } from './board';
import { levelSpec, type LevelSpec } from './levels';
import { boilOver, noCrust, playSwap, type Board, type Wave } from './turn';

export interface RunStats {
  totalMatches: number;
  specialGems: number;
  gemsCleared: number;
  /** Longest cascade from a single move. */
  bestCascade: number;
  maxCombo: number;
  levelsCleared: number;
  crustBroken: number;
  prismsFired: number;
  specialCombos: number;
}

export class ColorRun {
  readonly dispenser: Dispenser;
  readonly board: Board;
  spec: LevelSpec;
  score = 0;
  levelScore = 0;
  moves = 0;
  /** Progress toward the current goal. */
  have = 0;
  combo = 0;
  readonly stats: RunStats = {
    totalMatches: 0,
    specialGems: 0,
    gemsCleared: 0,
    bestCascade: 0,
    maxCombo: 0,
    levelsCleared: 0,
    crustBroken: 0,
    prismsFired: 0,
    specialCombos: 0,
  };

  constructor(seed: number) {
    this.spec = levelSpec(1);
    this.dispenser = new Dispenser(createRng(seed), this.spec.colors);
    this.board = { grid: this.dispenser.tray(), crust: noCrust() };
    this.openLevel(1);
  }

  get grid(): Grid {
    return this.board.grid;
  }

  get level(): number {
    return this.spec.level;
  }

  get goalMet(): boolean {
    return this.have >= this.spec.goal.need;
  }

  /** Lost: nothing left to play and the goal not reached. */
  get outOfMoves(): boolean {
    return this.moves <= 0 && !this.goalMet;
  }

  private openLevel(level: number): void {
    this.spec = levelSpec(level);
    this.moves = this.spec.moves;
    this.have = 0;
    this.levelScore = 0;
    this.dispenser.colors = this.spec.colors;
    const crust = noCrust();
    for (const c of this.spec.crust) crust[c.r][c.c] = c.layers;
    this.board.crust = crust;
    if (this.spec.prism) this.gift();
  }

  private gift(): void {
    const { grid } = this.board;
    for (let tries = 0; tries < 20; tries++) {
      const r = Math.floor(this.dispenser.rng() * grid.length);
      const c = Math.floor(this.dispenser.rng() * grid.length);
      const d = grid[r][c];
      if (!d || d.special !== 'none') continue;
      grid[r][c] = { id: d.id, color: NO_COLOR, special: 'prism' };
      return;
    }
  }

  nextLevel(): void {
    this.openLevel(this.level + 1);
  }

  /** Spends a move if the swap does something. */
  swap(from: Pos, to: Pos): Wave[] {
    if (this.moves <= 0 || this.goalMet) return [];
    const a = this.grid[from.r][from.c];
    const b = this.grid[to.r][to.c];
    const bothSpecial =
      !!a && !!b && a.special !== 'none' && b.special !== 'none';
    const waves = playSwap(this.board, this.dispenser, from, to, this.combo);
    if (!waves.length) return waves;
    this.moves--;
    if (bothSpecial) this.stats.specialCombos++;
    this.tally(waves);
    return waves;
  }

  /** Leftover moves pay out once the goal is met. */
  boil(): Wave[] {
    const waves = boilOver(this.board, this.dispenser, this.moves, this.combo);
    this.moves = 0;
    this.tally(waves);
    return waves;
  }

  /** The level is won: count it. */
  clearLevel(): void {
    this.stats.levelsCleared++;
  }

  /** The chain cools when the player pauses too long. */
  cool(): void {
    this.combo = 0;
  }

  /** True when the tray had to be stirred. */
  stirIfStuck(): boolean {
    if (findMoves(this.grid).length) return false;
    this.dispenser.shuffle(this.grid);
    return true;
  }

  private tally(waves: Wave[]): void {
    const s = this.stats;
    s.bestCascade = Math.max(s.bestCascade, waves.length);
    for (const wave of waves) {
      this.combo = wave.combo;
      s.maxCombo = Math.max(s.maxCombo, wave.combo);
      this.score += wave.points;
      this.levelScore += wave.points;
      s.totalMatches += wave.matches;
      s.specialGems += wave.born.length + wave.primed.length;
      s.gemsCleared += wave.cleared.length;
      s.crustBroken += wave.crust.length;
      s.prismsFired += wave.effects.filter(
        e => e.kind === 'prism' || (e.kind === 'big' && e.color === NO_COLOR)
      ).length;
      const goal = this.spec.goal;
      if (goal.kind === 'crust') this.have += wave.crust.length;
      else if (goal.kind === 'collect') {
        this.have += wave.cleared.filter(
          c => c.drop.color === goal.color
        ).length;
      }
    }
    if (this.spec.goal.kind === 'score') this.have = this.levelScore;
  }
}
