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

/** A yard crane whose magnet slams, drops freight and swings like a wrecker. */
export const crane: BossSpec = {
  id: 'crane',
  name: 'Gantry Claw',
  hp: 160,
  phases: 2,
  build(world, b) {
    b.x = (b.x0 + b.x1) / 2;
    b.y = b.floorY - 240;
    addPart(world, b, 'magnet', b.x, b.y, 68, 44);
  },
  update(_stage, world, b, dt) {
    const F = b.floorY;
    const rest = F - 240;
    const magnet = partOf(b, 'magnet');
    magnet.open = true;
    magnet.solid = false;
    const mid = (b.x0 + b.x1) / 2;

    switch (b.state) {
      case 'idle':
        b.y = approach(b.y, rest, 260 * dt);
        b.x += clamp(mid - b.x, -120, 120) * dt;
        if (b.t > 0.7 * patience(world)) {
          setState(b, attack(b, [['track', 'drop', 'track'], ['windup', 'track', 'drop', 'windup']]));
        }
        break;
      case 'track':
        b.y = approach(b.y, rest, 260 * dt);
        b.x = approach(b.x, clamp(world.player.x, b.x0 + 60, b.x1 - 60), (b.phase > 1 ? 340 : 260) * dt);
        if (b.t > 0.9) {
          setState(b, 'mark');
          addZone(world, 'slam', b.x - 48, F - 56, 96, 56, 0.76 * patience(world), 0.16);
        }
        break;
      case 'mark':
        if (b.t > 0.64 * patience(world)) b.y = approach(b.y, F - 22, 1900 * dt);
        magnet.solid = b.y > F - 120;
        if (b.t > 0.8 * patience(world) && b.y >= F - 23) setState(b, 'stuck');
        break;
      case 'stuck':
        // Bogged in the deck and harmless: the moment to run in and hit it.
        b.y = F - 22;
        if (b.t > 1.5) setState(b, 'rise');
        break;
      case 'rise':
        b.y = approach(b.y, rest, 260 * dt);
        if (b.y <= rest) setState(b, 'idle');
        break;
      case 'drop':
        b.y = approach(b.y, rest - 40, 200 * dt);
        if (passed(b, 0.35, dt)) {
          const px = clamp(world.player.x, b.x0 + 60, b.x1 - 60);
          for (const offset of [0, -190, 190]) {
            const x = px + offset;
            if (x < b.x0 + 30 || x > b.x1 - 30) continue;
            addZone(world, 'cargo', x - 46, F - 70, 92, 70, (1.05 + Math.abs(offset) / 900) * patience(world), 0.16);
          }
        }
        if (b.t > 2.2) setState(b, 'idle');
        break;
      case 'windup':
        b.x = approach(b.x, mid - 300, 420 * dt);
        b.y = approach(b.y, F - 255, 260 * dt);
        if (passed(b, 0.2, dt)) {
          addZone(world, 'sweep', b.x0 + 30, F - 86, 740, 48, 1.1, 0.05, { dmg: 0 });
        }
        if (b.t > 1.2) setState(b, 'swing');
        break;
      case 'swing': {
        // A pendulum: low in the middle, so duck under it or jump it.
        const theta = -Math.cos(b.t * 2.05) * 1.14;
        const length = 330;
        b.x = mid + Math.sin(theta) * length;
        b.y = F - 62 - length + Math.cos(theta) * length;
        magnet.solid = true;
        if (b.t > (Math.PI * 4) / 2.05) setState(b, 'idle');
        break;
      }
    }
    magnet.x = b.x;
    magnet.y = b.y;
  },
};

