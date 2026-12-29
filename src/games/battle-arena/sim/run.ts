// The shape of a run in each mode: which bout comes next, who is in it, and
// what carries over. Nothing here draws.

import { createRng } from '@/games/shared/fx/juice';
import { applyBoons } from '../content/boons';
import { BOSSES } from '../content/bosses';
import { KIND_IDS, KITS } from '../content/fighters';
import { makeEntrants, type Entrant } from '../content/rivals';
import { newMind } from './ai';
import { alive } from './fighter';
import { DIFFICULTY, STEP } from './tuning';
import {
  emptyIntent,
  type ArenaId,
  type BossId,
  type Difficulty,
  type Fighter,
  type KindId,
  type World,
} from './types';
import { addFighter, createWorld, stepWorld } from './world';

export type ModeId = 'gauntlet' | 'tournament' | 'survival';

export interface RivalPlan {
  entrant: Entrant;
  hpScale: number;
  boss?: BossId;
}

export interface BoutPlan {
  arena: ArenaId;
  title: string;
  subtitle: string;
  rivals: RivalPlan[];
  /** Survival: reinforcements still waiting at the gate. */
  reserve: RivalPlan[];
  /** Most rivals standing at once. */
  cap: number;
  ringDelay: number;
  champion: BossId | null;
}

export interface Bracket {
  entrants: Entrant[];
  /** Survivors after each played round; rounds[0] is everyone. */
  rounds: number[][];
}

export interface Run {
  mode: ModeId;
  kind: KindId;
  difficulty: Difficulty;
  rng: () => number;
  /** Zero-based bout or wave. */
  round: number;
  boons: string[];
  /** Health carried into the next bout, as a fraction. */
  hp: number;
  score: number;
  kos: number;
  boutsWon: number;
  champions: number;
  parries: number;
  perfects: number;
  hazardKos: number;
  peakFavour: number;
  biggestMelee: number;
  flawless: number;
  bracket: Bracket | null;
  series: { won: number; lost: number };
  over: boolean;
  victory: boolean;
}

export const GAUNTLET_LENGTH = 8;
/**
 * Against a crowd the player outlasts a rival of the same build; in single
 * combat the two are close to equals.
 */
const VIGOUR = { gauntlet: 1.45, survival: 1.45, tournament: 1.1 };
export const TOURNAMENT_ROUNDS = ['Quarter-final', 'Semi-final', 'Final'];

export function newRun(
  mode: ModeId,
  kind: KindId,
  difficulty: Difficulty,
  seed: number,
  boons: string[] = []
): Run {
  const rng = createRng(seed);
  const run: Run = {
    mode,
    kind,
    difficulty,
    rng,
    round: 0,
    boons: [...boons],
    hp: 1,
    score: 0,
    kos: 0,
    boutsWon: 0,
    champions: 0,
    parries: 0,
    perfects: 0,
    hazardKos: 0,
    peakFavour: 0,
    biggestMelee: 0,
    flawless: 0,
    bracket: null,
    series: { won: 0, lost: 0 },
    over: false,
    victory: false,
  };
  if (mode === 'tournament') {
    const others = makeEntrants(7, KIND_IDS, rng);
    const you: Entrant = { name: 'You', kind, persona: 'duelist', variant: 0 };
    run.bracket = {
      entrants: [you, ...others],
      rounds: [[0, 1, 2, 3, 4, 5, 6, 7]],
    };
  }
  return run;
}

const plain = (entrants: Entrant[], hpScale: number): RivalPlan[] =>
  entrants.map(entrant => ({ entrant, hpScale }));

function champion(id: BossId, hpScale = 1): RivalPlan {
  const spec = BOSSES[id];
  return {
    boss: id,
    hpScale,
    entrant: {
      name: spec.name,
      kind: spec.kind,
      persona: 'bully',
      variant: 5,
    },
  };
}

interface Rung {
  arena: ArenaId;
  title: string;
  rivals: number;
  hp: number;
  boss?: BossId;
}

