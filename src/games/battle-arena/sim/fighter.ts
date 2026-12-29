// One fighter's state machine: buffered intents in, poses and attacks out.
// Hit resolution lives in combat.ts.

import { loadoutFor, type AltChoice } from '../content/alternates';
import { KITS } from '../content/fighters';
import { gainFavour } from './favour';
import { angleDiff, turnToward } from './math';
import {
  BUFFER,
  COMBO_GRACE,
  DOWN_TIME,
  GETUP_TIME,
  GUARD_TIME,
  PARRY_REST,
  PARRY_TIME,
  WHIFF,
} from './tuning';
import { emptyIntent } from './types';
import type {
  Fighter,
  Intent,
  KindId,
  Move,
  Script,
  Strikezone,
  World,
} from './types';

export const has = (f: Fighter, boon: string): boolean => f.boons.has(boon);
export const stacks = (f: Fighter, boon: string): number =>
  f.boons.get(boon) ?? 0;

export const alive = (f: Fighter): boolean => f.state !== 'ko';

export interface SpawnSpec {
  kind: KindId;
  name: string;
  x: number;
  y: number;
  isPlayer?: boolean;
  variant?: number;
  /** Mastered alternates to bring instead of the kit's own. */
  alt?: AltChoice;
}

export function createFighter(id: number, spec: SpawnSpec): Fighter {
  const stats = { ...KITS[spec.kind].stats };
  return {
    id,
    kind: spec.kind,
    name: spec.name,
    isPlayer: spec.isPlayer ?? false,
    boss: null,
    variant: spec.variant ?? 0,
    scale: 1,
    radius: 17,
    stats,
    loadout: loadoutFor(spec.kind, spec.alt),
    power: 1,
    windup: 1,
    tell: 0,
    sharp: 0,
    team: 0,
    hold: 0,
    guile: 0,
    flinch: 0,
    connected: false,
    whiffed: false,
    parryRest: 0,
    phase: 0,
    beat: 0,
    enraged: false,
    image: false,
    mark: null,
    x: spec.x,
    y: spec.y,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    face: Math.atan2(-spec.y, -spec.x),
    hp: stats.hp,
    maxHp: stats.hp,
    poise: stats.poise,
    calm: 0,
    sig: 0,
    state: 'free',
    t: 0,
    dur: 0,
    move: null,
    swing: 0,
    combo: 0,
    comboGrace: 0,
    charge: 0,
    dodgeDir: 0,
    script: null,
    zones: [],
    hit: new Map(),
    dodged: false,
    invuln: 0,
    freeze: 0,
    riposte: 0,
    empowered: 0,
    tempo: 0,
    tempoTime: 0,
    charges: stats.charges,
    recharge: 0,
    burn: 0,
    slow: 0,
    flash: 0,
    hazardRest: 0,
    flying: false,
    lastHitBy: 0,
    secondWind: false,
    unshaken: 0,
    hitsTaken: 0,
    buf: { attack: 0, heavy: 0, dodge: 0, parry: 0, sig: 0 },
    boons: new Map(),
    ai: null,
  };
}

export const sigCost = (f: Fighter): number => (has(f, 'encore') ? 75 : 100);

export const attackSpeed = (f: Fighter): number => 1 + f.tempo * 0.07;

/** Matches hitboxes to how large the figures and their weapons are drawn. */
const REACH = 1.12;

export const reachScale = (f: Fighter): number =>
  REACH * f.scale * (1 + 0.16 * stacks(f, 'long-reach'));

/** Startup of the current swing after riposte, tempo and telegraph scaling. */
export function startupOf(f: Fighter, m: Move): number {
  if (f.riposte > 0) return 0.03;
  const own = (m.startup * f.windup) / attackSpeed(f);
  if (!f.tell) return own;
  // Openers are held long enough to be read; the rest follow their rhythm.
  const tell = f.combo > 1 ? f.tell * 0.62 : f.tell;
  return Math.max(own, f.sharp > 0 ? tell * 0.72 : tell) + f.hold;
}

export function moveLength(f: Fighter, m: Move): number {
  return startupOf(f, m) + m.active + m.recovery / attackSpeed(f);
}

/** The living opponent the fighter most plausibly means to hit. */
export function pickTarget(
  w: World,
  f: Fighter,
  wanted: number,
  range: number
): Fighter | null {
  let best: Fighter | null = null;
  let bestScore = Infinity;
  for (const o of w.fighters) {
    if (o === f || !alive(o)) continue;
    const dx = o.x - f.x;
    const dy = o.y - f.y;
    const d = Math.hypot(dx, dy) - o.radius;
    const locked = o.id === w.lockedId;
    if (d > (locked ? range * 1.5 : range)) continue;
    const off = Math.abs(angleDiff(Math.atan2(dy, dx), wanted));
    const score =
      d + off * 55 - (locked ? 90 : 0) + (o.state === 'down' ? 120 : 0);
    if (score < bestScore) {
      best = o;
      bestScore = score;
    }
  }
  return best;
}

