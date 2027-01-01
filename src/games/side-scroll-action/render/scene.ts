// Draws one frame of play: scenery, world, figures, effects, prompts.

import { dimScenery, idleTime, mark, markBox } from '@/games/shared/fx/comfort';
import { VIEW_H, VIEW_W } from '../core/constants';
import { monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { STAGES } from '../content';
import type { Prompt } from '../content/stageTypes';
import type { World } from '../sim/types';
import { backdropFor } from './backgrounds';
import { drawBoss } from './bossArt';
import { light } from './cache';
import { drawFoes } from './foes';
import type { Box, Effects } from './fx';
import { plate } from './hud';
import type { Layout } from './layout';
import { ALLY, BONE, INK, PALETTES } from './palette';
import { ACCENT, drawRunner, type RunnerView } from './runner';
import { drawBullets, drawPickups, drawZones } from './shots';
import { drawTerrain } from './terrain';

type Ctx = CanvasRenderingContext2D;

/** Words for each tutorial prompt, per input type. */
const KEYS: Record<Prompt['action'], [string, string]> = {
  move: ['A  D', 'STICK'],
  jump: ['SPACE', 'JUMP'],
  fire: ['J', 'FIRE'],
  dash: ['L', 'DASH'],
  melee: ['K', 'HIT'],
  aim: ['W  S', 'STICK'],
  drop: ['S + SPACE', 'DOWN + JUMP'],
  duck: ['S', 'STICK DOWN'],
  swap: ['Q', 'SWAP'],
};

/** A lesson stays up this long once read; after that it is in the way. */
const LESSON = 4;

/** How one lesson is set out: its words, and the box they take, centred on x. */
function setLesson(ctx: Ctx, q: Prompt, touch: boolean, x: number, y: number, size: number) {
  let key = KEYS[q.action][touch ? 1 : 0];
  let text = q.text;
  // On touch the cap is the button's own name, so do not say it twice.
  if (touch && text.toUpperCase().startsWith(key)) [key, text] = [text.toUpperCase(), ''];
  const h = size + 24;
  ctx.font = monoFont(size, 800);
  const kw = ctx.measureText(key).width + 22;
  ctx.font = sansFont(size, 700);
  const w = text ? kw + ctx.measureText(text).width + 30 : kw + 18;
  const box: Box = { x: Math.max(8, x - w / 2), y: y - h / 2, w, h };
  return { key, text, kw, size, box };
}

/** The key cap and the words for one lesson. */
function lesson(ctx: Ctx, set: ReturnType<typeof setLesson>, alpha: number): Box {
  const { key, text, kw, size, box } = set;
  const mid = box.y + box.h / 2;
  ctx.globalAlpha = alpha;
  plate(ctx, box.x, box.y, box.w, box.h);
  ctx.fillStyle = BONE;
  ctx.fillRect(box.x + 9, box.y + 9, kw, box.h - 18);
  ctx.textAlign = 'center';
  ctx.font = monoFont(size, 800);
  ctx.fillStyle = INK;
  ctx.fillText(key, box.x + 9 + kw / 2, mid + size * 0.36);
  ctx.textAlign = 'left';
  ctx.font = sansFont(size, 700);
  ctx.fillStyle = BONE;
  ctx.fillText(text, box.x + kw + 20, mid + size * 0.36);
  ctx.globalAlpha = 1;
  return box;
}

/** While aim is locked: feet planted, and a sight along the chosen line. */
function aimGuide(ctx: Ctx, p: World['player']): void {
  const len = Math.hypot(p.aimX, p.aimY) || 1;
  const dx = p.aimX / len;
  const dy = p.aimY / len;
  const x = p.x + dx * 30;
  const y = p.y - p.h * 0.72 + dy * 30;
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dx * 70, y + dy * 70);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(x + dx * 82, y + dy * 82, 7, 0, Math.PI * 2);
  ctx.stroke();
  // Pegs at the boots say the runner will not walk.
  ctx.fillStyle = BONE;
  ctx.fillRect(p.x - 14, p.y - 3, 8, 3);
  ctx.fillRect(p.x + 6, p.y - 3, 8, 3);
}

/** High contrast: what can hurt is boxed, what can be taken is ringed. */
function outline(ctx: Ctx, world: World): void {
  for (const e of world.enemies) {
    if (e.hp > 0) markBox(ctx, 'danger', e.x - e.w / 2, e.y - e.h, e.w, e.h, 3, 2);
  }
  for (const part of world.boss?.parts ?? []) {
    if (!part.dead && part.open) markBox(ctx, 'danger', part.x - part.w / 2, part.y - part.h / 2, part.w, part.h, 3, 2);
  }
  for (const b of world.bullets) {
    if (!b.friendly) mark(ctx, 'danger', b.x, b.y, 11, 11, 1.5);
  }
  for (const item of world.pickups) mark(ctx, 'pickup', item.x, item.y - 8, 17, 17, 2);
  const p = world.player;
  if (!p.dead) mark(ctx, 'player', p.x, p.y - p.h / 2, p.w / 2 + 8, p.h / 2 + 6, 2);
}

export class SceneRenderer {
  private lessonsFor: World | null = null;
  /** When each lesson of this stage was first put up. */
  private readonly lessons = new Map<number, number>();

