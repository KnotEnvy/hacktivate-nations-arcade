// The upright phone: the sheet turned a quarter, and everything that has to
// stay true when it is. The rules never see the turn.

import { BlockDefenseGame } from '../BlockDefenseGame';
import { FLAT, TURNED, type Grid } from '../render/grid';
import { CELL } from '../render/kit';
import { cellAt, colOf, rowOf } from '../sim/board';
import { CELLS, COLS, ROWS } from '../sim/types';
import { pilot } from '../testing/pilot';
import { rig, type Rig } from '../testing/rig';
import { cellCentre, tallLayout, type Layout } from '../ui/layout';
import type { Battle } from '../ui/battle';
import type { Widget } from '../ui/widgets';

interface Inside {
  battle: Battle | null;
  screen: string;
  widgets: Widget[];
  arrangement: Layout;
  drag: unknown;
  sheetPress: unknown;
  tallHeight: number;
  helpOpen: boolean;
  startSheet(endless: boolean): void;
}

const inside = (r: Rig) => r.game as unknown as Inside;

/** A finger, fed to the game one frame at a time. */
function finger(r: Rig) {
  const input = r.services.input as unknown as Record<string, jest.Mock>;
  let touches: Array<{ id: number; x: number; y: number }> = [];
  input.getTouches.mockImplementation(() => touches);
  const frames = (n = 3) => r.frames(n);
  return {
    down(x: number, y: number) {
      touches = [{ id: 1, x, y }];
      frames();
    },
    move(x: number, y: number) {
      touches = [{ id: 1, x, y }];
      frames(1);
    },
    up() {
      touches = [];
      frames();
    },
    tap(x: number, y: number) {
      this.down(x, y);
      this.up();
    },
    press(id: string) {
      const w = inside(r).widgets.find(o => o.id === id);
      if (!w) throw new Error(`no widget ${id}`);
      this.tap(w.x + w.w / 2, w.y + w.h / 2);
    },
  };
}

function upright(height = 1620) {
  const r = rig();
  r.canvas.height = height;
  r.frames(2);
  return r;
}

function onSheet(height = 1620) {
  const r = upright(height);
  const hand = finger(r);
  hand.press('start');
  expect(inside(r).screen).toBe('battle');
  return { r, hand, game: inside(r), battle: inside(r).battle as Battle };
}

// The same drawer of blocks every run.
beforeEach(() => {
  jest.spyOn(Math, 'random').mockReturnValue(0.42);
});

afterEach(() => {
  jest.restoreAllMocks();
  window.localStorage.clear();
});

