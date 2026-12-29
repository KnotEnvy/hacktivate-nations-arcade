// Who gets hit, and what it does to them.

import { KITS } from '../content/fighters';
import { award, gainFavour, setFavour } from './favour';
import {
  alive,
  breakFree,
  has,
  knockDown,
  reachScale,
  setState,
  stacks,
  startupOf,
} from './fighter';
import { angleDiff } from './math';
import { DIFFICULTY, STAGGER_TIME } from './tuning';
import type { Fighter, HitSpec, Shape, World } from './types';

export function inShape(
  shape: Shape,
  x: number,
  y: number,
  face: number,
  scale: number,
  tx: number,
  ty: number,
  tr: number
): boolean {
  const dx = tx - x;
  const dy = ty - y;
  if (shape.t === 'circle') {
    const cx = x + Math.cos(face) * shape.off * scale;
    const cy = y + Math.sin(face) * shape.off * scale;
    return Math.hypot(tx - cx, ty - cy) <= shape.r * scale + tr;
  }
  if (shape.t === 'arc') {
    const d = Math.hypot(dx, dy);
    if (d - tr > shape.reach * scale) return false;
    if (d <= tr) return true;
    const off = Math.abs(angleDiff(Math.atan2(dy, dx), face));
    return off <= shape.half + Math.asin(Math.min(1, tr / d));
  }
  const along = dx * Math.cos(face) + dy * Math.sin(face);
  const side = Math.abs(dy * Math.cos(face) - dx * Math.sin(face));
  return (
    along >= -tr &&
    along <= shape.len * scale + tr &&
    side <= (shape.width * scale) / 2 + tr
  );
}

export type HitSource = 'light' | 'heavy' | 'script' | 'echo';

export interface HitInfo {
  source: HitSource;
  moveId: string;
  /** Where the blow came from, for knockback direction. */
  x: number;
  y: number;
  sweet: boolean;
}

/** Damage multiplier from the attacker's passive, boons and position. */
function attackBonus(w: World, a: Fighter, v: Fighter, info: HitInfo): number {
  let mult = a.power * (1 + 0.15 * stacks(a, 'keen-edge'));
  if (a.riposte > 0 && info.source !== 'script') {
    mult *= has(a, 'counterweight') ? 3 : 2;
  }
  if (a.empowered > 0) mult *= 1.6;
  if (a.tempo > 0) mult *= 1 + a.tempo * 0.08;
  if (info.sweet) mult *= 1.25;
  if (a.kind === 'sable') {
    const behind = Math.abs(angleDiff(v.face, a.face)) < 1.1;
    if (behind || v.state === 'stagger') mult *= 1.55;
  }
  if (info.source === 'heavy') mult *= 1 + 0.35 * stacks(a, 'breaker');
  const lights = KITS[a.kind].lights;
  if (info.moveId === lights[lights.length - 1].id && has(a, 'finisher')) {
    mult *= 1.5;
  }
  if (info.source === 'script' && has(a, 'legend') && w.favour >= 67) {
    mult *= 2;
  }
  return mult;
}

function hitStop(w: World, a: Fighter | null, v: Fighter, dmg: number): void {
  const t = Math.min(0.11, 0.035 + dmg * 0.0024);
  v.freeze = Math.max(v.freeze, t);
  // Area specials keep turning; only the victims stop.
  if (a && a.state !== 'script') a.freeze = Math.max(a.freeze, t * 0.8);
}

