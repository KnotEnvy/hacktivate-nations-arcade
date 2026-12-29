// Drives the real cabinet the way a person does: menus by key press, stages by
// the pilot's keys, retries when a stage is lost.

import { createRng } from '@/games/shared/fx/juice';
import { initGame } from '@/games/shared/gameTestHarness';
import { STAGE_ORDER } from '../content';
import { freshSave, type RustlineSave } from '../meta/save';
import { SideScrollGame } from '../SideScrollGame';
import type { DifficultyId, RunnerId, StageId, World } from '../sim/types';
import { Pilot, type Skill } from './pilot';

export const SAVE_KEY = 'hna-save:side-scroll-action:guest';

export const seedSave = (patch: Partial<RustlineSave>): void =>
  localStorage.setItem(SAVE_KEY, JSON.stringify({ ...freshSave(), ...patch }));

export interface Hit {
  at: number;
  x: number;
  cause: string;
}

export interface StageLog {
  stage: StageId;
  cleared: boolean;
  seconds: number;
  livesLost: number;
  hits: Hit[];
  /** Where the runner was when a try ended, for finding sticking points. */
  furthest: number;
}

export function cabinet() {
  const game = new SideScrollGame();
  const h = initGame(game);
  const held = new Set<string>();
  // Plain functions: a long run would otherwise pile up millions of mock calls.
  Object.assign(h.services.input, { isKeyPressed: (code: string) => held.has(code) });
  Object.assign(h.services.audio, { playSfx: () => {} });

  const hold = (keys: ReadonlySet<string>) => {
    for (const code of [...held]) {
      if (keys.has(code)) continue;
      held.delete(code);
      document.dispatchEvent(new KeyboardEvent('keyup', { code }));
    }
    for (const code of keys) {
      if (held.has(code)) continue;
      held.add(code);
      document.dispatchEvent(new KeyboardEvent('keydown', { code }));
    }
  };
  const run = (frames: number) => {
    for (let i = 0; i < frames; i++) game.update(1 / 60);
  };
  const press = (code: string) => {
    hold(new Set([code]));
    run(3);
    hold(new Set());
    run(48);
  };
  const view = () => game.snapshot().view;

  /** Plays the stage on screen until its tally appears. */
  const playStage = (skill: Skill, seed: number, limit = 900, watch?: (world: World, pilot: Pilot) => void): StageLog => {
    const pilot = new Pilot(skill, seed);
    const world = game.snapshot().world as World;
    const log: StageLog = { stage: world.stage, cleared: false, seconds: 0, livesLost: 0, hits: [], furthest: 0 };
    let hp = world.player.hp;
    let player = world.player;
    while (view() === 'play' && world.time < limit) {
      hold(pilot.keys(world));
      run(1);
      watch?.(world, pilot);
      if (world.player !== player) {
        player = world.player;
        hp = player.hp;
      }
      if (player.hp < hp) {
        const boss = world.boss;
        const near = world.enemies
          .filter(e => Math.hypot(e.x - player.x, e.y - player.y) < 130)
          .map(e => e.type)[0];
        const detail = boss ? `${boss.id}:${boss.state}` : (near ?? '');
        log.hits.push({ at: Math.round(world.time), x: Math.round(player.x), cause: `${world.lastHit} ${detail}`.trim() });
      }
      hp = player.hp;
      log.furthest = Math.max(log.furthest, Math.round(player.x));
    }
    hold(new Set());
    log.cleared = world.status === 'cleared';
    log.seconds = Math.round(world.time * 10) / 10;
    log.livesLost = world.stats.deaths;
    return log;
  };

  return { game, h, hold, run, press, view, playStage };
}

export interface Campaign {
  stages: StageLog[];
  /** Stages lost outright and started again. */
  retries: number;
}

/**
 * Title to the last tally, one stage after another, retrying a lost stage up to
 * `patience` times.
 */
export function playCampaign(
  runner: RunnerId,
  difficulty: DifficultyId,
  skill: Skill,
  options: {
    seed?: number;
    stages?: number;
    patience?: number;
    extraHealth?: boolean;
    autoFire?: boolean;
    limit?: number;
    /** Begin at this stage, as a returning player who has cleared those before it. */
    stage?: StageId;
    watch?: (world: World, pilot: Pilot) => void;
  } = {}
): Campaign & { cab: ReturnType<typeof cabinet> } {
  const { seed = 1, stages = 4, patience = 3, extraHealth = false, autoFire = null, limit, watch, stage } = options;
  const from = stage ? STAGE_ORDER.indexOf(stage) : 0;
  // The cabinet seeds each run from Math.random; fix it so a run can be replayed.
  const random = createRng(seed);
  jest.spyOn(Math, 'random').mockImplementation(random);
  seedSave({ runner, difficulty, extraHealth, autoFire, cleared: STAGE_ORDER.slice(0, from) });
  const cab = cabinet();
  cab.run(30);
  cab.press('Space');
  cab.press('Space');
  cab.press('Space');
  const logs: StageLog[] = [];
  let retries = 0;
  let finished = 0;
  while (finished < stages && cab.view() === 'play') {
    const log = cab.playStage(skill, seed + logs.length, limit, watch);
    logs.push(log);
    if (log.cleared) {
      finished++;
      retries = 0;
    } else if (cab.view() !== 'results' || retries >= patience) {
      break;
    } else {
      retries++;
    }
    cab.run(60);
    if (finished < stages) cab.press('Space');
  }
  return { stages: logs, retries, cab };
}

export const summarise = (log: StageLog): string => {
  const causes = new Map<string, number>();
  for (const hit of log.hits) causes.set(hit.cause, (causes.get(hit.cause) ?? 0) + 1);
  const worst = [...causes].sort((a, b) => b[1] - a[1]).map(([cause, n]) => `${cause} x${n}`);
  return `${log.stage.padEnd(7)} ${log.cleared ? 'cleared' : `LOST at x=${log.furthest}`} ${log.seconds}s lives-${log.livesLost} hits ${log.hits.length}: ${worst.join(', ')}`;
};