describe('the turned grid', () => {
  it.each([
    ['flat', FLAT],
    ['turned', TURNED],
  ] as Array<[string, Grid]>)('finds every square again (%s)', (_, grid) => {
    for (let cell = 0; cell < CELLS; cell++) {
      const x = grid.left(cell) + CELL / 2;
      const y = grid.top(cell) + CELL / 2;
      expect(grid.at(x, y)).toEqual([colOf(cell), rowOf(cell)]);
      // The middle of a square in the field lands in the middle on screen.
      expect(grid.x(colOf(cell) + 0.5, rowOf(cell) + 0.5)).toBeCloseTo(x);
      expect(grid.y(colOf(cell) + 0.5, rowOf(cell) + 0.5)).toBeCloseTo(y);
    }
  });

  it('turns a quarter: doors to the top, the box to the foot', () => {
    expect([TURNED.cols, TURNED.rows]).toEqual([ROWS, COLS]);
    expect(TURNED.dir(1, 0)).toEqual([-0, 1]);
    for (const [sx, sy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const [dx, dy] = TURNED.fieldDir(sx, sy);
      const back = TURNED.dir(dx, dy);
      expect([back[0] + 0, back[1] + 0]).toEqual([sx, sy]);
    }
  });
});

describe('the upright layout', () => {
  it('fills any tall canvas without overlapping itself', () => {
    for (let height = 1200; height <= 1650; height += 10) {
      const layout = tallLayout(height);
      const { map, strip, row, drawer } = layout.tall!;
      expect(map.x).toBeGreaterThanOrEqual(0);
      expect(map.x + map.w).toBeLessThanOrEqual(800);
      expect(map.y).toBeGreaterThanOrEqual(strip.y + strip.h);
      expect(map.y + map.h).toBeLessThanOrEqual(row.y);
      expect(row.y + row.h).toBeLessThanOrEqual(drawer.y);
      expect(drawer.y + drawer.h).toBeLessThanOrEqual(height);
      // 44 css px where the picture is 320 wide.
      expect(Math.min(row.h, drawer.h)).toBeGreaterThanOrEqual(110);
    }
    // Every height a phone gives turns the sheet, and gains by it.
    expect(tallLayout(1300).grid.turned).toBe(true);
    expect(tallLayout(1620).grid.turned).toBe(true);
    expect(tallLayout(1620).scale * CELL).toBe(72);
  });

  it.each([1300, 1620])('keeps every button finger sized at %i', height => {
    const r = upright(height);
    const hand = finger(r);
    const small: string[] = [];
    const check = () => {
      for (const w of inside(r).widgets) {
        if (!w.press) continue;
        if (Math.min(w.w, w.h) < 92) small.push(w.id);
        expect(w.x).toBeGreaterThanOrEqual(0);
        expect(w.x + w.w).toBeLessThanOrEqual(800);
        expect(w.y + w.h).toBeLessThanOrEqual(height);
      }
      r.game.render(r.ctx);
    };
    check();
    hand.press('help');
    check();
    hand.press('help-close');
    hand.press('shop');
    check();
    hand.press('back');
    hand.press('start');
    check();
    const battle = inside(r).battle as Battle;
    hand.press('hand0');
    check();
    hand.press('cancel');
    // A block on the sheet, then the shop and the workbench on it.
    battle.pick(0);
    battle.aimAt(3, 3);
    battle.place();
    const cell = battle.world.blocks.findIndex(b => b && b.piece > 0);
    battle.press(colOf(cell), rowOf(cell));
    r.frames(2);
    check();
    hand.press('buy-pegger');
    check();
    hand.press('close');
    hand.press('march');
    check();
    expect(small).toEqual([]);
  });
});

describe('touch on the turned sheet', () => {
  it('drags a block out of the drawer and holds it above the finger', () => {
    const { hand, game, battle } = onSheet();
    const layout = game.arrangement;
    const slot = game.widgets.find(w => w.id === 'hand0')!;
    const piece = battle.world.hand[0];
    hand.down(slot.x + slot.w / 2, slot.y + slot.h / 2);
    // The finger ends well down the sheet.
    const [x, y] = cellCentre(layout, cellAt(8, 8));
    hand.move(x, y);
    r3(hand, x, y);
    const ghost = battle.ghost()!;
    expect(ghost.piece.uid).toBe(piece.uid);
    // Every square of it is drawn clear above the finger.
    for (const cell of ghost.cells) {
      expect(cellCentre(layout, cell)[1] + (CELL * layout.scale) / 2).toBeLessThan(
        y
      );
    }
    // And it lands exactly where it was shown.
    const shown = [...ghost.cells].sort((a, b) => a - b);
    hand.up();
    expect(battle.ghost()!.cells.slice().sort((a, b) => a - b)).toEqual(shown);
    expect(battle.ghost()!.check.ok).toBe(true);
    hand.press('place');
    const laid = battle.world.blocks.flatMap((b, i) =>
      b?.piece === piece.uid ? [i] : []
    );
    expect(laid).toEqual(shown);
  });

  it('shows the block where a finger taps, and lays it on a second tap', () => {
    const { hand, game, battle } = onSheet();
    const layout = game.arrangement;
    hand.press('hand0');
    const target = cellAt(4, 7);
    hand.tap(...cellCentre(layout, target));
    const ghost = battle.ghost()!;
    expect(ghost.cells).toContain(target);
    expect(battle.aim).toEqual([4, 7]);
    expect(ghost.check.ok).toBe(true);
    const before = battle.world.lays;
    hand.tap(...cellCentre(layout, target));
    expect(battle.world.lays).toBe(before - 1);
  });

  it('carries a block across the sheet without laying it on the way', () => {
    const { hand, game, battle } = onSheet();
    const layout = game.arrangement;
    hand.press('hand0');
    const lays = battle.world.lays;
    const [x, y] = cellCentre(layout, cellAt(6, 4));
    hand.down(x, y);
    const [x2, y2] = cellCentre(layout, cellAt(9, 2));
    r3(hand, x2, y2);
    hand.up();
    expect(battle.world.lays).toBe(lays);
    expect(battle.ghost()).not.toBeNull();
  });

  it('selects the block under the finger, not its mirror', () => {
    const { hand, game, battle } = onSheet();
    battle.pick(0);
    battle.aimAt(2, 2);
    battle.place();
    const cell = battle.world.blocks.findIndex(b => b && b.piece > 0);
    hand.tap(...cellCentre(game.arrangement, cell));
    expect(battle.selection).toEqual({ kind: 'cell', cell });
  });

  it('moves a block the way the arrow points', () => {
    const { r, game, battle } = onSheet();
    const layout = game.arrangement;
    battle.pick(0);
    battle.aimAt(5, 5);
    const at = () => cellCentre(layout, cellAt(...battle.aim));
    const before = at();
    r.hands.key('ArrowDown', true);
    r.frames(2);
    r.hands.key('ArrowDown', false);
    r.frames(2);
    const after = at();
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeGreaterThan(before[1]);
  });
});

describe('turning the phone mid-run', () => {
  it('keeps the run and drops a drag safely', () => {
    const { r, hand, game, battle } = onSheet();
    const slot = game.widgets.find(w => w.id === 'hand0')!;
    const world = battle.world;
    const before = JSON.stringify({
      blocks: world.blocks,
      hand: world.hand,
      lays: world.lays,
      cogs: world.cogs,
    });
    hand.down(slot.x + slot.w / 2, slot.y + slot.h / 2);
    r3(hand, 400, 700);
    expect(game.drag).not.toBeNull();
    // Sideways, with the finger still down.
    r.canvas.height = 600;
    r.frames(2);
    expect(game.tallHeight).toBe(0);
    expect(game.drag).toBeNull();
    expect(game.sheetPress).toBeNull();
    hand.move(300, 300);
    hand.up();
    expect(game.battle).toBe(battle);
    expect(
      JSON.stringify({
        blocks: world.blocks,
        hand: world.hand,
        lays: world.lays,
        cogs: world.cogs,
      })
    ).toBe(before);
    expect(() => r.game.render(r.ctx)).not.toThrow();
    // And upright again, where the next tap works.
    r.canvas.height = 1300;
    r.frames(3);
    expect(game.arrangement.tall!.height).toBe(1300);
    // The block is still in hand; put it back and march.
    expect(battle.heldPiece()).toBeDefined();
    hand.press('cancel');
    hand.press('march');
    expect(world.phase).toBe('wave');
  });

  it('turns during a march without stopping or restarting it', () => {
    const { r, hand, battle } = onSheet();
    hand.press('march');
    r.frames(120);
    const toys = battle.world.enemies.length + battle.world.queue.length;
    const time = battle.world.time;
    r.canvas.height = 600;
    r.frames(2);
    expect(battle.world.phase).toBe('wave');
    expect(battle.world.time).toBeGreaterThan(time);
    expect(battle.world.enemies.length + battle.world.queue.length).toBe(toys);
  });
});

describe('a whole sheet upright', () => {
  it('can be won by the pilot on the turned sheet', () => {
    const r = rig();
    r.canvas.height = 1620;
    r.frames(2);
    const script = pilot(r.eyes, r.hands, {
      sheet: 0,
      difficulty: 0,
      seed: 11,
    });
    let frames = 0;
    let turned = false;
    while (!r.game.isGameOver() && frames < 60 * 60 * 20) {
      script.next();
      r.game.update(1 / 60);
      turned ||= inside(r).arrangement.grid.turned;
      if (frames % 120 === 0) r.game.render(r.ctx);
      frames++;
    }
    expect(turned).toBe(true);
    expect(r.game.getScore().score).toBeGreaterThan(0);
    expect(r.game).toBeInstanceOf(BlockDefenseGame);
  }, 60000);
});

/** A few steps of a finger travelling to a point. */
function r3(hand: ReturnType<typeof finger>, x: number, y: number): void {
  for (let i = 0; i < 3; i++) hand.move(x, y);
}
