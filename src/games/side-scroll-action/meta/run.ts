// One run from the menu to the results: which stage is next, what has been
// earned so far, and what a finished stage writes to the save.

import { STAGE_ORDER, STAGES } from '../content';
import { BOSSES } from '../sim/bosses';
import { maxHealth } from '../sim/player';
import type { DifficultyId, HitCause, ModeId, RunnerId, StageId, World } from '../sim/types';
import { createWorld } from '../sim/world';
import { MAX_SCRAP, MEDAL, type RustlineSave } from './save';
import { DIFFICULTIES } from './runners';
import { loadoutFor } from './workshop';

export const RUSH: ReadonlyArray<{ stage: StageId; arena: number }> = STAGE_ORDER.flatMap(stage =>
  STAGES[stage].arenas.map((_, arena) => ({ stage, arena }))
);

/** Seconds under which a stage earns its speed medal and a time bonus. */
export const PAR: Record<StageId, number> = { yard: 200, train: 215, foundry: 210, skyhook: 220 };

export interface Run {
  mode: ModeId;
  difficulty: DifficultyId;
  runner: RunnerId;
  stage: StageId;
  assists: { autoFire: boolean; extraHealth: boolean };
  /** Points banked from finished stages. */
  score: number;
  tags: number;
  stagesCleared: number;
  bosses: number;
  flawless: number;
  parries: number;
  kills: number;
  maxCombo: number;
  /** Seconds of play across the run's stages. */
  time: number;
  rushIndex: number;
  hp: number | null;
  seed: number;
}

export const newRun = (
  mode: ModeId,
  stage: StageId,
  save: RustlineSave,
  autoFire: boolean,
  seed: number
): Run => ({
  mode,
  difficulty: save.difficulty,
  runner: save.runner,
  stage: mode === 'rush' ? RUSH[0].stage : stage,
  assists: { autoFire, extraHealth: save.extraHealth },
  score: 0,
  tags: 0,
  stagesCleared: 0,
  bosses: 0,
  flawless: 0,
  parries: 0,
  kills: 0,
  maxCombo: 0,
  time: 0,
  rushIndex: 0,
  hp: null,
  seed,
});

export function worldFor(run: Run, save: RustlineSave): World {
  const rush = run.mode === 'rush' ? RUSH[run.rushIndex] : null;
  return createWorld({
    stage: rush ? rush.stage : run.stage,
    difficulty: run.difficulty,
    mode: run.mode,
    loadout: loadoutFor(save, run.runner),
    assists: run.assists,
    seed: run.seed + run.rushIndex + STAGE_ORDER.indexOf(run.stage),
    arena: rush?.arena,
    hp: run.hp ?? undefined,
  });
}

const ADVICE: Record<HitCause, string> = {
  shot: 'Dash through fire, or swat it back.',
  blast: 'Corner marks show where blasts land.',
  body: 'Back off, dash past, or strike first.',
  hazard: 'Watch its rhythm, then cross.',
  fall: 'Hold jump to rise, dash to stretch.',
  rising: 'Keep climbing. Do not stop to fight.',
  boss: 'Every boss move has a tell.',
};

export interface Tally {
  /** Why a lost stage was lost. */
  advice: string;
  title: string;
  cleared: boolean;
  lines: Array<{ label: string; value: string; points?: number }>;
  scrap: number;
  medals: number;
  newMedals: number;
  /** Points this stage added to the run, bonuses included. */
  stageScore: number;
}

const percent = (hits: number, shots: number): string =>
  shots > 0 ? `${Math.min(100, Math.round((hits / shots) * 100))}%` : '-';

export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;

/** Writes the scrap carried since the last banking into the save. */
export function bankScrap(save: RustlineSave, world: World): number {
  const carried = world.stats.scrap - world.scrapBanked;
  if (carried <= 0) return 0;
  save.scrap = Math.min(MAX_SCRAP, save.scrap + carried);
  world.scrapBanked = world.stats.scrap;
  return carried;
}