export function knockOut(
  w: World,
  v: Fighter,
  by: Fighter | null,
  cause: 'blow' | 'hazard' | 'ring' | 'wall' | 'burn'
): void {
  if (!alive(v)) return;
  v.hp = 0;
  setState(v, 'ko');
  v.invuln = 0;
  v.burn = 0;
  w.events.push({
    t: 'ko',
    x: v.x,
    y: v.y,
    id: v.id,
    by: by?.id ?? 0,
    player: v.isPlayer,
    byPlayer: !!by?.isPlayer,
    cause,
  });
  if (by && alive(by)) {
    if (has(by, 'victory-lap')) {
      by.hp = Math.min(by.maxHp, by.hp + by.maxHp * 0.12);
      by.sig = Math.min(100, by.sig + 20);
    }
    by.sig = Math.min(100, by.sig + 14);
  }
  if (by?.isPlayer) {
    w.tally.kos += 1;
    if (cause === 'hazard' || cause === 'wall') w.tally.hazardKos += 1;
    gainFavour(w, cause === 'blow' ? 18 : 24);
    award(w, v.boss ? 2000 : 200);
  } else if (!v.isPlayer) {
    // The crowd enjoys any fall, a little on the player's account.
    gainFavour(w, 3);
  }
}

/** Damage that no defence answers: walls, fire, the ring. */
export function hurtRaw(
  w: World,
  v: Fighter,
  amount: number,
  cause: 'hazard' | 'ring' | 'wall' | 'burn'
): void {
  if (!alive(v)) return;
  let dmg = amount;
  if (v.isPlayer) {
    dmg *= DIFFICULTY[w.difficulty].hurt * (w.damageAssist ? 0.5 : 1);
    w.tally.damageTaken += dmg;
  }
  const by = w.fighters.find(f => f.id === v.lastHitBy) ?? null;
  v.hp -= dmg;
  if (v.hp <= 0) knockOut(w, v, by, cause);
}

function doParry(w: World, a: Fighter, v: Fighter, hit: HitSpec): void {
  const player = v.isPlayer;
  w.events.push({
    t: 'parry',
    x: (a.x + v.x) / 2,
    y: (a.y + v.y) / 2,
    by: v.id,
    to: a.id,
    player: player || a.isPlayer,
  });
  setState(v, 'free');
  v.riposte = 1.3;
  v.invuln = 0.25;
  v.freeze = 0.1;
  a.freeze = 0.1;
  v.sig = Math.min(100, v.sig + 16);
  v.combo = 0;
  v.buf.parry = 0;
  const close = Math.hypot(a.x - v.x, a.y - v.y) < 130 * a.scale;
  if (close) {
    if (a.state !== 'script') {
      setState(a, 'stagger', a.boss ? 0.6 : 1.0);
    }
    const n = Math.atan2(a.y - v.y, a.x - v.x);
    if (v.kind === 'pell' && !a.boss) {
      // Counter throw: over the shoulder.
      a.x = v.x - Math.cos(n) * 46;
      a.y = v.y - Math.sin(n) * 46;
      knockDown(a);
      hurtBy(w, v, a, 12);
    } else {
      a.kx += Math.cos(n) * 150;
      a.ky += Math.sin(n) * 150;
    }
    if (has(v, 'reflect')) hurtBy(w, v, a, 14);
  }
  if (has(v, 'steady')) v.hp = Math.min(v.maxHp, v.hp + 8);
  if (has(v, 'thunderclap')) {
    for (const o of w.fighters) {
      if (o === v || !alive(o) || o.invuln > 0) continue;
      const d = Math.hypot(o.x - v.x, o.y - v.y);
      if (d > 100) continue;
      o.kx += ((o.x - v.x) / Math.max(1, d)) * 420;
      o.ky += ((o.y - v.y) / Math.max(1, d)) * 420;
      o.flying = true;
      o.lastHitBy = v.id;
      hurtBy(w, v, o, 9);
    }
    w.events.push({ t: 'strike', x: v.x, y: v.y, r: 100, player });
  }
  if (player) {
    w.tally.parries += 1;
    gainFavour(w, 11, 'parry');
    award(w, 60);
  }
  void hit;
}

