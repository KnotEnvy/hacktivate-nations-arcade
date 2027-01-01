// The cast in play: reads each entity's state, picks the pose, and stands it
// with its feet on the bottom of its hitbox. View only — nothing here writes
// to an entity, rolls a die or changes a number.

import { getPlayerSettings } from '@/lib/playerSettings';
import { BOSS } from '../data/enemies';
import { Boss } from '../entities/Boss';
import { Enemy } from '../entities/Enemy';
import { Hireling } from '../entities/Hireling';
import { Player } from '../entities/Player';
import { bossFigure } from './figures/bosses';
import { SELLSWORD } from './figures/folk';
import { auraFigure, guardFigure, shadowFigure, shardFigure, SWING_STEP, swingFigure } from './figures/gear';
import { CLASS_WEAPON, heroFigure, swingGrip } from './figures/heroes';
import { MOBS } from './figures';
import { Act, Figure, FRAMES } from './figures/pen';
import { stamp } from './figures/sprites';
import { groundMark } from './glow';

/** World px of travel per walk frame. */
const STRIDE = 7;
const IDLE_FPS = 3.5;
/** How long after a release or a wind-down the strike still shows. */
const STRIKE_TIME = 0.24;
/** A melee monster rears when it is this close to touching. */
const REAR_AT = 18;
/** The outline that says "hit" when flashes are off. */
const HIT_RING = '#ffffff';

interface Motion {
  x: number;
  y: number;
  at: number;
  travel: number;
  movedAt: number;
  dx: number;
  face: 1 | -1;
  windup: number;
  struckAt: number;
  phase: string;
}

interface Fallen {
  figure: Figure;
  x: number;
  y: number;
  face: 1 | -1;
  scale: number;
  at: number;
  step: number;
  life: number;
}

export class Cast {
  /** The floor's flame, which catches every lit edge. */
  rim = '#ffb45a';
  private motion = new WeakMap<object, Motion>();
  private readonly seen = new Set<Enemy>();
  private boss: Boss | null = null;
  private sword: Hireling | null = null;
  private fallen: Fallen[] = [];
  /** Where the hero stood last frame: what monsters rear at. */
  private hero: { x: number; y: number } | null = null;
  private heroDownAt: number | null = null;

  /** A new floor: nothing carries over. */
  reset(): void {
    this.motion = new WeakMap();
    this.seen.clear();
    this.boss = null;
    this.sword = null;
    this.fallen = [];
    this.hero = null;
    this.heroDownAt = null;
  }

  private track(key: object, x: number, y: number, time: number, face: 1 | -1 = 1): Motion {
    let m = this.motion.get(key);
    if (!m) {
      m = { x, y, at: time, travel: 0, movedAt: -9, dx: 0, face, windup: 0, struckAt: -9, phase: '' };
      this.motion.set(key, m);
    }
    if (time > m.at) {
      const d = Math.hypot(x - m.x, y - m.y);
      // A long jump is a teleport, not a stride.
      if (d > 0.15 && d < 30) {
        m.travel += d;
        m.movedAt = time;
        m.dx = x - m.x;
      }
      m.x = x;
      m.y = y;
      m.at = time;
    }
    return m;
  }

  private turn(m: Motion, want: number, slack: number): void {
    if (want > slack) m.face = 1;
    else if (want < -slack) m.face = -1;
  }

  private loop(act: Act, m: Motion, time: number, offset: number, restless: boolean): number {
    if (act === 'walk') return Math.floor(m.travel / STRIDE) % FRAMES.walk;
    if (getPlayerSettings().reducedMotion && !restless) return 0;
    return Math.floor(time * IDLE_FPS * (restless ? 2.2 : 1) + offset) % FRAMES.idle;
  }

  // ------------------------------------------------------------- monsters