const stickAngle = (i: Intent, fallback: number): number =>
  i.mx || i.my ? Math.atan2(i.my, i.mx) : fallback;

/** Where a new swing should point. */
function aimSwing(w: World, f: Fighter, i: Intent, range: number): void {
  if (i.aim !== null) {
    f.face = i.aim;
    return;
  }
  const wanted = stickAngle(i, f.face);
  f.face = wanted;
  if (!f.isPlayer || !w.lockOn) return;
  const target = pickTarget(w, f, wanted, range);
  if (target) f.face = Math.atan2(target.y - f.y, target.x - f.x);
}

function enter(f: Fighter, state: Fighter['state'], dur = 0): void {
  f.state = state;
  f.t = 0;
  f.dur = dur;
  if (state !== 'attack') f.move = null;
  if (state !== 'script') {
    f.script = null;
    f.zones = [];
  }
}

export function setState(f: Fighter, state: Fighter['state'], dur = 0): void {
  enter(f, state, dur);
}

export function startMove(w: World, f: Fighter, m: Move): void {
  enter(f, 'attack');
  f.move = m;
  f.hold = 0;
  f.dur = moveLength(f, m);
  f.swing = ++w.swingId;
  f.hit.clear();
  f.connected = false;
  f.whiffed = false;
  f.hold = f.guile && f.combo <= 1 ? w.rng() * f.guile : 0;
  f.dur += f.hold;
}

function startLight(w: World, f: Fighter, i: Intent): void {
  const lights = KITS[f.kind].lights;
  const index = f.comboGrace > 0 ? f.combo % lights.length : 0;
  f.buf.attack = 0;
  f.combo = index + 1;
  aimSwing(w, f, i, 150);
  startMove(w, f, lights[index]);
}

function startHeavy(w: World, f: Fighter, i: Intent): void {
  const { heavy, charge } = f.loadout;
  f.buf.heavy = 0;
  const fromString = f.comboGrace > 0 && f.combo > 0;
  f.combo = 0;
  aimSwing(w, f, i, 160);
  if (charge > 0 && !fromString) {
    enter(f, 'charge');
    f.charge = 0;
    w.events.push({ t: 'charge', x: f.x, y: f.y, player: f.isPlayer });
    return;
  }
  // Ending a string with the heavy comes out faster than opening with it.
  const m = fromString ? { ...heavy, startup: heavy.startup * 0.65 } : heavy;
  startMove(w, f, m);
}

/** A held heavy lets go: more charge, more reach, damage and stagger. */
export function chargedHeavy(f: Fighter, held: number): Move {
  const { heavy, charge } = f.loadout;
  const k = Math.min(1, held / charge);
  const shape = heavy.shape;
  return {
    ...heavy,
    startup: 0.14,
    dmg: heavy.dmg * (1 + 0.7 * k),
    poise: heavy.poise * (1 + 0.6 * k),
    unblockable: k > 0.95 || heavy.unblockable,
    shape:
      shape.t === 'circle' ? { ...shape, r: shape.r * (1 + 0.35 * k) } : shape,
  };
}

function startDodge(w: World, f: Fighter, i: Intent): void {
  f.buf.dodge = 0;
  f.charges -= 1;
  const dir = i.mx || i.my ? Math.atan2(i.my, i.mx) : f.face + Math.PI;
  enter(f, 'dodge', f.stats.dodgeTime);
  f.dodgeDir = dir;
  f.dodged = false;
  f.invuln = Math.max(f.invuln, f.stats.iframes);
  f.hit.clear();
  w.events.push({ t: 'dodge', x: f.x, y: f.y, player: f.isPlayer });
}

function startParry(w: World, f: Fighter, i: Intent): void {
  f.buf.parry = 0;
  f.combo = 0;
  aimSwing(w, f, i, 140);
  enter(f, 'parry', PARRY_TIME);
}

/** Arms up toward `face`: light blows glance off until it drops. */
export function startGuard(f: Fighter, face: number, dur = GUARD_TIME): void {
  enter(f, 'guard', dur);
  f.face = face;
  f.vx = f.vy = 0;
}

