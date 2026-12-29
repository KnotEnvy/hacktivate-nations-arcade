// The upright page: everything fits, and the duel played on it is the same duel
// as on the 4:3 one, turn for turn, even when the phone is turned mid-fight.

import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import { definition } from '../definition';
import { BOT_SKILLS, botAction } from '../logic/bot';
import { newRun, openNodes, type Run } from '../logic/campaign';
import { emptyMeta } from '../state/save';
import type { Actions, Model, Screen } from '../view/screens/common';
import * as tallPages from '../view/screens/tall';
import { PuzzleQuestGame } from '../PuzzleQuestGame';
import { cellX, cellY } from '../view/boardView';
import { TALL_CELL, TALL_GILT, tallDuel, toCanvas, toWindow, type Rect } from '../view/layout';

const HEIGHTS = [1200, 1240, 1260, 1360, 1540, 1580, 1650];

describe('the upright page', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it.each(HEIGHTS)('stacks fighters, window and cards on a %i tall screen', height => {
    const tall = tallDuel(height);
    const corner = toCanvas(tall, { x: cellX(0), y: cellY(0) });
    const far = toCanvas(tall, { x: cellX(63), y: cellY(63) });
    const window: Rect = {
      x: corner.x - TALL_CELL / 2 - TALL_GILT * tall.scale,
      y: corner.y - TALL_CELL / 2 - TALL_GILT * tall.scale,
      w: far.x - corner.x + TALL_CELL + TALL_GILT * 2 * tall.scale,
      h: far.y - corner.y + TALL_CELL + TALL_GILT * 2 * tall.scale,
    };
    const stack = [tall.hero, tall.strip, window, tall.cards[0], tall.cards[2]];
    for (let i = 1; i < stack.length; i++) {
      expect(stack[i].y).toBeGreaterThanOrEqual(stack[i - 1].y + stack[i - 1].h - 1);
    }
    for (const r of [...stack, tall.enemy, ...tall.cards]) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(800);
      expect(r.y + r.h).toBeLessThanOrEqual(height);
    }
    // Panes as large as the width allows.
    expect(far.x - corner.x).toBeCloseTo(TALL_CELL * 7);
    expect(TALL_CELL * 8 + 24).toBeGreaterThan(780);
    // 44 css px: a 1200 canvas comes from a 390 px phone, 1240 and up from 320.
    const width = height < 1240 ? 390 : 320;
    expect((tall.cards[0].h * width) / 800).toBeGreaterThanOrEqual(44);
    expect(tall.hero.h).toBeGreaterThanOrEqual(120);
  });

  it('maps a touch on the tall window back to the same pane', () => {
    const tall = tallDuel(1580);
    const p = toWindow(tall, toCanvas(tall, { x: cellX(19), y: cellY(19) }));
    expect(p.x).toBeCloseTo(cellX(19));
    expect(p.y).toBeCloseTo(cellY(19));
  });
});

describe('the upright menus', () => {
  const actions = new Proxy({}, { get: () => () => undefined }) as Actions;
  const run = newRun('rubricator', 'journeyman', 7);
  const model: Model = { run, meta: emptyMeta(), classId: 'rubricator', difficulty: 'journeyman', confirmNew: false, touch: true };
  const stock = [0, 1, 2, 3, 4, 5].map(i => ({ k: 'candle' as const, price: 90 + i, sold: false }));
  const pages = (H: number): Screen[] => [
    tallPages.titleTall(model, actions, H),
    tallPages.howtoTall(actions, true, H),
    tallPages.setupTall(model, actions, H),
    tallPages.mapTall({ ...run, relics: ['scales'] }, actions, true, H),
    tallPages.endlessTall({ ...run, endless: 3 }, model, actions, H),
    tallPages.spellbookTall({ ...run, spells: [...run.spells, 'oak-gall', 'cinder-script', 'strikethrough', 'final-flourish'] }, actions, H),
    tallPages.rewardTall(run, [{ k: 'vigor', amount: 6 }, { k: 'relic', id: 'scales' }, { k: 'spell', id: 'oak-gall' }], 9, 3, actions, H),
    tallPages.shrineTall(run, actions, H),
    tallPages.merchantTall(run, stock, actions, H),
    tallPages.eventTall(run, 'hares', null, actions, H),
    tallPages.eventTall(run, 'hares', 'So it goes.', actions, H),
    tallPages.defeatTall(run, actions, H),
    tallPages.chapterTall(run, actions, H),
    tallPages.victoryTall(run, actions, H),
    tallPages.overTall(run, model, actions, H),
  ];

  // The shortest canvas each phone width gets: 1200 at 390, 1240 at 320.
  it.each([
    [1200, 390],
    [1240, 320],
    [1650, 320],
  ])('keeps every button on a %i canvas finger sized at %i px', (H, width) => {
    for (const screen of pages(H)) {
      for (const w of screen.widgets) {
        const small = (Math.min(w.w, w.h) * width) / 800;
        expect([w.id, small >= 43.5]).toEqual([w.id, true]);
        expect([w.id, w.x >= 0 && w.x + w.w <= 800 && w.y >= 0 && w.y + w.h <= H]).toEqual([w.id, true]);
      }
      for (const a of screen.widgets) {
        for (const b of screen.widgets) {
          if (a === b) continue;
          const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect([a.id, b.id, apart]).toEqual([a.id, b.id, true]);
        }
      }
    }
  });
});