/** Secondary damage from a boon or throw: credited, but no reaction state. */
function hurtBy(w: World, a: Fighter, v: Fighter, dmg: number): void {
  if (!alive(v)) return;
  v.lastHitBy = a.id;
  v.hp -= dmg;
  v.flash = 0.12;
  if (a.isPlayer) w.tally.damageDealt += dmg;
  if (v.hp <= 0) knockOut(w, v, a, 'blow');
}

export function strikeFighter(
  w: World,
  a: Fighter | null,
  v: Fighter,
  spec: HitSpec,
  info: HitInfo
): boolean {
  if (!alive(v) || v.state === 'down') return false;
  if (v.invuln > 0) {
    if (v.state === 'dodge' && !v.dodged && v.t < v.stats.iframes) {
      v.dodged = true;
      v.sig = Math.min(100, v.sig + 9);
      if (has(v, 'riposte-step')) v.hp = Math.min(v.maxHp, v.hp + 6);
      w.events.push({ t: 'perfect', x: v.x, y: v.y, player: v.isPlayer });
      if (v.isPlayer) {
        w.tally.perfects += 1;
        gainFavour(w, 7, 'dodge');
        award(w, 40);
      }
    }
    return false;
  }
  if (
    a &&
    v.state === 'parry' &&
    v.t <= v.stats.parryWindow * (1 + 0.5 * stacks(v, 'wide-guard')) &&
    (!spec.unblockable || has(v, 'looking-glass')) &&
    Math.abs(angleDiff(Math.atan2(a.y - v.y, a.x - v.x), v.face)) < 2.1
  ) {
    doParry(w, a, v, spec);
    return false;
  }

  const heavy = info.source === 'heavy' || !!spec.down;
  let dmg = spec.dmg * (a ? attackBonus(w, a, v, info) : 1);
  if (v.state === 'stagger') dmg *= 1.3;
  dmg *= Math.pow(0.85, stacks(v, 'thick-hide'));
  if (v.isPlayer) {
    dmg *= DIFFICULTY[w.difficulty].hurt * (w.damageAssist ? 0.5 : 1);
    w.tally.damageTaken += dmg;
    v.hitsTaken += 1;
    setFavour(w, w.favour - (heavy ? 12 : 6));
  }
  // Rivals soften each other up; finishing the job is left mostly to the
  // player, so waiting in a corner does not win the bout.
  if (a && !a.isPlayer && !v.isPlayer && w.fighters.some(f => f.isPlayer)) {
    dmg *= 0.6;
  }
  v.hp -= dmg;
  // Already hit a moment ago: this is part of a string.
  const strung = v.calm < 0.7 && v.hp + dmg < v.maxHp;
  v.calm = 0;
  v.flash = 0.14;
  v.lastHitBy = a?.id ?? 0;

  let poise = spec.poise * (info.sweet ? 1.4 : 1);
  if (a && a.riposte > 0) poise *= 1.6;
  if (a && info.source === 'heavy') poise *= 1 + 0.35 * stacks(a, 'breaker');
  const unshaken = has(v, 'unshaken') && v.unshaken === 0;
  if (unshaken) v.unshaken = 6;
  v.poise -= poise;

  // Knockback.
  let nx = v.x - info.x;
  let ny = v.y - info.y;
  const d = Math.hypot(nx, ny);
  if (d < 1) {
    nx = Math.cos(a?.face ?? 0);
    ny = Math.sin(a?.face ?? 0);
  } else {
    nx /= d;
    ny /= d;
  }
  const armoured =
    unshaken ||
    (v.kind === 'brugg' &&
      !heavy &&
      (v.state === 'charge' ||
        (v.state === 'attack' && v.move?.id === KITS.brugg.heavy.id))) ||
    (has(v, 'mountain') &&
      (v.state === 'attack' || v.state === 'charge') &&
      v.move?.id === KITS[v.kind].heavy.id) ||
    (!!v.boss && v.state !== 'stagger' && !heavy) ||
    (!!v.boss && v.state === 'script');
  let push = spec.push / v.stats.weight;
  if (armoured) push *= 0.3;
  if (spec.pull && a) {
    // Reel to just in front of the attacker.
    const gap = Math.max(0, d - (a.radius + v.radius + 14));
    v.kx = -nx * gap * 5.5;
    v.ky = -ny * gap * 5.5;
  } else {
    v.kx += nx * push;
    v.ky += ny * push;
  }
  v.flying = !spec.pull && push > 250;

  if (a?.isPlayer) {
    w.tally.damageDealt += Math.min(dmg, Math.max(0, v.hp + dmg));
    award(w, dmg);
    if (info.source === 'heavy') gainFavour(w, 4, info.moveId);
    else if (info.source === 'script') gainFavour(w, 3);
    else gainFavour(w, 1.2, info.moveId);
  }
  if (a) {
    a.sig = Math.min(100, a.sig + (info.source === 'script' ? 0 : dmg * 0.7));
    if (a.kind === 'pell' && info.source !== 'script') {
      a.tempo = Math.min(5, a.tempo + 1);
      a.tempoTime = 2.2;
    }
  }
  v.sig = Math.min(100, v.sig + dmg * 0.35);

  hitStop(w, a, v, dmg);
  w.events.push({
    t: 'hit',
    x: v.x,
    y: v.y,
    by: a?.id ?? 0,
    to: v.id,
    dmg,
    heavy,
    sweet: info.sweet,
    player: !!a?.isPlayer || v.isPlayer,
    angle: Math.atan2(ny, nx),
  });

  if (v.hp <= 0) {
    if (v.isPlayer && has(v, 'second-wind') && !v.secondWind) {
      v.hp = 1;
    } else {
      knockOut(w, v, a, 'blow');
      v.kx = nx * Math.max(push, 260);
      v.ky = ny * Math.max(push, 260);
      return true;
    }
  }
  if (has(v, 'second-wind') && !v.secondWind && v.hp < v.maxHp * 0.25) {
    v.secondWind = true;
    v.hp = Math.min(v.maxHp, v.hp + v.maxHp * 0.35);
  }
  if (a && has(a, 'kindling') && info.source !== 'script') {
    const n = (a.hit.get(-1) ?? 0) + 1;
    a.hit.set(-1, n % 4);
    if (n === 4) v.burn = 3;
  }

  if (v.poise <= 0) {
    v.poise = v.stats.poise;
    setState(v, 'stagger', v.boss ? 0.9 : STAGGER_TIME);
    w.events.push({
      t: 'stagger',
      x: v.x,
      y: v.y,
      id: v.id,
      player: v.isPlayer,
    });
  } else if (armoured) {
    return true;
  } else if (spec.down && !v.boss) {
    knockDown(v);
    w.events.push({
      t: 'down',
      x: v.x,
      y: v.y,
      id: v.id,
      player: v.isPlayer,
    });
  } else if (
    a?.isPlayer &&
    v.ai &&
    !v.boss &&
    strung &&
    info.source === 'light' &&
    w.rng() < DIFFICULTY[w.difficulty].defend * v.ai.guard * 0.9
  ) {
    // Mashing the same string gets read.
    breakFree(w, v, a, w.rng() < 0.3);
  } else if (v.state !== 'stagger') {
    setState(v, 'hurt', (v.boss ? 0.14 : 0.2) + spec.poise * 0.0032);
  }
  return true;
}