/** Folds a finished (or failed) world into the run and the save. */
export function settle(run: Run, save: RustlineSave, world: World): { run: Run; save: RustlineSave; tally: Tally } {
  const cleared = world.status === 'cleared';
  const s = world.stats;
  const stage = STAGES[world.stage];
  const scale = DIFFICULTIES[run.difficulty].scoreScale;

  const timed = cleared && run.mode !== 'rush';
  const timeBonus = timed ? Math.round(Math.max(0, PAR[world.stage] - world.time) * 40 * scale) : 0;
  const unbroken = cleared && s.deaths === 0;
  const lifeBonus = unbroken && run.mode === 'campaign' ? Math.round(3000 * scale) : 0;
  const stageScore = Math.round(world.score) + timeBonus + lifeBonus;

  const next: Run = {
    ...run,
    score: run.score + stageScore,
    tags: run.tags + s.tags,
    stagesCleared: run.stagesCleared + (cleared && run.mode !== 'rush' ? 1 : 0),
    bosses: run.bosses + s.bosses,
    flawless: run.flawless + s.flawlessBosses,
    parries: run.parries + s.reflects,
    kills: run.kills + s.kills,
    maxCombo: Math.max(run.maxCombo, s.maxCombo),
    time: run.time + world.time,
  };

  let medals = 0;
  const saved: RustlineSave = {
    ...save,
    // Checkpoints have banked some of the stage's scrap already.
    scrap: Math.min(MAX_SCRAP, save.scrap + s.scrap - world.scrapBanked),
    cleared: [...save.cleared],
    medals: { ...save.medals },
    bestScore: { ...save.bestScore },
  };
  if (timed) {
    const tagTotal = stage.pickups.filter(p => p.kind === 'tag').length;
    if (world.time <= PAR[world.stage]) medals |= MEDAL.swift;
    if (unbroken) medals |= MEDAL.unbroken;
    if (tagTotal > 0 && s.tags >= tagTotal) medals |= MEDAL.hoard;
    if (!saved.cleared.includes(world.stage)) saved.cleared.push(world.stage);
    if (run.mode === 'score') {
      saved.bestScore[world.stage] = Math.max(saved.bestScore[world.stage] ?? 0, stageScore);
    }
  }
  const had = save.medals[world.stage] ?? 0;
  if (medals) saved.medals[world.stage] = had | medals;

  const lines: Tally['lines'] = [
    { label: 'Time', value: clock(world.time), points: timeBonus || undefined },
    { label: 'Foes downed', value: String(s.kills) },
    { label: 'Accuracy', value: percent(s.hits, s.shots) },
    { label: 'Best chain', value: String(s.maxCombo) },
    { label: 'Lives lost', value: String(s.deaths), points: lifeBonus || undefined },
  ];
  let title = cleared ? `${stage.name.toUpperCase()} CLEARED` : 'END OF THE LINE';

  if (run.mode === 'rush') {
    const boss = BOSSES[stage.arenas[RUSH[run.rushIndex].arena].boss].name;
    const done = cleared && run.rushIndex === RUSH.length - 1;
    title = done ? 'RUSH COMPLETE' : cleared ? `${boss.toUpperCase()} DOWN` : 'THE RUSH ENDS HERE';
    lines.splice(0, lines.length, { label: 'Bosses beaten', value: `${next.bosses} of ${RUSH.length}` }, { label: 'Clock', value: clock(next.time) }, {
      label: 'Plates left',
      value: String(Math.max(0, world.player.hp)),
    });
    if (done) saved.rushBest = saved.rushBest === null ? next.time : Math.min(saved.rushBest, next.time);
  }

  const advice = cleared ? '' : ADVICE[world.lastHit];
  return { run: next, save: saved, tally: { advice, title, cleared, lines, scrap: s.scrap, medals, newMedals: medals & ~had, stageScore } };
}

/** The run moved on: next campaign stage or next rush boss. Null when done. */
export function advance(run: Run, save: RustlineSave, endHp: number): Run | null {
  if (run.mode === 'rush') {
    if (run.rushIndex >= RUSH.length - 1) return null;
    const rushIndex = run.rushIndex + 1;
    const max = maxHealth(loadoutFor(save, run.runner), run.difficulty, run.assists.extraHealth);
    return { ...run, rushIndex, stage: RUSH[rushIndex].stage, hp: Math.min(max, Math.max(1, endHp) + 2) };
  }
  if (run.mode !== 'campaign') return null;
  const stage = STAGE_ORDER[STAGE_ORDER.indexOf(run.stage) + 1];
  return stage ? { ...run, stage } : null;
}

/** Campaign stages open in order; score attack replays what has been beaten. */
export function stageOpen(save: RustlineSave, mode: ModeId, stage: StageId): boolean {
  if (mode === 'score') return save.cleared.includes(stage);
  const i = STAGE_ORDER.indexOf(stage);
  return i === 0 || save.cleared.includes(stage) || save.cleared.includes(STAGE_ORDER[i - 1]);
}

export const rushOpen = (save: RustlineSave): boolean => STAGE_ORDER.every(id => save.cleared.includes(id));