/** The armoured shunting engine that owns the yard. */
export const shunter: BossSpec = {
  id: 'shunter',
  name: 'The Shunter',
  hp: 310,
  phases: 3,
  build(world, b) {
    b.x = b.x1 - 120;
    b.y = b.floorY;
    b.facing = -1;
    addPart(world, b, 'firebox', b.x - 100, b.floorY - 46, 30, 42);
    addPart(world, b, 'lamp', b.x - 74, b.floorY - 108, 32, 28);
    addPart(world, b, 'hull', b.x, b.floorY - 52, 176, 84);
  },
  update(_stage, world, b, dt) {
    const F = b.floorY;
    const left = b.x0 + 118;
    const right = b.x1 - 118;
    const firebox = partOf(b, 'firebox');
    const lamp = partOf(b, 'lamp');
    const hull = partOf(b, 'hull');
    lamp.open = true;
    hull.solid = false;

    const rev = (b.phase === 3 ? 0.8 : 1.05) * patience(world);
    const run = (b.phase === 1 ? 500 : b.phase === 2 ? 560 : 600);
    const startRun = () => {
      const far = b.x > (b.x0 + b.x1) / 2 ? left : right;
      b.aim = far;
      b.facing = far > b.x ? 1 : -1;
      // Lay the lane out before the engine moves.
      addZone(world, 'sweep', b.x0 + 8, F - 98, 784, 96, rev, 0.05, { dmg: 0 });
      emit(world, 'telegraph', b.x, F - 100, 'horn');
    };

    switch (b.state) {
      case 'idle':
        b.facing = world.player.x >= b.x ? 1 : -1;
        if (b.t > 0.75 * patience(world)) {
          const next = attack(b, [
            ['rev', 'lob', 'rev'],
            ['rev', 'scrap', 'lob', 'rev'],
            ['double', 'spray', 'lob', 'double'],
          ]);
          setState(b, next);
          if (next === 'rev' || next === 'double') startRun();
        }
        break;
      case 'rev':
      case 'double':
        if (b.t > rev) setState(b, b.state === 'double' ? 'charge2' : 'charge');
        break;
      case 'charge':
      case 'charge2':
      case 'back':
        b.x = approach(b.x, b.aim, run * dt);
        hull.solid = true;
        if (Math.abs(b.x - b.aim) < 1) {
          emit(world, 'slam', b.x + b.facing * 90, F, 'engine', 120);
          if (b.state === 'charge2') {
            setState(b, 'rev2');
            startRun();
          } else {
            // The turntable swings the firebox back toward the fight.
            b.facing = b.x > (b.x0 + b.x1) / 2 ? -1 : 1;
            setState(b, 'vent');
          }
        }
        break;
      case 'rev2':
        if (b.t > rev) setState(b, 'back');
        break;
      case 'vent':
        firebox.open = true;
        if (b.t > (b.phase === 3 ? 2.6 : 2.3)) setState(b, 'idle');
        break;
      case 'lob': {
        const shells = b.phase === 1 ? 3 : 4;
        while (b.count < shells && b.t > 0.55 + b.count * 0.28) {
          const offsets = [0, -150, 150, -280];
          const tx = clamp(world.player.x + offsets[b.count], b.x0 + 40, b.x1 - 40);
          lob(world, b.x - b.facing * 55, F - 130, tx, F, 1.15 * patience(world));
          b.count++;
        }
        if (b.t > 2.7) setState(b, 'idle');
        break;
      }
      case 'scrap':
        if (passed(b, 0.5, dt)) {
          const alive = world.enemies.filter(e => e.type === 'scrapper').length;
          const side = world.player.x > (b.x0 + b.x1) / 2 ? b.x0 + 30 : b.x1 - 30;
          for (let i = 0; i < 2 - alive; i++) {
            createEnemy(world, 'scrapper', side + i * 26 * (side < b.x ? 1 : -1), F).awake = true;
          }
        }
        if (b.t > 2) setState(b, 'idle');
        break;
      case 'spray':
        if (passed(b, 0.05, dt)) emit(world, 'telegraph', lamp.x, lamp.y, 'charge');
        while (b.count < 3 && b.t > 0.7 + b.count * 0.55) {
          const base = b.facing > 0 ? 0 : Math.PI;
          for (let i = 0; i < 5; i++) {
            // Fans aim up and forward; the gap alternates between volleys.
            const tilt = -(0.08 + i * 0.24 + (b.count % 2) * 0.12);
            shoot(world, lamp.x, lamp.y, base + tilt * b.facing, 270, i === 0 ? 'parry' : 'orb');
          }
          b.count++;
        }
        if (b.t > 2.6) setState(b, 'idle');
        break;
    }

    hull.x = b.x;
    hull.y = F - 52;
    firebox.x = b.x + b.facing * 101;
    firebox.y = F - 46;
    lamp.x = b.x + b.facing * 72;
    lamp.y = F - 108;
  },
};
