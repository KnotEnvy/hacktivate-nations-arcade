// Payout measurement: the Back Room and The Vault. See record.ts to run it.
// Several of these are campaigns that bank only improvement, so a sample is one
// sitting on a fresh save, and time includes what a person spends choosing.

import { playRun as playArena } from '@/games/battle-arena/testing/harness';
import { BOTS as BENCH, simulate } from '@/games/block-defense/testing/bots';
import { sheetPoints } from '@/games/block-defense/sim/score';
import { generateFloor, isBossFloor } from '@/games/dungeon-crawl/dungeon/DungeonGenerator';
import { COMBAT, PICKUPS } from '@/games/dungeon-crawl/data/constants';
import { ENEMY_CONFIGS } from '@/games/dungeon-crawl/data/enemies';
import { quietCanvases } from '@/games/ice-hockey/testing/quiet';
import { Bot as Skater, SKILLS as SKATE } from '@/games/ice-hockey/testing/bot';
import { Driver } from '@/games/ice-hockey/testing/driver';
import { CLASS_IDS } from '@/games/puzzle-quest/content/classes';
import { BOT_SKILLS, botRunStep } from '@/games/puzzle-quest/logic/bot';
import { newRun } from '@/games/puzzle-quest/logic/campaign';
import { PuzzleRpgGame } from '@/games/puzzle-rpg/PuzzleRpgGame';
import { Pilot } from '@/games/puzzle-rpg/testing/pilot';
import { perform } from '@/games/rhythm-challenge/testing/player';
import { newFarm } from '@/games/sim-farm/sim/newFarm';
import { playFarm, type Strategy } from '@/games/sim-farm/testing/bots';
import { runScoreFor } from '@/games/sim-farm/ui/session';
import { CLUMSY, COMPETENT } from '@/games/side-scroll-action/testing/pilot';
import { playCampaign } from '@/games/side-scroll-action/testing/playthrough';
import { ALL_DRILLS } from '@/games/target-shooter/content/booths';
import { buildLoadout, noUpgrades } from '@/games/target-shooter/content/rifles';
import { difficultyById } from '@/games/target-shooter/content/rules';
import { DrillShow } from '@/games/target-shooter/core/show';
import { award } from '@/games/target-shooter/state/progress';
import { freshSave } from '@/games/target-shooter/state/save';
import { Bot as Shooter, SKILLS as AIM } from '@/games/target-shooter/testing/bots';
import { LEVELS, LONG, RUNS, proof, quietGame, record, seeded, type Level, type Sample } from './record';

const DT = 1 / 60;
const measure = (name: string, play: (level: Level, seed: number) => Sample, runs = RUNS) =>
  proof(name, () => {
    it.each(LEVELS)('%s', level => {
      record(name, level, Array.from({ length: runs }, (_, i) => play(level, 7 + i * 13)));
      jest.restoreAllMocks();
    }, LONG);
  });

/* eslint-disable @typescript-eslint/no-explicit-any */

// ---- Dungeon Crawl: its own floors and kill scoring -------------------------

const DELVER = {
  beginner: { floors: 3, seconds: 110, kills: 0.65, gold: 0.55, rooms: 0.6, combo: 1.3 },
  average: { floors: 5, seconds: 90, kills: 0.8, gold: 0.75, rooms: 0.75, combo: 1.8 },
  good: { floors: 8, seconds: 75, kills: 0.95, gold: 0.9, rooms: 0.9, combo: 2.8 },
};

measure('dungeon-crawl', (level, seed) => {
  const skill = DELVER[level];
  const rng = seeded(seed);
  const floors = Math.max(1, Math.round(skill.floors * (0.7 + rng() * 0.6)));
  let score = 0;
  let pickups = 0;
  let seconds = 40; // town, quest board and drafts
  for (let floor = 1; floor <= floors; floor++) {
    const plan = generateFloor(seed * 100 + floor, floor);
    const depth = 1 + COMBAT.DEPTH_MULT_PER_FLOOR * (floor - 1);
    let dropped = 0;
    for (const enemy of plan.enemies) {
      if (rng() >= skill.kills) continue;
      const config = ENEMY_CONFIGS[enemy.type];
      score += Math.round(config.score * skill.combo * depth);
      dropped += (config.goldDrop[0] + config.goldDrop[1]) / 2;
    }
    const gold = dropped + plan.pickups.filter(p => p.kind === 'gold').length;
    const taken = Math.round(gold * skill.gold);
    pickups += taken * PICKUPS.GOLD_VALUE;
    score += taken * PICKUPS.GOLD_SCORE + Math.round(plan.rooms.length * skill.rooms) * 10;
    if (isBossFloor(floor)) score += Math.round(500 * skill.combo * depth) + COMBAT.BOSS_BONUS;
    score += COMBAT.FLOOR_CLEAR_BONUS_BASE + COMBAT.FLOOR_CLEAR_BONUS_PER_FLOOR * floor;
    seconds += skill.seconds * (isBossFloor(floor) ? 1.3 : 1);
  }
  return { score, pickups, seconds };
}, 40);

