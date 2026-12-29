// The shape of a run in each mode: which bout comes next, who is in it, and
// what carries over. Nothing here draws.

import { createRng } from '@/games/shared/fx/juice';
import type { AltChoice } from '../content/alternates';
import { applyBoons, boonById, SCHOOLS, type School } from '../content/boons';
import { BOSSES } from '../content/bosses';
import { KIND_IDS, KITS } from '../content/fighters';
import { LADDER, type Twist } from '../content/ladder';
import { PATHS, type Scene } from '../content/paths';
import { trialById } from '../content/trials';
import { makeEntrants, PERSONAS, type Entrant } from '../content/rivals';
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

export type ModeId = 'gauntlet' | 'tournament' | 'survival' | 'trials';

export interface RivalPlan {
  entrant: Entrant;
  hpScale: number;
  boss?: BossId;
  /** Tag partners share a number. */
  team?: number;
  /** A boon this rival brought. */
  boon?: string;
  /** Keeps its guard up. */
  turtle?: boolean;
}

/** More rivals through the gate once the sand has thinned. */
export interface Wave {
  when: number;
  rivals: RivalPlan[];
}

export interface BoutPlan {
  arena: ArenaId;
  title: string;
  subtitle: string;
  rivals: RivalPlan[];
  waves: Wave[];
  twist: Twist;
  /** What this bout asks, in a few words. */
  call: string;
  scene: Scene | null;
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
  alt: AltChoice;
  /** The drill being run, in trials. */
  trial: string | null;
}

export const GAUNTLET_LENGTH = LADDER.length;
/**
 * Against a crowd the player outlasts a rival of the same build; in single
 * combat the two are close to equals.
 */
const VIGOUR: Record<ModeId, number> = {
  gauntlet: 1.7,
  survival: 1.6,
  tournament: 1.4,
  trials: 1.6,
};
/** Evens the kits out: some suffer more in a crowd, others one against one. */
const STAMINA: Record<'crowd' | 'duel', Record<KindId, number>> = {
  crowd: {
    vela: 1.04,
    brugg: 1.26,
    sable: 0.84,
    oryx: 1.46,
    juno: 1.43,
    pell: 1.17,
  },
  duel: {
    vela: 1,
    brugg: 1.2,
    sable: 0.94,
    oryx: 1.26,
    juno: 1.15,
    pell: 1.34,
  },
};
const DUEL_HP = [2.8, 3.1, 3.5];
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
    alt: {},
    trial: null,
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

const WAVE_ARENAS: ArenaId[] = ['ring', 'brass', 'salt', 'ember', 'crown'];
const WAVE_BOSSES: BossId[] = ['ironstag', 'mirage', 'sunqueen'];

const blank = () => ({
  waves: [] as Wave[],
  reserve: [] as RivalPlan[],
  champion: null,
  cap: 7,
  twist: 'none' as Twist,
  call: '',
  scene: null,
});

function gauntletBout(run: Run): BoutPlan {
  const n = Math.min(run.round, LADDER.length - 1);
  const rung = LADDER[n];
  const path = PATHS[run.kind];
  const boss =
    rung.champion === 'nemesis' ? path.nemesis : (rung.champion ?? null);
  const total = rung.gates.reduce((sum, g) => sum + g.count, 0);
  const crowd = plain(makeEntrants(total, KIND_IDS, run.rng), rung.hp);
  // The first gate is always the fighter's own old rival.
  if (n === 0 && crowd[0]) {
    crowd[0].entrant = { ...path.rival, variant: 2 };
  }
  if (rung.twist === 'demand' && crowd[1]) {
    const schools = Object.keys(SCHOOLS) as School[];
    const school = schools[Math.floor(run.rng() * schools.length)];
    crowd[1].boon = SCHOOLS[school].oath.id;
  }
  let taken = 0;
  const gates = rung.gates.map((gate, i) => {
    const rivals = crowd.slice(taken, (taken += gate.count));
    if (rung.twist === 'tag') for (const r of rivals) r.team = i + 1;
    return { when: gate.when, rivals };
  });
  const rivals = boss ? [champion(boss)] : gates[0].rivals;
  const spec = boss ? BOSSES[boss] : null;
  return {
    ...blank(),
    arena: rung.arena,
    title: rung.champion === 'nemesis' ? spec!.name : rung.title,
    subtitle: `Gauntlet ${n + 1} of ${GAUNTLET_LENGTH}`,
    call: rung.champion === 'nemesis' ? spec!.title : rung.call,
    scene: rung.scene ? path[rung.scene] : null,
    twist: rung.twist,
    rivals,
    waves: gates.slice(boss ? 0 : 1),
    ringDelay: boss ? 120 : 55,
    champion: boss,
  };
}

