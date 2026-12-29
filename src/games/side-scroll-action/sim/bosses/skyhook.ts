import { addBullet, addZone, approach, clamp, emit } from '../util';
import type { Boss, BossPart, World } from '../types';
import {
  addPart,
  angleToPlayer,
  attack,
  partOf,
  passed,
  patience,
  setState,
  shoot,
  speed,
  type BossSpec,
} from './shared';

const hover = (world: World, part: BossPart, x: number, y: number, dt: number) => {
  part.x = approach(part.x, x, 340 * dt);
  part.y = approach(part.y, y + Math.sin(world.time * 2.4 + part.id) * 8, 300 * dt);
};

/** Two grapple drones that hunt as a pair. */
export const talons: BossSpec = {
  id: 'talons',
  name: 'Twin Talons',
  hp: 220,
  phases: 2,
  build(world, b) {
    b.x = (b.x0 + b.x1) / 2;
    b.y = b.floorY - 220;
    addPart(world, b, 'a', b.x0 + 120, b.y, 58, 42, 110);
    addPart(world, b, 'b', b.x1 - 120, b.y, 58, 42, 110);
  },
  update(_stage, world, b, dt) {
    const F = b.floorY;
    const a = partOf(b, 'a');
    const c = partOf(b, 'b');
    const alive = [a, c].filter(p => !p.dead);
    const rage = alive.length < 2 ? 0.65 : 1;
    for (const p of alive) {
      p.open = true;
      p.solid = false;
    }
    const homes = (y: number) => {
      hover(world, a, b.x0 + 150 + Math.sin(world.time * 1.1) * 60, y, dt);
      hover(world, c, b.x1 - 150 - Math.sin(world.time * 1.1) * 60, y, dt);
    };

    switch (b.state) {
      case 'idle':
        homes(F - 220);
        if (b.t > 0.9 * patience(world) * rage) {
          const next = attack(b, [
            ['crossfire', 'swoop', 'crossfire', 'link'],
            ['swoop', 'crossfire', 'link', 'swoop', 'swoop'],
          ]);
          setState(b, next === 'link' && alive.length < 2 ? 'crossfire' : next);
        }
        break;
      case 'crossfire':
        homes(F - 235);
        while (b.count < 6 && b.t > 0.45 + b.count * 0.36 * patience(world) * rage) {
          const gun = alive[b.count % alive.length];
          if (gun) {
            shoot(world, gun.x, gun.y + 18, angleToPlayer(world, gun.x, gun.y + 18), 290, b.count % 3 === 2 ? 'parry' : 'orb');
          }
          b.count++;
        }
        if (b.t > 3) setState(b, 'idle');
        break;
      case 'swoop': {
        const diver = alive[b.step % alive.length] ?? alive[0];
        if (!diver) break;
        const warn = 0.95 * patience(world);
        if (passed(b, 0.02, dt)) {
          // Lane at the runner's waist, wherever they stand.
          b.aim = clamp(world.player.y - 26, F - 240, F - 26);
          b.facing = world.player.x > (b.x0 + b.x1) / 2 ? 1 : -1;
          addZone(world, 'sweep', b.x0 + 8, b.aim - 20, 784, 40, warn, 0.05, { dmg: 0 });
          emit(world, 'telegraph', diver.x, diver.y, 'dive');
        }
        if (b.t < warn) {
          diver.x = approach(diver.x, b.facing > 0 ? b.x0 + 45 : b.x1 - 45, 720 * dt);
          diver.y = approach(diver.y, b.aim, 620 * dt);
        } else {
          diver.x += b.facing * 560 * dt;
          diver.y = b.aim;
          diver.solid = true;
          if (diver.x > b.x1 - 40 || diver.x < b.x0 + 40) setState(b, 'idle');
        }
        for (const other of alive) {
          if (other !== diver) hover(world, other, other === a ? b.x0 + 140 : b.x1 - 140, F - 240, dt);
        }
        break;
      }
      case 'link': {
        const top = F - 230;
        if (b.t < 1) {
          hover(world, a, b.x0 + 50, top, dt);
          hover(world, c, b.x1 - 50, top, dt);
        }
        if (passed(b, 0.6, dt)) {
          // The wire drops to head height and holds: duck under it.
          addZone(world, 'beam', b.x0 + 50, top, 700, 12, 0.8 * patience(world), 1.75, { vy: 105 });
        }
        if (b.t > 0.6 + 0.8 * patience(world)) {
          const y = Math.min(F - 44, top + (b.t - 0.6 - 0.8 * patience(world)) * 105);
          a.y = y;
          c.y = y;
        }
        if (b.t > 3.6) setState(b, 'idle');
        break;
      }
    }
    b.hp = Math.min(b.hp, a.hp + c.hp);
    b.x = (a.x + c.x) / 2;
  },
};

