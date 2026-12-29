import { initGame, step } from '@/games/shared/gameTestHarness';
import { SimFarmGame } from '../SimFarmGame';
import { act } from '../sim/actions';
import { newFarm } from '../sim/newFarm';
import { ownedTiles } from '../sim/rules';
import type { Farm, FarmEvent } from '../sim/types';
import type { App, ScreenId, View, Widget } from '../ui/app';
import { Fx } from '../ui/fx';
import { nextCard } from '../ui/nextStep';
import type { Session } from '../ui/session';

/** Every paper panel starts its content here or lower. */
const CONTENT_TOP = 112;
const PEST_TEXT = 'Pests in the beds! Tap them away';

const PANELS: Array<[ScreenId, number]> = [
  ['seeds', 0],
  ['soil', 0],
  ['market', 0],
  ['market', 1],
  ['town', 0],
  ['town', 1],
  ['town', 2],
  ['estate', 0],
  ['estate', 1],
  ['estate', 2],
  ['estate', 3],
  ['challenges', 0],
  ['help', 0],
];

describe('the close button', () => {
  const h = initGame(new SimFarmGame());
  const inner = h.game as unknown as { session: Session; view: View };
  step(h, 2);
  inner.session.start('campaign');

  it.each(PANELS)('stays in the corner margin of %s %i', (screen, tab) => {
    inner.session.go(screen, tab);
    step(h, 2);
    const widgets = inner.view.widgets;
    const close = widgets.find(w => w.id === 'close') as Widget;
    const face = close.ring ?? close;
    expect(face.y + face.h).toBeLessThanOrEqual(CONTENT_TOP - 16);
    expect(face.w).toBeLessThanOrEqual(70);
    // Still a finger-sized target, with nothing else under it.
    expect(Math.min(close.w, close.h)).toBeGreaterThanOrEqual(88);
    const under = widgets.filter(
      w =>
        w !== close &&
        w.press &&
        w.x < close.x + close.w &&
        close.x < w.x + w.w &&
        w.y < close.y + close.h &&
        close.y < w.y + w.h
    );
    expect(under.map(w => w.id)).toEqual([]);
  });
});

function pestOn(farm: Farm, tile: number): void {
  Object.assign(farm.tiles[tile], { tilled: true, crop: 'potato', age: 1, pest: true });
}

describe('the pest banner', () => {
  const news: FarmEvent = { t: 'news', text: PEST_TEXT, tone: 'bad' };

  it('does not come up because a pest was shooed', () => {
    const farm = newFarm('campaign', 3);
    const [bed] = ownedTiles(farm);
    pestOn(farm, bed);
    const fx = new Fx(() => {});
    const result = act(farm, { c: 'clear', tile: bed });
    expect(result.ok).toBe(true);
    fx.events(result.events, farm, [0, 0]);
    expect(fx.toast).toBeNull();
  });

  it('stays while a bed has pests and goes with the last one', () => {
    const farm = newFarm('campaign', 3);
    const [first, second] = ownedTiles(farm);
    pestOn(farm, first);
    pestOn(farm, second);
    const fx = new Fx(() => {});
    fx.events([news], farm, [0, 0]);
    fx.events(act(farm, { c: 'clear', tile: first }).events, farm, [0, 0]);
    expect(fx.toast?.text).toBe(PEST_TEXT);
    fx.events(act(farm, { c: 'clear', tile: second }).events, farm, [0, 0]);
    expect(fx.toast).toBeNull();
  });

  it('is what a night that brings pests says', () => {
    const farm = newFarm('campaign', 3);
    let heard: FarmEvent[] = [];
    for (let day = 0; day < 40 && !farm.tiles.some(t => t.pest); day++) {
      for (const i of ownedTiles(farm)) {
        Object.assign(farm.tiles[i], { tilled: true, crop: 'potato', age: 1, water: 3, dead: false });
      }
      heard = act(farm, { c: 'sleep' }).events;
    }
    expect(farm.tiles.some(t => t.pest)).toBe(true);
    expect(heard).toContainEqual(news);
  });
});

describe('the farm card', () => {
  /** Every word the card writes. */
  function words(farm: Farm): string[] {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const written = jest.spyOn(ctx, 'fillText');
    written.mockClear();
    const card = nextCard({ farm } as unknown as App)!;
    card.draw!(ctx, { focus: false, held: false, time: 0 });
    return written.mock.calls.map(call => String(call[0]));
  }

  it('says its count is of crops given, not sown', () => {
    const farm = newFarm('campaign', 3);
    expect(words(farm)).toEqual(expect.arrayContaining(['Sow potatoes', '0/16', 'given']));
  });
});
