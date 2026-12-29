// What a finished bout and a finished run leave behind: mastery, records,
// unlocks, and the words that sum it up.

import { KIND_IDS, KITS } from '../content/fighters';
import {
  LEVEL_XP,
  LOCKS,
  masteryLevel,
  MASTERY_REWARDS,
  unlocked,
} from '../content/mastery';
import { TRIALS, trialById } from '../content/trials';
import type { Progress } from '../save/progress';
import type { Summary } from '../screens/between';
import { GAUNTLET_LENGTH, TOURNAMENT_ROUNDS, type Run } from '../sim/run';
import type { KindId, Tally } from '../sim/types';

const XP_RATE = { squire: 0.75, gladiator: 1, champion: 1.4 };
const TRIAL_XP = 140;

export function recordBout(
  p: Progress,
  run: Run,
  tally: Tally,
  won: boolean,
  champion: boolean
): void {
  if (run.trial) {
    if (won && !p.trials.includes(run.trial)) {
      p.trials.push(run.trial);
      p.xp[run.kind] += TRIAL_XP;
    }
    return;
  }
  const xp =
    (tally.kos * 25 +
      tally.parries * 4 +
      (won ? 60 : 10) +
      (won && champion ? 180 : 0)) *
    XP_RATE[run.difficulty];
  p.xp[run.kind] += Math.round(xp);
  p.totals.kos += tally.kos;
  p.totals.parries += tally.parries;
  if (won) {
    p.totals.boutsWon += 1;
    if (champion) p.totals.champions += 1;
    if (!p.wonWith.includes(run.kind)) p.wonWith.push(run.kind);
  }
  // Squire eases off after a lost run and firms up again with each win.
  if (run.difficulty === 'squire') {
    if (won) p.mercy = Math.max(0, p.mercy - 1);
    else if (run.over) p.mercy = Math.min(3, p.mercy + 1);
  }
  if (run.mode === 'gauntlet') {
    const reached = Math.min(GAUNTLET_LENGTH, run.round + (run.over ? 0 : 1));
    p.best.gauntletRound = Math.max(p.best.gauntletRound, reached);
    if (run.over && run.victory) {
      p.best.gauntletClears += 1;
      p.best.gauntletRound = GAUNTLET_LENGTH;
    }
  }
  if (run.mode === 'tournament' && run.over && run.victory) {
    p.best.tournamentWins += 1;
  }
  if (run.mode === 'survival') {
    p.best.survivalKos = Math.max(p.best.survivalKos, run.kos);
  }
}

export interface Start {
  xp: number;
  locked: KindId[];
  survivalBest: number;
}

export const snapshot = (p: Progress, kind: KindId): Start => ({
  xp: p.xp[kind],
  locked: KIND_IDS.filter(k => !unlocked(k, p.totals)),
  survivalBest: p.best.survivalKos,
});

function nextGoal(p: Progress, run: Run): string {
  const locked = KIND_IDS.find(k => !unlocked(k, p.totals));
  if (locked) {
    return `${LOCKS[locked]!.text} to free ${KITS[locked].name.split(' ')[0]}.`;
  }
  if (run.difficulty === 'squire' && run.victory) return 'Now try Gladiator.';
  if (!p.best.gauntletClears) return 'Next: clear the gauntlet.';
  if (!p.best.tournamentWins) return 'Next: take the tournament crown.';
  if (run.difficulty !== 'champion') return 'Next: win on Champion.';
  return 'Next: beat your survival best.';
}

function nextTrial(p: Progress, id: string): string {
  if (p.trials.length >= TRIALS.length) return 'Every trial passed.';
  const i = TRIALS.findIndex(t => t.id === id);
  return `Next: ${TRIALS[(i + 1) % TRIALS.length].name}`;
}

const HINTS: Record<Run['mode'], string> = {
  gauntlet: 'Guards fold to the heavy. Parry the wind-up.',
  tournament: 'Stop at two blows. Parry, then answer.',
  survival: 'Keep the wall behind them, not you.',
  trials: '',
};

export function summarise(
  p: Progress,
  run: Run,
  start: Start,
  seconds: number
): Summary {
  const xp = p.xp[run.kind];
  const level = masteryLevel(xp);
  const unlocks: string[] = [];
  for (const k of start.locked) {
    if (unlocked(k, p.totals)) unlocks.push(`${KITS[k].name} joins you`);
  }
  for (const r of MASTERY_REWARDS) {
    if (r.level > masteryLevel(start.xp) && r.level <= level) {
      unlocks.push(`Mastery ${r.level}: ${r.text}`);
    }
  }
  if (run.mode === 'survival' && run.kos > start.survivalBest) {
    unlocks.push('A new survival record');
  }
  const shared = {
    victory: run.victory,
    xpBefore: start.xp,
    xpAfter: xp,
    level,
    levelFrom: LEVEL_XP[level - 1],
    levelTo: LEVEL_XP[level] ?? LEVEL_XP[level - 1],
    unlocks,
  };
  if (run.trial) {
    const trial = trialById(run.trial)!;
    return {
      ...shared,
      trial: true,
      headline: run.victory ? 'Trial passed' : 'Not yet',
      stats: [
        ['SECONDS', `${Math.round(seconds)}`],
        ['PASSED', `${p.trials.length}/${TRIALS.length}`],
      ],
      next: run.victory ? nextTrial(p, trial.id) : trial.tip[0],
    };
  }
  const stage =
    TOURNAMENT_ROUNDS[Math.min(2, (run.bracket?.rounds.length ?? 1) - 1)];
  const headline =
    run.mode === 'gauntlet'
      ? run.victory
        ? 'Gauntlet cleared'
        : `Fell in bout ${run.round + 1}`
      : run.mode === 'tournament'
        ? run.victory
          ? 'Crowned champion'
          : `Out in the ${stage.toLowerCase()}`
        : `Fell in wave ${run.round + 1}`;
  return {
    ...shared,
    trial: false,
    headline,
    stats: [
      ['SCORE', run.score.toLocaleString('en-US')],
      ['FELLED', `${run.kos}`],
      ['BOUTS', `${run.boutsWon}`],
      ['PARRIES', `${run.parries}`],
    ],
    next: run.victory ? nextGoal(p, run) : HINTS[run.mode],
  };
}
