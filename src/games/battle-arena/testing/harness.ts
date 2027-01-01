// Plays runs at the level of the rules alone, for balance and pacing.

import { draftBoons } from '../content/boons';
import { newDirector, outcome, stepDirector } from '../sim/director';
import {
  afterBout,
  buildWorld,
  newRun,
  planBout,
  type ModeId,
  type Run,
} from '../sim/run';
import { STEP } from '../sim/tuning';
import type { Difficulty, KindId } from '../sim/types';
import { stepWorld } from '../sim/world';
import { Bot, type Style } from './bot';

export interface BoutResult {
  title: string;
  won: boolean;
  seconds: number;
  left: number;
}

export function playBout(
  run: Run,
  style: Style,
  seed: number
): BoutResult & { next: string } {
  const plan = planBout(run);
  const w = buildWorld(run, plan, { seed, lockOn: true, damageAssist: false });
  const d = newDirector(run, plan);
  const bot = new Bot(style, seed + 1, { goal: d.trial?.spec.goal });
  let won: boolean | null = null;
  while (won === null && w.time < 300) {
    stepWorld(w, bot.act(w), STEP);
    stepDirector(d, w, STEP);
    w.events.length = 0;
    won = outcome(d, w);
  }
  const me = w.fighters.find(f => f.isPlayer)!;
  return {
    title: plan.title,
    won: !!won,
    seconds: w.time,
    left: Math.max(0, me.hp / me.maxHp),
    next: afterBout(run, w, plan, !!won),
  };
}

export function playRun(
  mode: ModeId,
  kind: KindId,
  difficulty: Difficulty,
  style: Style,
  seed: number,
  stopAt = 40
): { run: Run; bouts: BoutResult[] } {
  const run = newRun(mode, kind, difficulty, seed);
  const bouts: BoutResult[] = [];
  while (!run.over && run.round < stopAt && bouts.length < 40) {
    const result = playBout(run, style, seed * 31 + bouts.length);
    bouts.push(result);
    if (result.next === 'draft') {
      const offer = draftBoons(run.boons, run.rng);
      if (offer.length) {
        run.boons.push(offer[Math.floor(run.rng() * offer.length)].id);
      }
    }
  }
  return { run, bouts };
}