// ---- Target Shooter: a first evening's drills on a fresh save ---------------

const AIMER = { beginner: 'beginner', average: 'average', good: 'expert' } as const;

measure('target-shooter', (level, seed) => {
  const save = freshSave();
  let score = 0;
  let pickups = 0;
  let seconds = 0;
  let n = 0;
  for (const def of ALL_DRILLS.slice(0, 9)) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const show = new DrillShow(def, {
        load: buildLoadout('penny', noUpgrades()),
        difficulty: difficultyById('standard'),
        assist: true,
        seed: seed * 31 + n++,
      });
      const bot = new Shooter(AIM[AIMER[level]], 'mouse', seed + n * 29);
      let time = 0;
      while (!show.over && time < 240) {
        show.step(DT, bot.act(show.run, DT));
        time += DT;
      }
      const earned = award(save, show.result(), '2026-12-29');
      score += earned.banked;
      pickups += earned.newMedals;
      seconds += time + 14;
      if (earned.medal > 0) break;
    }
  }
  return { score, pickups, seconds };
}, 8);

// ---- Puzzle Quest: a sitting of the campaign, turn by turn ------------------

const SCHOLAR = {
  beginner: { bot: 'careless', turn: 7, minutes: 10 },
  average: { bot: 'steady', turn: 6, minutes: 10 },
  good: { bot: 'sharp', turn: 6, minutes: 10 },
} as const;

measure('puzzle-quest', (level, seed) => {
  const skill = SCHOLAR[level];
  const skills = BOT_SKILLS as any;
  const bot = skills[skill.bot] ?? Object.values(skills)[LEVELS.indexOf(level)];
  const run = newRun(CLASS_IDS[seed % CLASS_IDS.length], 'novice', seed * 131);
  let seconds = 0;
  let pickups = 0;
  while (seconds < skill.minutes * 60) {
    const phase = run.phase;
    const battle = run.battle;
    if (phase.k === 'over' || phase.k === 'victory') break;
    const node = run.at === null ? undefined : (run as any).map?.flat?.().find((x: any) => x.id === run.at);
    if (phase.k === 'battle' && battle) seconds += battle.winner ? 4 : battle.turn === 'player' ? skill.turn : 2;
    else seconds += 6;
    if (battle?.winner === 'player' && node && (node.kind === 'elite' || node.kind === 'boss')) pickups++;
    if (!botRunStep(run, bot)) break;
  }
  return { score: run.score, pickups: pickups || run.stats.elitesWon + run.stats.bossesWon, seconds };
}, 10);

// ---- Ice Hockey: season matches through the menus ---------------------------

const HOCKEY = {
  beginner: { bot: 'beginner', diff: 'rookie' },
  average: { bot: 'average', diff: 'rookie' },
  good: { bot: 'expert', diff: 'pro' },
} as const;

measure('ice-hockey', (level, seed) => {
  quietCanvases();
  localStorage.clear();
  const { bot, diff } = HOCKEY[level];
  const d = new Driver(document.createElement('canvas'), seed);
  d.click('season');
  d.click('club-comets');
  d.click(`diff-${diff}`);
  d.click('start');
  d.click('play');
  const frames = d.playOut(new Skater(SKATE[bot], seed + 3));
  d.frames(60);
  const result = d.game.getScore();
  return { score: result.score, pickups: result.pickups, seconds: frames / 60 + 30 };
}, 6);

// ---- Block Defense: one new sheet, start to finish --------------------------

const BUILDERS = {
  beginner: { bot: BENCH.careless, build: 25 },
  average: { bot: BENCH.sensible, build: 18 },
  good: { bot: BENCH.expert, build: 14 },
};

measure('block-defense', (level, seed) => {
  const { bot, build } = BUILDERS[level];
  const map = seed % 4;
  const result = simulate(bot, { map, difficulty: 0, seed });
  const stars = result.won ? result.stars : 0;
  return {
    score: sheetPoints(map, 0, result.waves, stars),
    pickups: stars,
    seconds: result.seconds + result.waves * build + 30,
  };
}, 8);

// ---- Side-Scroll Action: the first two stages by the suite's pilots ---------

