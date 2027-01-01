import { createRng } from '@/games/shared/fx/juice';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { AsteroidsGame } from '../AsteroidsGame';
import { UPGRADES } from '../data/upgrades';
import { CYCLE } from '../data/waves';
import { definition } from '../definition';
import type { Align, Beam } from '../render/beam';
import { drawBanner, drawHints, drawHud } from '../render/hud';
import { layoutFor, TALL_READOUTS, toScreen } from '../render/layout';
import { drawEnd, drawRefit } from '../render/screens';
import { textWidth } from '../render/vectorFont';
import { World } from '../sim/world';
import { cardsFor } from '../ui/layout';

/** Every canvas height the shell hands out under a touch pad. */
const TALL = Array.from({ length: 43 }, (_, i) => 800 + i * 20);

const world = (seed = 3): World => {
  const w = new World(createRng(seed));
  w.reset();
  return w;
};

interface Written {
  text: string;
  size: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A beam that only remembers what it was asked to letter. */
function lettering(): { beam: Beam; written: Written[] } {
  const written: Written[] = [];
  const beam = {
    text(
      text: string,
      x: number,
      y: number,
      size: number,
      _color: string,
      align: Align = 'center'
    ) {
      const w = textWidth(text, size);
      const left =
        align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      written.push({
        text,
        size,
        left,
        right: left + w,
        top: y - size / 2,
        bottom: y + size / 2,
      });
    },
    line: () => {},
    fill: () => {},
    shape: () => {},
    circle: () => {},
    ctx: { save: () => {}, restore: () => {}, fillRect: () => {} },
  } as unknown as Beam;
  return { beam, written };
}

const onCanvas = (written: Written[], height: number) => {
  for (const t of written) {
    expect([t.text, t.left >= 0, t.right <= 800]).toEqual([t.text, true, true]);
    expect([t.text, t.top >= 0, t.bottom <= height]).toEqual([
      t.text,
      true,
      true,
    ]);
  }
};

const overlaps = (a: Written, b: Written) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const apart = (written: Written[]) => {
  for (let i = 0; i < written.length; i++) {
    for (let j = i + 1; j < written.length; j++) {
      const [a, b] = [written[i], written[j]];
      expect([a.text, b.text, overlaps(a, b)]).toEqual([a.text, b.text, false]);
    }
  }
};

describe('the tall layout', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it('keeps the readouts off the field on a 4:3 picture too', () => {
    const wide = layoutFor(600);
    expect(wide).toMatchObject({ tall: false, turned: false });
    expect(wide.scale).toBeGreaterThan(0.85);
    expect(toScreen(wide, 0, 0)).toEqual({ x: wide.field.x, y: wide.top.h });
    expect(toScreen(wide, 800, 600).y).toBeCloseTo(600 - wide.bottom.h);
    for (const touch of [false, true]) {
      const w = world();
      w.wave = 13;
      w.score = 9_999_999;
      w.lives = 5;
      w.ship.shield = w.ship.spread = w.ship.rapid = 8;
      for (const combo of [0, 24]) {
        w.combo = combo;
        const { beam, written } = lettering();
        drawHud(beam, w, touch, true, wide);
        onCanvas(written, 600);
        apart(written);
        for (const t of written) {
          const clear = t.bottom <= wide.top.h || t.top >= wide.bottom.y;
          expect([t.text, clear]).toEqual([t.text, true]);
        }
      }
    }
  });

  it('keeps the whole field on the canvas, never smaller than before', () => {
    for (const height of TALL) {
      const l = layoutFor(height);
      expect(l.scale).toBeGreaterThanOrEqual(1);
      expect(l.field.x).toBeGreaterThanOrEqual(0);
      expect(l.field.x + l.field.w).toBeLessThanOrEqual(800);
      expect(l.top.h + l.field.h + l.bottom.h).toBe(height);
      expect(l.top.h + l.bottom.h).toBeGreaterThanOrEqual(TALL_READOUTS);
      for (const [x, y] of [
        [0, 0],
        [800, 0],
        [0, 600],
        [800, 600],
      ]) {
        const at = toScreen(l, x, y);
        expect(at.x).toBeGreaterThanOrEqual(l.field.x - 1);
        expect(at.x).toBeLessThanOrEqual(l.field.x + l.field.w + 1);
        expect(at.y).toBeGreaterThanOrEqual(l.field.y - 1);
        expect(at.y).toBeLessThanOrEqual(l.field.y + l.field.h + 1);
      }
    }
  });

  it('stands the field on end where that makes it bigger', () => {
    // a 390x844 phone
    const tall = layoutFor(1320);
    expect(tall.turned).toBe(true);
    expect(tall.scale).toBeCloseTo(4 / 3);
    expect(tall.field).toMatchObject({ x: 0, w: 800 });
    // the field's left edge is at the top of the phone
    expect(toScreen(tall, 0, 600)).toEqual({ x: 0, y: tall.field.y });
    // a 320x568 phone has nothing to gain from it
    expect(layoutFor(880).turned).toBe(false);
  });
});

