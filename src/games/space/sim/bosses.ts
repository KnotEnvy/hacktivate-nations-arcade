// Four flagships, three phases each. Phase follows total armour left; every
// attack that could surprise is preceded by a telegraph.
import { VIEW } from '../data/constants';
import type { Stage } from '../data/stages';
import { makeEnemy } from './enemies';
import { aimAt, fan, foeShot, ring, wall } from './patterns';
import type { Boss, BossKind, BossPart } from './types';
import type { World } from './world';

const DOWN = Math.PI / 2;
const STATION_Y = 172;

const part = (
  w: World,
  role: BossPart['role'],
  dx: number,
  dy: number,
  r: number,
  hp: number
): BossPart => ({
  id: w.nextId(),
  role,
  dx,
  dy,
  r,
  hp,
  maxHp: hp,
  flash: 0,
  telegraph: 0,
});

function partsFor(w: World, kind: BossKind, k: number) {
  switch (kind) {
    case 'ironclad':
      return {
        core: part(w, 'core', 0, 6, 46, 520 * k),
        parts: [
          part(w, 'turret', -108, 16, 27, 170 * k),
          part(w, 'turret', 108, 16, 27, 170 * k),
        ],
      };
    case 'queen':
      return {
        core: part(w, 'core', 0, 4, 50, 760 * k),
        parts: [
          part(w, 'claw', -112, 44, 28, 190 * k),
          part(w, 'claw', 112, 44, 28, 190 * k),
        ],
      };
    case 'stormwhale':
      return {
        core: part(w, 'core', 0, 0, 40, 1150 * k),
        parts: [] as BossPart[],
      };
    case 'gatekeeper':
      return {
        core: part(w, 'core', 0, 0, 46, 900 * k),
        parts: [0, 1, 2, 3].map(() => part(w, 'node', 0, 0, 22, 120 * k)),
      };
  }
}

export function createBoss(w: World, stage: Stage, tour: number): Boss {
  const { core, parts } = partsFor(w, stage.boss, 1 + tour * 0.6);
  return {
    kind: stage.boss,
    name: stage.bossName,
    x: VIEW.w / 2,
    y: -170,
    core,
    parts,
    phase: 1,
    t: 0,
    clocks: [1.4, 2.4, 4],
    entered: false,
    angle: 0,
    targetX: VIEW.w / 2,
    trail: [],
  };
}

export const partX = (b: Boss, p: BossPart): number => b.x + p.dx;
export const partY = (b: Boss, p: BossPart): number => b.y + p.dy;

export function bossHealth(b: Boss): number {
  let hp = Math.max(0, b.core.hp);
  let max = b.core.maxHp;
  for (const p of b.parts) {
    hp += Math.max(0, p.hp);
    max += p.maxHp;
  }
  return hp / max;
}

/** The core shrugs off most fire while its guardians still stand. */
export const coreArmoured = (b: Boss): boolean =>
  (b.kind === 'ironclad' || b.kind === 'gatekeeper') &&
  b.parts.some(p => p.hp > 0);

/** Chain segments of the Stormwhale, head first. */
export const whaleSegments = (b: Boss): Array<{ x: number; y: number }> => {
  const out = [];
  for (let i = 1; i <= 7; i++) {
    const at = b.trail[Math.min(b.trail.length - 1, i * 9)];
    if (at) out.push(at);
  }
  return out;
};

const tick = (b: Boss, i: 0 | 1 | 2, dt: number, every: number): boolean => {
  b.clocks[i] -= dt;
  if (b.clocks[i] > 0) return false;
  b.clocks[i] = every;
  return true;
};

const fired = (w: World, x: number, heavy = false): void =>
  w.emit({ type: 'enemyFire', x, heavy });

