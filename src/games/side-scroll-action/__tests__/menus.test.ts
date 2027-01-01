import { PressTracker } from '@/games/shared/input/PressTracker';
import { newRun, type Tally } from '../meta/run';
import { freshSave } from '../meta/save';
import { WEAPON_IDS } from '../sim/weapons';
import { Menu, type Screen } from '../ui/menu';
import type { UiModel } from '../ui/model';
import { briefScreen } from '../ui/screens/brief';
import { resultsScreen } from '../ui/screens/results';
import { stagesScreen } from '../ui/screens/stages';
import { titleScreen } from '../ui/screens/title';
import { workshopScreen } from '../ui/screens/workshop';

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/** Where one arrow press takes the focus from a given item. */
function move(screen: Screen, from: string, key: string): string {
  const menu = new Menu();
  menu.open({ ...screen, first: from });
  menu.update(screen, new Set([key]), new PressTracker());
  return menu.focused(screen)!.id;
}

function reachable(screen: Screen, from: string): Set<string> {
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const at = queue.pop()!;
    for (const key of ARROWS) {
      const next = move(screen, at, key);
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

const tally = (cleared: boolean): Tally => ({
  advice: '',
  title: '',
  cleared,
  lines: [],
  scrap: 0,
  medals: 0,
  newMedals: 0,
  stageScore: 0,
});

const model = (over: Partial<UiModel> = {}): UiModel => ({
  save: freshSave(),
  run: null,
  tally: null,
  touch: false,
  age: 1,
  time: 0,
  mode: 'campaign',
  stage: 'yard',
  autoFire: false,
  ...over,
});

const stocked = () => ({ ...freshSave(), weapons: [...WEAPON_IDS] });
const run = newRun('campaign', 'yard', freshSave(), false, 1);

const SCREENS: Array<[string, Screen]> = [
  ['title', titleScreen(model())],
  ['stages', stagesScreen(model())],
  ['loadout', briefScreen(model())],
  ['bare workshop', workshopScreen(model())],
  ['full workshop', workshopScreen(model({ save: stocked() }))],
  ['cleared results', resultsScreen(model({ run, tally: tally(true) }))],
  ['lost results', resultsScreen(model({ run, tally: tally(false) }))],
];

it.each(SCREENS)('%s: the arrows reach every button from any other', (_, screen) => {
  const all = screen.items.map(i => i.id).sort();
  for (const from of all) {
    expect([...reachable(screen, from)].sort()).toEqual(all);
  }
});

it('wraps from one end of a column to the other', () => {
  const title = titleScreen(model());
  expect(move(title, 'mode:campaign', 'ArrowUp')).toBe('workshop');
  expect(move(title, 'workshop', 'ArrowDown')).toBe('mode:campaign');
  const loadout = briefScreen(model());
  expect(move(loadout, 'back', 'ArrowDown')).toBe('runner:juno');
});
