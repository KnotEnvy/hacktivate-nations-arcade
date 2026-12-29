// What no-skill play earns: nothing pressed at all, or keys and clicks mashed,
// restarting the moment a run ends. It should never beat honest play.
//   PROOF=1 npx jest --config jest.dev.config.js economy/farming

import { writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { gameLoader } from '@/games/registry';
import { PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { quietCanvases } from '@/games/ice-hockey/testing/quiet';
import { LONG, proof, quietGame, seeded, seedRandom } from './record';
import { TARGETS, paidNow } from './rates';

const DT = 1 / 60;
const MINUTES = 4;
const KEYS = ['Enter', 'Space', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'KeyZ'];

/* eslint-disable @typescript-eslint/no-explicit-any */

async function idle(id: string, mash: boolean): Promise<number> {
  localStorage.clear();
  seedRandom(11);
  const rng = seeded(23);
  quietCanvases();
  const game = (await gameLoader.loadGame(id))!;
  const h = quietGame(game);
  const mouse = { x: 0, y: 0, down: false };
  const input = h.services.input as any;
  input.getMousePosition = () => ({ x: mouse.x, y: mouse.y });
  input.isMousePressed = (b = 0) => b === 0 && mouse.down;
  input.isMouseDown = input.isMousePressed;
  let coins = 0;
  const bank = () => {
    const run = game.getScore!();
    coins += paidNow(id, { score: run.score, pickups: run.pickups, seconds: run.timePlayedMs / 1000 });
  };
  for (let frame = 0; frame < MINUTES * 60 * 60; frame++) {
    if (mash && frame % 8 === 0) {
      h.held.clear();
      h.held.add(KEYS[Math.floor(rng() * (frame % 64 === 0 ? 2 : KEYS.length))]);
      Object.assign(mouse, { x: rng() * 800, y: rng() * 600, down: true });
    }
    if (mash && frame % 8 === 4) {
      h.held.clear();
      mouse.down = false;
    }
    game.update!(DT);
    if ((game as any).isGameOver?.()) {
      bank();
      (game as any).restart();
    }
  }
  bank();
  return coins / MINUTES;
}

proof('farming', () => {
  const rows: string[] = [];
  afterAll(() => {
    const dir = process.env.ECONOMY_OUT ?? join(homedir(), '.cache/hacktivate-economy');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'farming.md'), `${rows.join('\n')}\n`);
  });

  it.each(PLAYABLE_GAME_CATALOG.map(g => [g.id, g.tier] as const))(
    '%s',
    async (id, tier) => {
      const still = await idle(id, false);
      const mashed = await idle(id, true);
      rows.push(`${id} tier ${tier} target ${TARGETS[tier]}: idle ${still.toFixed(0)}/min, mashing ${mashed.toFixed(0)}/min`);
      jest.restoreAllMocks();
    },
    LONG
  );
});
