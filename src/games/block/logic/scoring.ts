/** Points for 1 to 4 rows, times the level. */
export const LINE_POINTS = [0, 100, 300, 500, 800] as const;
/** A twist with 0 to 3 rows, times the level. */
export const TWIST_POINTS = [100, 800, 1200, 1600, 2000] as const;
export const AFTERGLOW_BONUS = 1.5;
export const PERFECT_POINTS = 2000;

export interface Lock {
  lines: number;
  twist: boolean;
  perfect: boolean;
  level: number;
}

export interface Award {
  points: number;
  combo: number;
  multiplier: number;
  /** Consecutive special clears (four rows or a twist), this one included. */
  afterglow: number;
}

export class Scorer {
  combo = 0;
  maxCombo = 0;
  afterglow = 0;
  bestAfterglow = 0;

  /** Call once for every piece that locks. */
  lock({ lines, twist, perfect, level }: Lock): Award {
    if (lines === 0) {
      this.combo = 0;
      const points = twist ? TWIST_POINTS[0] * level : 0;
      return { points, combo: 0, multiplier: 1, afterglow: this.afterglow };
    }
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const multiplier = this.combo >= 4 ? 3 : this.combo >= 2 ? 2 : 1;

    const special = twist || lines === 4;
    this.afterglow = special ? this.afterglow + 1 : 0;
    this.bestAfterglow = Math.max(this.bestAfterglow, this.afterglow);

    let points = (twist ? TWIST_POINTS[lines] : LINE_POINTS[lines]) * level;
    if (this.afterglow > 1) points *= AFTERGLOW_BONUS;
    points *= multiplier;
    if (perfect) points += PERFECT_POINTS * level;

    return {
      points: Math.floor(points),
      combo: this.combo,
      multiplier,
      afterglow: this.afterglow,
    };
  }
}
