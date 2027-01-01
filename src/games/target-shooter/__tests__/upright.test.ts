// The upright phone: a taller canvas changes the picture and where things are
// touched, never the run.

import { TextEncoder } from 'util';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { drillById } from '../content/booths';
import { definition } from '../definition';
import { stageFor, thumbButtons } from '../render/layout';
import { TargetShooterGame } from '../TargetShooterGame';
import { TOUCH_LIFT } from '../ui/playScreen';

// jsdom has no TextEncoder, which the save helper needs.
Object.assign(global, { TextEncoder });

/** Every canvas height the shell hands out without a touch pad. */
const TALL = Array.from({ length: 24 }, (_, i) => 1200 + i * 20).filter(
  h => h <= 1650
);

interface Rect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Inside {
  menu: { widgets: Rect[] };
  show: {
    score: number;
    run: {
      time: number;
      hits: number;
      aim: { x: number; y: number };
      rifle: { shells: number; inMag: number; reload: unknown };
    };
  };
}
const inside = (game: TargetShooterGame) => game.screen as unknown as Inside;

const drill = (id: string) => ({ mode: 'drill' as const, def: drillById(id)! });

const setup = (height = 600) => {
  const game = new TargetShooterGame();
  const h = initGame(game);
  game.resize(800, height);
  const held = new Set<string>();
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  step(h, 2);
  return { game, h, held, input };
};

const finger = (h: Harness, at: { x: number; y: number } | null, n = 2) => {
  (h.services.input.getTouches as jest.Mock).mockReturnValue(
    at ? [{ id: 1, ...at }] : []
  );
  step(h, n);
};

const tap = (h: Harness, x: number, y: number) => {
  finger(h, { x, y });
  finger(h, null);
};

/** Where a booth point lands on a canvas of this height. */
const on = (height: number, x: number, y: number) => {
  const { s, ox, oy } = stageFor(height);
  return { x: x * s + ox, y: y * s + oy };
};

beforeEach(() => {
  jest.spyOn(Math, 'random').mockReturnValue(0.4242);
});
afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

describe('the upright layout', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
    expect(definition.showsScore).toBe(true);
  });

  it('leaves the 4:3 view alone', () => {
    expect(stageFor(600)).toMatchObject({ tall: false, s: 1, ox: 0, oy: 0 });
  });

  it('keeps every rail in view, with thumb buttons clear of the booth', () => {
    for (const height of TALL) {
      const stage = stageFor(height);
      expect(on(height, 56, 0).x).toBeGreaterThanOrEqual(0);
      expect(on(height, 744, 0).x).toBeLessThanOrEqual(800);
      const counter = on(height, 400, 486).y;
      for (const b of Object.values(thumbButtons(stage))) {
        expect(b.r * 2).toBeGreaterThanOrEqual(110);
        expect(b.y - b.r).toBeGreaterThan(counter);
        expect(b.y + b.r).toBeLessThanOrEqual(height);
        expect(b.x - b.r).toBeGreaterThanOrEqual(0);
        expect(b.x + b.r).toBeLessThanOrEqual(800);
      }
    }
  });
});

describe('touch on the tall canvas', () => {
  it('floats the sights above the thumb, through the same view', () => {
    for (const height of [1200, 1540]) {
      const { game, h } = setup(height);
      game.play(drill('warm-up'));
      step(h, 5);
      finger(h, on(height, 300, 260 + TOUCH_LIFT), 3);
      const { aim } = inside(game).show.run;
      expect(aim.x).toBeCloseTo(300, 0);
      expect(aim.y).toBeCloseTo(260, 0);
    }
  });

  it('reloads from the RELOAD button in the corner', () => {
    const { game, h } = setup(1540);
    game.play(drill('warm-up'));
    step(h, 30);
    tap(h, ...(Object.values(on(1540, 300, 400)) as [number, number]));
    step(h, 40);
    const { rifle } = inside(game).show.run;
    expect(rifle.inMag).toBeLessThan(6);
    const { load } = thumbButtons(stageFor(1540));
    finger(h, { x: load.x, y: load.y });
    expect(rifle.reload).toBeTruthy();
  });

  it('names only touches to a player who touches, from the title to a dry gun', () => {
    // A phone says so before it is touched, which is what the title reads.
    const media = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('coarse'),
    })) as typeof window.matchMedia;
    const { game, h } = setup(1540);
    window.matchMedia = media;
    const words = () =>
      jest.mocked(h.ctx.fillText).mock.calls.map(c => String(c[0]));
    const seen = new Set<string>();
    const look = () => {
      jest.mocked(h.ctx.fillText).mockClear();
      game.render(h.ctx);
      words().forEach(w => seen.add(w));
    };
    look();
    game.play(drill('warm-up'));
    for (let shot = 0; shot < 30; shot++) {
      const at = on(1540, 150 + ((shot * 137) % 500), 200 + (shot % 3) * 110);
      finger(h, at);
      look();
      finger(h, null, 30);
      look();
    }
    const said = [...seen].join(' | ');
    expect(said).toContain('RELOAD');
    expect(said).toContain('STEADY');
    expect(said).not.toMatch(/click|\bpress\b|\bshift\b|\bspace\b|arrows|\bR\b/i);
  });

  it('rings the bell where it is drawn', () => {
    const { game, h } = setup(1540);
    const bell = on(1540, 400, 318);
    // A direct tap on the bell counts, wherever the sights float.
    step(h, 30);
    tap(h, bell.x, bell.y);
    step(h, 90);
    expect(game.gameState).not.toBe('title');
  });

  it('opens a booth from its row', () => {
    const { game, h } = setup(1340);
    game.toMap();
    step(h, 2);
    const row = inside(game).menu.widgets.find(w => w.id === 'booth0')!;
    tap(h, row.x + row.w / 2, row.y + row.h / 2);
    expect(game.gameState).toBe('booth');
  });
});