measure('side-scroll-action', (level, seed) => {
  localStorage.clear();
  const skill = level === 'beginner' ? CLUMSY : COMPETENT;
  const { cab } = playCampaign('juno', 'standard', skill, {
    stages: level === 'good' ? 2 : 1,
    patience: level === 'average' ? 3 : 1,
    seed,
    limit: 420,
  });
  const run = cab.game.getScore!();
  cab.game.destroy();
  return { score: run.score, pickups: run.pickups, seconds: run.timePlayedMs / 1000 };
}, 3);

// ---- Sim Farm: a sitting of farm days ---------------------------------------

const FARMER: Record<Level, { strategy: Strategy; days: number; perDay: number }> = {
  beginner: { strategy: 'careless', days: 8, perDay: 55 },
  average: { strategy: 'casual', days: 12, perDay: 45 },
  good: { strategy: 'sensible', days: 16, perDay: 40 },
};

measure('sim-farm', (level, seed) => {
  const { strategy, days, perDay } = FARMER[level];
  const farm = newFarm('campaign', seed);
  playFarm(farm, { strategy, seed }, days);
  const seconds = days * perDay;
  return { score: runScoreFor(farm.score, seconds), pickups: 0, seconds };
});

// ---- Battle Arena: one gauntlet ---------------------------------------------

const FIGHTER = {
  beginner: { style: 'masher', difficulty: 'squire' },
  average: { style: 'sharp', difficulty: 'squire' },
  good: { style: 'sharp', difficulty: 'gladiator' },
} as const;

measure('battle-arena', (level, seed) => {
  const { style, difficulty } = FIGHTER[level];
  const { run, bouts } = playArena('gauntlet', 'vela', difficulty, style, seed);
  return {
    score: run.score,
    pickups: run.champions,
    seconds: bouts.reduce((sum, b) => sum + b.seconds + 9, 20),
  };
}, 10);

// ---- Puzzle RPG: the suite's pilot, with time for each decision -------------

const SEEKER = { beginner: 6.5, average: 5, good: 4 };

measure('puzzle-rpg', (level, seed) => {
  localStorage.clear();
  const h = quietGame(new PuzzleRpgGame());
  const game = h.game as any;
  const pilot = new Pilot({ difficulty: level === 'beginner' ? 'story' : 'traveller', seed } as any);
  const mouse = { x: 0, y: 0, down: false };
  const input = h.services.input as any;
  input.getMousePosition = () => ({ x: mouse.x, y: mouse.y });
  input.isMousePressed = (b = 0) => b === 0 && mouse.down;
  input.isMouseDown = input.isMousePressed;
  const frames = (n: number) => {
    for (let i = 0; i < n; i++) game.update(DT);
  };
  let seconds = 0;
  frames(2);
  for (let i = 0; i < 6000 && seconds < 10 * 60 && !pilot.done && !game.isGameOver(); i++) {
    const act = pilot.next(game);
    if (act.kind === 'wait') {
      frames(20);
      continue;
    }
    seconds += act.kind === 'key' ? 2 : SEEKER[level] * (act.kind === 'click' ? 0.6 : 1.6);
    if (act.kind === 'key') {
      h.held.add(act.code);
      frames(2);
      h.held.delete(act.code);
      frames(2);
      continue;
    }
    const points = act.kind === 'click' ? [act] : act.points;
    Object.assign(mouse, { x: points[0].x, y: points[0].y, down: true });
    frames(2);
    for (const p of points.slice(1)) {
      Object.assign(mouse, { x: p.x, y: p.y });
      frames(1);
    }
    mouse.down = false;
    frames(2);
  }
  const run = game.getScore();
  return { score: run.score, pickups: run.pickups, seconds };
}, 3);

// ---- Rhythm Challenge: a set of songs ---------------------------------------

const HANDS = {
  beginner: { sigma: 0.085, skip: 0.15, difficulty: 'easy' },
  average: { sigma: 0.05, skip: 0.05, difficulty: 'normal' },
  good: { sigma: 0.03, skip: 0.01, difficulty: 'hard' },
} as const;
const SET = ['first', 'second', 'third'];

measure('rhythm-challenge', level => {
  const { sigma, skip, difficulty } = HANDS[level];
  const { SONGS } = jest.requireActual('@/games/rhythm-challenge/content/songs');
  let score = 0;
  let seconds = 0;
  for (let i = 0; i < SET.length; i++) {
    const run = perform(SONGS[i].id, difficulty as any, { sigma, skip }) as any;
    score += Math.round(run.tally.score);
    seconds += run.timeline.end + 15;
  }
  return { score, pickups: 0, seconds };
}, 1);