  enemy(ctx: CanvasRenderingContext2D, enemy: Enemy, time: number): void {
    if (!enemy.alive) return; // drawFallen has it from here
    const settings = getPlayerSettings();
    const figure = MOBS[enemy.config.id];
    const half = enemy.radius;
    const m = this.track(enemy, enemy.x, enemy.y, time, enemy.id % 2 ? 1 : -1);
    this.seen.add(enemy);
    this.turn(m, enemy.aggro ? enemy.facingX : m.dx, enemy.aggro ? 0.2 : 0.05);

    // A shot or a throw just left the hand.
    if (m.windup > 0 && enemy.windup <= 0 && enemy.stunned <= 0) m.struckAt = time;
    m.windup = enemy.windup;

    const shoots = enemy.config.behavior === 'ranged' || enemy.config.behavior === 'bomber';
    const near =
      this.hero && enemy.aggro && !shoots
        ? Math.hypot(this.hero.x - enemy.x, this.hero.y - enemy.y) - half - 10
        : Infinity;
    // Flashes off: a hit is a white outline, not a white body.
    const flash = settings.flashes && enemy.flash > 0.075;
    const struck = !settings.flashes && enemy.flash > 0;
    let act: Act = time - m.movedAt < 0.12 ? 'walk' : 'idle';
    let f = -1;
    if (enemy.stunned > 0) {
      act = 'hurt';
    } else if (enemy.windup > 0) {
      act = 'windup';
      f = enemy.windup < 0.25 ? 1 : 0;
    } else if (enemy.flash > 0) {
      act = 'hurt';
    } else if (time - m.struckAt < STRIKE_TIME) {
      act = 'strike';
      f = time - m.struckAt < 0.09 ? 0 : 1;
    } else if (near < 0.5) {
      act = 'strike';
      f = 1;
    } else if (near < REAR_AT) {
      act = 'windup';
      f = near < REAR_AT / 2 ? 1 : 0;
    }
    const restless = figure.hover === true;
    if (f < 0) f = this.loop(act, m, time, enemy.id * 1.7, restless);

    const scale = enemy.elite ? 1.2 : 1;
    const feet = enemyFeet(enemy);
    // A threat stands in its own dark, rimmed red once it has seen the hero.
    groundMark(ctx, enemy.x, enemy.y + half - 1, half + 7, 'rgba(70, 4, 12, 0.38)', enemy.aggro ? 'rgba(255, 84, 60, 0.7)' : null);
    stamp(ctx, shadowFigure(half), enemy.x, enemy.y + half - 2, { act: 'idle', f: 0 });
    if (enemy.elite) {
      const pulse = settings.reducedMotion ? 0.6 : 0.55 + 0.35 * Math.sin(time * 6 + enemy.id);
      ctx.globalAlpha = pulse;
      stamp(ctx, auraFigure(enemy.elite.aura, half), enemy.x, enemy.y + half - 2, { act: 'idle', f: 0 });
      ctx.globalAlpha = 1;
    }

    const guard = enemy.config.behavior === 'armored' ? guardFigure(enemy.config.id) : null;
    const gx = enemy.x + enemy.facingX * (half + 2);
    const gy = enemy.y - 3 + enemy.facingY * (half - 1);
    const look = { act: 'idle' as Act, f: 0, rim: this.rim, contrast: settings.highContrast };
    if (guard && enemy.facingY < -0.55) stamp(ctx, guard, gx, gy, { ...look, flash });

    stamp(ctx, figure, enemy.x, feet, {
      act,
      f,
      facing: m.face,
      rim: this.rim,
      ring: struck ? HIT_RING : enemy.elite?.aura,
      flash,
      contrast: settings.highContrast,
      scale,
    });

    if (guard && enemy.facingY >= -0.55) stamp(ctx, guard, gx, gy, { ...look, flash });

    const head = enemyHead(enemy);
    if (enemy.elite) {
      const spin = settings.reducedMotion ? 0 : time * 2.4;
      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI * 2) / 3;
        stamp(ctx, shardFigure(enemy.elite.aura), enemy.x + Math.cos(a) * (half + 7), head + 4 + Math.sin(a) * 4, { act: 'idle', f: 0 });
      }
    }
    // Turn Undead: a blinking halo over the frozen monster.
    if (enemy.stunned > 0 && (!settings.flashes || Math.floor(time * 8) % 2 === 0)) {
      ctx.strokeStyle = 'rgba(255, 224, 138, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(enemy.x, head - 3, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    if (enemy.windup > 0) warn(ctx, enemy.x, head - 8, time);
  }

  // --------------------------------------------------------------- bosses

  drawBoss(ctx: CanvasRenderingContext2D, boss: Boss, time: number): void {
    const settings = getPlayerSettings();
    const figure = bossFigure(boss.kit, boss.enraged);
    const m = this.track(boss, boss.x, boss.y, time);
    this.boss = boss;
    this.turn(m, this.hero ? this.hero.x - boss.x : m.dx, 6);
    if (m.phase === 'telegraph' && boss.phase !== 'telegraph') m.struckAt = time;
    m.phase = boss.phase;

    let act: Act = time - m.movedAt < 0.12 ? 'walk' : 'idle';
    let f = -1;
    if (boss.phase === 'telegraph') {
      act = 'windup';
      f = boss.phaseTimer < BOSS.TELEGRAPH_TIME / 2 ? 1 : 0;
    } else if (boss.phase === 'charge') {
      act = 'strike';
      f = Math.floor(time * 12) % 2;
    } else if (boss.phase === 'recover') {
      // The blow, then the slump that is the hero's opening.
      act = time - m.struckAt < 0.3 ? 'strike' : 'hurt';
      f = act === 'strike' ? 1 : 0;
    }
    if (f < 0) f = act === 'walk' ? Math.floor(m.travel / 12) % FRAMES.walk : this.loop(act, m, time, 0, false);

    const feet = boss.y + boss.radius;
    stamp(ctx, shadowFigure(boss.radius), boss.x, feet - 4, { act: 'idle', f: 0 });
    stamp(ctx, figure, boss.x, feet, {
      act,
      f,
      facing: m.face,
      rim: this.rim,
      flash: settings.flashes && boss.flash > 0.075,
      ring: !settings.flashes && boss.flash > 0 ? HIT_RING : undefined,
      contrast: settings.highContrast,
    });
    if (boss.phase === 'telegraph') warn(ctx, boss.x, feet - 104, time);
  }

  // ----------------------------------------------------------------- hero

  player(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    this.hero = { x: player.x, y: player.y };
    this.heroDownAt = null;
    const settings = getPlayerSettings();
    // I-frame flicker: skip alternating frames. Flashes off, the hero fades.
    if (settings.flashes && player.invuln > 0 && Math.floor(time * 16) % 2 === 0) return;
    const line = player.lineage;
    const classId = player.classId ?? 'fighter';
    const figure = heroFigure(classId, line);
    const m = this.track(player, player.x, player.y, time);
    this.turn(m, player.faceX, 0.1);

    const swinging = player.swingAnim > 0;
    const progress = swinging ? 1 - player.swingAnim / 0.22 : 0;
    // The strike leans into the swing.
    const lunge = swinging ? Math.sin(Math.min(1, progress) * Math.PI) * 3 : 0;
    const x = player.x + player.faceX * lunge;
    const feet = player.y + player.faceY * lunge + player.size / 2;

    let act: Act = player.moving ? 'walk' : 'idle';
    let f = -1;
    if (swinging) {
      act = progress < 0.3 ? 'windup' : 'strike';
      f = progress < 0.3 || progress > 0.62 ? 1 : 0;
    } else if (player.hitFlash > 0.15) {
      act = 'hurt';
      f = 0;
    }
    if (f < 0) f = this.loop(act, m, time, 0, false);

    ctx.save();
    if (player.hiddenTimer > 0) ctx.globalAlpha = 0.4;
    else if (!settings.flashes && player.invuln > 0) ctx.globalAlpha = 0.65;
    const base = {
      facing: m.face,
      rim: this.rim,
      contrast: settings.highContrast,
    };
    // The hero's own footing: a pale ring nothing else in the dark wears.
    if (!settings.highContrast) {
      const breath = settings.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 3.2);
      groundMark(
        ctx,
        player.x,
        player.y + player.size / 2 - 1,
        player.size / 2 + 8 + breath,
        'rgba(214, 236, 255, 0.1)',
        `rgba(226, 242, 255, ${(0.5 + 0.22 * breath).toFixed(2)})`,
        1.6,
      );
    }
    stamp(ctx, shadowFigure(player.size / 2), player.x, player.y + player.size / 2 - 2, { act: 'idle', f: 0 });

    // Dash afterimages trail the sprint.
    if (player.dashTimer > 0) {
      const alpha = ctx.globalAlpha;
      for (let g = 2; g >= 1; g--) {
        ctx.globalAlpha = alpha * (g === 1 ? 0.34 : 0.16);
        stamp(ctx, figure, x - player.dashDirX * 11 * g, feet - player.dashDirY * 11 * g, { ...base, act: 'walk', f: 0 });
      }
      ctx.globalAlpha = alpha;
    }

    const blade = swinging ? this.swing(player, progress) : null;
    const held = blade ? swingFigure(CLASS_WEAPON[classId], blade) : null;
    const grip = blade !== null ? swingGrip(line, blade) : null;
    const behind = blade !== null && Math.sin(blade) < -0.35;
    const drawBlade = (): void => {
      if (held && grip) stamp(ctx, held, x + grip[0], feet + grip[1], { act: 'idle', f: 0, rim: this.rim });
    };

    if (behind) drawBlade();
    stamp(ctx, figure, x, feet, {
      ...base,
      act,
      f,
      armed: !swinging,
      flash: settings.flashes && player.hitFlash > 0.3,
      tint: settings.flashes && player.hitFlash > 0 && player.hitFlash <= 0.3 ? '#ff5a4a' : undefined,
      ring: !settings.flashes && player.hitFlash > 0 ? '#ff5a4a' : undefined,
    });
    if (!behind) drawBlade();
    ctx.restore();
  }

  /** The angle of the weapon through a swing: drawn back, then across the arc. */
  private swing(player: Player, progress: number): number {
    const aim = Math.atan2(player.faceY, player.faceX);
    const sweep = (player.meleeArcDeg() * Math.PI) / 180;
    const from = aim - sweep / 2;
    const angle = progress < 0.3 ? from - 0.6 : from + sweep * Math.min(1, (progress - 0.3) / 0.6);
    return Math.round(angle / SWING_STEP) * SWING_STEP;
  }

  /** The hero going down, while the recap comes up. */
  heroFallen(ctx: CanvasRenderingContext2D, player: Player, time: number): void {
    this.heroDownAt ??= time;
    const dead = Math.max(0, Math.min(3, Math.floor((time - this.heroDownAt) / 0.16)));
    const m = this.track(player, player.x, player.y, time);
    const feet = player.y + player.size / 2;
    stamp(ctx, shadowFigure(player.size / 2), player.x, feet - 2, { act: 'idle', f: 0 });
    stamp(ctx, heroFigure(player.classId ?? 'fighter', player.lineage), player.x, feet, {
      act: 'idle',
      f: 0,
      facing: m.face,
      rim: this.rim,
      dead,
    });
  }

  // ------------------------------------------------------------ sellsword

  hireling(ctx: CanvasRenderingContext2D, hireling: Hireling, time: number): void {
    const m = this.track(hireling, hireling.x, hireling.y, time);
    this.sword = hireling;
    this.turn(m, hireling.faceX, 0.1);
    let act: Act = time - m.movedAt < 0.12 ? 'walk' : 'idle';
    let f = -1;
    if (hireling.flash > 0) act = 'hurt';
    else if (hireling.swingAnim > 0) act = 'strike';
    if (act === 'hurt') f = 0;
    if (act === 'strike') f = 1;
    if (f < 0) f = this.loop(act, m, time, 2, false);
    const feet = hireling.y + hireling.radius;
    stamp(ctx, shadowFigure(hireling.radius), hireling.x, feet - 2, { act: 'idle', f: 0 });
    const { flashes, highContrast } = getPlayerSettings();
    stamp(ctx, SELLSWORD, hireling.x, feet, {
      act,
      f,
      facing: m.face,
      rim: this.rim,
      flash: flashes && hireling.flash > 0.075,
      ring: !flashes && hireling.flash > 0 ? HIT_RING : undefined,
      contrast: highContrast,
    });
  }

  // ------------------------------------------------------------- townsfolk

  /** A keeper at their post, turned toward the hero. */
  folk(ctx: CanvasRenderingContext2D, figure: Figure, x: number, y: number, time: number): void {
    const facing = this.hero && this.hero.x < x - 4 ? -1 : 1;
    const still = getPlayerSettings().reducedMotion;
    stamp(ctx, shadowFigure(10), x, y + 10, { act: 'idle', f: 0 });
    stamp(ctx, figure, x, y + 12, {
      act: 'idle',
      f: still ? 0 : Math.floor(time * IDLE_FPS + x) % FRAMES.idle,
      facing,
      rim: this.rim,
      contrast: getPlayerSettings().highContrast,
    });
  }

  // ---------------------------------------------------------------- deaths

  /** Whatever was on screen and is now dead goes down where it stood. */
  drawFallen(ctx: CanvasRenderingContext2D, time: number): void {
    for (const enemy of this.seen) {
      if (enemy.alive) continue;
      this.seen.delete(enemy);
      const figure = MOBS[enemy.config.id];
      this.fallen.push({
        figure,
        x: enemy.x,
        y: figure.hover ? enemy.y + 20 : enemy.y + enemy.radius,
        face: this.motion.get(enemy)?.face ?? 1,
        scale: enemy.elite ? 1.2 : 1,
        at: time,
        step: 0.08,
        life: 0.85,
      });
    }
    if (this.boss && !this.boss.alive) {
      const boss = this.boss;
      this.boss = null;
      this.fallen.push({
        figure: bossFigure(boss.kit, boss.enraged),
        x: boss.x,
        y: boss.y + boss.radius,
        face: this.motion.get(boss)?.face ?? 1,
        scale: 1,
        at: time,
        step: 0.22,
        life: 2.2,
      });
    }
    if (this.sword && !this.sword.alive) {
      const s = this.sword;
      this.sword = null;
      this.fallen.push({ figure: SELLSWORD, x: s.x, y: s.y + s.radius, face: this.motion.get(s)?.face ?? 1, scale: 1, at: time, step: 0.12, life: 1.4 });
    }
    if (this.fallen.length === 0) return;
    this.fallen = this.fallen.filter(d => time - d.at < d.life);
    for (const d of this.fallen) {
      const age = time - d.at;
      ctx.globalAlpha = Math.max(0, Math.min(1, (d.life - age) / 0.3));
      stamp(ctx, d.figure, d.x, d.y, {
        act: 'idle',
        f: 0,
        facing: d.face,
        rim: this.rim,
        scale: d.scale,
        dead: Math.min(3, Math.floor(age / d.step)),
      });
    }
    ctx.globalAlpha = 1;
  }
}

/** Where a monster stands: a flyer rides over its hitbox. */
export function enemyFeet(enemy: Enemy): number {
  if (MOBS[enemy.config.id].hover) return enemy.y + 20 * (enemy.elite ? 1.2 : 1);
  return enemy.y + enemy.radius;
}

/** Where its head is: what its markers hang over. */
export function enemyHead(enemy: Enemy): number {
  return enemyFeet(enemy) - MOBS[enemy.config.id].h * 0.75 * (enemy.elite ? 1.2 : 1);
}

/** A wound-up shot, throw or lord's blow: shape and motion say it, not colour alone. */
export function warn(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  const bob = getPlayerSettings().reducedMotion ? 0 : Math.abs(Math.sin(time * 14)) * 3;
  const top = y - 8 - bob;
  const fill = (color: string, points: number[]): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + points[0], top + points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(x + points[i], top + points[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
  fill('#120a04', [-7, -2, 7, -2, 0, 13]);
  fill('#ffd24a', [-5, 0, 5, 0, 0, 10]);
  ctx.fillStyle = '#120a04';
  ctx.fillRect(x - 1, top + 1, 2, 4);
  ctx.fillRect(x - 1, top + 6, 2, 2);
}
