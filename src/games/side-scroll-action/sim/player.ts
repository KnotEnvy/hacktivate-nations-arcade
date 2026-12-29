import {
  AIR_ACCEL,
  AIR_DECEL,
  APEX_GRAVITY_SCALE,
  APEX_SPEED,
  COYOTE,
  CROUCH_HEIGHT,
  DASH_COOLDOWN,
  DASH_GRACE,
  DROP_THROUGH_TIME,
  GRAVITY_FALL,
  GRAVITY_RISE,
  GROUND_ACCEL,
  GROUND_DECEL,
  JUMP_BUFFER,
  JUMP_CUT,
  MAX_FALL,
} from '../core/constants';
import type { StageDef } from '../content/stageTypes';
import { DIFFICULTIES, RUNNERS } from '../meta/runners';
import { damageTarget, hurtPlayer, targets } from './combat';
import { bodyRect, isClear, moveBody, moverDelta, overlaps } from './physics';
import { approach, emit } from './util';
import { coolSlot, fireWeapon, newSlot } from './weapons';
import type { Intent, Loadout, Player, Rect, World } from './types';

export function maxHealth(
  loadout: Loadout,
  difficulty: World['difficulty'],
  extraHealth: boolean
): number {
  return Math.max(
    2,
    RUNNERS[loadout.runner].hp +
      loadout.plating +
      DIFFICULTIES[difficulty].hpBonus +
      (extraHealth ? 2 : 0)
  );
}

export function createPlayer(
  loadout: Loadout,
  x: number,
  y: number,
  hp: number
): Player {
  const def = RUNNERS[loadout.runner];
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    w: def.w,
    h: def.h,
    facing: 1,
    onGround: true,
    groundId: null,
    coyote: COYOTE,
    buffer: 0,
    jumping: false,
    airJumps: def.airJumps,
    airDash: true,
    dashT: 0,
    dashCd: 0,
    dashDir: 1,
    dashHits: [],
    dropT: 0,
    dropId: null,
    hover: def.hover,
    hovering: false,
    crouching: false,
    locked: false,
    aimX: 1,
    aimY: 0,
    hp,
    maxHp: hp,
    invuln: 0,
    hurtT: 0,
    deadT: 0,
    dead: false,
    meleeT: 0,
    meleeCd: 0,
    meleeHits: [],
    slots: [
      newSlot('rivet', loadout.rivetMod),
      loadout.secondary ? newSlot(loadout.secondary, loadout.secondaryMod) : null,
    ],
    active: 0,
    safeX: x,
    safeY: y,
    landT: 0,
    runPhase: 0,
    recoil: 9,
  };
}

export const MELEE_ACTIVE = 0.17;

/** The arc a melee swing covers, in front of or above the runner. */
export function meleeBox(world: World): Rect | null {
  const p = world.player;
  if (p.meleeT <= 0.04) return null;
  const reach = RUNNERS[world.loadout.runner].meleeReach;
  if (p.aimY < -0.9) {
    return { x: p.x - reach / 2, y: p.y - p.h - reach + 6, w: reach, h: reach };
  }
  const x = p.facing > 0 ? p.x - 4 : p.x - reach + 4;
  return { x, y: p.y - p.h - 8, w: reach, h: p.h + 10 };
}

function setAim(p: Player, intent: Intent): void {
  const ax = intent.moveX;
  let ay: number = intent.aimY;
  if (ax !== 0) p.facing = ax;
  // Down on solid footing is a duck, not a shot into the floor.
  if (ay > 0 && ax === 0 && p.onGround && !p.locked) ay = 0;
  let x: number = ax;
  if (ay === 0) x = p.facing;
  else if (ax === 0 && p.locked && ay > 0) x = p.facing;
  const len = Math.hypot(x, ay) || 1;
  p.aimX = x / len;
  p.aimY = ay / len;
}

function setStance(stage: StageDef, world: World, intent: Intent): void {
  const p = world.player;
  const def = RUNNERS[world.loadout.runner];
  const wants =
    intent.aimY > 0 &&
    intent.moveX === 0 &&
    p.onGround &&
    !p.locked &&
    p.dashT <= 0;
  if (wants) {
    p.crouching = true;
    p.h = CROUCH_HEIGHT;
  } else if (p.crouching) {
    const standing = bodyRect({ x: p.x, y: p.y, w: p.w, h: def.h });
    if (isClear(stage, world, standing)) {
      p.crouching = false;
      p.h = def.h;
    }
  }
}

