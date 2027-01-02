// The upright phone: each hole turned a quarter and drawn large, with the same
// ball, the same putts and presses that land where the buttons are seen.

import { initGame, step } from '@/games/shared/gameTestHarness';
import { HOLES } from '../content/holes';
import { definition } from '../definition';
import { MiniGolfGame } from '../MiniGolfGame';
import { boxesFor, signHeight } from '../render/tallUi';
import { TALL_HUD, VIEW_W, WIDE_VIEW, deckHeight, viewFor } from '../render/view';
import { SOLUTIONS } from '../testing/solutions';

const HEIGHTS = [1200, 1240, 1400, 1580, 1650];

interface Inside {
  state: string;
  angle: number;
  power: number;
  strokes: number;
  card: number[];
  ball: { x: number; y: number; vx: number; vy: number };
  putt(): void;
}

function start(height = 600) {
  const game = new MiniGolfGame();
  const h = initGame(game);
  h.canvas.height = height;
  let fingers: Array<{ id: number; x: number; y: number }> = [];
  (h.services.input.getTouches as jest.Mock).mockImplementation(() => fingers);
  step(h, 2);
  const inside = game as unknown as Inside;
  const press = (x: number, y: number) => {
    fingers = [{ id: 1, x, y }];
    step(h, 2);
    fingers = [];
    step(h, 2);
  };
  const drag = (from: [number, number], to: [number, number], release = true) => {
    fingers = [{ id: 1, x: from[0], y: from[1] }];
    step(h, 2);
    fingers = [{ id: 1, x: to[0], y: to[1] }];
    step(h, 2);
    if (!release) return;
    fingers = [];
    step(h, 1);
  };
  const teeOff = () => {
    const box = boxesFor(viewFor(HOLES[0], h.canvas.height)).teeOff;
    press(box.x + box.w / 2, box.y + box.h / 2);
  };
  return { h, inside, press, drag, teeOff };
}

describe('a hole laid out on an upright phone', () => {
  it('declares itself upright and leaves the wide table as it was', () => {
    expect(definition.upright).toBe(true);
    expect(viewFor(HOLES[0], 600)).toBe(WIDE_VIEW);
  });

  it.each(HEIGHTS)('keeps every hole on screen between the signs and the deck at %i', height => {
    for (const hole of HOLES) {
      const view = viewFor(hole, height);
      const points = hole.greens.flat().map(v => view.at(v.x, v.y));
      for (const p of points) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(VIEW_W);
        expect(p.y).toBeGreaterThan(TALL_HUD);
        expect(p.y).toBeLessThan(height - deckHeight(height));
      }
      // Never smaller than on the wide table, and it fills one way or the other.
      expect(view.s).toBeGreaterThan(1);
      const across = Math.max(...points.map(p => p.x)) - Math.min(...points.map(p => p.x));
      const down = Math.max(...points.map(p => p.y)) - Math.min(...points.map(p => p.y));
      const room = height - deckHeight(height) - TALL_HUD;
      expect(view.s >= 1.85 || across > VIEW_W * 0.85 || down > room * 0.85).toBe(true);
    }
  });

  it('turns a quarter: course right is screen up, and back again', () => {
    const view = viewFor(HOLES[0], 1580);
    const a = view.at(200, 300);
    expect(view.at(300, 300).y).toBeLessThan(a.y);
    expect(view.at(200, 400).x).toBeGreaterThan(a.x);
    const back = view.from(a.x, a.y);
    expect(back.x).toBeCloseTo(200);
    expect(back.y).toBeCloseTo(300);
  });

  it.each(HEIGHTS)('keeps the buttons big, apart and on the picture at %i', height => {
    const boxes = boxesFor(viewFor(HOLES[0], height));
    const all = [boxes.hudCard, boxes.teeOff, boxes.cardNext, boxes.finish, ...boxes.skins];
    for (const b of all) {
      // 110 canvas units are a 44px button on a 320px screen.
      expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(110);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(VIEW_W);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.h).toBeLessThanOrEqual(height);
    }
    for (let i = 1; i < boxes.skins.length; i++) {
      expect(boxes.skins[i].x).toBeGreaterThanOrEqual(boxes.skins[i - 1].x + boxes.skins[i - 1].w);
    }
  });

  it('opens a hole without its sign on the cup', () => {
    for (const hole of HOLES) {
      const view = viewFor(hole, 1580);
      const cup = view.at(hole.cup.x, hole.cup.y).y;
      const tee = view.at(hole.tee.x, hole.tee.y).y;
      expect(Math.abs(signHeight(view, [cup, tee]) - cup)).toBeGreaterThan(110);
    }
  });

  it.each([1240, 1580])('writes nothing smaller than a 320px screen can read at %i', height => {
    const { h, inside, teeOff } = start(height);
    const ctx = h.canvas.getContext('2d') as unknown as { font: string; fillText: unknown };
    const written: Array<[string, number]> = [];
    ctx.fillText = jest.fn((words: string) => {
      // The initial stamped on a medal sits beside a number that says the same.
      if (!/^[GSB]$/.test(words)) written.push([words, Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1])]);
    });
    const smallest = () => {
      written.length = 0;
      h.game.render(ctx as unknown as CanvasRenderingContext2D);
      expect(written.length).toBeGreaterThan(5);
      return Math.min(...written.map(w => w[1]));
    };
    const game = inside as unknown as {
      card: number[];
      peeking: boolean;
      loadHole(i: number): void;
      finishRound(): void;
      setState(s: string): void;
    };
    // 28 units are 11px on a 320px screen.
    expect(smallest()).toBeGreaterThanOrEqual(28);
    teeOff();
    expect(inside.state).toBe('aim');
    expect(smallest()).toBeGreaterThanOrEqual(28);
    game.peeking = true;
    expect(smallest()).toBeGreaterThanOrEqual(28);
    game.peeking = false;
    // Behind the results the picture is smaller still, so 42.
    game.loadHole(8);
    game.card = [1, 3, 2, 3, 2, 4, 5, 4, 4];
    game.finishRound();
    written.length = 0;
    (h.game as unknown as { onRenderEnded(c: unknown): void }).onRenderEnded(ctx);
    expect(Math.min(...written.map(w => w[1]))).toBeGreaterThanOrEqual(42);
  });
});