const GAUNTLET: Rung[] = [
  { arena: 'ring', title: 'First Sand', rivals: 1, hp: 0.78 },
  { arena: 'brass', title: 'Three Knives', rivals: 3, hp: 0.52 },
  { arena: 'salt', title: 'White Heat', rivals: 4, hp: 0.62 },
  {
    arena: 'brass',
    title: 'The Warden',
    rivals: 1,
    hp: 0.6,
    boss: 'ironstag',
  },
  { arena: 'ember', title: 'Smoke and Cinders', rivals: 5, hp: 0.78 },
  { arena: 'salt', title: 'The Mirage', rivals: 2, hp: 0.6, boss: 'mirage' },
  { arena: 'ember', title: 'The Grand Melee', rivals: 7, hp: 0.72 },
  {
    arena: 'crown',
    title: 'The Sun-Crowned',
    rivals: 0,
    hp: 0.6,
    boss: 'sunqueen',
  },
];

const WAVE_ARENAS: ArenaId[] = ['ring', 'brass', 'salt', 'ember', 'crown'];
const WAVE_BOSSES: BossId[] = ['ironstag', 'mirage', 'sunqueen'];

export function planBout(run: Run): BoutPlan {
  const base = { reserve: [] as RivalPlan[], champion: null, cap: 7 };
  if (run.mode === 'gauntlet') {
    const rung = GAUNTLET[Math.min(run.round, GAUNTLET.length - 1)];
    const rivals = plain(
      makeEntrants(rung.rivals, KIND_IDS, run.rng),
      rung.hp
    );
    if (rung.boss) rivals.unshift(champion(rung.boss));
    return {
      ...base,
      arena: rung.arena,
      title: rung.title,
      subtitle: `Gauntlet ${run.round + 1} of ${GAUNTLET_LENGTH}`,
      rivals,
      ringDelay: rung.boss ? 60 : 38,
      champion: rung.boss ?? null,
    };
  }
  if (run.mode === 'tournament') {
    const bracket = run.bracket!;
    const stage = bracket.rounds.length - 1;
    const survivors = bracket.rounds[stage];
    const me = survivors.indexOf(0);
    const foe = bracket.entrants[survivors[me ^ 1]];
    const final = stage === 2;
    const arenas: ArenaId[] = ['ring', 'ember', 'crown'];
    const bout = run.series.won + run.series.lost;
    return {
      ...base,
      arena: arenas[stage],
      title: final ? `Final, fall ${bout + 1}` : TOURNAMENT_ROUNDS[stage],
      subtitle: final ? 'Best of three' : 'Tournament: one fall decides it',
      rivals: [{ entrant: foe, hpScale: [0.85, 1.05, 1.2][stage] }],
      ringDelay: 30,
    };
  }
  const wave = run.round;
  const boss =
    wave % 4 === 3 ? WAVE_BOSSES[Math.floor(wave / 4) % 3] : undefined;
  const total = boss ? 2 + Math.floor(wave / 4) : 2 + wave;
  const cap = Math.min(7, 2 + Math.floor(wave / 2));
  const scale = 0.48 + Math.min(0.75, wave * 0.05);
  const all = plain(makeEntrants(total, KIND_IDS, run.rng), scale);
  if (boss) {
    all.unshift(champion(boss, 0.7 + Math.floor(wave / 4) * 0.2));
  }
  return {
    ...base,
    arena: WAVE_ARENAS[wave % WAVE_ARENAS.length],
    title: `Wave ${wave + 1}`,
    subtitle: boss
      ? `${BOSSES[boss].name} answers the horn`
      : `${total} rivals at the gates`,
    rivals: all.slice(0, cap),
    reserve: all.slice(cap),
    cap,
    ringDelay: 50,
    champion: boss ?? null,
  };
}

