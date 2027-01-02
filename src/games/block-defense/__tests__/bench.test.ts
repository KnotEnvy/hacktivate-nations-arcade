/**
 * What a player can read on the bench: spent buttons, the first lesson, when
 * speed arrives and where a finger's card goes.
 */
import type { Battle } from '../ui/battle';
import { makeCanvas, makeCtx } from '@/games/shared/gameTestHarness';
import { BOARD, C, CELL } from '../render/kit';
import { rig, type Rig } from '../testing/rig';
import { infoCard } from '../ui/common';
import { PHONE } from '../ui/layout';
import { button } from '../ui/widgets';

interface Step {
  x: number;
  y: number;
  tail: string;
}

function click(r: Rig, id: string): void {
  const w = r.eyes().widgets.find(o => o.id === id)!;
  r.hands.move(w.x + w.w / 2, w.y + w.h / 2);
  r.frames(2);
  r.hands.button(true);
  r.frames(2);
  r.hands.button(false);
  r.frames(2);
}

function toSheet(): Rig {
  const r = rig();
  r.frames(2);
  click(r, 'start');
  return r;
}

/** How far apart two colours are, as WCAG counts it. */
function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [red, green, blue] = [1, 3, 5].map(i => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

beforeEach(() => localStorage.clear());

afterEach(() => {
  delete (window as { matchMedia?: unknown }).matchMedia;
});

it('keeps a spent button’s words at full strength, and easy to read', () => {
  const ctx = makeCtx(makeCanvas());
  const written: Array<{ text: string; alpha: number; fill: string }> = [];
  jest.mocked(ctx.fillText).mockImplementation((text: string) => {
    written.push({ text, alpha: ctx.globalAlpha, fill: String(ctx.fillStyle) });
  });
  ctx.globalAlpha = 1;
  button('up', 0, 0, 188, 92, {
    label: 'Sledge',
    sub: '110 cogs',
    subColor: C.short,
    tone: 'go',
    off: true,
  }).draw(ctx, false);
  expect(written.map(w => w.text)).toEqual(['Sledge', '110 cogs']);
  for (const word of written) {
    expect(word.alpha).toBe(1);
    // The face a spent button is painted.
    expect(contrast(word.fill, '#4b3a2d')).toBeGreaterThanOrEqual(4.5);
  }
});

it('tells a phone player when the speed buttons arrive', () => {
  window.matchMedia = ((query: string) => ({
    matches: query === '(pointer: coarse)',
  })) as typeof window.matchMedia;
  const r = toSheet();
  const ids = () => r.eyes().widgets.map(w => w.id);
  expect(ids()).toContain('speed-later');
  expect(ids()).not.toContain('speed');
  click(r, 'march');
  r.frames(10);
  expect(ids()).toContain('speed');
  expect(ids()).not.toContain('speed-later');
});

it('keeps the block in hand when the wave starts, to lay straight away', () => {
  const r = toSheet();
  const battle = r.eyes().battle as unknown as Battle;
  battle.pick(0);
  const inHand = battle.selection;
  expect(inHand.kind).toBe('piece');
  click(r, 'march');
  expect(battle.selection).toEqual(inHand);
});

it('points the first lesson at the block, clear of what is already there', () => {
  const r = toSheet();
  const world = r.eyes().battle!.world;
  const coach = (cells: Array<[number, number]>): Step => {
    world.blocks.fill(null);
    for (const [col, row] of cells) {
      world.blocks[row * 14 + col] = { piece: 1 } as never;
    }
    const game = r.game as unknown as {
      battle: unknown;
      coach(battle: unknown): Step;
    };
    return game.coach(game.battle);
  };
  // In open paper it sits above the block.
  const open = coach([
    [5, 4],
    [6, 4],
  ]);
  expect(open).toMatchObject({ x: BOARD.x + 6 * CELL, tail: 'down' });
  expect(open.y).toBe(BOARD.y + 4 * CELL - 34);
  // Under the top pencil it goes below instead.
  const under = coach([
    [5, 2],
    [6, 2],
  ]);
  expect(under).toMatchObject({ x: BOARD.x + 6 * CELL, tail: 'up' });
  expect(under.y).toBe(BOARD.y + 3 * CELL + 34);
});

it('puts a finger’s card in the far corner from the reach it describes', () => {
  const titleAt = (keepClear: { x: number; y: number }) => {
    const ctx = makeCtx(makeCanvas());
    let found = { x: 0, y: 0 };
    jest
      .mocked(ctx.fillText)
      .mockImplementation((text: string, x: number, y: number) => {
        if (text === 'Mallet') found = { x, y };
      });
    const card = { x: PHONE.side.x + 6, y: 152, w: 92, h: 114 };
    const info = { title: 'Mallet', lines: ['Splash'], range: 3 };
    infoCard(ctx, info, card, PHONE, keepClear);
    return found;
  };
  const nearTopLeft = titleAt({ x: 100, y: 100 });
  expect(nearTopLeft.x).toBeGreaterThan(150);
  expect(nearTopLeft.y).toBeGreaterThan(300);
  const nearBottomRight = titleAt({ x: 500, y: 430 });
  expect(nearBottomRight.x).toBeLessThan(100);
  expect(nearBottomRight.y).toBeLessThan(200);
});