/** A rival who has felt enough of one string slips out of it. */
export function breakFree(w: World, f: Fighter, from: Fighter): void {
  const away = Math.atan2(f.y - from.y, f.x - from.x);
  const intent = emptyIntent();
  intent.mx = Math.cos(away);
  intent.my = Math.sin(away);
  f.charges = Math.max(1, f.charges);
  startDodge(w, f, intent);
  f.kx = f.ky = 0;
}

export function startScript(
  w: World,
  f: Fighter,
  script: Script,
  target: Fighter | null
): void {
  enter(f, 'script', script.duration);
  f.script = script;
  if (script.tempo) {
    f.tempo = 5;
    f.tempoTime = script.tempo;
  }
  f.swing = ++w.swingId;
  f.hit.clear();
  if (script.invuln) f.invuln = Math.max(f.invuln, script.invuln[1]);
  const aimX = target ? target.x : f.x + Math.cos(f.face) * 110;
  const aimY = target ? target.y : f.y + Math.sin(f.face) * 110;
  f.zones = script.strikes.map((s): Strikezone => {
    if (s.anchor === 'target') {
      return { x: aimX, y: aimY, face: f.face, done: false };
    }
    if (s.anchor === 'spread') {
      const a = w.rng() * Math.PI * 2;
      const d = Math.sqrt(w.rng()) * w.ringRadius * 0.85;
      return {
        x: Math.cos(a) * d,
        y: Math.sin(a) * d,
        face: f.face,
        done: false,
      };
    }
    return { x: f.x, y: f.y, face: f.face, done: false };
  });
  w.events.push({
    t: 'script',
    x: f.x,
    y: f.y,
    id: f.id,
    player: f.isPlayer,
  });
}

/** Starts whatever the buffers ask for, most defensive first. */
function takeAction(w: World, f: Fighter, i: Intent): boolean {
  if (f.buf.sig > 0) {
    f.buf.sig = 0;
    if (f.sig >= sigCost(f)) {
      f.sig -= sigCost(f);
      aimSwing(w, f, i, 220);
      startScript(w, f, f.loadout.special, pickTarget(w, f, f.face, 220));
      return true;
    }
    if ((f.isPlayer || f.ai?.persona === 'showman') && f.state === 'free') {
      // No meter: salute the stands instead. Risky, and they love it.
      enter(f, 'taunt', 0.9);
      w.events.push({
        t: 'taunt',
        x: f.x,
        y: f.y,
        id: f.id,
        player: f.isPlayer,
      });
      return true;
    }
  }
  if (f.buf.parry > 0 && f.parryRest === 0) {
    startParry(w, f, i);
    return true;
  }
  if (f.buf.dodge > 0 && f.charges > 0) {
    startDodge(w, f, i);
    return true;
  }
  if (f.buf.heavy > 0) {
    startHeavy(w, f, i);
    return true;
  }
  if (f.buf.attack > 0) {
    startLight(w, f, i);
    return true;
  }
  return false;
}

/** Steps forward with a swing, stopping short of bodies. */
function lunge(w: World, f: Fighter, distance: number, dt: number): void {
  if (distance === 0) return;
  const cx = Math.cos(f.face);
  const cy = Math.sin(f.face);
  for (const o of f.move?.through ? [] : w.fighters) {
    if (o === f || !alive(o)) continue;
    const dx = o.x - f.x;
    const dy = o.y - f.y;
    const along = dx * cx + dy * cy;
    const side = Math.abs(dy * cx - dx * cy);
    if (along > 0 && along < f.radius + o.radius + 8 && side < o.radius + 6) {
      return;
    }
  }
  f.x += cx * distance * dt;
  f.y += cy * distance * dt;
}

function stepFree(w: World, f: Fighter, i: Intent, dt: number): void {
  if (takeAction(w, f, i)) return;
  const len = Math.hypot(i.mx, i.my);
  const speed =
    f.stats.speed * (1 + 0.13 * stacks(f, 'fleet')) * (f.slow > 0 ? 0.55 : 1);
  if (len > 0.05) {
    const k = Math.min(1, len) / len;
    f.vx = i.mx * k * speed;
    f.vy = i.my * k * speed;
  } else {
    f.vx = 0;
    f.vy = 0;
  }
  f.x += f.vx * dt;
  f.y += f.vy * dt;
  const wanted = i.aim ?? (len > 0.05 ? Math.atan2(i.my, i.mx) : null);
  if (wanted !== null) f.face = turnToward(f.face, wanted, 16 * dt);
}

