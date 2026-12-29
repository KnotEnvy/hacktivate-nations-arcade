// A player with hands: it reads the screen's state, decides as the balance bots
// do, and then has to carry each choice out with clicks and keys, at a human
// pace, through the ordinary game loop.

import { orient, grip } from '../content/pieces';
import { BOARD, CELL } from '../render/kit';
import { colOf, rowOf } from '../sim/board';
import { DESK, PHONE, screenX, screenY } from '../ui/layout';
import type { TowerKind } from '../sim/types';
import { towerAt, type World } from '../sim/world';
import {
  BOTS,
  chooseMove,
  chooseShelved,
  chooseSpend,
  mulberry,
  pickCrest,
  type Bot,
} from './bots';

/** The only ways it may touch the game. */
export interface Hands {
  move(x: number, y: number): void;
  button(down: boolean): void;
  key(code: string, down: boolean): void;
}

/** What it may look at: the same things a player sees. */
export interface Eyes {
  screen: string;
  widgets: Array<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    press?: () => void;
  }>;
  battle: {
    world: World;
    selection: { kind: string; cell?: number; uid?: number };
    speed: number;
  } | null;
  ending: unknown;
  table: { sheet: number; difficulty: number };
  isGameOver(): boolean;
}

export interface PilotOptions {
  sheet: number;
  difficulty: 0 | 1 | 2;
  bot?: Bot;
  seed?: number;
  /** Frames spent looking before each decision. */
  think?: number;
}

type Script = Generator<void, void, void>;

function* wait(frames: number): Script {
  for (let i = 0; i < frames; i++) yield;
}

export function* pilot(
  eyes: () => Eyes,
  hands: Hands,
  options: PilotOptions
): Script {
  const bot: Bot = options.bot ?? BOTS.expert;
  const rand = mulberry(options.seed ?? 1);
  const think = options.think ?? 14;

  function* clickAt(x: number, y: number): Script {
    hands.move(x, y);
    yield* wait(8);
    hands.button(true);
    yield* wait(3);
    hands.button(false);
    yield* wait(3);
  }

  function* tapKey(code: string): Script {
    hands.key(code, true);
    yield* wait(3);
    hands.key(code, false);
    yield* wait(5);
  }

  function* click(id: string): Script {
    const w = eyes().widgets.find(o => o.id === id);
    if (w) yield* clickAt(w.x + w.w / 2, w.y + w.h / 2);
    else yield;
  }

  function* clickCell(cell: number): Script {
    // The phone screen draws the sheet elsewhere; its drawer says which it is.
    const layout = eyes().widgets.some(w => w.id === 'shelf' && w.h > 60)
      ? PHONE
      : DESK;
    yield* clickAt(
      screenX(layout, BOARD.x + (colOf(cell) + 0.5) * CELL),
      screenY(layout, BOARD.y + (rowOf(cell) + 0.5) * CELL)
    );
  }

  /** Lay one block, if a good place for one exists. */
  function* lay(world: World): Generator<void, boolean, void> {
    const move = chooseMove(world, bot.maze, rand);
    if (!move) return false;
    const index = world.hand.findIndex(p => p.uid === move.uid);
    const piece = index < 0 ? world.shelf : world.hand[index];
    if (!piece) return false;
    yield* click(index < 0 ? 'shelf' : `hand${index}`);
    for (let i = 0; i < 4 && piece.rot !== move.rot; i++) {
      yield* tapKey('KeyR');
    }
    const [gc, gr] = grip(orient(piece.shape, move.rot));
    const lays = world.lays;
    yield* clickCell((move.row + gr) * 14 + move.col + gc);
    return world.lays < lays;
  }

  /** Buy or improve one tower. */
  function* shop(world: World): Generator<void, boolean, void> {
    const buy = chooseSpend(world, bot.towers, rand, bot.without);
    if (!buy) return false;
    const cogs = world.cogs;
    if (buy.kind === 'build') {
      yield* clickCell(buy.cell);
      yield* click(`buy-${buy.tower as TowerKind}`);
    } else {
      const tower = world.towers.find(t => t.id === buy.id);
      if (!tower) return false;
      yield* clickCell(tower.cell);
      if (towerAt(world, tower.cell)) {
        yield* tapKey(
          tower.level === 2 && buy.branch === 'b' ? 'KeyI' : 'KeyU'
        );
      }
    }
    yield* tapKey('KeyX');
    return world.cogs < cogs;
  }

  // Choose the sheet.
  yield* wait(30);
  yield* click(`sheet${options.sheet}`);
  // A phone has one button that steps through the difficulties.
  for (
    let i = 0;
    i < 3 && eyes().table.difficulty !== options.difficulty;
    i++
  ) {
    const own = eyes().widgets.some(w => w.id === `diff${options.difficulty}`);
    yield* click(own ? `diff${options.difficulty}` : 'diff');
  }
  for (let i = 0; i < 3 && eyes().screen === 'table'; i++) {
    yield* click('start');
    yield* wait(10);
  }

  let shelvedAt = -1;
  while (!eyes().isGameOver()) {
    const { battle, ending } = eyes();
    if (!battle || ending) {
      yield;
      continue;
    }
    const world = battle.world;
    yield* wait(think);
    if (world.pending) {
      const crest = pickCrest(world, rand, bot.maze);
      yield* click(`crest${world.pending.offers.indexOf(crest)}`);
    } else if (world.phase === 'build') {
      // Once a wave, a poor block goes on the shelf.
      const poor =
        shelvedAt === world.wave ? null : chooseShelved(world, bot.maze);
      shelvedAt = world.wave;
      if (poor !== null) {
        const index = world.hand.findIndex(p => p.uid === poor);
        if (index >= 0) {
          yield* click(`hand${index}`);
          yield* click('shelf');
        }
      }
      if (world.lays > 0 && (yield* lay(world))) continue;
      if (yield* shop(world)) continue;
      yield* tapKey('KeyX');
      yield* tapKey('KeyG');
      for (let i = 0; i < 2 && battle.speed !== 3; i++) yield* tapKey('KeyF');
    } else if (world.phase === 'wave') {
      // Watches, and spends what the fallen toys drop.
      yield* wait(think * 3);
      if (eyes().battle && !eyes().ending && world.phase === 'wave') {
        yield* shop(world);
      }
    }
  }
}