function ironclad(w: World, b: Boss, dt: number): void {
  if (b.phase === 3) b.x = 400 + Math.sin(b.t * 1.1) * 230;
  else b.x += (400 + Math.sin(b.t * 0.5) * 140 - b.x) * Math.min(1, dt * 2);

  const turrets = b.parts.filter(p => p.hp > 0);
  // Sides alternate, so there is always one quiet flank.
  const side = Math.floor((b.t + Math.max(0, b.clocks[0])) / 1.7) % 2 ? 1 : -1;
  const gun = turrets.find(p => Math.sign(p.dx) === side) ?? turrets[0];
  for (const p of turrets) {
    p.telegraph = p === gun && b.clocks[0] < 0.45 ? 1 - b.clocks[0] / 0.45 : 0;
  }
  // the first phase is the lesson: slower, sparser, with room between volleys
  const opening = b.phase === 1;
  if (gun && tick(b, 0, dt, opening ? 2.3 : 1.7)) {
    const x = partX(b, gun);
    const y = partY(b, gun) + 24;
    const spread = opening ? 0.55 : 0.42;
    fan(w, x, y, aimAt(w, x, y), 3, spread, opening ? 160 : 185, 'dart');
    fired(w, x);
  }
  if (opening && tick(b, 1, dt, 4.6)) {
    fan(w, b.x, b.y + 50, DOWN, 4, 1.6, 118);
    fired(w, b.x, true);
  }
  if (b.phase === 2 && tick(b, 1, dt, 2.7)) {
    b.angle += 0.9;
    ring(w, b.x, b.y + 10, 20, 125, DOWN + Math.sin(b.angle) * 0.8, 1);
    fired(w, b.x, true);
  }
  if (b.phase === 3 && tick(b, 1, dt, 0.17)) {
    b.angle += 0.27;
    foeShot(w, b.x, b.y + 16, b.angle, 135);
    foeShot(w, b.x, b.y + 16, b.angle + Math.PI, 135);
  }
}

function queen(w: World, b: Boss, dt: number): void {
  b.x += (b.targetX - b.x) * Math.min(1, dt * 1.2);
  if (tick(b, 2, dt, b.phase === 3 ? 2 : 3)) {
    b.targetX = 190 + w.rng() * 420;
    const drones = w.enemies.filter(e => e.kind === 'drone').length;
    if (drones < 6) {
      for (const dir of [-1, 1] as const) {
        makeEnemy(w, 'drone', b.x + dir * 40, b.y + 60, 0, 0, dir).vx =
          dir * 90;
      }
    }
  }
  if (tick(b, 0, dt, b.phase === 3 ? 2 : 2.9)) {
    b.angle += 2.4;
    wall(w, b.y + 66, 400 + Math.sin(b.angle) * 270, 150, 130);
    fired(w, b.x, true);
  }
  const claws = b.parts.filter(p => p.hp > 0);
  if (b.phase >= 2 && tick(b, 1, dt, 1.7)) {
    if (claws.length) {
      for (const c of claws) {
        const x = partX(b, c);
        fan(w, x, partY(b, c) + 24, DOWN, 5, 1.3, 175, 'dart');
        fired(w, x);
      }
    } else {
      const a = aimAt(w, b.x, b.y + 40);
      fan(w, b.x, b.y + 40, a, 5, 0.7, 200, 'heavy');
      fired(w, b.x, true);
    }
  }
  for (const c of claws) {
    c.dy = 44 + Math.sin(b.t * 2 + (c.dx < 0 ? 0 : Math.PI)) * 14;
    c.telegraph = b.phase >= 2 && b.clocks[1] < 0.4 ? 1 - b.clocks[1] / 0.4 : 0;
  }
}

function stormwhale(w: World, b: Boss, dt: number): void {
  const rate = b.phase === 3 ? 1.25 : 1;
  b.angle += dt * 0.75 * rate;
  const tx = 400 + Math.sin(b.angle) * 290;
  const ty = 234 + Math.sin(b.angle * 2) * 66;
  b.x += (tx - b.x) * Math.min(1, dt * 3);
  b.y += (ty - b.y) * Math.min(1, dt * 3);
  b.trail.unshift({ x: b.x, y: b.y });
  if (b.trail.length > 70) b.trail.pop();

  if (b.phase !== 2 && tick(b, 0, dt, b.phase === 3 ? 2.6 : 3)) {
    const offset = w.rng() * 90;
    const near = w.player.x + (w.rng() - 0.5) * 60;
    for (const x of [near, (near + 190 + offset) % 800, (near + 560) % 800]) {
      w.hazards.push({ x, width: 62, warn: 1, live: 0.45, fromY: 0 });
      w.emit({ type: 'warn', x });
    }
  }
  if (b.phase >= 2 && tick(b, 1, dt, b.phase === 3 ? 2.4 : 0.14)) {
    if (b.phase === 2) {
      const a = b.t * 2.3;
      foeShot(w, b.x, b.y, a, 145);
      foeShot(w, b.x, b.y, a + (Math.PI * 2) / 3, 145);
      foeShot(w, b.x, b.y, a + (Math.PI * 4) / 3, 145);
    } else {
      ring(w, b.x, b.y, 20, 135, aimAt(w, b.x, b.y), 0.8);
      fired(w, b.x, true);
    }
  }
  if (tick(b, 2, dt, 2.2)) {
    const segments = whaleSegments(b);
    for (const at of [segments[2], segments[5]]) {
      if (!at) continue;
      fan(w, at.x, at.y, aimAt(w, at.x, at.y), 2, 0.2, 180, 'dart');
      fired(w, at.x);
    }
  }
}