function stepAttack(w: World, f: Fighter, i: Intent, dt: number): void {
  const m = f.move!;
  const before = f.t;
  f.t += dt;
  const startup = startupOf(f, m);
  const activeEnd = startup + m.active;
  if (before < startup && f.t >= startup) {
    w.events.push({
      t: 'swing',
      x: f.x,
      y: f.y,
      sound: m.sound,
      player: f.isPlayer,
      heavy: !!m.down,
    });
  }
  const from = startup * 0.55;
  if (f.t > from && f.t <= activeEnd) {
    lunge(w, f, m.lunge / Math.max(0.01, activeEnd - from), dt);
  }
  const isHeavy = m.id === f.loadout.heavy.id;
  if (before <= activeEnd && f.t > activeEnd && !f.connected) {
    f.whiffed = true;
    f.dur += m.recovery * WHIFF;
  }
  if (f.t > activeEnd && f.whiffed) {
    // A miss is a commitment: only a late dodge or parry gets out of it.
    if (f.t >= activeEnd + m.recovery) {
      if (f.buf.dodge > 0 && f.charges > 0) return startDodge(w, f, i);
      if (f.buf.parry > 0 && f.parryRest === 0) return startParry(w, f, i);
    }
  } else if (f.t > activeEnd) {
    // Recovery can always be cut short by a dodge or parry after a light;
    // a heavy is a commitment until its cancel point.
    const open = f.t >= activeEnd + m.cancel;
    if (open || !isHeavy) {
      if (f.buf.dodge > 0 && f.charges > 0) return startDodge(w, f, i);
      if (f.buf.parry > 0 && f.parryRest === 0) return startParry(w, f, i);
    }
    if (open) {
      if (f.buf.sig > 0 && f.sig >= sigCost(f)) {
        takeAction(w, f, i);
        return;
      }
      if (!isHeavy) {
        f.comboGrace = COMBO_GRACE;
        const last = f.combo >= KITS[f.kind].lights.length;
        if (f.buf.heavy > 0) return startHeavy(w, f, i);
        if (f.buf.attack > 0 && !last) return startLight(w, f, i);
      }
    }
  }
  if (f.t >= f.dur) {
    f.comboGrace = isHeavy || f.whiffed ? 0 : COMBO_GRACE;
    if (f.whiffed) f.combo = 0;
    if (f.combo >= KITS[f.kind].lights.length) {
      f.combo = 0;
      f.comboGrace = 0;
    }
    enter(f, 'free');
  }
}

function stepScript(w: World, f: Fighter, i: Intent, dt: number): void {
  const s = f.script!;
  const before = f.t;
  f.t += dt;
  s.strikes.forEach((strike, n) => {
    const zone = f.zones[n];
    if (strike.anchor === 'self') {
      // A self strike is centred on the caster until it lands.
      zone.x = f.x;
      zone.y = f.y;
    }
    if (before < strike.at && f.t >= strike.at) {
      zone.done = true;
      const r =
        strike.shape.t === 'circle'
          ? strike.shape.r
          : strike.shape.t === 'arc'
            ? strike.shape.reach
            : strike.shape.len * 0.5;
      w.events.push({
        t: 'strike',
        x: zone.x,
        y: zone.y,
        r: r * f.scale,
        player: f.isPlayer,
      });
    }
  });

  if (s.motion === 'drift') {
    const len = Math.hypot(i.mx, i.my);
    if (len > 0.05) {
      f.x += (i.mx / len) * f.stats.speed * 0.6 * dt;
      f.y += (i.my / len) * f.stats.speed * 0.6 * dt;
    }
  } else if (s.motion === 'leap' && s.travel) {
    const [a, b] = s.travel;
    const zone = f.zones[s.strikes.findIndex(k => k.anchor === 'target')];
    if (zone && f.t > a && before < b) {
      const left = Math.max(dt, b - before);
      const k = Math.min(1, dt / left);
      f.x += (zone.x - f.x) * k;
      f.y += (zone.y - f.y) * k;
    }
  } else if (s.motion === 'charge' && s.travel) {
    const [a, b] = s.travel;
    if (f.t > a && f.t <= b) {
      f.x += Math.cos(f.face) * (s.speed ?? 400) * dt;
      f.y += Math.sin(f.face) * (s.speed ?? 400) * dt;
    }
  } else if (s.motion === 'blink') {
    s.strikes.forEach(strike => {
      if (before < strike.at - 0.06 && f.t >= strike.at - 0.06) {
        const target = pickTarget(w, f, f.face, 260);
        if (target) {
          const a = w.rng() * Math.PI * 2;
          f.x = target.x + Math.cos(a) * 30;
          f.y = target.y + Math.sin(a) * 30;
          f.face = Math.atan2(target.y - f.y, target.x - f.x);
          w.events.push({ t: 'dodge', x: f.x, y: f.y, player: f.isPlayer });
        }
      }
    });
  }
  if (f.t >= s.duration) enter(f, 'free');
}

