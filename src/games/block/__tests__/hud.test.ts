import { leftColumn } from '../render/hud';

describe('the desktop left column', () => {
  it.each([0, 1, 2, 3, 4])(
    'fills the column with %i lessons left, hints right under hold',
    lessons => {
      const { hold, hints, level, stats } = leftColumn(lessons);
      expect(hold.y).toBe(16);
      expect(stats.y + stats.h).toBe(584);
      const order = hints ? [hold, hints, level, stats] : [hold, level, stats];
      for (let i = 1; i < order.length; i++) {
        // One even gap between plaques: nothing stranded, nothing touching.
        expect(order[i].y - (order[i - 1].y + order[i - 1].h)).toBe(14);
      }
      expect(Boolean(hints)).toBe(lessons > 0);
      // No plaque is ever smaller than its contents were drawn for.
      expect(hold.h).toBeGreaterThanOrEqual(118);
      expect(level.h).toBeGreaterThanOrEqual(166);
      expect(stats.h).toBeGreaterThanOrEqual(112);
    }
  );
});
