import type { RustlineSave } from '../meta/save';
import type { Run, Tally } from '../meta/run';
import type { ModeId, StageId } from '../sim/types';

export interface UiModel {
  save: RustlineSave;
  run: Run | null;
  tally: Tally | null;
  touch: boolean;
  /** Seconds since the current screen opened. */
  age: number;
  /** Seconds of menu time overall, for idle motion. */
  time: number;
  mode: ModeId;
  stage: StageId;
  autoFire: boolean;
  /** Canvas height: over 600 is an upright phone. */
  height?: number;
  /** Which half of the workshop an upright phone is showing. */
  tab?: 'plates' | 'guns';
}
