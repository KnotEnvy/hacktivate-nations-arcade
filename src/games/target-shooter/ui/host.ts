// What a screen may ask of the game around it.

import type { Tune } from '../audio/band';
import type { GalleryAudio } from '../audio/sfx';
import type { DrillDef } from '../content/streams';
import type { Show } from '../core/show';
import type { InputKind } from '../core/types';
import type { Ctx } from '../render/kit';
import type { Effects } from '../render/effects';
import type { SaveData } from '../state/save';
import type { Frame } from './controls';

export type ShowRequest =
  | { mode: 'drill'; def: DrillDef }
  | { mode: 'daily' }
  | { mode: 'endless' };

export interface Screen {
  readonly name:
    | 'title'
    | 'map'
    | 'booth'
    | 'intro'
    | 'play'
    | 'results'
    | 'bench'
    | 'options';
  update(dt: number, frame: Frame): void;
  render(ctx: Ctx): void;
  /** What the band plays here; the fair waltz if it says nothing. */
  tune?(): Tune;
}

export interface Host {
  readonly save: SaveData;
  /** Score banked this arcade run: what the arcade's own readout shows. */
  readonly banked: number;
  readonly audio: GalleryAudio;
  readonly effects: Effects;
  /** Seconds the game has been on screen, for idle animation. */
  readonly time: number;
  /** Canvas height in units: 600, or taller on an upright phone. */
  readonly height: number;
  /** How the player last aimed or pressed. */
  readonly kind: InputKind;
  /** Comfort settings, read once a frame. */
  readonly still: boolean;
  readonly contrast: boolean;
  /** Today's date key, for the daily gauntlet. */
  today(): string;
  /** The sound clock, to schedule a sound a moment ahead. */
  audioNow(): number | undefined;

  persist(): void;
  toMap(focus?: string): void;
  toBooth(booth: number, focus?: string): void;
  toIntro(request: ShowRequest): void;
  toBench(back: () => void): void;
  toOptions(): void;
  play(request: ShowRequest): void;
  /** The show is over: score it and show the card. */
  finish(show: Show, request: ShowRequest): void;
  /** Leave a show without scoring it. */
  abandon(request: ShowRequest): void;
  /** End the arcade run and keep what was earned. */
  closeUp(): void;
  /** The run has ended: draw nothing that asks for a press. */
  readonly over: boolean;
}