function startDash(world: World, intent: Intent): void {
  const p = world.player;
  const def = RUNNERS[world.loadout.runner];
  p.dashT = def.dashTime;
  p.dashDir = intent.moveX || p.facing;
  p.facing = p.dashDir;
  p.dashCd = DASH_COOLDOWN - 0.07 * world.loadout.dashCoil;
  p.invuln = Math.max(p.invuln, def.dashTime + DASH_GRACE);
  p.dashHits = [];
  p.meleeT = 0;
  p.hurtT = 0;
  p.jumping = false;
  if (!p.onGround) p.airDash = false;
  emit(world, 'dash', p.x, p.y - p.h / 2, world.loadout.runner, p.dashDir);
}

function move(stage: StageDef, world: World, intent: Intent, dt: number): void {
  const p = world.player;
  const def = RUNNERS[world.loadout.runner];

  if (p.groundId) {
    const delta = moverDelta(stage, p.groundId, world.time, dt);
    if (delta) {
      p.x += delta.x;
      p.y += delta.y;
    }
  }

  const jump = (speed: number) => {
    p.vy = -speed;
    p.jumping = true;
    p.buffer = 0;
    p.coyote = 0;
    p.onGround = false;
    p.groundId = null;
  };

  // Down + jump on a one-way surface drops through it.
  const dropping = intent.jumpPressed && intent.aimY > 0 && p.onGround && p.groundId !== null;
  if (dropping) {
    p.dropT = DROP_THROUGH_TIME;
    p.dropId = p.groundId;
    p.groundId = null;
    p.onGround = false;
    p.buffer = 0;
    p.coyote = 0;
    p.y += 2;
    p.vy = 120;
  }

  if (p.dashT > 0) {
    p.dashT -= dt;
    p.vx = p.dashDir * def.dashSpeed;
    p.vy = 0;
    // Jumping out of a dash keeps its speed.
    if (p.buffer > 0 && p.coyote > 0) {
      p.dashT = 0;
      jump(def.jumpV);
      emit(world, 'jump', p.x, p.y, 'dash');
    } else if (p.dashT <= 0) {
      p.vx = p.dashDir * def.speed;
    }
  } else {
    const stopped = p.locked || p.crouching;
    let target = stopped || p.hurtT > 0 ? 0 : intent.moveX * def.speed;
    let wind = 0;
    if (!p.onGround) {
      for (const w of stage.winds) {
        if (p.x < w.x0 || p.x > w.x1) continue;
        if ((world.time + w.phase) % w.period < w.on) wind += w.push;
      }
    }
    target += wind;
    const pushing = intent.moveX !== 0 && !stopped;
    const accel = p.onGround
      ? pushing
        ? GROUND_ACCEL
        : GROUND_DECEL
      : pushing
        ? AIR_ACCEL
        : AIR_DECEL;
    p.vx = approach(p.vx, target, (p.hurtT > 0.1 ? 250 : accel) * dt);

    let gravity = p.vy < 0 ? GRAVITY_RISE : GRAVITY_FALL;
    if (!p.onGround && intent.jumpHeld && Math.abs(p.vy) < APEX_SPEED) {
      gravity *= APEX_GRAVITY_SCALE;
    }
    p.vy = Math.min(MAX_FALL, p.vy + gravity * dt);

    if (p.buffer > 0 && p.coyote > 0) {
      jump(def.jumpV);
      emit(world, 'jump', p.x, p.y);
    } else if (intent.jumpPressed && !dropping && !p.onGround && p.coyote <= 0 && p.airJumps > 0) {
      p.airJumps--;
      jump(def.jumpV * 0.86);
      emit(world, 'airjump', p.x, p.y);
    }
    if (p.jumping && !intent.jumpHeld && p.vy < 0) {
      p.vy *= JUMP_CUT;
      p.jumping = false;
    }

    const glide =
      def.hover > 0 && !p.onGround && intent.jumpHeld && p.vy > 70 && p.hover > 0;
    if (glide) {
      if (!p.hovering) emit(world, 'hover', p.x, p.y);
      p.vy = 70;
      p.hover -= dt;
    }
    p.hovering = glide;
  }

  const fallSpeed = p.vy;
  const wasGrounded = p.onGround;
  const result = moveBody(stage, world, p, dt, {
    ignore: p.dropT > 0 ? p.dropId : null,
    dashing: p.dashT > 0,
  });
  if (result.hitWall && p.dashT > 0) p.dashT = 0;
  if (result.landed) {
    p.jumping = false;
    p.hovering = false;
    if (!wasGrounded && fallSpeed > 260) {
      p.landT = 0.15;
      emit(world, 'land', p.x, p.y, '', fallSpeed);
    }
  }
  if (result.solid?.belt) p.x += result.solid.belt * dt;
}

