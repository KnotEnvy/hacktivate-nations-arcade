// What every screen can see and do. Screens build widgets; the game owns them.

import type { CropId, Nutrients } from '../content/crops';
import type { ChallengeId, ModeId } from '../content/modes';
import type { SfxName } from '../audio/sfx';
import type { Rect } from '../render/layout';
import type { Ctx } from '../render/brush';
import type { Stage } from '../render/stage';
import type { SaveData } from '../sim/save';
import type { Command, Farm, Result, Tone } from '../sim/types';

export interface WidgetState {
  focus: boolean;
  held: boolean;
  time: number;
}

export interface Widget extends Rect {
  id: string;
  /** Activation by tap, click, Space or Enter. */
  press?: () => void;
  /** Field tiles can be painted by dragging. */
  tile?: number;
  draw?: (ctx: Ctx, state: WidgetState) => void;
  /** No click sound of its own. */
  quiet?: boolean;
  /** A line about this thing, shown while it is hovered or focused. */
  info?: () => string;
  /** Outline on hover: for things painted into the scene. */
  spot?: boolean;
  /** Where the keyboard ring goes, when the face is smaller than the target. */
  ring?: Rect;
}

export interface View {
  /** Drawn under the widgets. */
  paint?: (ctx: Ctx, time: number) => void;
  widgets: Widget[];
  /** Where the keyboard cursor starts. */
  focus?: string;
}

export type ScreenId =
  | 'title'
  | 'farm'
  | 'seeds'
  | 'soil'
  | 'market'
  | 'town'
  | 'estate'
  | 'report'
  | 'over'
  | 'challenges'
  | 'help'
  | 'confirm';

/** Something that cannot be taken back without asking first. */
export interface Question {
  title: string;
  lines: string[];
  no: string;
  yes: string;
  /** Saying yes loses nothing. */
  safe?: boolean;
  /** Where saying no returns to. */
  back: ScreenId;
  run: () => void;
}

export type Tool = 'hand' | 'seed' | 'water' | 'soil';
export type SoilChoice = 'compost' | keyof Nutrients | 'dig';
export type Lens = 'none' | 'water' | 'soil';

export interface App {
  readonly save: SaveData;
  /** The farm being played (or shown behind the title). */
  readonly farm: Farm;
  screen: ScreenId;
  tool: Tool;
  seed: CropId | null;
  soil: SoilChoice;
  lens: Lens;
  /** Tab or page within the current screen. */
  tab: number;
  page: number;
  readonly fast: boolean;
  /** The last press was a finger: leave keyboard hints out. */
  readonly touch: boolean;
  /** Where things stand on this shape of screen. */
  readonly stage: Stage;
  run(cmd: Command): Result;
  go(screen: ScreenId, tab?: number): void;
  back(): void;
  say(text: string, tone?: Tone): void;
  sfx(name: SfxName, rate?: number): void;
  start(mode: ModeId, challenge?: ChallengeId): void;
  resumeFarm(mode: ModeId): void;
  readonly question: Question | null;
  ask(question: Question): void;
  /** The farm a slot held before it was last replaced, if one was kept. */
  spare(mode: ModeId): Farm | null;
  restore(mode: ModeId): void;
  /** Bank the score and close this arcade run. */
  rest(): void;
  sleep(): void;
  toggleFast(): void;
  changed(): void;
}
