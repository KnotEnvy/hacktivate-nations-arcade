// The standing booth behind every screen: dusk sky, crowd, awning and bulbs.

import { drawCrowd, skyLayer } from '../render/backdrop';
import { drawBulbs, frameLayer } from '../render/booth';
import { blit, type Ctx } from '../render/kit';

export interface Scene {
  booth: number;
  /** 0 early dusk .. 1 full night. */
  night: number;
  time: number;
  still: boolean;
  /** 0..1 how much the bulbs and crowd are stirred up. */
  excite: number;
}

export function drawSky(ctx: Ctx, scene: Scene): void {
  blit(ctx, skyLayer(scene.night));
  drawCrowd(ctx, scene.time, scene.excite, scene.still);
}

export function drawFront(ctx: Ctx, scene: Scene): void {
  blit(ctx, frameLayer(scene.booth));
  drawBulbs(ctx, scene.time, scene.excite, scene.still);
}

/** Menus sit on the whole booth, dimmed so cards read clearly. */
export function drawMenuBack(ctx: Ctx, scene: Scene, dim = 0.45): void {
  drawSky(ctx, scene);
  drawFront(ctx, scene);
  if (dim > 0) {
    ctx.fillStyle = `rgba(18, 6, 24, ${dim})`;
    ctx.fillRect(22, 78, 756, 408);
  }
}
