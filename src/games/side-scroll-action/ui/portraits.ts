// The runners and stage views shown in menus, drawn with the game's own art.

import { VIEW_H, VIEW_W } from '../core/constants';
import { RUNNERS } from '../meta/runners';
import { backdropFor } from '../render/backgrounds';
import { ACCENT, drawRunner, PRESENCE } from '../render/runner';
import { createPlayer } from '../sim/player';
import type { RunnerId, StageId, WeaponId } from '../sim/types';

type Ctx = CanvasRenderingContext2D;

/** A stage's skyline scaled into a box. */
export function stageView(ctx: Ctx, stage: StageId, x: number, y: number, w: number, h: number, drift: number): void {
  const scale = Math.max(w / VIEW_W, h / VIEW_H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x + (w - VIEW_W * scale) / 2, y + (h - VIEW_H * scale) / 2);
  ctx.scale(scale, scale);
  backdropFor(stage, scale < 0.5).draw(ctx, drift * 30, 0, drift, 0);
  ctx.restore();
}

export interface PortraitOptions {
  weapon?: WeaponId;
  running?: boolean;
  facing?: 1 | -1;
}

/** A runner standing (or running on the spot) with their feet at x, y. */
export function portrait(
  ctx: Ctx,
  runner: RunnerId,
  x: number,
  y: number,
  scale: number,
  t: number,
  options: PortraitOptions = {}
): void {
  const def = RUNNERS[runner];
  const player = createPlayer(
    { runner, rivetMod: null, secondary: null, secondaryMod: null, mods: {}, plating: 0, radiator: 0, dashCoil: 0, magnet: 0, punch: 0, spare: 0 },
    0,
    0,
    def.hp
  );
  player.onGround = true;
  player.facing = options.facing ?? 1;
  player.aimX = player.facing;
  player.aimY = 0;
  if (options.running) {
    player.vx = def.speed * player.facing;
    player.runPhase = t * 11;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale / PRESENCE, scale / PRESENCE);
  drawRunner(ctx, player, { runner, weapon: options.weapon ?? 'rivet', heat: 0, t }, ACCENT[runner]);
  ctx.restore();
}