function tournamentBout(run: Run): BoutPlan {
  const bracket = run.bracket!;
  const stage = bracket.rounds.length - 1;
  const survivors = bracket.rounds[stage];
  const me = survivors.indexOf(0);
  const foe = bracket.entrants[survivors[me ^ 1]];
  const final = stage === 2;
  const arenas: ArenaId[] = ['ring', 'ember', 'crown'];
  const bout = run.series.won + run.series.lost;
  return {
    ...blank(),
    arena: arenas[stage],
    title: final ? `Final, fall ${bout + 1}` : TOURNAMENT_ROUNDS[stage],
    subtitle: final ? 'Best of three' : 'One fall decides it',
    call: PERSONAS[foe.persona].line,
    rivals: [{ entrant: foe, hpScale: DUEL_HP[stage] }],
    ringDelay: 40,
  };
}

function survivalBout(run: Run): BoutPlan {
  const wave = run.round;
  const boss =
    wave % 4 === 3 ? WAVE_BOSSES[Math.floor(wave / 4) % 3] : undefined;
  const total = boss ? 1 + Math.floor(wave / 4) : 2 + Math.floor(wave * 0.7);
  const cap = Math.min(6, 2 + Math.floor(wave / 3));
  const scale = 0.55 + Math.min(0.75, wave * 0.045);
  const all = plain(makeEntrants(total, KIND_IDS, run.rng), scale);
  if (boss) {
    all.unshift(champion(boss, 0.42 + Math.floor(wave / 4) * 0.16));
  }
  const twist: Twist = boss
    ? 'none'
    : wave % 4 === 1
      ? 'demand'
      : wave % 4 === 2
        ? 'relic'
        : 'none';
  return {
    ...blank(),
    arena: WAVE_ARENAS[wave % WAVE_ARENAS.length],
    title: `Wave ${wave + 1}`,
    subtitle: 'Survival',
    call: boss
      ? `${BOSSES[boss].name} answers the horn`
      : `${total} at the gates`,
    twist,
    rivals: all.slice(0, cap),
    reserve: all.slice(cap),
    cap,
    ringDelay: 50,
    champion: boss ?? null,
  };
}

function trialBout(run: Run): BoutPlan {
  const trial = trialById(run.trial!)!;
  const foes: RivalPlan[] = trial.foes.map((foe, i) => ({
    entrant: {
      name: `Drill ${i + 1}`,
      kind: foe.kind,
      persona: foe.persona,
      variant: 1 + (i % 4),
    },
    hpScale: trial.goal === 'burst' ? 0.9 : 1.2,
    turtle: foe.turtle,
  }));
  if (trial.champion) foes.push(champion(trial.champion, 0.55));
  return {
    ...blank(),
    arena: trial.arena,
    title: trial.name,
    subtitle: 'Trial',
    call: trial.tip[0],
    rivals: foes,
    ringDelay: 1e9,
    champion: trial.champion ?? null,
  };
}

export function planBout(run: Run): BoutPlan {
  if (run.mode === 'gauntlet') return gauntletBout(run);
  if (run.mode === 'tournament') return tournamentBout(run);
  if (run.mode === 'trials') return trialBout(run);
  return survivalBout(run);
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
  const tune = DIFFICULTY[w.difficulty];
  f.windup = tune.windup;
  f.tell = tune.tell;
  f.team = plan.team ?? 0;
  if (plan.boon) {
    const boon = boonById(plan.boon);
    if (boon) {
      f.mark = boon.name;
      f.boons.set(boon.id, 1);
    }
  }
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
    f.tell *= 0.9;
    f.power = 0.82;
  }
  const hp = f.stats.hp * plan.hpScale;
  f.stats = { ...f.stats, hp };
  f.maxHp = f.hp = hp;
  f.poise = f.stats.poise;
  if (!boss) f.power = w.difficulty === 'squire' ? 0.8 : 0.9;
  f.ai = newMind(entrant.persona, w.rng() < 0.5 ? 1 : -1);
  f.ai.tokenRest = 0.9 + w.rng();
  f.ai.turtle = !!plan.turtle;
  return f;
}

