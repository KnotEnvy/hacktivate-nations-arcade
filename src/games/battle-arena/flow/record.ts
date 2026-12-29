// What a finished bout and a finished run leave behind: mastery, records,
// unlocks, and the words that sum it up.

import { boonById } from '../content/boons';
import { KIND_IDS, KITS } from '../content/fighters';
import {
  LEVEL_XP,
  LOCKS,
  masteryLevel,
  MASTERY_REWARDS,
  unlocked,
} from '../content/mastery';
import type { Progress } from '../save/progress';
import type { Summary } from '../screens/between';
import { GAUNTLET_LENGTH, TOURNAMENT_ROUNDS, type Run } from '../sim/run';
import type { KindId, Tally } from '../sim/types';

const XP_RATE = { squire: 0.75, gladiator: 1, champion: 1.4 };

export function recordBout(
  p: Progress,
  run: Run,
  tally: Tally,
  won: boolean,
  champion: boolean
): void {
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
    return `Next: ${LOCKS[locked]!.text.toLowerCase()} to free ${KITS[locked].name}.`;
  }
  if (run.mode === 'gauntlet' && !run.victory) {
    return 'Next: draft toward three boons of one school to wake its oath.';
  }
  if (!p.best.gauntletClears) return 'Next: clear the gauntlet.';
  if (!p.best.tournamentWins) return 'Next: take the tournament crown.';
  if (run.difficulty !== 'champion') return 'Next: win on Champion difficulty.';
  return 'Next: beat your survival best.';
}

export function summarise(p: Progress, run: Run, start: Start): Summary {
  const xp = p.xp[run.kind];
  const level = masteryLevel(xp);
  const unlocks: string[] = [];
  for (const k of start.locked) {
    if (unlocked(k, p.totals)) unlocks.push(`${KITS[k].name} joins the roster`);
  }
  for (const r of MASTERY_REWARDS) {
    if (r.level > masteryLevel(start.xp) && r.level <= level) {
      unlocks.push(`Mastery ${r.level}: ${r.text}`);
    }
  }
  if (run.mode === 'survival' && run.kos > start.survivalBest) {
    unlocks.push('A new survival record');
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
  const oaths = [...new Set(run.boons)].filter(id => boonById(id)).length;
  return {
    headline,
    victory: run.victory,
    stats: [
      ['SCORE', run.score.toLocaleString('en-US')],
      ['RIVALS FELLED', `${run.kos}`],
      ['BOUTS WON', `${run.boutsWon}`],
      ['PARRIES', `${run.parries}`],
      ['PEAK CROWD FAVOUR', `${Math.round(run.peakFavour)}%`],
      ['BOONS HELD', `${oaths}`],
    ],
    xpBefore: start.xp,
    xpAfter: xp,
    level,
    levelFrom: LEVEL_XP[level - 1],
    levelTo: LEVEL_XP[level] ?? LEVEL_XP[level - 1],
    next: nextGoal(p, run),
    unlocks,
  };
}
