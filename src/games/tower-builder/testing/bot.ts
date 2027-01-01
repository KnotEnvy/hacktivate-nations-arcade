// A player with human limits: it aims where the top will be when the block
// lands, then presses early or late by a random amount.

import { createRng } from '@/games/shared/fx/juice';
import { BLOCKS } from '../content/blocks';
import * as C from '../core/constants';
import { STORM_FLOOR, type TowerRun } from '../core/run';

export interface BotSkill {
  /** Standard deviation of press timing, in seconds. */
  jitter: number;
  /** Time taken to line up a new block, in seconds. */
  wait: number;
  /** Whether it uses the hold card. */
  holds?: boolean;
  /** Whether it watches the level and sets floors against a lean. */
  reads?: boolean;
}

export const SKILLS = {
  beginner: { jitter: 0.09, wait: 0.5 },
  average: { jitter: 0.045, wait: 0.35, holds: true, reads: true },
  good: { jitter: 0.028, wait: 0.25, holds: true, reads: true },
  expert: { jitter: 0.016, wait: 0.2, holds: true, reads: true },
} satisfies Record<string, BotSkill>;

export function createBot(skill: BotSkill, seed: number) {
  const rng = createRng(seed);
  const gauss = () =>
    Math.sqrt(-2 * Math.log(rng() || 1e-9)) * Math.cos(Math.PI * 2 * rng());
  let aim: { error: number; waited: number } | null = null;

  /** True on the frame the bot presses drop. */
  return (run: TowerRun, dt: number): boolean => {
    if (run.phase !== 'swing') {
      aim = null;
      return false;
    }
    if (!aim) {
      aim = { error: gauss() * skill.jitter, waited: 0 };
      // Bank steel for later; spend it when the tower is in trouble.
      if (skill.holds && !run.holdUsed) {
        const calm = run.instability < 0.4 && run.wobble < 0.25;
        if (run.current === 'steel' && calm && run.held === null) {
          run.requestHold();
        } else if (run.held === 'steel' && !calm) run.requestHold();
      }
    }
    aim.waited += dt;
    if (aim.waited < skill.wait) return false;
    const rest = run.floors.length * C.FLOOR_H;
    const height = Math.max(20, run.hangH - rest);
    const g = run.gravity * BLOCKS[run.current].gravity;
    const fall =
      C.RELEASE_TIME +
      (Math.sqrt(C.DROP_SPEED ** 2 + 2 * g * height) - C.DROP_SPEED) / g;
    const n = run.floors.length - 1;
    const later = run.swayPhase + (fall * Math.PI * 2) / C.SWAY_PERIOD;
    const sway = n > 0 ? run.swayAmp * Math.sin(later) : 0;
    let target = run.floors[n].x + sway;
    const lean = run.floors[n].x - C.CENTER;
    if (skill.reads && run.height >= STORM_FLOOR - 1) {
      if (run.instability > C.COUNTER_FROM) {
        // Set it deliberately to the light side.
        target -= Math.sign(lean) * Math.min(C.COUNTER_AIM, Math.abs(lean));
      }
    }
    const timeTo = (target - run.trolleyX) / (run.trolleyDir * run.swingSpeed);
    const due = timeTo - aim.error;
    if (due <= dt / 2 && due > -dt * 2) {
      aim = null;
      return true;
    }
    return false;
  };
}
