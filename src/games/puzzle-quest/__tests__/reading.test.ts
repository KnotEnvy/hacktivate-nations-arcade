// What a player can read: every relic and spell says what it does where it is
// shown, coins are explained before they are expected, and nothing is set
// smaller than an upright phone can show.

import {
  initGame,
  makeCanvas,
  makeCtx,
  step,
} from '@/games/shared/gameTestHarness';
import { RELIC_BY_ID, RELICS } from '../content/relics';
import { SPELLS } from '../content/spells';
import {
  chooseEvent,
  enterNode,
  newRun,
  openNodes,
  type Card,
  type Run,
  type Ware,
} from '../logic/campaign';
import { PuzzleQuestGame } from '../PuzzleQuestGame';
import { MIN_TEXT } from '../render/text';
import { emptyMeta } from '../state/save';
import { enemyPanel, relicSpot, spellCard, type Shown } from '../view/panels';
import type { Actions, Model, Screen } from '../view/screens/common';
import {
  chapterScreen,
  defeatScreen,
  overScreen,
  victoryScreen,
} from '../view/screens/endings';
import {
  endlessScreen,
  mapScreen,
  spellbookScreen,
} from '../view/screens/map';
import {
  eventScreen,
  merchantScreen,
  rewardScreen,
  shrineScreen,
} from '../view/screens/rooms';
import {
  howtoScreen,
  setupScreen,
  titleScreen,
} from '../view/screens/title';

const held = new Set<string>();
let pointer = { x: 0, y: 0 };

function boot() {
  const h = initGame(new PuzzleQuestGame());
  const game = h.game as PuzzleQuestGame;
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  input.getMousePosition.mockImplementation(() => pointer);
  step(h, 2);
  return { ...h, game };
}

const ctx = () => makeCtx(makeCanvas());

/** Everything written while `paint` ran, with the size it was set in. */
function written(paint: () => void): Array<{ text: string; px: number }> {
  const c = ctx();
  const out: Array<{ text: string; px: number }> = [];
  const spy = jest.mocked(c.fillText);
  spy.mockImplementation((value: string) => {
    out.push({ text: String(value), px: parseFloat(/([\d.]+)px/.exec(c.font)![1]) });
  });
  paint();
  spy.mockReset();
  return out;
}

const all = (rows: Array<{ text: string }>) => rows.map(r => r.text).join(' | ');

function page(screen: Screen, focus = screen.initial ?? '') {
  return written(() => {
    const c = ctx();
    screen.draw(c, focus, 0);
    for (const w of screen.widgets) w.draw(c, w.id === focus);
    screen.overlay?.(c, focus, 0);
  });
}

const actions = new Proxy({}, { get: () => () => undefined }) as Actions;

const model = (run: Run | null): Model => ({
  run,
  meta: emptyMeta(),
  classId: 'rubricator',
  difficulty: 'journeyman',
  confirmNew: false,
  touch: true,
});

const quest = () => newRun('rubricator', 'journeyman', 7);

const shown: Shown = {
  hp: 40,
  maxHp: 60,
  ward: 3,
  ghost: 40,
  mana: { ember: 4, tide: 4, leaf: 4, dusk: 4 },
  status: { scorch: 2, venom: 1, gag: 0, daze: 0, fury: 0 },
};

beforeEach(() => {
  held.clear();
  pointer = { x: 0, y: 0 };
  localStorage.clear();
});