/** Remembers footing that will still be there after a fall. */
function rememberSafeSpot(stage: StageDef, world: World): void {
  const p = world.player;
  if (!p.onGround) return;
  const supports = (x0: number, x1: number, y: number) =>
    Math.abs(y - p.y) < 1 && p.x - 22 >= x0 && p.x + 22 <= x1;
  const steady =
    stage.solids.some(s => !s.belt && supports(s.x, s.x + s.w, s.y)) ||
    stage.ledges.some(l => !l.crumbles && supports(l.x, l.x + l.w, l.y));
  if (!steady) return;
  const danger = stage.hazards.some(
    h =>
      h.kind !== 'signal' &&
      h.kind !== 'rising' &&
      overlaps({ x: p.x - 40, y: p.y - p.h, w: 80, h: p.h + 4 }, h)
  );
  if (danger) return;
  p.safeX = p.x;
  p.safeY = p.y;
}

export function returnToSafety(world: World): void {
  const p = world.player;
  p.x = p.safeX;
  p.y = p.safeY;
  p.vx = 0;
  p.vy = 0;
  p.dashT = 0;
  p.onGround = true;
  p.groundId = null;
}

function swing(world: World): void {
  const box = meleeBox(world);
  if (!box) return;
  const p = world.player;
  const def = RUNNERS[world.loadout.runner];
  let connected = false;
  for (const t of targets(world)) {
    if (p.meleeHits.includes(t.id)) continue;
    if (!overlaps(box, { x: t.x - t.w / 2, y: t.y - t.h / 2, w: t.w, h: t.h })) {
      continue;
    }
    p.meleeHits.push(t.id);
    const landed = damageTarget(world, t, def.meleeDamage, {
      fromX: p.x,
      kind: 'melee',
      stun: 0.25,
    });
    connected ||= landed;
  }
  if (connected) {
    // Steel to steel bleeds heat: melee is how you keep the guns running.
    for (const slot of p.slots) {
      if (!slot) continue;
      slot.heat = Math.max(0, slot.heat - 0.3);
      if (slot.heat <= 0.25 && slot.overheated) {
        slot.overheated = false;
        emit(world, 'vented', p.x, p.y - p.h);
      }
    }
  }
}

function ram(world: World): void {
  const p = world.player;
  const def = RUNNERS[world.loadout.runner];
  if (p.dashT <= 0 || def.dashDamage <= 0) return;
  const box = { x: p.x - p.w, y: p.y - p.h, w: p.w * 2, h: p.h };
  for (const t of targets(world)) {
    if (p.dashHits.includes(t.id) || !t.vulnerable) continue;
    if (!overlaps(box, { x: t.x - t.w / 2, y: t.y - t.h / 2, w: t.w, h: t.h })) {
      continue;
    }
    p.dashHits.push(t.id);
    damageTarget(world, t, def.dashDamage, {
      fromX: p.x,
      kind: 'ram',
      stun: 0.5,
    });
  }
}

const RAISE = Math.SQRT1_2;

/**
 * Auto-fire pulls the trigger only when something is worth shooting. With the
 * stick level it will also lift the barrel to whatever is overhead in front.
 */