describe('the same game either way up', () => {
  it('rolls a solved line to the same place on both tables', () => {
    const ends = [600, 1580].map(height => {
      const { h, inside, teeOff } = start(height);
      teeOff();
      const shot = SOLUTIONS[1][0];
      inside.card = [];
      (inside as unknown as { loadHole(i: number): void; setState(s: string): void; holeTime: number }).loadHole(1);
      (inside as unknown as { holeTime: number }).holeTime = shot.wait;
      inside.angle = (shot.angle * Math.PI) / 180;
      inside.power = shot.power / 100;
      inside.putt();
      step(h, 240);
      return { x: inside.ball.x, y: inside.ball.y, state: inside.state, strokes: inside.strokes };
    });
    expect(ends[1]).toEqual(ends[0]);
  });

  it('sends the ball away from the pull, as seen', () => {
    const { inside, drag, teeOff } = start(1580);
    teeOff();
    const view = viewFor(HOLES[0], 1580);
    const tee = view.at(HOLES[0].tee.x, HOLES[0].tee.y);
    // Pull straight down the screen: the ball goes up it, along the course's +x.
    drag([tee.x, tee.y], [tee.x, tee.y + 300], false);
    expect(inside.angle).toBeCloseTo(0);
    expect(inside.power).toBe(1);
    // Pull to the left: the ball goes right, down the course's +y.
    drag([tee.x, tee.y], [tee.x - 200, tee.y], false);
    expect(inside.angle).toBeCloseTo(Math.PI / 2);
  });

  it('makes the same putt from the same strength of pull', () => {
    // Six tenths of full, on each table's own pull lengths.
    const share = 0.56 / 0.96;
    const ends = [600, 1580].map(height => {
      const { h, inside, drag, teeOff } = start(height);
      teeOff();
      const tee = viewFor(HOLES[0], height).at(HOLES[0].tee.x, HOLES[0].tee.y);
      // Back from the cup: to the left on the wide table, downward upright.
      const to: [number, number] =
        height > 600 ? [tee.x, tee.y + 22 + share * 230] : [tee.x - 14 - share * 170, tee.y];
      drag([tee.x, tee.y], to);
      expect(inside.state).toBe('roll');
      expect(inside.angle).toBeCloseTo(0);
      expect(inside.power).toBeCloseTo(0.6);
      step(h, 400);
      return [Math.round(inside.ball.x), Math.round(inside.ball.y), inside.strokes];
    });
    expect(ends[1]).toEqual(ends[0]);
  });

  it('keeps the run when the phone turns, dropping a half-made pull', () => {
    const { h, inside, drag, teeOff } = start(1580);
    teeOff();
    const view = viewFor(HOLES[0], 1580);
    const tee = view.at(HOLES[0].tee.x, HOLES[0].tee.y);
    const before = { angle: inside.angle, power: inside.power };
    drag([tee.x, tee.y], [tee.x + 90, tee.y + 150], false);
    expect(inside.power).not.toBe(before.power);
    h.canvas.height = 600;
    step(h, 1);
    expect(inside.state).toBe('aim');
    expect(inside.strokes).toBe(0);
    expect({ angle: inside.angle, power: inside.power }).toEqual(before);
  });

  it('opens the scorecard from the upright Card button', () => {
    const { inside, press, teeOff } = start(1580);
    teeOff();
    const card = boxesFor(viewFor(HOLES[0], 1580)).hudCard;
    press(card.x + card.w / 2, card.y + card.h / 2);
    expect((inside as unknown as { peeking: boolean }).peeking).toBe(true);
  });
});
