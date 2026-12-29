// On a phone: buttons a thumb can hit, a cost that is the one charged, and a
// results card that leaves the last score in view.

import { MemoryMatchGame } from '../MemoryMatchGame';
import { TOP_BAND, type Card } from '../entities/Card';
import { TABLES } from '../systems/rules';
import { quietCanvas } from '../testing/quietCanvas';
import { initGame, step } from '@/games/shared/gameTestHarness';

jest.mock('../systems/device', () => ({
  isSmallScreen: () => true,
  isTouchScreen: () => true,
}));

/** 44 css px on a 360px-wide phone, where the 800px canvas shows at 0.45. */
const THUMB = 98;

interface Internals {
  cards: Card[];
  score: number;
  phase: string;
  tableMoves: number;
  beginRun(mode: 'classic', keyboard: boolean): void;
  startTable(index: number): void;
  usePeek(): boolean;
  completeTable(): void;
  hud: {
    plates(): Record<'peek' | 'hint', { x: number; y: number; w: number; h: number }>;
  };
  fx: { slips: Array<{ y: number }>; slip(x: number, y: number, t: string): void };
}

function rig() {
  const h = initGame(new MemoryMatchGame());
  quietCanvas(h);
  const g = h.game as unknown as Internals;
  g.beginRun('classic', false);
  return { h, g };
}

const toPlay = (h: ReturnType<typeof rig>['h'], g: Internals) => {
  for (let i = 0; i < 600 && g.phase !== 'play'; i++) step(h, 1);
  step(h, 30);
};

describe('PEEK and HINT on a phone', () => {
  it('are big enough for a thumb and never lie on a card', () => {
    const { g } = rig();
    TABLES.forEach((_, i) => {
      g.startTable(i);
      for (const plate of Object.values(g.hud.plates())) {
        expect(Math.min(plate.w, plate.h)).toBeGreaterThanOrEqual(THUMB);
        expect(plate.x).toBeGreaterThanOrEqual(0);
        expect(plate.x + plate.w).toBeLessThanOrEqual(800);
        expect(plate.y).toBeGreaterThanOrEqual(TOP_BAND);
        for (const c of g.cards) {
          const apart = c.x + c.w <= plate.x || c.x >= plate.x + plate.w;
          expect(apart).toBe(true);
        }
      }
      for (const c of g.cards) expect(c.y + c.h).toBeLessThanOrEqual(600);
    });
  });

  it('shows the price Peek will really take', () => {
    const { h, g } = rig();
    toPlay(h, g);
    const words = () => {
      const texts: string[] = [];
      const quiet = h.ctx as unknown as { fillText: (t: string) => void };
      quiet.fillText = t => texts.push(t);
      h.game.render(h.ctx);
      return texts.join('|');
    };
    expect(words()).toContain('free, once');
    g.score = 20;
    expect(words()).toContain('\u221220, once');
    g.score = 500;
    expect(words()).toContain('\u221230, once');
    g.usePeek();
    expect(g.score).toBe(470);
  });
});

describe('the cleared card', () => {
  it('leaves the last score slip above it', () => {
    const { h, g } = rig();
    toPlay(h, g);
    g.tableMoves = 6;
    g.fx.slip(400, 320, '+200');
    g.completeTable();
    expect(g.phase).toBe('clear');
    expect(g.fx.slips[0].y).toBeLessThan(230);
  });
});