describe('the rules on a tall canvas', () => {
  const play = (height: number) => {
    const h = initGame(new AsteroidsGame({ seed: 11 }));
    h.game.resize?.(800, height);
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (key: string) => key === 'Space' || key === 'ArrowLeft'
    );
    return h;
  };
  const inside = (h: Harness) => (h.game as unknown as { world: World }).world;
  const picture = (w: World) => ({
    score: w.score,
    pickups: w.pickups,
    wave: w.wave,
    lives: w.lives,
    ship: [w.ship.x, w.ship.y, w.ship.angle],
    rocks: w.rocks.map(r => [r.x, r.y, r.vx, r.vy]),
    shots: w.shots.map(s => [s.x, s.y]),
  });

  it('plays the same run, so every rock gives the same time to react', () => {
    const wide = play(600);
    const tall = play(1320);
    // well past the opening briefing, with rocks in flight and shots landing
    step(wide, 900);
    step(tall, 900);
    expect(inside(wide).rocks.length).toBeGreaterThan(0);
    expect(picture(inside(tall))).toEqual(picture(inside(wide)));
    expect(tall.game.getScore?.()).toEqual(wide.game.getScore?.());
  });

  it('keeps the run when the phone turns, and waits a second', () => {
    const h = play(1320);
    step(h, 600);
    const before = picture(inside(h));
    h.game.resize?.(800, 600);
    step(h, 50);
    expect(picture(inside(h))).toEqual(before);
    step(h, 30);
    expect(picture(inside(h))).not.toEqual(before);
  });

  it('does not wait when only the height settles', () => {
    const h = play(1320);
    step(h, 600);
    const before = picture(inside(h));
    h.game.resize?.(800, 1280);
    step(h, 2);
    expect(picture(inside(h))).not.toEqual(before);
  });
});

describe('what a phone reads', () => {
  const busy = () => {
    const w = world();
    w.wave = 13;
    w.score = 1_234_567;
    w.lives = 5;
    w.combo = 24;
    w.comboClock = 2;
    w.ship.shield = w.ship.spread = w.ship.rapid = 8;
    w.ship.warpClock = 3;
    return w;
  };

  it('letters the readouts large and apart from one another', () => {
    for (const height of TALL) {
      const { beam, written } = lettering();
      drawHud(beam, busy(), true, true, layoutFor(height));
      for (const t of written) expect(t.size).toBeGreaterThanOrEqual(26);
      onCanvas(written, height);
      apart(written);
    }
  });

  it('fits every announcement and hint', () => {
    const none = { turned: false, thrust: false, fired: false, warped: false };
    for (const height of [800, 1320, 1650]) {
      for (let wave = 1; wave <= CYCLE.length * 2; wave++) {
        const w = world();
        w.wave = wave;
        w.briefing = 5;
        const { beam, written } = lettering();
        drawBanner(beam, w, layoutFor(height));
        if (wave === 1) {
          drawHints(beam, w, true, false, none, layoutFor(height));
        }
        for (const t of written) expect(t.size).toBeGreaterThanOrEqual(26);
        onCanvas(written, height);
        apart(written);
      }
    }
  });

  it('stacks refit cards a thumb can hit, with every card lettered large', () => {
    for (const height of TALL) {
      const cards = cardsFor(height);
      cards.forEach((card, i) => {
        // 44 CSS px on a 320 px phone
        expect(card.h).toBeGreaterThanOrEqual(110);
        expect(card.y + card.h).toBeLessThanOrEqual(height);
        if (i) expect(card.y).toBeGreaterThan(cards[i - 1].y + cards[i - 1].h);
      });
    }
    for (let i = 0; i < UPGRADES.length; i += 3) {
      const w = world();
      w.offers = UPGRADES.slice(i, i + 3).map(u => u.id);
      for (const height of [800, 1320]) {
        const { beam, written } = lettering();
        drawRefit(beam, w, 0, true, true, layoutFor(height));
        for (const t of written) expect(t.size).toBeGreaterThanOrEqual(28);
        onCanvas(written, height);
        apart(written);
      }
    }
  });

  it('letters the finished run at 42 units, as the shell shrinks it', () => {
    const w = busy();
    w.cause = 'SAUCER FIRE';
    w.totals.rocks = 9999;
    for (const height of [800, 1320, 1650]) {
      const { beam, written } = lettering();
      drawEnd(beam, w, false, layoutFor(height));
      for (const t of written) expect(t.size).toBeGreaterThanOrEqual(42);
      onCanvas(written, height);
      apart(written);
    }
  });

  it('turns a tapped card into that refit', () => {
    const h = initGame(new AsteroidsGame({ seed: 5 }));
    h.game.resize?.(800, 1320);
    const game = h.game as unknown as { world: World };
    step(h, 2);
    game.world.phase = 'upgrade';
    game.world.offers = ['coils', 'twin', 'magnet'];
    step(h, 60);
    const card = cardsFor(1320)[2];
    const at = { x: card.x + card.w / 2, y: card.y + card.h / 2 };
    const input = h.services.input;
    (input.getMousePosition as jest.Mock).mockReturnValue(at);
    (input.isMousePressed as jest.Mock).mockReturnValue(true);
    (input.isMouseDown as jest.Mock).mockReturnValue(true);
    step(h, 2);
    (input.isMousePressed as jest.Mock).mockReturnValue(false);
    (input.isMouseDown as jest.Mock).mockReturnValue(false);
    step(h, 2);
    expect(game.world.upgrades.magnet).toBe(1);
    expect(game.world.wave).toBe(2);
  });
});
