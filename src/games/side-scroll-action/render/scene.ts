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
import type { Effects } from './fx';
import { plate } from './hud';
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

function prompts(ctx: Ctx, world: World, touch: boolean): void {
  const stage = STAGES[world.stage];
  for (const q of stage.prompts) {
    const d = q.x - world.player.x;
    if (d > 300 || d < -200) continue;
    let key = KEYS[q.action][touch ? 1 : 0];
    let text = q.text;
    // On touch the cap is the button's own name, so do not say it twice.
    if (touch && text.toUpperCase().startsWith(key)) [key, text] = [text.toUpperCase(), ''];
    ctx.font = monoFont(20, 800);
    const kw = ctx.measureText(key).width + 22;
    ctx.font = sansFont(20, 700);
    const w = text ? kw + ctx.measureText(text).width + 30 : kw + 18;
    const x = q.x - w / 2;
    ctx.globalAlpha = Math.min(1, (300 - Math.abs(d)) / 80);
    plate(ctx, x, q.y - 24, w, 48);
    ctx.fillStyle = BONE;
    ctx.fillRect(x + 9, q.y - 15, kw, 30);
    ctx.textAlign = 'center';
    ctx.font = monoFont(20, 800);
    ctx.fillStyle = INK;
    ctx.fillText(key, x + 9 + kw / 2, q.y + 7);
    ctx.textAlign = 'left';
    ctx.font = sansFont(20, 700);
    ctx.fillStyle = BONE;
    ctx.fillText(text, x + kw + 20, q.y + 7);
    ctx.globalAlpha = 1;
  }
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

  /** `live` is false once the run has ended: the key prompts no longer apply. */
  draw(ctx: Ctx, world: World, fx: Effects, touch: boolean, live = true): void {
    const settings = getPlayerSettings();
    const stage = STAGES[world.stage];
    const palette = PALETTES[world.stage];
    backdropFor(world.stage).draw(
      ctx,
      settings.reducedMotion ? 0 : world.cam.x,
      // Held at the foot of the stage, so the skyline does not ride up and down.
      settings.reducedMotion ? stage.height - VIEW_H : world.cam.y,
      settings.reducedMotion ? 0 : world.time,
      stage.height - VIEW_H
    );
    dimScenery(ctx, 0, 0, VIEW_W, VIEW_H, 0.45);

    ctx.save();
    fx.shake.apply(ctx, VIEW_W / 2, VIEW_H / 2);
    ctx.translate(-Math.round(world.cam.x * 2) / 2, -Math.round(world.cam.y * 2) / 2);

    drawTerrain(ctx, stage, world, palette, settings.reducedMotion);
    // Signs belong to the backdrop: nothing that moves may hide behind one.
    if (live && world.mode === 'campaign') prompts(ctx, world, touch);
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
    fx.draw(ctx);
    outline(ctx, world);
    ctx.restore();
    fx.drawFlash(ctx, VIEW_W, VIEW_H);
  }
}