function autoTarget(world: World, free: boolean): boolean {
  const p = world.player;
  const slot = p.slots[p.active] ?? p.slots[0];
  if (slot.heat > 0.82) return false;
  const reach = slot.id === 'scatter' ? 270 : slot.id === 'arc' ? 290 : 480;
  const cy = p.y - p.h * 0.72;
  const near = targets(world)
    .filter(t => t.vulnerable)
    .map(t => ({ dx: t.x - p.x, dy: t.y - cy, size: Math.max(t.w, t.h) / 2 + 18 }))
    .filter(t => Math.hypot(t.dx, t.dy) <= reach);
  if (slot.id === 'arc' && near.length) return true;
  const lines: Array<[number, number]> = [[p.aimX, p.aimY]];
  if (free) lines.push([p.facing * RAISE, -RAISE], [0, -1]);
  for (const [x, y] of lines) {
    // Distance from the line of fire, forgiving the target's size.
    const hit = near.some(
      t => Math.hypot(t.dx, t.dy) < 90 || (t.dx * x + t.dy * y > 0 && Math.abs(t.dx * y - t.dy * x) < t.size)
    );
    if (hit) {
      p.aimX = x;
      p.aimY = y;
      return true;
    }
  }
  return false;
}

export function updatePlayer(
  stage: StageDef,
  world: World,
  intent: Intent,
  dt: number
): void {
  const p = world.player;
  if (p.dead) {
    p.deadT += dt;
    p.vy = Math.min(MAX_FALL, p.vy + GRAVITY_FALL * dt);
    p.vx = approach(p.vx, 0, 200 * dt);
    moveBody(stage, world, p, dt, { ignore: null, dashing: false });
    return;
  }

  p.invuln = Math.max(0, p.invuln - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.meleeT = Math.max(0, p.meleeT - dt);
  p.meleeCd = Math.max(0, p.meleeCd - dt);
  p.dropT = Math.max(0, p.dropT - dt);
  p.landT = Math.max(0, p.landT - dt);
  p.recoil += dt;
  for (const slot of p.slots) if (slot) coolSlot(slot, dt);

  const def = RUNNERS[world.loadout.runner];
  if (p.onGround) {
    p.coyote = COYOTE;
    p.airJumps = def.airJumps;
    p.airDash = true;
    p.hover = def.hover;
  } else {
    p.coyote = Math.max(0, p.coyote - dt);
  }
  p.buffer = intent.jumpPressed ? JUMP_BUFFER : Math.max(0, p.buffer - dt);

  p.locked = intent.lockHeld && p.onGround;
  setAim(p, intent);
  setStance(stage, world, intent);

  if (
    intent.dashPressed &&
    p.dashT <= 0 &&
    p.dashCd <= 0 &&
    (p.onGround || p.airDash)
  ) {
    startDash(world, intent);
  }

  if (intent.meleePressed && p.meleeCd <= 0) {
    p.meleeT = MELEE_ACTIVE;
    p.meleeCd = def.meleeCd;
    p.meleeHits = [];
    if (p.dashT > 0) {
      p.dashT = 0;
      p.vx *= 0.45;
    }
    emit(world, 'melee', p.x, p.y - p.h / 2, world.loadout.runner, p.facing);
  }

  if (intent.swapPressed && p.slots[1]) {
    p.active = p.active === 0 ? 1 : 0;
    emit(world, 'swap', p.x, p.y - p.h, p.slots[p.active]!.id);
  }

  move(stage, world, intent, dt);

  if (p.onGround && Math.abs(p.vx) > 30) p.runPhase += (Math.abs(p.vx) * dt) / 82;

  const free = intent.aimY === 0 && !p.locked && !p.crouching;
  if (p.meleeT <= 0.02 && ((world.assists.autoFire && autoTarget(world, free)) || intent.fireHeld)) {
    fireWeapon(world);
  }
  swing(world);
  ram(world);
  rememberSafeSpot(stage, world);

  if (p.y > stage.killY) {
    if (world.peaceful) world.stats.damageTaken++;
    p.invuln = 0;
    returnToSafety(world);
    hurtPlayer(world, 1, p.x - p.facing, 'fall');
    p.vx = 0;
    p.vy = 0;
    p.invuln = 1.4;
    if (p.dead) return;
    emit(world, 'respawn', p.x, p.y);
  }
}