export interface BuildOptions {
  seed: number;
  lockOn: boolean;
  damageAssist: boolean;
  /** Quiet easing after a run of losses, 0..1. */
  softness?: number;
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
    hazards: plan.subtitle === 'Trial' ? !!trialById(run.trial!)?.traps : true,
  });
  w.softness = options.softness ?? 0;
  const duel = plan.rivals.length === 1;
  const me = addFighter(w, {
    kind: run.kind,
    name: 'You',
    x: duel ? -140 : 0,
    y: duel ? 20 : 160,
    isPlayer: true,
    alt: run.alt,
  });
  me.face = duel ? 0 : -Math.PI / 2;
  applyBoons(me, run.boons);
  const stamina = STAMINA[run.mode === 'tournament' ? 'duel' : 'crowd'];
  me.stats.hp = Math.round(me.stats.hp * VIGOUR[run.mode] * stamina[run.kind]);
  me.maxHp = me.stats.hp;
  // The stands patch you up before a champion.
  me.hp = Math.max(1, me.maxHp * (plan.champion ? 1 : run.hp));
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
      // Single combat: it keeps coming, keeps its feet and hits to matter.
      f.ai!.guard = [1.2, 1.4, 1.6][stage];
      f.ai!.rest = [0.4, 0.32, 0.25][stage];
      f.windup = 1 + (f.windup - 1) * [1, 0.7, 0.4][stage];
      f.power = [1.52, 1.77, 2.05][stage];
      f.stats = { ...f.stats, poise: f.stats.poise * 3 };
      f.poise = f.stats.poise;
      if (w.difficulty !== 'squire') f.guile = [0.14, 0.2, 0.28][stage];
    }
  });
  return w;
}

/** Brings a fighter through whichever gate is farthest from the player. */
export function enterGate(w: World, plan: RivalPlan): Fighter {
  const me = w.fighters.find(f => f.isPlayer)!;
  let best = { x: 0, y: 0, d: -1 };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + w.rng() * 0.6;
    const x = Math.cos(a) * w.ringRadius * 0.86;
    const y = Math.sin(a) * w.ringRadius * 0.86;
    const taken = w.fighters.some(
      f => alive(f) && Math.hypot(f.x - x, f.y - y) < 60
    );
    const d = Math.hypot(x - me.x, y - me.y) - (taken ? 400 : 0);
    if (d > best.d || best.d < 0) best = { x, y, d: Math.max(0, d) };
  }
  const f = spawnRival(w, plan, best.x, best.y);
  f.invuln = 0.7;
  f.face = Math.atan2(me.y - f.y, me.x - f.x);
  return f;
}

/** Survival: the next one in once there is room. */
export function reinforce(w: World, plan: BoutPlan): Fighter | null {
  if (!plan.reserve.length) return null;
  const standing = w.fighters.filter(f => !f.isPlayer && alive(f)).length;
  if (standing >= plan.cap) return null;
  return enterGate(w, plan.reserve.shift()!);
}

export const standing = (w: World): number =>
  w.fighters.filter(f => !f.isPlayer && !f.image && alive(f)).length;

export const boutWon = (w: World, plan: BoutPlan): boolean =>
  plan.reserve.length === 0 && plan.waves.length === 0 && standing(w) === 0;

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
    // Kit against kit, at each kit's own speed.
    f.windup = 1.1;
    f.tell = 0;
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
    // Everyone who came through the gates in one bout, mirages aside.
    const faced = w.fighters.filter(f => !f.isPlayer && !f.image).length;
    run.biggestMelee = Math.max(run.biggestMelee, Math.min(7, faced));
    if (me.hitsTaken === 0) run.flawless += 1;
  }

  const left = me.hp / me.maxHp;
  if (run.mode === 'trials') return finish(run, won);
  if (run.mode === 'gauntlet') {
    if (!won) return finish(run, false);
    run.round += 1;
    if (run.round >= GAUNTLET_LENGTH) return finish(run, true);
    run.hp = Math.min(1, left + (1 - left) * 0.75);
    return 'draft';
  }
  if (run.mode === 'survival') {
    if (!won) return finish(run, false);
    run.round += 1;
    run.hp = Math.min(1, left + (1 - left) * 0.5);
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
