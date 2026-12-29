import { MAX_FALL, VIEW_H, VIEW_W } from '../core/constants';
import type { StageDef } from '../content/stageTypes';
import { DIFFICULTIES } from '../meta/runners';
import { damageEnemy, hurtPlayer } from './combat';
import { FOES } from './foeStats';
import { bodyRect, moveBody, overlaps, platforms } from './physics';
import { addBullet, addZone, clamp, emit, random } from './util';
import type { Enemy, EnemyType, World } from './types';

const HOVERING: EnemyType[] = ['gnat', 'mender', 'gyro'];

export function createEnemy(
  world: World,
  type: EnemyType,
  x: number,
  y: number,
  spawnKey = ''
): Enemy {
  const info = FOES[type];
  const enemy: Enemy = {
    id: world.nextId++,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    w: info.w,
    h: info.h,
    hp: info.hp,
    maxHp: info.hp,
    facing: x >= world.player.x ? -1 : 1,
    state: 'idle',
    // Stagger first actions so a group never fires in one volley.
    t: -random(world) * 0.5,
    aim: x >= world.player.x ? Math.PI : 0,
    onGround: false,
    stun: 0,
    flash: 0,
    burn: 0,
    homeX: x,
    homeY: y,
    awake: false,
    data: 0,
    shieldT: 0,
    spawnKey,
  };
  world.enemies.push(enemy);
  return enemy;
}

const go = (e: Enemy, state: string): void => {
  e.state = state;
  e.t = 0;
};

const onScreen = (world: World, e: Enemy, margin = 16): boolean =>
  e.x > world.cam.x + margin &&
  e.x < world.cam.x + VIEW_W - margin &&
  e.y > world.cam.y &&
  e.y - e.h < world.cam.y + VIEW_H;

const speedScale = (world: World) => DIFFICULTIES[world.difficulty].bulletSpeed;
const patience = (world: World) => DIFFICULTIES[world.difficulty].patience;

const chest = (world: World) => ({
  x: world.player.x,
  y: world.player.y - world.player.h * 0.6,
});

function fire(
  world: World,
  x: number,
  y: number,
  angle: number,
  speed: number,
  kind: 'orb' | 'parry' | 'beamshot' = 'orb'
): void {
  const v = speed * speedScale(world);
  addBullet(world, {
    x,
    y,
    vx: Math.cos(angle) * v,
    vy: Math.sin(angle) * v,
    kind,
    r: kind === 'beamshot' ? 6 : 7,
    life: 3.4,
  });
  emit(world, 'enemyShot', x, y, kind);
}

/** Is there footing a step ahead? Walkers will not march off ledges. */
function footingAhead(stage: StageDef, world: World, e: Enemy, dir: number): boolean {
  const x = e.x + dir * (e.w / 2 + 6);
  const probe = { x: x - 2, y: e.y + 1, w: 4, h: 10 };
  if (stage.solids.some(s => overlaps(probe, s))) return true;
  return platforms(stage, world).some(
    p => x >= p.x && x <= p.x + p.w && Math.abs(p.y - e.y) < 6
  );
}

function walk(stage: StageDef, world: World, e: Enemy, dt: number): boolean {
  e.vy = Math.min(MAX_FALL, e.vy + 2200 * dt);
  const body = { ...e, groundId: null };
  const result = moveBody(stage, world, body, dt, { ignore: null, dashing: false });
  e.x = body.x;
  e.y = body.y;
  e.vx = body.vx;
  e.vy = body.vy;
  e.onGround = body.onGround;
  return result.hitWall;
}

/** Touch damage, using a body a little smaller than the drawing. */
function touches(world: World, e: Enemy, grow = 0): boolean {
  const r = bodyRect(e);
  const box = { x: r.x + 3 - grow, y: r.y + 3, w: r.w - 6 + grow * 2, h: r.h - 4 };
  return overlaps(box, bodyRect(world.player));
}

type Behaviour = (
  stage: StageDef,
  world: World,
  e: Enemy,
  dt: number
) => void;

const face = (world: World, e: Enemy): number => {
  e.facing = world.player.x >= e.x ? 1 : -1;
  return e.facing;
};

