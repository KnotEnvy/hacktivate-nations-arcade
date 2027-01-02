// What every screen is handed: the profile, sound, and the run's ledger.

import type { Soundscape } from '../audio/soundscape';
import type { Ctx } from '../render/kit';
import type { Framing } from '../render/scene';
import type { Profile } from '../season/save';
import type { Intent } from './input';
import type { Backdrop } from './screens/backdrop';

/** Numeric facts sent with the run for achievements. Names are matched. */
export interface Metrics {
  ih_wins: number;
  ih_goals: number;
  ih_hits: number;
  ih_one_timer_goals: number;
  ih_hat_tricks: number;
  ih_shutouts: number;
  ih_power_play_goals: number;
  ih_elite_wins: number;
  ih_shootout_wins: number;
  ih_playoffs: number;
  ih_championships: number;
}

export const noMetrics = (): Metrics => ({
  ih_wins: 0,
  ih_goals: 0,
  ih_hits: 0,
  ih_one_timer_goals: 0,
  ih_hat_tricks: 0,
  ih_shutouts: 0,
  ih_power_play_goals: 0,
  ih_elite_wins: 0,
  ih_shootout_wins: 0,
  ih_playoffs: 0,
  ih_championships: 0,
});

export interface Screen {
  update(dt: number, intent: Intent): void;
  render(ctx: Ctx): void;
  /** The run is pausing or ending: keep anything worth keeping. */
  suspend?(): void;
  dispose?(): void;
}

export interface App {
  readonly profile: Profile;
  readonly sound: Soundscape;
  readonly metrics: Metrics;
  /** The rink behind the menus. */
  readonly backdrop: Backdrop;
  /** A touch screen: prompts name buttons, not keys. */
  readonly touch: boolean;
  /** The picture is small on screen, so print and camera get bigger. */
  readonly small: boolean;
  /** The canvas height: 600, or taller on an upright phone. */
  readonly height: number;
  /** An upright phone: panels stack and the rink turns to run up the screen. */
  readonly tall: boolean;
  /** How the camera should hold the rink during play, for this picture. */
  readonly framing: Framing;
  time: number;
  save(): void;
  go(screen: Screen): void;
  award(points: number): void;
  /** Hand the run to the shell's results. */
  finishRun(): void;
  /** The run has ended: draw no hint that asks for a press. */
  readonly over: boolean;
  seed(): number;
}