/** Resolves every live swing and special this step. */
export function resolveAttacks(w: World): void {
  for (const a of w.fighters) {
    if (!alive(a) || a.freeze > 0) continue;
    if (a.state === 'attack' && a.move) {
      const m = a.move;
      const startup = startupOf(a, m);
      if (a.t < startup || a.t > startup + m.active) continue;
      const scale = reachScale(a);
      const source: HitSource =
        m.id === KITS[a.kind].heavy.id ? 'heavy' : 'light';
      for (const v of w.fighters) {
        if (v === a || a.hit.has(v.id)) continue;
        if (
          !alive(v) ||
          !inShape(m.shape, a.x, a.y, a.face, scale, v.x, v.y, v.radius)
        ) {
          continue;
        }
        const d = Math.hypot(v.x - a.x, v.y - a.y);
        const reach =
          m.shape.t === 'line'
            ? m.shape.len
            : m.shape.t === 'arc'
              ? m.shape.reach
              : m.shape.off + m.shape.r;
        const sweet = a.kind === 'oryx' && d > reach * scale * 0.74;
        a.hit.set(v.id, a.t);
        const landed = strikeFighter(w, a, v, m, {
          source,
          moveId: m.id,
          x: a.x,
          y: a.y,
          sweet,
        });
        if (landed && has(a, 'second-strike') && w.rng() < 0.2) {
          strikeFighter(
            w,
            a,
            v,
            { dmg: m.dmg * 0.5, poise: 4, push: 40 },
            {
              source: 'echo',
              moveId: m.id,
              x: a.x,
              y: a.y,
              sweet: false,
            }
          );
        }
        // A parry ends the swing.
        if (a.state !== 'attack') break;
      }
      if (
        source === 'heavy' &&
        a.state === 'attack' &&
        has(a, 'quake-step') &&
        !a.hit.has(-2)
      ) {
        a.hit.set(-2, a.t);
        for (const v of w.fighters) {
          if (v === a || !alive(v)) continue;
          if (Math.hypot(v.x - a.x, v.y - a.y) > 92) continue;
          strikeFighter(
            w,
            a,
            v,
            { dmg: 9, poise: 20, push: 260, unblockable: true },
            { source: 'echo', moveId: 'quake', x: a.x, y: a.y, sweet: false }
          );
        }
        w.events.push({
          t: 'strike',
          x: a.x,
          y: a.y,
          r: 92,
          player: a.isPlayer,
        });
      }
    } else if (a.state === 'dodge' && has(a, 'dust-trail') && !a.hit.has(-3)) {
      a.hit.set(-3, a.t);
      for (const v of w.fighters) {
        if (v === a || !alive(v)) continue;
        if (Math.hypot(v.x - a.x, v.y - a.y) > 52 + v.radius) continue;
        strikeFighter(
          w,
          a,
          v,
          { dmg: 6, poise: 14, push: 180, unblockable: true },
          { source: 'echo', moveId: 'dust', x: a.x, y: a.y, sweet: false }
        );
      }
      w.events.push({
        t: 'strike',
        x: a.x,
        y: a.y,
        r: 52,
        player: a.isPlayer,
      });
    } else if (a.state === 'script' && a.script) {
      a.script.strikes.forEach((s, n) => {
        // Zero-damage strikes are warnings drawn on the sand, not blows.
        if (!s.hit.dmg || a.t < s.at || a.t > s.at + s.dur) return;
        const zone = a.zones[n];
        for (const v of w.fighters) {
          if (v === a || !alive(v)) continue;
          const key = v.id * 100 + (s.every ? 0 : n);
          const last = a.hit.get(key);
          if (last !== undefined && (!s.every || a.t - last < s.every)) {
            continue;
          }
          const face =
            (s.anchor === 'self' ? a.face : zone.face) + (s.turn ?? 0);
          if (
            !inShape(
              s.shape,
              zone.x,
              zone.y,
              face,
              reachScale(a),
              v.x,
              v.y,
              v.radius
            )
          ) {
            continue;
          }
          a.hit.set(key, a.t);
          // A ring blast pushes from its own centre.
          const cx = s.shape.t === 'circle' ? zone.x : a.x;
          const cy = s.shape.t === 'circle' ? zone.y : a.y;
          strikeFighter(w, a, v, s.hit, {
            source: 'script',
            moveId: a.script!.id,
            x: cx,
            y: cy,
            sweet: false,
          });
          if (a.state !== 'script') return;
        }
      });
    }
  }
}