export function spawnRival(
  w: World,
  plan: RivalPlan,
  x: number,
  y: number
): Fighter {
  const { entrant, boss } = plan;
  const f = addFighter(w, {
    kind: entrant.kind,
    name: entrant.name,
    x,
    y,
    variant: entrant.variant,
  });
  f.windup = DIFFICULTY[w.difficulty].windup;
  if (boss) {
    const spec = BOSSES[boss];
    f.boss = boss;
    f.scale = spec.scale;
    f.radius = 17 * spec.scale;
    f.stats = {
      ...f.stats,
      hp: spec.hp,
      speed: spec.speed,
      poise: spec.poise,
      weight: spec.weight,
    };
    f.windup = 1 + (f.windup - 1) * 0.6 + 0.1;
    f.power = 0.95;
  }
  const hp = f.stats.hp * plan.hpScale;
  f.stats = { ...f.stats, hp };
  f.maxHp = f.hp = hp;
  f.poise = f.stats.poise;
  if (!boss) f.power = w.difficulty === 'squire' ? 0.8 : 0.9;
  f.ai = newMind(entrant.persona, w.rng() < 0.5 ? 1 : -1);
  f.ai.tokenRest = 0.9 + w.rng();
  return f;
}

export interface BuildOptions {
  seed: number;
  lockOn: boolean;
  damageAssist: boolean;
}

export function buildWorld(
  run: Run,
  plan: BoutPlan,
  options: BuildOptions
): World {
  const w = createWorld({
    arena: plan.arena,
    difficulty: run.difficulty,
    ringDelay: plan.ringDelay,
    ...options,
  });
  const duel = plan.rivals.length === 1;
  const me = addFighter(w, {
    kind: run.kind,
    name: 'You',
    x: duel ? -140 : 0,
    y: duel ? 20 : 160,
    isPlayer: true,
  });
  me.face = duel ? 0 : -Math.PI / 2;
  applyBoons(me, run.boons);
  me.stats.hp = Math.round(me.stats.hp * VIGOUR[run.mode]);
  me.maxHp = me.stats.hp;
  me.hp = Math.max(1, me.maxHp * run.hp);
  const n = plan.rivals.length;
  plan.rivals.forEach((rival, i) => {
    const a = duel ? 0 : Math.PI / 2 + ((i + 1) / (n + 1)) * Math.PI * 2;
    const r = duel ? 140 : 215;
    const f = spawnRival(
      w,
      rival,
      Math.cos(a) * r,
      duel ? 20 : Math.sin(a) * r
    );
    f.face = Math.atan2(me.y - f.y, me.x - f.x);
    if (run.mode === 'tournament') {
      // Nobody else to watch: each round's opponent reads you better.
      const stage = run.bracket!.rounds.length - 1;
      f.ai!.guard = [1, 1.5, 1.9][stage];
      f.windup = 1 + (f.windup - 1) * [1, 0.6, 0.3][stage];
    }
  });
  return w;
}

/** Survival: brings the next fighter through a gate once there is room. */
export function reinforce(w: World, plan: BoutPlan): Fighter | null {
  if (!plan.reserve.length) return null;
  const standing = w.fighters.filter(f => !f.isPlayer && alive(f)).length;
  if (standing >= plan.cap) return null;
  const me = w.fighters.find(f => f.isPlayer)!;
  let best = { x: 0, y: 0, d: -1 };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + w.rng() * 0.6;
    const x = Math.cos(a) * w.ringRadius * 0.86;
    const y = Math.sin(a) * w.ringRadius * 0.86;
    const d = Math.hypot(x - me.x, y - me.y);
    if (d > best.d) best = { x, y, d };
  }
  const f = spawnRival(w, plan.reserve.shift()!, best.x, best.y);
  f.invuln = 0.6;
  return f;
}

export const boutWon = (w: World, plan: BoutPlan): boolean =>
  plan.reserve.length === 0 &&
  w.fighters.every(f => f.isPlayer || !alive(f));

export const boutLost = (w: World): boolean =>
  w.fighters.some(f => f.isPlayer && !alive(f));

