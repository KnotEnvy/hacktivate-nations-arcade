import { tallLayout, toWell, WIDTH } from '../render/layout';
import { tallCards } from '../render/screens';
import { CELL, WELL } from '../render/theme';

describe('the upright cabinet', () => {
  it.each([1200, 1420, 1620, 1650])(
    'keeps the glass and the cards on a %i tall screen',
    height => {
      const tall = tallLayout(height);
      expect(tall.well.y).toBeGreaterThan(tall.info.y + tall.info.h);
      expect(tall.well.y + tall.well.h).toBeLessThan(height);
      expect(tall.well.x).toBeGreaterThan(0);
      expect(tall.well.x + tall.well.w).toBeLessThan(WIDTH);
      const cards = tallCards(height);
      expect(cards[3].y + cards[3].h).toBeLessThan(height - 60);
    }
  );

  it.each([1200, 1280, 1340])(
    'stands the panels beside the glass on a short %i screen',
    height => {
      const tall = tallLayout(height);
      expect(tall.flank).toBe(true);
      // The glass is larger than it could be under a stack of panels.
      expect(tall.cell).toBeGreaterThanOrEqual(
        Math.floor((height - 344) / 20) + 2
      );
      // Hold, the lamps and next keep to their bands, clear of the case.
      const edge = tall.well.x - 19 * tall.scale;
      for (const panel of [tall.hold, tall.lamps]) {
        expect(panel.x).toBeGreaterThanOrEqual(0);
        expect(panel.x + panel.w).toBeLessThan(edge);
        expect(panel.w).toBeGreaterThanOrEqual(80);
        expect(panel.y + panel.h).toBeLessThan(tall.well.y + tall.well.h);
      }
      expect(tall.next.x).toBeGreaterThan(WIDTH - edge);
      expect(tall.next.x + tall.next.w).toBeLessThanOrEqual(WIDTH);
      expect(tall.next.y + tall.next.h).toBeLessThan(tall.well.y + tall.well.h);
    }
  );

  it('keeps the panels above the glass on a long screen', () => {
    expect(tallLayout(1420).flank).toBe(false);
    expect(tallLayout(1620).flank).toBe(false);
    expect(tallLayout(1650).flank).toBe(false);
  });

  it('at least doubles the cell on an upright phone', () => {
    // The 4:3 picture is as wide as the screen, and so is the tall one.
    expect(tallLayout(1620).cell).toBeGreaterThanOrEqual(CELL * 2);
  });

  it('maps a touch on the tall glass back to the same cell', () => {
    const tall = tallLayout(1620);
    const p = toWell(tall, {
      x: tall.well.x + tall.cell * 3,
      y: tall.well.y + tall.cell * 7,
    });
    expect(p.x).toBeCloseTo(WELL.x + CELL * 3);
    expect(p.y).toBeCloseTo(WELL.y + CELL * 7);
  });
});
