// A two-fighter bench for combat tests: scripted intents, no AI, no hazards.

import { emptyIntent, type Intent, type SimEvent } from '../sim/types';
import { STEP } from '../sim/tuning';
import { addFighter, createWorld, stepWorld } from '../sim/world';
import { startMove } from '../sim/fighter';
import { KITS } from '../content/fighters';
import type { KindId } from '../sim/types';

export function duel(
  kind: KindId = 'vela',
  foeKind: KindId = 'vela',
  gap = 46
) {
  const world = createWorld({
    arena: 'ring',
    difficulty: 'gladiator',
    seed: 7,
    hazards: false,
  });
  const me = addFighter(world, {
    kind,
    name: 'Me',
    x: 0,
    y: 0,
    isPlayer: true,
  });
  const foe = addFighter(world, { kind: foeKind, name: 'Foe', x: gap, y: 0 });
  me.face = 0;
  foe.face = Math.PI;
  const events: SimEvent[] = [];

  const step = (intent: Partial<Intent> = {}, frames = 1) => {
    for (let i = 0; i < frames; i++) {
      stepWorld(world, { ...emptyIntent(), ...intent }, STEP);
      events.push(...world.events);
      world.events.length = 0;
    }
  };
  /** Steps until `done`, returning the frames it took (or -1). */
  const until = (done: () => boolean, intent: Partial<Intent> = {}) => {
    for (let i = 1; i <= 600; i++) {
      step(intent);
      if (done()) return i;
    }
    return -1;
  };
  const foeSwings = (heavy = false) =>
    startMove(
      world,
      foe,
      heavy ? KITS[foe.kind].heavy : KITS[foe.kind].lights[0]
    );
  const count = (t: SimEvent['t']) => events.filter(e => e.t === t).length;

  return { world, me, foe, events, step, until, foeSwings, count };
}
