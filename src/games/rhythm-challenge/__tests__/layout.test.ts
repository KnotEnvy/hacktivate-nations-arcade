/**
 * The upright page: shapes are in sight exactly as long, thumbs on the taller
 * pads score the same as on the 4:3 page, even when the phone turns mid-song,
 * and every button is big enough for a finger.
 */
import { SONGS } from '../content/songs';
import { definition } from '../definition';
import { laneLayout, scrollSpeed, travelStretch } from '../render/highway';
import type { Route } from '../screens/app';
import type { Control } from '../screens/ui';
import { newTally } from '../systems/score';
import { chartOf, Stage } from '../testing/stage';

/** The shortest and tallest canvases the shell makes, and some between. */
const HEIGHTS = [1200, 1260, 1360, 1540, 1580, 1650];
const HABIT = 0.08;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    'hna-rhythm-device',
    JSON.stringify({ inputOffset: HABIT, calibrated: true })
  );
});

describe('the upright highway', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it.each(HEIGHTS)('keeps a shape in sight as long on %i', height => {
    const wide = laneLayout(true);
    const tall = laneLayout(true, height);
    // From the first edge of a shape showing to its reaching the line.
    const sight = (layout: typeof wide, setting: number) =>
      (layout.receptorY - layout.top + 27 * layout.zoom) /
      (scrollSpeed(setting) * travelStretch(layout));
    for (let setting = 1; setting <= 10; setting++) {
      expect(sight(tall, setting)).toBeCloseTo(sight(wide, setting), 10);
    }
    // Full width, the line above the pads, and no strip left unused.
    expect(tall.x + tall.w * 4).toBeGreaterThanOrEqual(780);
    expect(tall.receptorY).toBeLessThan(height - 230);
    expect(tall.receptorY - tall.top).toBeGreaterThan(height * 0.55);
  });

  /** The first song with thumbs, `late` seconds behind, turning if asked. */
  function play(height: (second: number) => number, late: number) {
    localStorage.clear();
    localStorage.setItem(
      'hna-rhythm-device',
      JSON.stringify({ inputOffset: HABIT, calibrated: true })
    );
    const stage = new Stage();
    stage.thumbs = true;
    stage.canvas.height = height(0);
    const chart = chartOf('paper-lantern', 'easy');
    stage.press('Enter');
    const origin = stage.clicks[0] + 4 * chart.beat;
    stage.perform(chart.notes, origin, HABIT + late);
    for (let second = 0; second < chart.timeline.end + 6; second++) {
      stage.canvas.height = height(second);
      stage.run(1, stage.jitter);
    }
    const score = stage.game.getScore();
    stage.game.destroy();
    return score;
  }

  it('scores the same thumbs the same, upright and turning mid-song', () => {
    const wide = play(() => 600, 0) as unknown as Record<string, number>;
    expect(wide.score).toBeGreaterThan(9500);
    expect(wide.rc_all_perfects).toBe(1);
    for (const height of [1200, 1580, 1650]) {
      expect(play(() => height, 0)).toEqual(wide);
    }
    const turning = (second: number) =>
      [600, 1580, 1200][Math.floor(second / 9) % 3];
    expect(play(turning, 0)).toEqual(wide);
  });

  it('judges a late player the same upright', () => {
    const wide = play(() => 600, 0.07) as unknown as Record<string, number>;
    expect(wide.rc_all_perfects).toBe(0);
    expect(play(() => 1580, 0.07)).toEqual(wide);
  });
});

interface Inside {
  app: { go(route: Route): void };
  screen: { menu: { controls: Control[] } };
}

describe('the upright menus', () => {
  const routes: Route[] = [
    { name: 'title' },
    { name: 'songs', mode: 'play' },
    { name: 'songs', mode: 'practice' },
    { name: 'tour' },
    ...SONGS.map((s): Route => ({ name: 'practice', songId: s.id })),
    { name: 'options' },
    { name: 'calibrate', from: 'title' },
    {
      name: 'results',
      outcome: {
        spec: { kind: 'song', songId: 'paper-lantern', difficulty: 'easy' },
        tally: newTally(),
        failed: false,
        progress: 1,
        blocks: 0,
      },
      reward: { newBest: true, fans: 12, unlocked: ['New paper: Sunset'] },
    },
  ];

  it.each([1200, 1650])('are finger sized and clear of each other on %i', H => {
    const stage = new Stage();
    stage.canvas.height = H;
    const game = stage.game as unknown as Inside;
    for (const route of routes) {
      game.app.go(route);
      stage.run(0.05);
      stage.game.render(stage.ctx);
      const controls = game.screen.menu.controls;
      expect(controls.length).toBeGreaterThan(0);
      controls.forEach((a, i) => {
        // 44 css px where 800 units are 320.
        expect([route.name, a.id, Math.min(a.w, a.h) >= 110]).toEqual([
          route.name,
          a.id,
          true,
        ]);
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(800);
        expect(a.y + a.h).toBeLessThanOrEqual(H);
        for (const b of controls.slice(i + 1)) {
          const apart =
            a.x + a.w <= b.x ||
            b.x + b.w <= a.x ||
            a.y + a.h <= b.y ||
            b.y + b.h <= a.y;
          expect([route.name, a.id, b.id, apart]).toEqual([
            route.name,
            a.id,
            b.id,
            true,
          ]);
        }
      });
    }
    stage.game.destroy();
  });
});