let pointer: { x: number; y: number } | null = null;

/** Updates only: painting is not what is compared, and the mock canvas records it all. */
const step = (h: Harness, frames: number) => {
  for (let i = 0; i < frames; i++) h.game.update(1 / 60);
};

function boot(height: number) {
  const h = initGame(new PuzzleQuestGame()) as Harness & { game: PuzzleQuestGame };
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isMousePressed.mockImplementation((button = 0) => button === 0 && pointer !== null);
  input.getMousePosition.mockImplementation(() => pointer ?? { x: 0, y: 0 });
  h.canvas.height = height;
  step(h, 2);
  return h;
}

function click(h: Harness, x: number, y: number): void {
  pointer = { x, y };
  step(h, 2);
  pointer = null;
  step(h, 2);
}

function tapButton(h: Harness & { game: PuzzleQuestGame }, id: string): void {
  const r = h.game.buttonRect(id);
  if (!r) throw new Error(`no button ${id} among ${h.game.view().buttons.join(', ')}`);
  click(h, r.x + r.w / 2, r.y + r.h / 2);
  step(h, 30);
}

type Scene = { busy(): boolean };

/**
 * Plays a quest by pointer alone, with the steady bot choosing, and returns the
 * run as it stood after every action. `shape` says which page each action is
 * taken on.
 */
function play(shape: (action: number) => number, actions: number): string[] {
  localStorage.clear();
  pointer = null;
  jest.spyOn(Math, 'random').mockReturnValue(0.42);
  const h = boot(shape(0));
  tapButton(h, 'new');
  tapButton(h, 'begin');
  const trail: string[] = [];
  const run = (): Run => h.game.view().data.run!;
  for (let n = 0; n < actions; n++) {
    h.canvas.height = shape(n);
    step(h, 30);
    const phase = run().phase.k;
    if (phase === 'battle') {
      const battle = run().battle!;
      const scene = (h.game as unknown as { battle: Scene }).battle;
      for (let i = 0; i < 200 && (scene.busy() || battle.turn !== 'player') && !battle.winner; i++) step(h, 30);
      if (battle.winner) {
        for (let i = 0; i < 40 && run().phase.k === 'battle'; i++) step(h, 30);
        step(h, 30);
        continue;
      }
      const action = botAction(JSON.parse(JSON.stringify(battle)), BOT_SKILLS.steady);
      const height = h.canvas.height;
      const tall = height > 600 ? tallDuel(height) : null;
      const pane = (i: number) => toCanvas(tall, { x: cellX(i), y: cellY(i) });
      if (action.kind === 'swap') {
        click(h, pane(action.a).x, pane(action.a).y);
        click(h, pane(action.b).x, pane(action.b).y);
      } else {
        tapButton(h, `spell:${battle.loadout.indexOf(action.spellId)}`);
        if (action.target !== undefined) click(h, pane(action.target).x, pane(action.target).y);
      }
      step(h, 30);
    } else if (phase === 'reward') {
      tapButton(h, h.game.view().buttons.includes('card:0') ? 'card:0' : 'skip');
    } else if (phase === 'map') {
      tapButton(h, `node:${openNodes(run())[0]}`);
    } else if (phase === 'shrine') {
      tapButton(h, 'shrine:vigil');
    } else if (phase === 'merchant') {
      tapButton(h, 'leave');
    } else if (phase === 'event') {
      const at = run().phase;
      if (at.k === 'event' && at.result === null) tapButton(h, h.game.view().buttons[0]);
      else tapButton(h, 'go');
    } else if (phase === 'defeat') {
      tapButton(h, 'retry');
    } else break;
    trail.push(JSON.stringify([run(), h.game.getScore().score]));
  }
  jest.restoreAllMocks();
  return trail;
}

describe('the same duel on either page', () => {
  it('plays out identically upright, sideways and turned mid-fight', () => {
    const wide = play(() => 600, 60);
    expect(wide.length).toBeGreaterThan(40);
    // Several fights and the rooms between them.
    expect(JSON.parse(wide[wide.length - 1])[0].stats.fightsWon).toBeGreaterThanOrEqual(2);
    expect(play(() => 1580, 60)).toEqual(wide);
    expect(play(n => [600, 1200, 1650][Math.floor(n / 3) % 3], 60)).toEqual(wide);
  }, 120_000);
});
