// Shared plumbing for the payout measurements. The *.measure.test.ts files
// beside this one play each game with a scripted player at three levels and
// write what a run produced. They only run on request:
//
//   PROOF=1 npx jest --config jest.dev.config.js shared/testing/economy/arcade
//   node src/games/shared/testing/economy/collect.mjs
//
// ECONOMY_OUT (default ~/.cache/hacktivate-economy) holds the raw samples.

import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import type { GameModule } from '@/games/shared/GameModule';

export const LEVELS = ['beginner', 'average', 'good'] as const;
export type Level = (typeof LEVELS)[number];

export interface Sample {
  score: number;
  pickups: number;
  /** Seconds of play the run reports. */
  seconds: number;
}

export const proof = process.env.PROOF === '1' ? describe : describe.skip;
export const RUNS = Number(process.env.RUNS ?? 12);
export const LONG = 900_000;

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedRandom(seed: number): void {
  jest.spyOn(Math, 'random').mockImplementation(seeded(seed));
}

const OUT =
  process.env.ECONOMY_OUT ?? join(homedir(), '.cache', 'hacktivate-economy');

export function record(game: string, level: Level, runs: Sample[]): void {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${game}.${level}.json`), JSON.stringify(runs));
}

export interface Quiet extends Harness {
  /** Keys held down right now. */
  held: Set<string>;
}

/**
 * A game on stubs that remember nothing: the shared mocks keep every call,
 * which over millions of frames is most of the run time.
 */
export function quietGame(game: GameModule): Quiet {
  const h = initGame(game);
  const held = new Set<string>();
  const services = h.services as unknown as Record<string, Record<string, unknown>>;
  for (const name of ['audio', 'analytics', 'achievements']) {
    for (const key of Object.keys(services[name])) services[name][key] = () => {};
  }
  services.audio.getAudioTime = () => 0;
  services.audio.getOutputLatency = () => 0;
  services.audio.resumeContext = () => Promise.resolve();
  services.achievements.getUnlockedAchievements = () => [];
  services.currency.calculateGameReward = () => 0;
  services.currency.addCoins = () => {};
  const input = services.input;
  for (const key of Object.keys(input)) input[key] = () => false;
  input.getMousePosition = () => ({ x: 0, y: 0 });
  input.getTouches = () => [];
  input.isKeyPressed = (code: string) => held.has(code);
  return { ...h, held };
}

export function sample(h: Harness): Sample {
  const run = h.game.getScore!();
  return {
    score: run.score,
    pickups: run.pickups,
    seconds: run.timePlayedMs / 1000,
  };
}
