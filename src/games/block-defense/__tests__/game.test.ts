/** The game through its real loop, driven only by mouse and keys. */
import { pilot } from '../testing/pilot';
import { BOARD, CELL } from '../render/kit';
import { rig, type Rig } from '../testing/rig';

const KEY = 'hna-save:block-defense:guest';
const saved = () => JSON.parse(localStorage.getItem(KEY) ?? '{}');

function seeded(seed: number): void {
  let s = seed;
  jest.spyOn(Math, 'random').mockImplementation(() => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  });
}

function until(r: Rig, script: Generator, done: () => boolean): number {
  let frames = 0;
  while (!done() && frames < 60 * 60 * 20) {
    script.next();
    r.game.update(1 / 60);
    if (frames % 120 === 0) r.game.render(r.ctx);
    frames++;
  }
  return frames;
}

function click(r: Rig, x: number, y: number): void {
  r.hands.move(x, y);
  r.frames(2);
  r.hands.button(true);
  r.frames(2);
  r.hands.button(false);
  r.frames(2);
}

const clickWidget = (r: Rig, id: string) => {
  const w = r.eyes().widgets.find(o => o.id === id)!;
  click(r, w.x + w.w / 2, w.y + w.h / 2);
};

beforeEach(() => {
  localStorage.clear();
  seeded(11);
});

afterEach(() => jest.restoreAllMocks());

describe('Block Defense', () => {
  it('can be won from the map table, pays once and restarts clean', () => {
    const r = rig();
    r.frames(2);
    const script = pilot(r.eyes, r.hands, {
      sheet: 0,
      difficulty: 1,
      seed: 11,
    });
    until(r, script, () => r.game.isGameOver());
    r.game.render(r.ctx);

    const result = r.game.getScore() as unknown as Record<string, number>;
    expect(result.score).toBeGreaterThan(2000);
    expect(result.pickups).toBe(3);
    expect(result.bd_sheets).toBe(1);
    expect(result.bd_kills).toBeGreaterThan(50);
    expect(saved().unpaid).toBe(0);
    expect(saved().run).toBeNull();

    r.game.restart!();
    r.frames(2);
    expect(r.eyes().screen).toBe('table');
    expect(r.game.getScore().score).toBe(0);
    expect(r.eyes().table.sheet).toBe(1);
  }, 60000);

  it('keeps a half-built sheet when the run is left, and pays nothing', () => {
    const r = rig();
    r.frames(2);
    clickWidget(r, 'start');
    expect(r.eyes().screen).toBe('battle');
    clickWidget(r, 'hand0');
    click(r, BOARD.x + 5.5 * CELL, BOARD.y + 2.5 * CELL);
    const world = r.eyes().battle!.world;
    const laid = world.blocks.filter(Boolean).length;
    expect(laid).toBeGreaterThan(0);
    r.game.destroy!();

    expect(saved().run.blocks).toHaveLength(laid);
    const back = rig();
    back.frames(2);
    clickWidget(back, 'resume');
    expect(back.eyes().battle!.world.blocks.filter(Boolean)).toHaveLength(laid);
  });

  it('ignores whatever is already held as the run begins', () => {
    const r = rig();
    r.hands.key('Space', true);
    r.hands.move(690, 510);
    r.hands.button(true);
    r.frames(20);
    expect(r.eyes().screen).toBe('table');
  });
});
