import { createEnemy } from '../enemies';
import { addZone, approach, clamp, emit } from '../util';
import {
  addPart,
  angleToPlayer,
  attack,
  lob,
  partOf,
  passed,
  patience,
  setState,
  shoot,
  type BossSpec,
} from './shared';

/** An autogyro pacing the train. Aim up; duck or jump its low pass. */
export const gunship: BossSpec = {
  id: 'gunship',
  name: 'Harrier Gyro',
  hp: 150,
  phases: 2,
  build(world, b) {
    b.x = b.x1 - 140;
    b.y = b.floorY - 230;
    addPart(world, b, 'body', b.x, b.y, 112, 44);
  },
  update(_stage, world, b, dt) {
    const F = b.floorY;
    const body = partOf(b, 'body');
    body.open = true;
    body.solid = false;
    const high = F - 230;
    const mid = (b.x0 + b.x1) / 2;

    switch (b.state) {
      case 'idle':
        b.y = approach(b.y, high, 260 * dt);
        b.x += clamp(mid + Math.sin(world.time * 1.4) * 260 - b.x, -220, 220) * dt;
        if (b.t > 1 * patience(world)) {
          const next = attack(b, [
            ['strafe', 'bombs', 'mark'],
            ['strafe', 'mark', 'bombs', 'mark'],
          ]);
          setState(b, next);
          b.aim = b.x > mid ? -1 : 1;
        }
        break;
      case 'strafe':
        b.y = approach(b.y, high + 20, 200 * dt);
        b.x = approach(b.x, b.aim > 0 ? b.x1 - 90 : b.x0 + 90, 170 * dt);
        // The nose gun is heard and seen winding up before the first round.
        if (passed(b, 0.05, dt)) emit(world, 'telegraph', b.x, b.y + 20, 'charge');
        while (b.t > (0.7 + b.count * 0.52) * patience(world) && b.count < 6) {
          shoot(world, b.x, b.y + 20, angleToPlayer(world, b.x, b.y + 20), 270, b.count % 3 === 2 ? 'parry' : 'orb');
          b.count++;
        }
        if (b.t > 4) setState(b, 'idle');
        break;
      case 'bombs': {
        b.y = approach(b.y, high - 20, 200 * dt);
        b.x = approach(b.x, clamp(world.player.x, b.x0 + 100, b.x1 - 100), 200 * dt);
        const drops = b.phase > 1 ? 5 : 4;
        while (b.count < drops && b.t > 0.5 + b.count * 0.34) {
          const offsets = [0, -140, 140, -260, 260];
          const tx = clamp(world.player.x + offsets[b.count], b.x0 + 40, b.x1 - 40);
          lob(world, b.x, b.y + 24, tx, F, 1.0 * patience(world));
          b.count++;
        }
        if (b.t > 3) setState(b, 'idle');
        break;
      }
      case 'mark': {
        // Line up on one side and paint the lane first.
        const from = b.aim > 0 ? b.x0 + 70 : b.x1 - 70;
        b.x = approach(b.x, from, 520 * dt);
        b.y = approach(b.y, F - 62, 260 * dt);
        if (passed(b, 0.1, dt)) {
          addZone(world, 'sweep', b.x0 + 8, F - 86, 784, 48, 1.15 * patience(world), 0.05, { dmg: 0 });
          emit(world, 'telegraph', b.x, b.y, 'dive');
        }
        if (b.t > 1.2 * patience(world)) setState(b, 'swoop');
        break;
      }
      case 'swoop':
        b.x += b.aim * (b.phase > 1 ? 600 : 520) * dt;
        b.y = approach(b.y, F - 62, 500 * dt);
        body.solid = true;
        if ((b.aim > 0 && b.x > b.x1 - 80) || (b.aim < 0 && b.x < b.x0 + 80)) {
          setState(b, 'idle');
        }
        break;
    }
    b.facing = world.player.x >= b.x ? 1 : -1;
    body.x = b.x;
    body.y = b.y;
  },
};

