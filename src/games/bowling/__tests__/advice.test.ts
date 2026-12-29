import { arrivalBoard, oilAdvice } from '../logic/advice';
import { boardX } from '../logic/boards';
import type { Throw } from '../logic/physics';
import { Deck } from '../state/deck';
import { setupButtons } from '../ui/layout';

const line: Throw = {
  stance: boardX(18),
  target: boardX(17),
  hook: 2,
  power: 0.65,
};

/** Bowls the same line `balls` times on one lane. */
function wornLane(balls: number): Deck {
  const deck = new Deck(() => 0.5);
  for (let n = 0; n < balls; n++) {
    deck.setPins();
    deck.throwBall(line, 'house');
    while (!deck.update(1 / 60, [])) {
      // rolling
    }
  }
  return deck;
}

describe('worn oil', () => {
  it('says nothing on a fresh lane', () => {
    expect(oilAdvice(wornLane(0).oil, line, 'house')).toBeNull();
  });

  it('moves a repeated line steadily, never in one jump', () => {
    const deck = new Deck(() => 0.5);
    let before = arrivalBoard(deck.oil, line, 'house');
    for (let n = 0; n < 30; n++) {
      deck.setPins();
      deck.throwBall(line, 'house');
      while (!deck.update(1 / 60, [])) {
        // rolling
      }
      const after = arrivalBoard(deck.oil, line, 'house');
      expect(Math.abs(after - before)).toBeLessThan(2.5);
      before = after;
    }
  });

  it('says how far to move, and the move brings the ball back to the pocket', () => {
    const { oil } = wornLane(16);
    const advice = oilAdvice(oil, line, 'house');
    const move = advice?.match(
      /^Oil has worn: stand (\d) boards? (left|right)$/
    );
    expect(move?.[2]).toBe('left');
    const stance = boardX(18 + Number(move![1]));
    expect(oilAdvice(oil, { ...line, stance }, 'house')).toBeNull();
    const board = arrivalBoard(oil, { ...line, stance }, 'house');
    expect(board).toBeGreaterThan(16);
    expect(board).toBeLessThan(24);
  });
});

describe('setup buttons on a phone', () => {
  // The 800 px picture is 390 CSS px wide there.
  const css = (size: number) => (size * 390) / 800;

  it('are at least 44 CSS px and clear of the lane drag', () => {
    const rows = setupButtons(true).filter(b => /[+-]$/.test(b.id));
    expect(rows).toHaveLength(6);
    for (const b of rows) {
      expect(css(b.w)).toBeGreaterThanOrEqual(44);
      expect(css(b.h)).toBeGreaterThanOrEqual(44);
      expect(b.x + b.w).toBeLessThanOrEqual(208);
      expect(b.y + b.h).toBeLessThanOrEqual(600);
    }
  });
});