function gatekeeper(w: World, b: Boss, dt: number): void {
  b.x += (400 + Math.sin(b.t * 0.45) * 120 - b.x) * Math.min(1, dt * 2);
  b.angle += dt * (b.phase === 3 ? 1.1 : 0.55);
  const radius = 108 + (b.phase === 2 ? Math.sin(b.t * 1.3) * 30 : 0);
  b.parts.forEach((p, i) => {
    const a = b.angle + (i / b.parts.length) * Math.PI * 2;
    p.dx = Math.cos(a) * radius;
    p.dy = Math.sin(a) * radius * 0.6;
  });
  const nodes = b.parts.filter(p => p.hp > 0);

  if (nodes.length && tick(b, 0, dt, 0.55)) {
    const node = nodes[Math.floor(b.t / 0.55) % nodes.length];
    const x = partX(b, node);
    const y = partY(b, node);
    foeShot(w, x, y, aimAt(w, x, y), 200, 'dart');
    fired(w, x);
  }
  // Beams: a warned line straight down from the core.
  if (b.phase >= 2 && tick(b, 1, dt, 3.2)) {
    for (const x of [b.x, w.player.x]) {
      w.hazards.push({ x, width: 46, warn: 1.15, live: 0.7, fromY: b.y });
      w.emit({ type: 'warn', x });
    }
  }
  if (tick(b, 2, dt, b.phase === 3 ? 0.16 : 2.8)) {
    if (b.phase === 3) {
      const a = b.t * 1.9;
      for (let i = 0; i < 3; i++) {
        foeShot(w, b.x, b.y, a + (i * Math.PI * 2) / 3, 135);
      }
    } else {
      b.clocks[2] = 2.8;
      ring(w, b.x, b.y, 24, 130, DOWN + Math.sin(b.t), 0.9);
      fired(w, b.x, true);
    }
  }
}

const SCRIPTS: Record<BossKind, (w: World, b: Boss, dt: number) => void> = {
  ironclad,
  queen,
  stormwhale,
  gatekeeper,
};

export function updateBoss(w: World, dt: number): void {
  const b = w.boss;
  if (!b) return;
  if (b.core.flash > 0) b.core.flash -= dt;
  for (const p of b.parts) if (p.flash > 0) p.flash -= dt;

  if (!b.entered) {
    b.y += 130 * dt;
    b.trail.unshift({ x: b.x, y: b.y });
    if (b.trail.length > 70) b.trail.pop();
    if (b.y >= STATION_Y) {
      b.y = STATION_Y;
      b.entered = true;
    }
    if (b.kind === 'gatekeeper') {
      b.parts.forEach((p, i) => {
        const a = (i / b.parts.length) * Math.PI * 2;
        p.dx = Math.cos(a) * 108;
        p.dy = Math.sin(a) * 65;
      });
    }
    return;
  }

  b.t += dt;
  w.stats.bossTime += dt;
  const health = bossHealth(b);
  const guardsDown = b.parts.length > 0 && b.parts.every(p => p.hp <= 0);
  let phase: Boss['phase'] = health > 0.66 ? 1 : health > 0.33 ? 2 : 3;
  if (guardsDown && phase === 1) phase = 2;
  if (phase > b.phase) {
    b.phase = phase;
    b.clocks = [1.2, 1.6, 2.2];
    w.foeShots.length = 0;
    w.hazards.length = 0;
    w.items.push({
      x: b.x,
      y: b.y + 40,
      kind: w.stage <= 4 && w.player.hull < w.player.maxHull ? 'heal' : 'bomb',
      t: 0,
    });
    w.emit({ type: 'bossPhase', x: b.x, y: b.y, phase });
  }
  // Later tours reload faster; movement keeps its own clock.
  for (let i = 0; i < 3; i++) b.clocks[i] -= dt * (w.aggression - 1);
  SCRIPTS[b.kind](w, b, dt);
}
