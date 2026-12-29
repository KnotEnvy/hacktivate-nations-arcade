// The first ten seconds: one narrow escape, taught and rewarded, and nothing
// earned by a ship left parked.

import { IDLE_PAYS_FOR, TapDodgeGame, READY_MIN_INPUT } from '../TapDodgeGame';
import { Coin } from '../entities/Coin';
import { Gem } from '../entities/Gem';
import type { Obstacle } from '../entities/Obstacle';
import { SHIP_HITBOX, Player } from '../entities/Player';
import type { ComboSystem } from '../systems/ComboSystem';
import { LESSON_WINDOW, Lesson } from '../systems/Lesson';
import { SHIP_Y, laneCenter } from '../systems/layout';
import { initGame } from '@/games/shared/gameTestHarness';

interface Internals {
  gameState: string;
  lives: number;
  runTime: number;
  score: number;
  pickups: number;
  player: Player;
  obstacles: Obstacle[];
  coins: Coin[];
  gems: Gem[];
  combo: ComboSystem;
  lesson: Lesson;
}

const DT = 1 / 60;

function rig() {
  const h = initGame(new TapDodgeGame());
  const g = h.game as unknown as Internals;
  const keys = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
    (c: string) => keys.has(c)
  );
  const frame = (n = 1) => {
    for (let i = 0; i < n; i++) h.game.update(DT);
  };
  const press = (code: string) => {
    keys.add(code);
    frame();
    keys.delete(code);
    frame();
  };
  frame(Math.ceil(READY_MIN_INPUT / DT) + 1);
  press('Space');
  expect(g.gameState).toBe('play');
  /** Road left between the lesson crate and the ship. */
  const ahead = () => {
    const b = g.lesson.crate!.hitbox();
    return SHIP_Y - SHIP_HITBOX / 2 - (b.y + b.h);
  };
  const until = (done: () => boolean, limit = 60 * 10) => {
    for (let i = 0; i < limit && !done(); i++) frame();
    expect(done()).toBe(true);
  };
  return { g, frame, press, ahead, until };
}

describe('the opening lesson', () => {
  it('sends one crate down the lane the ship is in, and nothing else', () => {
    const r = rig();
    expect(r.g.obstacles).toHaveLength(1);
    expect(r.g.obstacles[0].lane).toBe(r.g.player.lane);
    r.frame(90);
    expect(r.g.obstacles).toHaveLength(1);
  });

  it('says to wait, then to hop, and reaches the ship within 3s', () => {
    const r = rig();
    expect(r.g.lesson.cue(2, false)).toEqual({
      text: 'WAIT FOR IT',
      arrows: false,
    });
    r.until(() => r.ahead() <= LESSON_WINDOW, 60 * 3);
    expect(r.g.lesson.cue(2, false)).toEqual({ text: 'HOP NOW', arrows: true });
    expect(r.g.lesson.cue(2, true)!.text).toBe('TAP A SIDE NOW');
  });

  it('pays a late hop as a near miss and then opens the road', () => {
    const r = rig();
    r.until(() => r.ahead() <= LESSON_WINDOW - 30);
    const score = r.g.score;
    r.press('ArrowLeft');
    expect(r.g.combo.getNearMisses()).toBe(1);
    expect(r.g.score - score).toBeGreaterThanOrEqual(25);
    expect(r.g.lesson.cue(1, false)!.text).toContain('CLOSE');
    r.until(() => r.g.lesson.crate === null);
    r.frame(3);
    expect(r.g.obstacles.length).toBeGreaterThan(0);
    expect(r.g.lives).toBe(3);
  });

  it('shows one more after an early hop, in the lane the ship moved to', () => {
    const r = rig();
    const first = r.g.lesson.crate;
    r.press('ArrowLeft');
    expect(r.g.combo.getNearMisses()).toBe(0);
    r.until(() => r.g.lesson.crate !== first);
    expect(r.g.lesson.crate!.lane).toBe(1);
  });

  it('costs no hull, and stops after two', () => {
    const r = rig();
    const first = r.g.lesson.crate;
    r.until(() => r.g.lesson.crate !== first);
    expect(r.g.lives).toBe(3);
    r.until(() => r.g.lesson.crate === null);
    expect(r.g.lives).toBe(3);
    r.frame(3);
    expect(r.g.obstacles.length).toBeGreaterThan(0);
  });
});

describe('a parked ship', () => {
  /** A started run with the road empty. */
  function open() {
    const r = rig();
    r.g.obstacles.length = 0;
    r.g.lesson.reset();
    return r;
  }

  it('banks no coin or gem until it has moved', () => {
    const r = open();
    const score = r.g.score;
    r.g.coins.push(new Coin(laneCenter(2), SHIP_Y));
    r.g.gems.push(new Gem(laneCenter(2), SHIP_Y));
    r.frame();
    expect(r.g.pickups).toBe(0);
    expect(r.g.score - score).toBeLessThan(5);
  });

  it('banks after a hop, and stops again when the ship settles down', () => {
    const r = open();
    r.press('ArrowLeft');
    r.frame(20);
    r.g.coins.push(new Coin(laneCenter(1), SHIP_Y));
    r.frame();
    expect(r.g.pickups).toBe(1);

    r.frame(Math.ceil(IDLE_PAYS_FOR / DT));
    r.g.obstacles.length = 0;
    r.g.coins.push(new Coin(laneCenter(1), SHIP_Y));
    r.frame();
    expect(r.g.pickups).toBe(1);
  });

  it('counts a jump as moving', () => {
    const r = open();
    r.press('ArrowUp');
    r.g.coins.push(new Coin(laneCenter(2), SHIP_Y));
    r.frame();
    expect(r.g.pickups).toBe(1);
  });
});