describe('tall menus', () => {
  const screens: Array<[string, (game: TargetShooterGame) => void]> = [
    ['map', g => g.toMap()],
    ['booth', g => g.toBooth(0)],
    ['intro', g => g.toIntro(drill('warm-up'))],
    ['bench', g => g.toBench(() => g.toMap())],
    ['options', g => g.toOptions()],
    [
      'results',
      g => {
        g.play(drill('warm-up'));
        const { show } = g.screen as unknown as {
          show: Parameters<TargetShooterGame['finish']>[0];
        };
        g.finish(show, drill('warm-up'));
      },
    ],
  ];

  it.each(screens)('%s: buttons fit, are big, and never overlap', (_, open) => {
    for (const height of [1200, 1340, 1540, 1640]) {
      const { game, h } = setup(height);
      open(game);
      step(h, 2);
      const widgets = inside(game).menu.widgets;
      expect(widgets.length).toBeGreaterThan(0);
      widgets.forEach((a, i) => {
        expect(a.h).toBeGreaterThanOrEqual(108);
        expect(a.w).toBeGreaterThanOrEqual(110);
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(800);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y + a.h).toBeLessThanOrEqual(height);
        for (const b of widgets.slice(i + 1)) {
          const apart =
            a.x + a.w <= b.x ||
            b.x + b.w <= a.x ||
            a.y + a.h <= b.y ||
            b.y + b.h <= a.y;
          expect([a.id, b.id, apart]).toEqual([a.id, b.id, true]);
        }
      });
    }
  });

  it('lays itself out again when the phone turns', () => {
    const { game, h } = setup(600);
    game.toBooth(0);
    step(h, 2);
    const first = () => ({ ...inside(game).menu.widgets[0] });
    const wide = first();
    game.resize(800, 1540);
    step(h, 2);
    expect(first().w).toBeGreaterThan(wide.w);
    game.resize(800, 600);
    step(h, 2);
    expect(first()).toMatchObject({ x: wide.x, y: wide.y, w: wide.w });
  });
});

describe('turning the phone mid-run', () => {
  const play = (heights: number[]) => {
    const { game, h, held } = setup(600);
    game.play(drill('duck-parade'));
    const screen = game.screen;
    for (let i = 0; i < 360; i++) {
      if (i % 60 === 0) game.resize(800, heights[(i / 60) % heights.length]);
      held.clear();
      held.add(i % 120 < 60 ? 'ArrowLeft' : 'ArrowRight');
      if (i % 20 === 0) held.add('Space');
      step(h, 1);
    }
    // The same screen with the same rifle, never a fresh start.
    expect(game.screen).toBe(screen);
    const { score, run } = inside(game).show;
    return {
      score,
      time: run.time,
      hits: run.hits,
      aim: { ...run.aim },
      shells: run.rifle.shells,
    };
  };

  it('keeps the run exactly as it was', () => {
    const still = play([600]);
    const turned = play([600, 1540, 1200, 600, 1340, 600]);
    expect(turned).toEqual(still);
    expect(still.time).toBeGreaterThan(5);
    expect(still.shells).toBeLessThan(60);
  });
});

describe('words', () => {
  /** What one frame wrote, and how big. */
  const written = (game: TargetShooterGame, h: Harness) => {
    const fill = h.ctx.fillText as jest.Mock;
    const out: Array<{ value: string; size: number }> = [];
    fill.mockClear();
    fill.mockImplementation((value: unknown) => {
      const size = /(\d+(?:\.\d+)?)px/.exec(h.ctx.font)?.[1];
      out.push({ value: String(value), size: Number(size) });
    });
    game.render(h.ctx);
    return out;
  };

  it('closes the night in letters a shrunken picture can still show', () => {
    for (const height of [600, 1340]) {
      const { game, h } = setup(height);
      game.toMap();
      step(h, 2);
      game.closeUp();
      const all = written(game, h);
      const from = all.findIndex(w => w.value === 'CLOSING TIME');
      expect(from).toBeGreaterThan(-1);
      for (const w of all.slice(from)) expect(w.size).toBeGreaterThanOrEqual(42);
    }
  });

  it('says its advice once, then gets out of the way', () => {
    const { game, h } = setup(1340);
    game.play(drill('duck-parade'));
    step(h, 60);
    const tip = drillById('duck-parade')!.tip!;
    expect(written(game, h).map(w => w.value)).toContain(tip);
    step(h, 60 * 5);
    expect(written(game, h).map(w => w.value)).not.toContain(tip);
  });
});