it('sets no text smaller than a phone can show, on any page', () => {
  const run = quest();
  run.relics = RELICS.slice(0, 9).map(r => r.id);
  const cards: Card[] = [
    { k: 'relic', id: 'salamander-skin' },
    { k: 'spell', id: 'oak-gall' },
    { k: 'vigor', amount: 6 },
  ];
  const stock: Ware[] = [
    { k: 'relic', id: 'scales', price: 65, sold: false },
    { k: 'spell', id: 'sting', price: 70, sold: true },
    { k: 'candle', price: 90, sold: false },
  ];
  const screens: Screen[] = [
    titleScreen(model(run), actions),
    howtoScreen(actions, true),
    setupScreen(model(null), actions),
    mapScreen(run, actions, true),
    spellbookScreen(run, actions),
    rewardScreen(run, cards, 18, 4, actions),
    shrineScreen(run, actions),
    merchantScreen(run, stock, actions),
    eventScreen(run, 'hares', null, actions),
    defeatScreen(run, actions),
    chapterScreen(run, actions),
    victoryScreen(run, actions),
    overScreen(run, model(run), actions),
    endlessScreen({ ...run, endless: 3 }, model(run), actions),
  ];
  const small = screens.flatMap(screen => page(screen).filter(r => r.px < MIN_TEXT));
  expect(small).toEqual([]);

  // And the duel itself, from its first page to its first turn.
  const h = boot();
  held.add('Space');
  step(h, 1);
  held.clear();
  step(h, 30);
  held.add('Space');
  step(h, 1);
  held.clear();
  step(h, 30);
  expect(h.game.view().phase).toBe('battle');
  const duel = written(() => step(h, 200));
  expect(duel.length).toBeGreaterThan(20);
  expect(duel.filter(r => r.px < MIN_TEXT)).toEqual([]);
});

it('says coins are paid on victory before the first fight, then stops', () => {
  expect(all(page(setupScreen(model(null), actions)))).toContain('Coins are paid');
  const run = quest();
  expect(all(page(mapScreen(run, actions, false)))).toContain('Coins are paid on victory.');
  run.stats.fightsWon = 1;
  expect(all(page(mapScreen(run, actions, false)))).not.toContain('Coins are paid');
});

it('names a relic won from the margin together with what it does', () => {
  const run = quest();
  run.phase = { k: 'event', eventId: 'hares', result: null };
  expect(chooseEvent(run, 1)).toBe(true);
  const relic = RELIC_BY_ID[run.relics[0]];
  const result = run.phase.k === 'event' ? run.phase.result : '';
  expect(result).toContain(`${relic.name}: ${relic.text}`);
});

it('tells what both of a beast’s spells do', () => {
  const rows = written(() =>
    enemyPanel(ctx(), {
      enemyId: 'prior',
      shown,
      elite: false,
      mood: 'calm',
      pose: { dx: 0, scaleY: 1 },
      time: 0,
      charge: null,
      fade: 0,
      speech: null,
    })
  );
  for (const id of ['slow-crusade', 'anoint']) {
    expect(all(rows)).toContain(SPELLS[id].text);
  }
});

it('still says what a spell does while the caster is gagged', () => {
  const rows = written(() =>
    spellCard(ctx(), 4, 488, 195, 108, {
      spellId: 'red-stroke',
      key: 1,
      cost: SPELLS['red-stroke'].cost,
      mana: shown.mana,
      usable: false,
      note: 'Gagged',
      aiming: false,
    }, false)
  );
  expect(all(rows)).toContain('Gagged');
  expect(all(rows)).toContain(SPELLS['red-stroke'].text);
});

it('opens the relics hidden behind “+N” in the duel, each with its effect', () => {
  const run = quest();
  enterNode(run, openNodes(run)[0]);
  run.relics = RELICS.slice(0, 10).map(r => r.id);
  run.battle!.relics = [...run.relics];
  localStorage.setItem(
    'hna-save:puzzle-quest:guest',
    JSON.stringify({ version: 1, run, meta: { ...emptyMeta(), taught: true } })
  );
  const h = boot();
  // Title, then Continue.
  held.add('Space');
  step(h, 1);
  held.clear();
  step(h, 30);
  expect(h.game.view().phase).toBe('battle');
  pointer = relicSpot(7);
  step(h, 2);
  const rows = all(written(() => step(h, 1)));
  for (const relic of RELICS.slice(7, 10)) {
    expect(rows).toContain(relic.name);
    expect(rows).toContain(relic.text);
  }
});
