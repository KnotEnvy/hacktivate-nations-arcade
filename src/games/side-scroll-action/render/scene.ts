// Draws one frame of play: scenery, world, figures, effects, prompts.

import { VIEW_H, VIEW_W } from '../core/constants';
import { monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { STAGES } from '../content';
import type { Prompt } from '../content/stageTypes';
import type { StageId, World } from '../sim/types';
import { Backdrop } from './backgrounds';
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
    const key = KEYS[q.action][touch ? 1 : 0];
    ctx.font = monoFont(14, 800);
    const kw = ctx.measureText(key).width + 20;
    ctx.font = sansFont(14, 700);
    const tw = ctx.measureText(q.text).width;
    const w = kw + tw + 28;
    const x = q.x - w / 2;
    ctx.globalAlpha = Math.min(1, (300 - Math.abs(d)) / 80);
    plate(ctx, x, q.y - 18, w, 36);
    ctx.fillStyle = BONE;
    ctx.fillRect(x + 8, q.y - 11, kw, 22);
    ctx.textAlign = 'center';
    ctx.font = monoFont(14, 800);
    ctx.fillStyle = INK;
    ctx.fillText(key, x + 8 + kw / 2, q.y + 5);
    ctx.textAlign = 'left';
    ctx.font = sansFont(14, 700);
    ctx.fillStyle = BONE;
    ctx.fillText(q.text, x + kw + 18, q.y + 5);
    ctx.globalAlpha = 1;
  }
}

export class SceneRenderer {
  private backdrops = new Map<StageId, Backdrop>();

  private backdrop(stage: StageId): Backdrop {
    let b = this.backdrops.get(stage);
    if (!b) {
      b = new Backdrop(stage);
      this.backdrops.set(stage, b);
    }
    return b;
  }

  dispose(): void {
    this.backdrops.clear();
  }

  draw(ctx: Ctx, world: World, fx: Effects, touch: boolean): void {
    const settings = getPlayerSettings();
    const stage = STAGES[world.stage];
    const palette = PALETTES[world.stage];
    this.backdrop(world.stage).draw(
      ctx,
      settings.reducedMotion ? 0 : world.cam.x,
      world.cam.y,
      settings.reducedMotion ? 0 : world.time,
      stage.height - VIEW_H
    );

    ctx.save();
    fx.shake.apply(ctx, VIEW_W / 2, VIEW_H / 2);
    ctx.translate(-Math.round(world.cam.x * 2) / 2, -Math.round(world.cam.y * 2) / 2);

    drawTerrain(ctx, stage, world, palette, settings.reducedMotion);
    drawBoss(ctx, world);
    drawZones(ctx, world);
    drawPickups(ctx, world);
    drawFoes(ctx, world, settings.highContrast);

    const p = world.player;
    const runner = world.loadout.runner;
    const slot = p.slots[p.active] ?? p.slots[0];
    const view: RunnerView = { runner, weapon: slot.id, heat: slot.heat, t: world.time };
    for (const g of fx.ghosts) {
      ctx.globalAlpha = g.life * 0.35;
      drawRunner(ctx, { ...p, x: g.x, y: g.y, meleeT: 0, recoil: 9, dead: false }, view, ACCENT[runner]);
    }
    ctx.globalAlpha = 1;
    // A soft pool of light keeps the runner findable in the thick of it.
    light(ctx, p.x, p.y - p.h / 2, 46, ALLY, 0.2);
    // While hit protection lasts the edge light strobes; the figure never fades out.
    const blink = p.invuln > 0 && p.dashT <= 0 && !p.dead && Math.floor(world.time * 14) % 2 === 0;
    ctx.globalAlpha = blink ? 0.78 : 1;
    drawRunner(ctx, p, view, blink || settings.highContrast ? BONE : ACCENT[runner]);
    ctx.globalAlpha = 1;
    if (slot.overheated) {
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

    drawBullets(ctx, world);
    fx.draw(ctx);
    if (world.mode === 'campaign') prompts(ctx, world, touch);
    ctx.restore();
    fx.drawFlash(ctx, VIEW_W, VIEW_H);
  }
}
