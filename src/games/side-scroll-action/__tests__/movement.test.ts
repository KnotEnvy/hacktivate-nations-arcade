import { JUMP_BUFFER, STEP } from '../core/constants';
import { STAGES } from '../content';
import type { StageDef } from '../content/stageTypes';
import { moveBody, type Body } from '../sim/physics';
import { idleIntent, type Intent, type RunnerId, type World } from '../sim/types';
import { addZone } from '../sim/util';
import { createWorld, stepWorld } from '../sim/world';
import { hold, testLoadout } from '../testing/bots';

const act = (patch: Partial<Intent> = {}): Intent => ({ ...idleIntent(), ...patch });

const fresh = (runner: RunnerId = 'juno'): World => {
  const world = createWorld({ stage: 'yard', difficulty: 'standard', mode: 'campaign', loadout: testLoadout(runner), peaceful: true });
  hold(world, act(), 30);
  return world;
};

const apex = (heldSteps: number): number => {
  const world = fresh();
  const floor = world.player.y;
  let top = floor;
  for (let i = 0; i < 90; i++) {
    stepWorld(world, act({ jumpPressed: i === 0, jumpHeld: i < heldSteps }));
    top = Math.min(top, world.player.y);
  }
  return floor - top;
};

/** Walks the runner off the lip of the first pit and returns the world. */
const offTheEdge = (): World => {
  const world = fresh('holt');
  Object.assign(world.player, { x: 2245, safeX: 2245 });
  for (let i = 0; i < 120 && world.player.onGround; i++) stepWorld(world, act({ moveX: 1 }));
  expect(world.player.onGround).toBe(false);
  return world;
};

describe('movement', () => {
  it('jumps higher the longer the button is held', () => {
    expect(apex(60)).toBeGreaterThan(apex(4) + 30);
  });

  it('still jumps just after walking off a ledge, but not late', () => {
    const early = offTheEdge();
    hold(early, act({ moveX: 1 }), Math.round(0.06 / STEP));
    hold(early, act({ moveX: 1, jumpPressed: true, jumpHeld: true }), 2);
    expect(early.player.vy).toBeLessThan(0);

    const late = offTheEdge();
    hold(late, act({ moveX: 1 }), Math.round(0.2 / STEP));
    hold(late, act({ moveX: 1, jumpPressed: true, jumpHeld: true }), 2);
    expect(late.player.vy).toBeGreaterThan(0);
  });

  it('remembers a jump pressed just before landing', () => {
    const world = fresh('holt');
    Object.assign(world.player, { y: world.player.y - 120, onGround: false, vy: 0, coyote: 0 });
    const floor = 500;
    // Fall until the deck is closer than the buffer window.
    while (floor - world.player.y > world.player.vy * JUMP_BUFFER * 0.7 || world.player.vy <= 0) stepWorld(world, act());
    // Not held, or the Boilerman would glide instead of arriving in time.
    hold(world, act({ jumpPressed: true }), Math.round(JUMP_BUFFER / STEP));
    expect(world.player.vy).toBeLessThan(0);
  });

  it('slides round a clipped corner and bumps on a squarer one', () => {
    const block = { x: 100, y: 0, w: 100, h: 40, style: 'iron' as const };
    const stage: StageDef = { ...STAGES.yard, solids: [block], ledges: [], movers: [] };
    const rise = (x: number): Body => {
      const body: Body = { x, y: 92, vx: 0, vy: -600, w: 20, h: 50, onGround: false, groundId: null };
      moveBody(stage, fresh(), body, 0.01, { ignore: null, dashing: false });
      return body;
    };
    const clipped = rise(94); // 4 px under the lip
    expect(clipped.x).toBeLessThan(90);
    expect(clipped.vy).toBeLessThan(0);
    const square = rise(108); // 18 px under it
    expect(square.vy).toBe(0);
  });

  it('drops through a one-way ledge on down + jump', () => {
    const world = fresh();
    const ledge = STAGES.yard.ledges[0];
    Object.assign(world.player, { x: ledge.x + ledge.w / 2, y: ledge.y - 2, vy: 0 });
    hold(world, act(), 30);
    expect(world.player.y).toBe(ledge.y);
    hold(world, act({ aimY: 1, jumpPressed: true, jumpHeld: true }), 1);
    hold(world, act({ aimY: 1 }), 30);
    expect(world.player.y).toBeGreaterThan(ledge.y + 20);
  });

  it('cannot be hurt during a dash', () => {
    const hurtBy = (dash: boolean): number => {
      const world = createWorld({ stage: 'yard', difficulty: 'standard', mode: 'campaign', loadout: testLoadout('juno') });
      hold(world, act(), 30);
      const p = world.player;
      addZone(world, 'shock', p.x - 100, p.y - 60, 300, 60, 0, 0.1);
      hold(world, act({ dashPressed: dash }), 8);
      return p.maxHp - p.hp;
    };
    expect(hurtBy(false)).toBe(1);
    expect(hurtBy(true)).toBe(0);
  });
});

describe('dying', () => {
  it('returns to the checkpoint without keeping points that can be earned again', () => {
    const world = createWorld({ stage: 'yard', difficulty: 'rookie', mode: 'campaign', loadout: testLoadout('juno') });
    world.banked = 200;
    world.score = 900;
    world.player.hp = 0;
    world.player.dead = true;
    hold(world, act(), Math.round(1.3 / STEP));
    expect(world.player.dead).toBe(false);
    expect(world.score).toBe(200);
  });
});