const BEHAVIOURS: Record<EnemyType, Behaviour> = {
  // Runs in and swings a wrench. Shoot it early or cut it down.
  scrapper(stage, world, e, dt) {
    const dx = world.player.x - e.x;
    if (e.state === 'idle' || e.state === 'run') {
      const dir = face(world, e);
      const near = Math.abs(dx) < 44 && Math.abs(world.player.y - e.y) < 50;
      e.vx = !near && footingAhead(stage, world, e, dir) ? dir * 132 : 0;
      if (near && e.t > 0) go(e, 'wind');
    } else if (e.state === 'wind') {
      e.vx = 0;
      if (e.t > 0.36 * patience(world)) {
        go(e, 'swing');
        emit(world, 'telegraph', e.x, e.y - 30, 'swing');
      }
    } else if (e.state === 'swing') {
      const box = {
        x: e.facing > 0 ? e.x : e.x - 46,
        y: e.y - 48,
        w: 46,
        h: 46,
      };
      if (e.t < 0.12 && overlaps(box, bodyRect(world.player))) {
        hurtPlayer(world, 1, e.x);
      }
      if (e.t > 0.6) go(e, 'run');
    }
    walk(stage, world, e, dt);
  },

  // Stands and aims: the sight line says where the shot will go.
  picket(stage, world, e, dt) {
    const c = chest(world);
    const gunY = e.y - 34;
    const dist = Math.hypot(c.x - e.x, c.y - gunY);
    if (e.state === 'idle') {
      face(world, e);
      if (e.t > 1.15 * patience(world) && onScreen(world, e) && dist < 580) {
        go(e, 'aim');
        emit(world, 'telegraph', e.x, gunY, 'aim');
      }
    } else if (e.state === 'aim') {
      // The line stops following before the trigger is pulled.
      if (e.t < 0.42 * patience(world)) {
        const dir = face(world, e);
        const rise = Math.atan2(c.y - gunY, Math.abs(c.x - e.x) + 0.01);
        const tilt = clamp(rise, -1.05, 1.05);
        e.aim = dir > 0 ? tilt : Math.PI - tilt;
      }
      if (e.t > 0.72 * patience(world)) {
        fire(world, e.x + Math.cos(e.aim) * 22, gunY + Math.sin(e.aim) * 22, e.aim, 350);
        e.data = (e.data + 1) % 3;
        go(e, 'idle');
      }
    }
    e.vx = 0;
    walk(stage, world, e, dt);
  },

  // A wall of plate. Get behind it, pierce it, break it or bounce round it.
  bulwark(stage, world, e, dt) {
    const dir = world.player.x >= e.x ? 1 : -1;
    if (dir !== e.facing) {
      e.data += dt;
      // Turning is slow: that is the opening.
      if (e.data > 0.75) {
        e.facing = dir;
        e.data = 0;
      }
    } else {
      e.data = 0;
    }
    if (e.state === 'idle') {
      e.vx = footingAhead(stage, world, e, e.facing) && onScreen(world, e, -40) ? e.facing * 46 : 0;
      if (e.t > 1.6 * patience(world) && Math.abs(world.player.x - e.x) < 130) {
        go(e, 'brace');
        emit(world, 'telegraph', e.x, e.y - 30, 'bash');
      }
    } else if (e.state === 'brace') {
      e.vx = 0;
      if (e.t > 0.55 * patience(world)) go(e, 'bash');
    } else {
      e.vx = footingAhead(stage, world, e, e.facing) ? e.facing * 300 : 0;
      if (touches(world, e, 6)) hurtPlayer(world, 1, e.x);
      if (e.t > 0.26) go(e, 'idle');
    }
    walk(stage, world, e, dt);
  },

  // Throws over cover; the ring shows where it lands.
  lobber(stage, world, e, dt) {
    if (e.state === 'idle') {
      face(world, e);
      if (e.t > 1.7 * patience(world) && onScreen(world, e)) {
        go(e, 'wind');
        emit(world, 'telegraph', e.x, e.y - 40, 'throw');
      }
    } else if (e.state === 'wind' && e.t > 0.45 * patience(world)) {
      const flight = 1.05;
      const gravity = 900;
      const sx = e.x;
      const sy = e.y - 46;
      const tx = world.player.x;
      const ty = world.player.y - 6;
      addBullet(world, {
        x: sx,
        y: sy,
        vx: (tx - sx) / flight,
        vy: (ty - sy - (gravity * flight * flight) / 2) / flight,
        gravity,
        kind: 'bomb',
        r: 7,
        life: flight,
        dmg: 0,
      });
      addZone(world, 'mortar', tx - 40, ty - 40, 80, 48, flight, 0.14);
      go(e, 'idle');
    }
    e.vx = 0;
    walk(stage, world, e, dt);
  },

  // Hovers, marks you, then dives. Aim up.
  gnat(_stage, world, e, dt) {
    const p = world.player;
    if (e.state === 'idle') {
      const side = e.x >= p.x ? 1 : -1;
      const tx = p.x + side * 130;
      const ty = p.y - 165 + Math.sin(world.time * 3 + e.id) * 14;
      e.vx += clamp(tx - e.x, -160, 160) * 3 * dt;
      e.vy += clamp(ty - e.y, -140, 140) * 4 * dt;
      e.vx *= 1 - 1.8 * dt;
      e.vy *= 1 - 2.4 * dt;
      face(world, e);
      if (e.t > 1.7 * patience(world) && onScreen(world, e)) {
        go(e, 'mark');
        emit(world, 'telegraph', e.x, e.y, 'dive');
      }
    } else if (e.state === 'mark') {
      e.vx *= 1 - 8 * dt;
      e.vy *= 1 - 8 * dt;
      if (e.t > 0.45 * patience(world)) {
        const c = chest(world);
        const d = Math.hypot(c.x - e.x, c.y - e.y) || 1;
        e.vx = ((c.x - e.x) / d) * 380;
        e.vy = ((c.y - e.y) / d) * 380;
        go(e, 'dive');
      }
    } else if (e.state === 'dive') {
      if (e.t > 0.55) go(e, 'rise');
    } else {
      e.vy -= 700 * dt;
      e.vx *= 1 - 2 * dt;
      if (e.t > 0.5) go(e, 'idle');
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (touches(world, e)) hurtPlayer(world, 1, e.x);
  },

  // Bolted down: swings round, glows, then stitches three shots.
  turret(_stage, world, e, dt) {
    const c = chest(world);
    const mount = e.y - e.h / 2;
    const want = Math.atan2(c.y - mount, c.x - e.x);
    let diff = want - e.aim;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (e.state !== 'burst') e.aim += clamp(diff, -1.7 * dt, 1.7 * dt);
    e.facing = Math.cos(e.aim) >= 0 ? 1 : -1;
    if (e.state === 'idle') {
      if (e.t > 1.8 * patience(world) && onScreen(world, e) && Math.abs(diff) < 0.5) {
        go(e, 'charge');
        emit(world, 'telegraph', e.x, mount, 'charge');
      }
    } else if (e.state === 'charge') {
      if (e.t > 0.5 * patience(world)) {
        go(e, 'burst');
        e.data = 0;
      }
    } else if (e.t >= e.data * 0.15) {
      fire(world, e.x + Math.cos(e.aim) * 24, mount + Math.sin(e.aim) * 24, e.aim, 330);
      e.data++;
      if (e.data >= 3) go(e, 'idle');
    }
  },

  // Coils, then lands where you were. Dash under the arc.
  hopper(stage, world, e, dt) {
    if (e.state === 'idle') {
      face(world, e);
      e.vx = 0;
      if (e.t > 0.9 * patience(world) && onScreen(world, e, -20)) {
        go(e, 'coil');
        emit(world, 'telegraph', e.x, e.y - 20, 'coil');
      }
    } else if (e.state === 'coil') {
      e.vx = 0;
      if (e.t > 0.42 * patience(world)) {
        const flight = 0.7;
        const target = clamp(world.player.x, e.x - 300, e.x + 300);
        e.data = (target - e.x) / flight;
        e.vy = -770;
        e.onGround = false;
        go(e, 'leap');
        addZone(world, 'slam', target - 30, world.player.y - 14, 60, 14, flight, 0.1, {
          dmg: 0,
        });
      }
    } else if (e.state === 'leap') {
      e.vx = e.data;
      if (e.onGround && e.t > 0.15) {
        go(e, 'recover');
        emit(world, 'slam', e.x, e.y, 'hop', 40);
      }
    } else {
      e.vx = 0;
      if (e.t > 0.6) go(e, 'idle');
    }
    walk(stage, world, e, dt);
    if (e.state === 'leap' && touches(world, e)) hurtPlayer(world, 1, e.x);
  },

  // Long sight line, one very fast shot. Move when the line turns solid.
  lamplighter(stage, world, e, dt) {
    const c = chest(world);
    const eye = e.y - 44;
    if (e.state === 'idle') {
      face(world, e);
      if (e.t > 1.6 * patience(world) && onScreen(world, e)) {
        go(e, 'track');
        emit(world, 'telegraph', e.x, eye, 'snipe');
      }
    } else if (e.state === 'track') {
      face(world, e);
      e.aim = Math.atan2(c.y - eye, c.x - e.x);
      if (e.t > 0.85 * patience(world)) go(e, 'lock');
    } else if (e.state === 'lock' && e.t > 0.34) {
      fire(world, e.x + Math.cos(e.aim) * 26, eye + Math.sin(e.aim) * 26, e.aim, 980, 'beamshot');
      go(e, 'idle');
    }
    e.vx = 0;
    walk(stage, world, e, dt);
  },

  // A furnace on legs. Keep out of the flame or get at the tank behind.
  stoker(stage, world, e, dt) {
    const dx = world.player.x - e.x;
    const dir = dx >= 0 ? 1 : -1;
    if (e.state !== 'burn' && dir !== e.facing) {
      e.data += dt;
      if (e.data > 1) {
        e.facing = dir;
        e.data = 0;
      }
    }
    if (e.state === 'idle') {
      const close = Math.abs(dx) < 175 && dir === e.facing && Math.abs(world.player.y - e.y) < 90;
      e.vx = !close && footingAhead(stage, world, e, e.facing) && onScreen(world, e, -40) ? e.facing * 42 : 0;
      if (close && e.t > 0.8 * patience(world)) {
        go(e, 'wind');
        emit(world, 'telegraph', e.x, e.y - 30, 'flame');
      }
    } else if (e.state === 'wind') {
      e.vx = 0;
      if (e.t > 0.6 * patience(world)) go(e, 'burn');
    } else if (e.state === 'burn') {
      e.vx = 0;
      if (Math.floor(e.t / 0.07) !== Math.floor((e.t - dt) / 0.07)) {
        addBullet(world, {
          x: e.x + e.facing * 26,
          y: e.y - 30,
          vx: e.facing * (300 + random(world) * 60),
          vy: (random(world) - 0.5) * 90,
          kind: 'flame',
          r: 10,
          life: 0.42,
        });
      }
      if (e.t > 1) go(e, 'rest');
    } else if (e.t > 1.1) {
      go(e, 'idle');
    }
    walk(stage, world, e, dt);
    if (touches(world, e, -2)) hurtPlayer(world, 1, e.x);
  },

  // Patches up its neighbours. Kill it first.
  mender(_stage, world, e, dt) {
    const friends = world.enemies.filter(
      other =>
        other !== e &&
        other.hp > 0 &&
        other.type !== 'mender' &&
        Math.hypot(other.x - e.x, other.y - e.y) < 260
    );
    const anchor = friends[0];
    const side = e.x >= world.player.x ? 1 : -1;
    const tx = anchor ? anchor.x + side * 50 : world.player.x + side * 220;
    const ty = (anchor ? anchor.y - 130 : world.player.y - 180) + Math.sin(world.time * 2.2) * 10;
    e.x += clamp(tx - e.x, -90, 90) * dt;
    e.y += clamp(ty - e.y, -90, 90) * dt;
    face(world, e);
    if (e.state === 'idle') {
      if (e.t > 2.2 * patience(world) && friends.length > 0 && onScreen(world, e)) {
        go(e, 'mend');
        emit(world, 'telegraph', e.x, e.y, 'mend');
      }
    } else if (e.t > 0.9) {
      for (const f of friends) {
        f.hp = Math.min(f.maxHp + 3, f.hp + 4);
        if (f.type === 'bulwark') f.shieldT = 0;
        emit(world, 'arc', e.x, e.y - 10, 'mend', 0, f.x, f.y - f.h / 2);
      }
      go(e, 'idle');
    }
  },

  // Skitters low. Duck and shoot, cut it, or hop it.
  tick(stage, world, e, dt) {
    const dx = world.player.x - e.x;
    if (e.state === 'idle') {
      const dir = dx >= 0 ? 1 : -1;
      e.facing = dir;
      e.vx = !e.onGround || footingAhead(stage, world, e, dir) ? dir * 95 * speedScale(world) : 0;
      if (Math.abs(dx) < 34 && Math.abs(world.player.y - e.y) < 30) {
        go(e, 'arm');
        emit(world, 'telegraph', e.x, e.y - 8, 'fuse');
      }
    } else {
      e.vx = 0;
      if (e.t > 0.55 * patience(world)) {
        addZone(world, 'shock', e.x - 34, e.y - 40, 68, 42, 0, 0.14);
        emit(world, 'explode', e.x, e.y - 8, 'tick', 0);
        e.hp = 0;
      }
    }
    // It skitters up and over crates rather than piling against them.
    if (walk(stage, world, e, dt) && e.onGround && e.state === 'idle') e.vy = -470;
  },

  // Crosses overhead dropping charges on marked ground.
  gyro(stage, world, e, dt) {
    const cam = world.cam;
    if (e.state === 'idle') {
      e.state = 'fly';
      e.data = e.x >= world.player.x ? -1 : 1;
      e.t = 0;
    }
    e.vx = e.data * 115;
    e.x += e.vx * dt;
    e.y += (e.homeY + Math.sin(world.time * 2 + e.id) * 12 - e.y) * 2 * dt;
    e.facing = e.data > 0 ? 1 : -1;
    if (e.x < cam.x + 60) e.data = 1;
    if (e.x > cam.x + VIEW_W - 60) e.data = -1;
    if (e.t > 1.5 * patience(world) && onScreen(world, e, 40)) {
      e.t = 0;
      // Find the floor under the drop so the marker sits on it.
      let floor = stage.height;
      for (const s of [...stage.solids, ...platforms(stage, world)]) {
        if (e.x >= s.x && e.x <= s.x + s.w && s.y >= e.y && s.y < floor) floor = s.y;
      }
      const fall = Math.sqrt((2 * Math.max(20, floor - e.y)) / 900);
      addBullet(world, { x: e.x, y: e.y, vx: 0, vy: 0, gravity: 900, kind: 'bomb', r: 7, life: fall, dmg: 0 });
      addZone(world, 'mortar', e.x - 36, floor - 44, 72, 46, fall, 0.14);
    }
    if (touches(world, e)) hurtPlayer(world, 1, e.x);
  },

  // Paws the floor, then charges. Jump it; a wall leaves it dazed.
  ramhound(stage, world, e, dt) {
    if (e.state === 'idle') {
      face(world, e);
      e.vx = 0;
      if (e.t > 0.8 * patience(world) && onScreen(world, e) && Math.abs(world.player.y - e.y) < 110) {
        go(e, 'paw');
        emit(world, 'telegraph', e.x, e.y - 20, 'charge');
      }
    } else if (e.state === 'paw') {
      e.vx = 0;
      if (e.t > 0.6 * patience(world)) go(e, 'charge');
    } else if (e.state === 'charge') {
      e.vx = footingAhead(stage, world, e, e.facing) ? e.facing * 430 : 0;
      if (e.vx === 0 || e.t > 1.1) go(e, 'dazed');
    } else {
      e.vx = 0;
      if (e.t > 1.3) go(e, 'idle');
    }
    const hitWall = walk(stage, world, e, dt);
    if (e.state === 'charge') {
      if (hitWall) {
        go(e, 'dazed');
        emit(world, 'slam', e.x + e.facing * 24, e.y, 'ram', 40);
      }
      if (touches(world, e)) hurtPlayer(world, 1, e.x);
    }
  },

  // A loose cart. Jump it or blow it apart.
  cart(_stage, world, e, dt) {
    if (!onScreen(world, e, -80) && e.state === 'idle') return;
    if (e.state === 'idle') {
      e.state = 'roll';
      emit(world, 'warning', e.x, e.y - 30, 'cart');
    }
    e.vx = -210 * speedScale(world);
    e.x += e.vx * dt;
    e.facing = -1;
    if (touches(world, e)) hurtPlayer(world, 1, e.x);
  },
};

export function updateEnemies(
  stage: StageDef,
  world: World,
  dt: number
): void {
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    if (!e.awake) {
      if (!onScreen(world, e, -30)) continue;
      e.awake = true;
    }
    e.flash = Math.max(0, e.flash - dt);
    e.shieldT = Math.max(0, e.shieldT - dt);
    if (e.burn > 0) {
      e.burn -= dt;
      damageEnemy(world, e, 2.2 * dt, { fromX: e.x, kind: 'burn' });
      if (e.hp <= 0) continue;
    }
    if (e.stun > 0) {
      e.stun -= dt;
      if (!HOVERING.includes(e.type) && e.type !== 'turret') {
        e.vx *= 1 - 6 * dt;
        walk(stage, world, e, dt);
      }
      continue;
    }
    e.t += dt;
    BEHAVIOURS[e.type](stage, world, e, dt);
  }

  for (const e of world.enemies) {
    // A dead stoker's tank goes up a moment later.
    if (e.hp <= 0 && e.type === 'stoker' && e.state !== 'gone') {
      addZone(world, 'mortar', e.x - 60, e.y - 90, 120, 96, 0.75, 0.16);
      e.state = 'gone';
    }
  }

  world.enemies = world.enemies.filter(
    e => e.hp > 0 && e.y < stage.killY + 80 && e.x > world.cam.x - 520
  );
}