/** A whole bout between rivals, played out unseen. Returns the winner. */
export function simulateBout(
  contenders: Entrant[],
  seed: number,
  difficulty: Difficulty = 'gladiator',
  arena: ArenaId = 'ring',
  hazards = false
): { winner: number; seconds: number } {
  const w = createWorld({
    arena,
    difficulty,
    seed,
    hazards,
    ringDelay: contenders.length > 2 ? 30 : 25,
  });
  contenders.forEach((entrant, i) => {
    const a = (i / contenders.length) * Math.PI * 2 + (seed % 7);
    const f = spawnRival(
      w,
      { entrant, hpScale: 1 },
      Math.cos(a) * 170,
      Math.sin(a) * 170
    );
    f.windup = 1.1;
    f.power = 1;
    f.hp = f.maxHp = KITS[entrant.kind].stats.hp;
  });
  const idle = emptyIntent();
  while (w.time < 150) {
    stepWorld(w, idle, STEP);
    w.events.length = 0;
    if (w.fighters.filter(alive).length <= 1) break;
  }
  let winner = 0;
  let best = -1;
  w.fighters.forEach((f, i) => {
    const score = alive(f) ? f.hp / f.maxHp : -1;
    if (score > best) {
      best = score;
      winner = i;
    }
  });
  return { winner, seconds: w.time };
}

/** Everyone else's matches, so the bracket is earned rather than invented. */
function advanceBracket(run: Run): void {
  const bracket = run.bracket!;
  const now = bracket.rounds[bracket.rounds.length - 1];
  const next: number[] = [];
  for (let i = 0; i < now.length; i += 2) {
    const pair = [now[i], now[i + 1]];
    if (pair.includes(0)) {
      next.push(0);
      continue;
    }
    const result = simulateBout(
      pair.map(n => bracket.entrants[n]),
      Math.floor(run.rng() * 1e9)
    );
    next.push(pair[result.winner]);
  }
  bracket.rounds.push(next);
}

export type AfterBout = 'draft' | 'rematch' | 'won' | 'lost';

/** Folds a finished bout into the run and says what happens next. */
export function afterBout(
  run: Run,
  w: World,
  plan: BoutPlan,
  won: boolean
): AfterBout {
  const me = w.fighters.find(f => f.isPlayer)!;
  const t = w.tally;
  run.score += t.score;
  run.kos += t.kos;
  run.parries += t.parries;
  run.perfects += t.perfects;
  run.hazardKos += t.hazardKos;
  run.peakFavour = Math.max(run.peakFavour, t.peakFavour);

  if (won) {
    run.boutsWon += 1;
    run.score += 300 * (run.round + 1) + (plan.champion ? 1500 : 0);
    if (plan.champion) run.champions += 1;
    // Survival sends more through the gates than ever stand at once.
    const faced = Math.min(plan.cap, w.fighters.length - 1);
    run.biggestMelee = Math.max(run.biggestMelee, faced);
    if (me.hitsTaken === 0) run.flawless += 1;
  }

  const left = me.hp / me.maxHp;
  if (run.mode === 'gauntlet') {
    if (!won) return finish(run, false);
    run.round += 1;
    if (run.round >= GAUNTLET_LENGTH) return finish(run, true);
    run.hp = Math.min(1, left + (1 - left) * 0.6);
    return 'draft';
  }
  if (run.mode === 'survival') {
    if (!won) return finish(run, false);
    run.round += 1;
    run.hp = Math.min(1, left + (1 - left) * 0.35);
    return 'draft';
  }
  run.hp = 1;
  const stage = run.bracket!.rounds.length - 1;
  if (stage === 2) {
    if (won) run.series.won += 1;
    else run.series.lost += 1;
    if (run.series.won >= 2) {
      run.bracket!.rounds.push([0]);
      return finish(run, true);
    }
    if (run.series.lost >= 2) return finish(run, false);
    return 'rematch';
  }
  if (!won) return finish(run, false);
  run.round += 1;
  advanceBracket(run);
  return 'draft';
}

function finish(run: Run, victory: boolean): AfterBout {
  run.over = true;
  run.victory = victory;
  return victory ? 'won' : 'lost';
}
