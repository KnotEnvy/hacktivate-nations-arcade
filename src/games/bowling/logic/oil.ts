// Lane conditioner: where the ball skids and where it bites, and how each
// ball thrown wears a track into it.

export const LANE_HALF = 20.75;
export const HEAD_Z = 720;

export type PatternId = 'house' | 'short' | 'long' | 'sport' | 'dry' | 'champion';

export interface OilPattern {
  id: PatternId;
  name: string;
  /** Feet of oil from the foul line. */
  feet: number;
  /** Oil depth 0..1 in the middle boards and out by the gutters. */
  middle: number;
  edge: number;
  tip: string;
}

export const PATTERNS: Record<PatternId, OilPattern> = {
  house: { id: 'house', name: 'House Shot', feet: 40, middle: 0.95, edge: 0.45, tip: 'Forgiving: miss wide and it comes back' },
  short: { id: 'short', name: 'Short', feet: 32, middle: 0.85, edge: 0.6, tip: 'Hooks early. Ease off the spin' },
  long: { id: 'long', name: 'Long', feet: 47, middle: 0.96, edge: 0.75, tip: 'Hooks late and little. Play straighter' },
  sport: { id: 'sport', name: 'Flat Sport', feet: 42, middle: 0.8, edge: 0.8, tip: 'No help from the edges. Be exact' },
  dry: { id: 'dry', name: 'Dry', feet: 28, middle: 0.55, edge: 0.25, tip: 'Big hook. Speed is your brake' },
  champion: { id: 'champion', name: 'Championship', feet: 44, middle: 0.86, edge: 0.7, tip: 'Long and fair. It breaks down fast' },
};

const COLS = 21;
const ROWS = 20;
const COL_W = (LANE_HALF * 2) / COLS;
const ROW_L = 36;

export class OilLane {
  /** COLS x ROWS grid of depth, 0 dry .. 1 slick. */
  readonly cells = new Float32Array(COLS * ROWS);
  readonly cols = COLS;
  readonly rows = ROWS;

  constructor(readonly pattern: OilPattern) {
    this.condition();
  }

  /** Re-oil the lane to the pattern. */
  condition(): void {
    const { feet, middle, edge } = this.pattern;
    const end = feet * 12;
    for (let j = 0; j < ROWS; j++) {
      const z = (j + 0.5) * ROW_L;
      // The oil tapers off over its last few feet.
      const along = z < end - 72 ? 1 : Math.max(0, (end - z) / 72);
      for (let i = 0; i < COLS; i++) {
        const x = -LANE_HALF + (i + 0.5) * COL_W;
        const out = Math.max(0, Math.min(1, (Math.abs(x) - 7) / 9));
        this.cells[j * COLS + i] = (middle + (edge - middle) * out) * along;
      }
    }
  }

  private index(x: number, z: number): number {
    const i = Math.max(0, Math.min(COLS - 1, Math.floor((x + LANE_HALF) / COL_W)));
    const j = Math.floor(z / ROW_L);
    return j < 0 || j >= ROWS ? -1 : j * COLS + i;
  }

  at(x: number, z: number): number {
    const i = this.index(x, z);
    return i < 0 ? 0 : this.cells[i];
  }

  /** A ball rolled this path: it lifts oil from its track. */
  wear(path: ReadonlyArray<{ x: number; z: number }>, amount: number): void {
    let last = -1;
    for (const p of path) {
      const i = this.index(p.x, p.z);
      if (i < 0 || i === last) continue;
      last = i;
      this.cells[i] = Math.max(0, this.cells[i] - amount);
    }
  }
}
