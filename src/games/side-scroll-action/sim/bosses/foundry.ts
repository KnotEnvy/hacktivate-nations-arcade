import { createEnemy } from '../enemies';
import { addZone, approach, clamp, emit } from '../util';
import {
  addPart,
  attack,
  lob,
  partOf,
  passed,
  patience,
  setState,
  shoot,
  type BossSpec,
} from './shared';

/** A pouring ladle on an overhead rail. */
export const ladle: BossSpec = {
  id: 'ladle',
  name: 'Iron Ladle',
  hp: 230,
  phases: 2,
  build(world, b) {
    b.x = b.x1 - 200;
    b.y = b.floorY - 220;
    addPart(world, b, 'pot', b.x, b.y, 92, 64);
  },
  update(_stage, world, b, dt) {
    const F = b.floorY;
    const high = F - 220;
    const pot = partOf(b, 'pot');
    pot.open = true;
    pot.solid = false;
    const lo = b.x0 + 70;
    const hi = b.x1 - 70;

    switch (b.state) {
      case 'idle':
        b.y = approach(b.y, high, 240 * dt);
        b.x += clamp((b.x0 + b.x1) / 2 + Math.sin(world.time) * 240 - b.x, -160, 160) * dt;
        if (b.t > 0.8 * patience(world)) {
          setState(b, attack(b, [['aim', 'spill', 'dip'], ['aim', 'ticks', 'spill', 'dip', 'aim']]));
        }
        break;
      case 'aim':
        b.y = approach(b.y, high, 240 * dt);
        b.x = approach(b.x, clamp(world.player.x, lo, hi), 300 * dt);
        if (b.t > 0.8) {
          setState(b, 'pour');
          b.aim = b.phase > 1 ? (world.player.x > (b.x0 + b.x1) / 2 ? 80 : -80) : 0;
          addZone(world, 'column', b.x - 30, b.y + 34, 60, F - b.y - 34, 0.72 * patience(world), 0.95, {
            vx: b.aim,
          });
        }
        break;
      case 'pour':
        if (b.t > 0.72 * patience(world)) b.x += b.aim * dt;
        if (b.t > 0.72 * patience(world) + 1.1) setState(b, 'idle');
        break;
      case 'spill':
        while (b.count < 4 && b.t > 0.45 + b.count * 0.22) {
          const offsets = [0, 170, -170, 320];
          lob(world, b.x, b.y - 10, clamp(world.player.x + offsets[b.count], b.x0 + 40, b.x1 - 40), F, 1.1 * patience(world));
          b.count++;
        }
        if (b.t > 2.4) setState(b, 'idle');
        break;
      case 'ticks':
        if (passed(b, 0.4, dt)) {
          for (let i = 0; i < 3 - world.enemies.length; i++) {
            createEnemy(world, 'tick', clamp(b.x + (i - 1) * 90, lo, hi), F).awake = true;
          }
        }
        if (b.t > 1.6) setState(b, 'idle');
        break;
      case 'dip':
        // The pot comes down to drink: the best time to tear into it.
        if (passed(b, 0.05, dt)) {
          b.aim = clamp(world.player.x + (world.player.x > (b.x0 + b.x1) / 2 ? -220 : 220), lo, hi);
          addZone(world, 'slam', b.aim - 56, F - 66, 112, 66, 0.9 * patience(world), 0.18);
        }
        if (b.t < 0.9 * patience(world)) {
          b.x = approach(b.x, b.aim, 620 * dt);
        } else if (b.t < 2.8) {
          b.y = approach(b.y, F - 40, 900 * dt);
        } else {
          setState(b, 'idle');
        }
        break;
    }
    pot.x = b.x;
    pot.y = b.y;
  },
};

/** The furnace itself, stood up on the arena's far side. */
export const crucible: BossSpec = {
  id: 'crucible',
  name: 'The Crucible',
  hp: 340,
  phases: 3,
  build(world, b) {
    b.x = b.x1 - 108;
    b.y = b.floorY;
    b.facing = -1;
    addPart(world, b, 'fist', b.x0 + 200, b.floorY - 34, 74, 68);
    addPart(world, b, 'head', b.x1 - 176, b.floorY - 226, 62, 56);
    addPart(world, b, 'chest', b.x1 - 196, b.floorY - 76, 56, 76);
    addPart(world, b, 'body', b.x1 - 90, b.floorY - 130, 164, 260);
  },
  update(_stage, world, b, dt) {
    const F = b.floorY;
    const fist = partOf(b, 'fist');
    const head = partOf(b, 'head');
    const chest = partOf(b, 'chest');
    const body = partOf(b, 'body');
    body.solid = true;
    head.open = true;

    const slam = () => {
      b.aim = clamp(world.player.x, b.x0 + 50, b.x1 - 240);
      addZone(world, 'slam', b.aim - 50, F - 76, 100, 76, (b.phase === 3 ? 0.72 : 0.9) * patience(world), 0.18);
    };
    const landed = (b.phase === 3 ? 0.72 : 0.9) * patience(world);

    switch (b.state) {
      case 'idle':
        if (b.t > (b.phase === 3 ? 0.5 : 0.9) * patience(world)) {
          const next = attack(b, [
            ['fist', 'spit', 'fist', 'expose'],
            ['floor', 'fist', 'fist', 'spit', 'expose'],
            ['floor', 'spit', 'fist', 'fist', 'fist', 'expose'],
          ]);
          setState(b, next);
          if (next === 'fist') slam();
        }
        break;
      case 'fist':
        // The fist stays planted afterwards: hit it while it is down.
        if (b.t > landed) {
          fist.x = b.aim;
          fist.y = F - 34;
          fist.open = true;
        }
        if (b.t > landed + (b.phase === 3 ? 0.75 : 1.15)) setState(b, 'idle');
        break;
      case 'spit':
        while (b.count < (b.phase === 1 ? 3 : 5) && b.t > 0.55 + b.count * 0.24) {
          const offsets = [0, -160, 120, -300, -80];
          const tx = clamp(world.player.x + offsets[b.count], b.x0 + 40, b.x1 - 220);
          lob(world, head.x - 30, head.y + 8, tx, F, 1.2 * patience(world));
          b.count++;
        }
        if (b.t > 2.6) setState(b, 'idle');
        break;
      case 'floor': {
        const fire = (parity: number) => {
          for (let i = parity; i < 4; i += 2) {
            addZone(world, 'floor', b.x0 + 8 + i * 146, F - 26, 138, 26, 1.15 * patience(world), 0.9);
          }
        };
        if (passed(b, 0.05, dt)) fire(0);
        if (passed(b, 1.9, dt)) fire(1);
        if (b.t > 4) setState(b, 'idle');
        break;
      }
      case 'expose':
        chest.open = true;
        if (passed(b, 0.05, dt)) emit(world, 'telegraph', chest.x, chest.y, 'vent');
        if (b.phase > 1) {
          while (b.count < 2 && b.t > 0.8 + b.count * 1.1) {
            for (let i = 0; i < 4; i++) {
              shoot(world, head.x - 30, head.y, Math.PI - 0.55 + i * 0.36 + b.count * 0.16, 230, i === 2 ? 'parry' : 'orb');
            }
            b.count++;
          }
        }
        if (b.t > (b.phase === 3 ? 2.8 : 3.4)) setState(b, 'idle');
        break;
    }
    if (b.state !== 'fist') {
      fist.x = -999;
    }
  },
};