export function stepFighter(
  w: World,
  f: Fighter,
  intent: Intent,
  dt: number
): void {
  if (f.state === 'ko' || f.state === 'victory') {
    f.t += dt;
    f.flash = Math.max(0, f.flash - dt);
    return;
  }
  // Presses are remembered even through hit-stop.
  if (intent.attack) f.buf.attack = BUFFER;
  if (intent.heavy) f.buf.heavy = BUFFER;
  if (intent.dodge) f.buf.dodge = BUFFER;
  if (intent.parry) f.buf.parry = BUFFER;
  if (intent.sig) f.buf.sig = BUFFER;
  if (f.freeze > 0) {
    f.freeze -= dt;
    return;
  }

  f.invuln = Math.max(0, f.invuln - dt);
  f.riposte = Math.max(0, f.riposte - dt);
  f.empowered = Math.max(0, f.empowered - dt);
  f.flash = Math.max(0, f.flash - dt);
  f.slow = Math.max(0, f.slow - dt);
  f.hazardRest = Math.max(0, f.hazardRest - dt);
  f.unshaken = Math.max(0, f.unshaken - dt);
  f.sharp = Math.max(0, f.sharp - dt);
  f.parryRest = Math.max(0, f.parryRest - dt);
  f.comboGrace = Math.max(0, f.comboGrace - dt);
  if (f.comboGrace === 0 && f.state === 'free') f.combo = 0;
  if (f.tempoTime > 0) {
    f.tempoTime -= dt;
    if (f.tempoTime <= 0) f.tempo = 0;
  }
  const maxCharges = f.stats.charges;
  if (f.charges < maxCharges) {
    f.recharge += dt;
    if (f.recharge >= 0.75) {
      f.recharge = 0;
      f.charges += 1;
    }
  }
  f.calm += dt;
  if (f.calm > 0.9) f.flinch = 0;
  if (f.calm > 1.6) {
    f.poise = Math.min(f.stats.poise, f.poise + f.stats.poise * 0.5 * dt);
  }

  switch (f.state) {
    case 'free':
      if (intent.block) startGuard(f, intent.aim ?? f.face);
      else stepFree(w, f, intent, dt);
      break;
    case 'attack':
      stepAttack(w, f, intent, dt);
      break;
    case 'charge': {
      const max = f.loadout.charge;
      f.t += dt;
      f.charge = Math.min(max, f.charge + dt);
      if (intent.mx || intent.my) {
        f.face = turnToward(f.face, Math.atan2(intent.my, intent.mx), 5 * dt);
      }
      if (f.buf.dodge > 0 && f.charges > 0) {
        startDodge(w, f, intent);
      } else if ((!intent.heavyHeld && f.t > 0.18) || f.t > max + 0.5) {
        startMove(w, f, chargedHeavy(f, f.charge));
      }
      break;
    }
    case 'dodge': {
      f.t += dt;
      const T = f.dur;
      const k = Math.max(0, 1 - f.t / T);
      const speed = (f.stats.dodgeDist * 2 * k) / T;
      f.x += Math.cos(f.dodgeDir) * speed * dt;
      f.y += Math.sin(f.dodgeDir) * speed * dt;
      if (f.t >= T * 0.75 && (f.buf.attack > 0 || f.buf.heavy > 0)) {
        if (has(f, 'slipstream')) f.empowered = 0.8;
        enter(f, 'free');
        takeAction(w, f, intent);
      } else if (f.t >= T) {
        enter(f, 'free');
      }
      break;
    }
    case 'down':
      f.t += dt;
      if (f.t >= f.dur) {
        enter(f, 'getup', GETUP_TIME);
        f.invuln = GETUP_TIME + 0.25;
      }
      break;
    case 'script':
      stepScript(w, f, intent, dt);
      break;
    case 'parry':
      f.t += dt;
      if (f.t >= f.dur) {
        f.parryRest = PARRY_REST;
        enter(f, 'free');
      }
      break;
    default:
      // hurt, stagger, guard, getup, taunt
      f.t += dt;
      if (f.t >= f.dur) {
        const taunted = f.state === 'taunt';
        enter(f, 'free');
        if (taunted) {
          f.sig = Math.min(100, f.sig + 12);
          // Only your own showing off counts with your crowd.
          if (f.isPlayer) gainFavour(w, 14, 'taunt');
        }
      }
  }
}

export const knockDown = (f: Fighter): void => enter(f, 'down', DOWN_TIME);