const LANE = 88;

/** The magnate's airship, hanging its hook over the last platform. */
export const hookmaster: BossSpec = {
  id: 'hookmaster',
  name: 'The Hookmaster',
  hp: 430,
  phases: 4,
  build(world, b) {
    b.x = (b.x0 + b.x1) / 2;
    b.y = b.floorY - 300;
    addPart(world, b, 'gunL', b.x - 150, b.floorY - 246, 52, 38, 60);
    addPart(world, b, 'gunR', b.x + 150, b.floorY - 246, 52, 38, 60);
    addPart(world, b, 'core', b.x, b.floorY - 232, 70, 46);
    addPart(world, b, 'hook', b.x, b.floorY - 200, 46, 46);
    addPart(world, b, 'hull', b.x, b.floorY - 300, 300, 80);
  },
  update(_stage, world, b, dt) {
    const F = b.floorY;
    const mid = (b.x0 + b.x1) / 2;
    const gunL = partOf(b, 'gunL');
    const gunR = partOf(b, 'gunR');
    const core = partOf(b, 'core');
    const hook = partOf(b, 'hook');
    gunL.open = !gunL.dead;
    gunR.open = !gunR.dead;
    hook.open = true;
    hook.solid = false;
    core.open = (gunL.dead && gunR.dead) || b.state === 'expose';
    const guns = [gunL, gunR].filter(g => !g.dead);
    let hx = b.x + Math.sin(world.time * 1.3) * 30;
    let hy = F - 170;

    switch (b.state) {
      case 'idle':
        b.x += clamp(mid + Math.sin(world.time * 0.7) * 70 - b.x, -60, 60) * dt;
        if (b.t > (b.phase > 2 ? 0.7 : 1) * patience(world)) {
          const next = attack(b, [
            ['hook', 'rain', 'cargo', 'expose'],
            ['hook', 'beam', 'rain', 'cargo', 'expose'],
            ['cargo', 'hook', 'burst', 'beam', 'expose'],
            ['burst', 'beam', 'hook', 'rain', 'expose'],
          ]);
          setState(b, next);
        }
        break;
      case 'hook': {
        const windup = 1.1 * patience(world);
        if (passed(b, 0.05, dt)) {
          addZone(world, 'sweep', b.x0 + 30, F - 62, 740, 50, windup, 0.05, { dmg: 0 });
          emit(world, 'telegraph', b.x, F - 120, 'horn');
        }
        const length = 290;
        const pivot = F - 36 - length;
        const t = Math.max(0, b.t - windup);
        const theta = -Math.cos(t * 2.1) * 1.2;
        const tx = mid + Math.sin(theta) * length;
        const ty = pivot + Math.cos(theta) * length;
        if (b.t < windup) {
          hx = approach(hook.x, tx, 520 * dt);
          hy = approach(hook.y, ty, 420 * dt);
        } else {
          hx = tx;
          hy = ty;
          hook.solid = true;
        }
        if (t > (Math.PI * 3) / 2.1) setState(b, 'idle');
        break;
      }
      case 'rain':
        while (b.count < 4 && b.t > 0.2 + b.count * 0.95 * patience(world)) {
          // Each sheet of bolts leaves a two-lane gap, painted as it forms.
          const gap = (b.count * 3 + b.step * 2 + 1) % 7;
          for (let lane = 0; lane < 9; lane++) {
            if (lane === gap || lane === gap + 1) continue;
            addBullet(world, {
              x: b.x0 + 24 + lane * LANE + 20,
              y: F - 420,
              vx: 0,
              vy: 270 * speed(world),
              kind: lane === (gap + 4) % 9 ? 'parry' : 'orb',
              r: 7,
              life: 2.4,
            });
          }
          emit(world, 'enemyShot', b.x, b.y, 'orb');
          b.count++;
        }
        if (b.t > 5) setState(b, 'idle');
        break;
      case 'cargo':
        while (b.count < 5 && b.t > 0.2 + b.count * 0.42) {
          const offsets = [0, 190, -190, 80, -100];
          const x = clamp(world.player.x + offsets[b.count], b.x0 + 56, b.x1 - 56);
          addZone(world, 'cargo', x - 44, F - 66, 88, 66, 1.05 * patience(world), 0.16);
          b.count++;
        }
        if (b.t > 3.4) setState(b, 'idle');
        break;
      case 'beam': {
        // Columns march across but always skip one bay.
        const fromRight = b.step % 2 === 0;
        const safe = fromRight ? 2 : 6;
        while (b.count < 9 && b.t > 0.2 + b.count * 0.26 * patience(world)) {
          const lane = fromRight ? 8 - b.count : b.count;
          if (lane !== safe) {
            addZone(world, 'column', b.x0 + 8 + lane * LANE, F - 300, LANE - 6, 300, 0.85 * patience(world), 0.22);
          }
          b.count++;
        }
        if (b.t > 4.2) setState(b, 'idle');
        break;
      }
      case 'burst':
        if (passed(b, 0.05, dt)) emit(world, 'telegraph', core.x, core.y, 'charge');
        while (b.count < 2 && b.t > 0.75 + b.count * 0.95) {
          for (let i = 0; i <= 12; i++) {
            // The lower half-ring, with a hole that moves each wave.
            const hole = 3 + b.count * 5;
            if (i === hole || i === hole + 1) continue;
            shoot(world, core.x, core.y, (i / 12) * Math.PI, 220, i % 5 === 0 ? 'parry' : 'orb');
          }
          b.count++;
        }
        if (b.t > 3.2) setState(b, 'idle');
        break;
      case 'expose':
        if (passed(b, 0.05, dt)) emit(world, 'telegraph', core.x, core.y, 'vent');
        if (guns.length > 0) {
          while (b.count < 2 && b.t > 0.7 + b.count * 1.1) {
            const g = guns[b.count % guns.length];
            shoot(world, g.x, g.y + 20, angleToPlayer(world, g.x, g.y + 20), 280);
            b.count++;
          }
        }
        if (b.t > 3.2) setState(b, 'idle');
        break;
    }
    placeShip(b, hx, hy, dt);
  },
};

function placeShip(b: Boss, hx: number, hy: number, dt: number): void {
  const F = b.floorY;
  const gunL = partOf(b, 'gunL');
  const gunR = partOf(b, 'gunR');
  const core = partOf(b, 'core');
  const hook = partOf(b, 'hook');
  const hull = partOf(b, 'hull');
  gunL.x = b.x - 150;
  gunR.x = b.x + 150;
  core.x = b.x;
  hull.x = b.x;
  gunL.y = gunR.y = F - 246;
  core.y = F - 232;
  hull.y = F - 300;
  hook.x = hx;
  hook.y = b.state === 'hook' ? hy : approach(hook.y, hy, 300 * dt);
}