/** The armoured car at the head of the train: turrets, then its core. */
export const warden: BossSpec = {
  id: 'warden',
  name: 'Warden Car',
  hp: 290,
  phases: 3,
  build(world, b) {
    b.x = b.x1 - 88;
    b.y = b.floorY;
    b.facing = -1;
    addPart(world, b, 'turretTop', b.x1 - 190, b.floorY - 168, 46, 34, 55);
    addPart(world, b, 'turretLow', b.x1 - 190, b.floorY - 36, 46, 34, 55);
    addPart(world, b, 'core', b.x1 - 178, b.floorY - 100, 46, 56);
    addPart(world, b, 'armour', b.x1 - 86, b.floorY - 100, 156, 200);
  },
  update(_stage, world, b, dt) {
    const F = b.floorY;
    const top = partOf(b, 'turretTop');
    const low = partOf(b, 'turretLow');
    const core = partOf(b, 'core');
    const armour = partOf(b, 'armour');
    armour.solid = true;
    top.open = !top.dead;
    low.open = !low.dead;
    const gunsDown = top.dead && low.dead;
    core.open = gunsDown || b.phase > 1;

    const beam = (height: 'high' | 'low') => {
      const warn = (b.phase === 3 ? 0.85 : 1.05) * patience(world);
      const y = height === 'high' ? F - 62 : F - 20;
      addZone(world, 'beam', b.x0 + 8, y, 784 - 190, height === 'high' ? 26 : 19, warn, 0.42);
    };

    switch (b.state) {
      case 'idle':
        if (b.t > (b.phase === 3 ? 0.6 : 0.95) * patience(world)) {
          setState(
            b,
            attack(b, [
              ['burstTop', 'burstLow', 'mortar', 'beamLow'],
              ['beamHigh', 'mortar', 'beamLow', 'ticks'],
              ['beamHigh', 'combo', 'mortar', 'beamLow', 'spray'],
            ])
          );
        }
        break;
      case 'burstTop':
      case 'burstLow': {
        const gun = b.state === 'burstTop' ? top : low;
        if (gun.dead) {
          setState(b, 'ticks');
          break;
        }
        if (passed(b, 0.05, dt)) emit(world, 'telegraph', gun.x - 20, gun.y, 'charge');
        while (b.count < 3 && b.t > 0.55 * patience(world) + b.count * 0.2) {
          shoot(world, gun.x - 28, gun.y, angleToPlayer(world, gun.x - 28, gun.y), 330);
          b.count++;
        }
        if (b.t > 1.7) setState(b, 'idle');
        break;
      }
      case 'beamHigh':
      case 'beamLow':
        if (passed(b, 0.05, dt)) beam(b.state === 'beamHigh' ? 'high' : 'low');
        if (b.t > 2) setState(b, 'idle');
        break;
      case 'combo':
        if (passed(b, 0.05, dt)) beam('low');
        if (passed(b, 1.35, dt)) beam('high');
        if (b.t > 3.1) setState(b, 'idle');
        break;
      case 'mortar':
        while (b.count < 3 && b.t > 0.3 + b.count * 0.34) {
          const offsets = [0, -130, -260];
          const tx = clamp(world.player.x + offsets[b.count], b.x0 + 40, b.x1 - 200);
          lob(world, b.x - 40, F - 210, tx, F, 1.15 * patience(world));
          b.count++;
        }
        if (b.t > 2.4) setState(b, 'idle');
        break;
      case 'ticks':
        if (passed(b, 0.3, dt) && world.enemies.length < 3) {
          createEnemy(world, 'tick', b.x1 - 200, F).awake = true;
          createEnemy(world, 'tick', b.x1 - 230, F).awake = true;
        }
        if (b.t > 1.8) setState(b, 'idle');
        break;
      case 'spray':
        while (b.count < 3 && b.t > 0.6 + b.count * 0.5) {
          for (let i = 0; i < 4; i++) {
            const angle = Math.PI - 0.25 + 0.2 * i + (b.count % 2) * 0.1;
            shoot(world, core.x - 30, core.y, angle, 250, i === 1 ? 'parry' : 'orb');
          }
          b.count++;
        }
        if (b.t > 2.4) setState(b, 'idle');
        break;
    }
  },
};