  /** The lesson to show now, if any, and how strongly. */
  private current(world: World, waiting: boolean): { q: Prompt; alpha: number } | null {
    if (this.lessonsFor !== world) {
      this.lessonsFor = world;
      this.lessons.clear();
    }
    // A card across the screen has the floor; the lesson's clock has not begun.
    if (waiting) return null;
    const list = STAGES[world.stage].prompts;
    let found: { q: Prompt; alpha: number } | null = null;
    let near = Infinity;
    list.forEach((q, i) => {
      const d = q.x - world.player.x;
      if (d > 300 || d < -200) return;
      const since = this.lessons.get(i);
      if (since !== undefined && world.time - since >= LESSON) return;
      if (Math.abs(d) >= near) return;
      near = Math.abs(d);
      const age = since === undefined ? 0 : world.time - since;
      found = { q, alpha: Math.max(0, Math.min(1, (300 - Math.abs(d)) / 80, (LESSON - age) * 2)) };
    });
    return found;
  }

  private started(world: World, q: Prompt): void {
    const i = STAGES[world.stage].prompts.indexOf(q);
    if (!this.lessons.has(i)) this.lessons.set(i, world.time);
  }

  /** On a desktop the lessons are signs standing in the world. */
  private signs(ctx: Ctx, world: World, touch: boolean): Box[] {
    const stood: Box[] = [];
    STAGES[world.stage].prompts.forEach((q, i) => {
      const d = q.x - world.player.x;
      if (d > 300 || d < -200) return;
      if (!this.lessons.has(i)) this.lessons.set(i, world.time);
      const left = LESSON - (world.time - this.lessons.get(i)!);
      if (left <= 0) return;
      const alpha = Math.max(0, Math.min(1, (300 - Math.abs(d)) / 80, left * 2));
      stood.push(lesson(ctx, setLesson(ctx, q, touch, q.x, q.y, 20), alpha));
    });
    return stood;
  }

  /** `live` is false once the run has ended: the key prompts no longer apply. */
  draw(ctx: Ctx, world: World, fx: Effects, touch: boolean, live: boolean, layout: Layout): void {
    const settings = getPlayerSettings();
    const stage = STAGES[world.stage];
    const palette = PALETTES[world.stage];
    backdropFor(world.stage).draw(
      ctx,
      settings.reducedMotion ? 0 : world.cam.x,
      // Held at the foot of the stage, so the skyline does not ride up and down.
      settings.reducedMotion ? stage.height - VIEW_H : world.cam.y,
      settings.reducedMotion ? 0 : world.time,
      stage.height - VIEW_H,
      layout
    );
    dimScenery(ctx, 0, 0, VIEW_W, layout.height, 0.45);

    ctx.save();
    fx.shake.apply(ctx, VIEW_W / 2, layout.top + VIEW_H / 2);
    const camX = Math.round(world.cam.x * 2) / 2;
    ctx.translate(-camX, layout.top - Math.round(world.cam.y * 2) / 2);

    drawTerrain(ctx, stage, world, palette, settings.reducedMotion, layout.top);
    // Signs belong to the backdrop: nothing that moves may hide behind one.
    const teaching = live && world.mode === 'campaign';
    const signs = teaching && !layout.tall ? this.signs(ctx, world, touch) : [];
    drawBoss(ctx, world);
    drawZones(ctx, world);
    drawPickups(ctx, world);
    drawFoes(ctx, world, settings.highContrast);

    const p = world.player;
    const runner = world.loadout.runner;
    const slot = p.slots[p.active] ?? p.slots[0];
    const view: RunnerView = { runner, weapon: slot.id, heat: slot.heat, t: idleTime(world.time) };
    for (const g of fx.ghosts) {
      ctx.globalAlpha = g.life * 0.35;
      drawRunner(ctx, { ...p, x: g.x, y: g.y, meleeT: 0, recoil: 9, dead: false }, view, ACCENT[runner]);
    }
    ctx.globalAlpha = 1;
    // A soft pool of light keeps the runner findable in the thick of it.
    light(ctx, p.x, p.y - p.h / 2, 46, ALLY, 0.2);
    // While hit protection lasts the edge light strobes; the figure never fades out.
    const guarded = p.invuln > 0 && p.dashT <= 0 && !p.dead;
    const strobe = settings.flashes && guarded && Math.floor(world.time * 14) % 2 === 0;
    ctx.globalAlpha = strobe ? 0.78 : 1;
    drawRunner(ctx, p, view, strobe || settings.highContrast ? BONE : ACCENT[runner]);
    ctx.globalAlpha = 1;
    if (guarded && !settings.flashes) {
      // With no strobe, a broken ring says the runner cannot be hit yet.
      ctx.strokeStyle = BONE;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 8]);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - p.h / 2, p.w / 2 + 11, p.h / 2 + 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (slot.overheated && !settings.reducedMotion) {
      for (let i = 0; i < 3; i++) {
        const k = (world.time * 2 + i / 3) % 1;
        ctx.globalAlpha = 0.6 * (1 - k);
        ctx.fillStyle = BONE;
        ctx.beginPath();
        ctx.arc(p.x + p.facing * 14 + Math.sin(i * 5) * 6, p.y - p.h * 0.7 - k * 30, 3 + k * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    if (p.locked && !p.dead) aimGuide(ctx, p);

    drawBullets(ctx, world);
    // Upright, the lesson is held on the screen while the words float in the
    // world: its box is carried into the world so they climb clear of it.
    const now = teaching && layout.tall ? this.current(world, fx.card !== null) : null;
    const held = now
      ? setLesson(ctx, now.q, touch, VIEW_W / 2, Math.max(layout.top + 110, 262), 32)
      : null;
    if (held) {
      const camY = Math.round(world.cam.y * 2) / 2;
      signs.push({ ...held.box, x: held.box.x + camX, y: held.box.y - layout.top + camY });
    }
    fx.draw(ctx, camX, layout.tall, signs);
    outline(ctx, world);
    ctx.restore();
    fx.drawFlash(ctx, VIEW_W, layout.height);

    // Held up in the open sky, never over the action.
    if (now && held) {
      this.started(world, now.q);
      lesson(ctx, held, now.alpha);
    }
  }
}
