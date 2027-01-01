// The standing booth behind every screen: its place, the onlookers, the awning
// and the bulbs.

import { drawBulbs, drawSign, exactFrame, frameLayer } from '../render/booth';
import { Crowd } from '../render/crowd';
import { blit, pixelsPerUnit, type Ctx } from '../render/kit';
import { drawPlace, placeOf } from '../render/places';
import { drawPrizes } from '../render/prizes';
import { stageFor } from '../render/layout';
import { drawTallBack } from '../render/tall';

export interface Scene {
  booth: number;
  time: number;
  still: boolean;
  /** 0..1 how much the bulbs are stirred up. */
  excite: number;
  /** The onlookers, when something is going on for them to react to. */
  crowd?: Crowd;
  /** Wind on the range, which the hanging prizes feel. */
  wind?: number;
  /** The upright view, drawn larger than the booth's own units. */
  tall?: boolean;
}

const idle = new Crowd();

export function drawSky(ctx: Ctx, scene: Scene): void {
  drawPlace(ctx, scene.booth, scene.still ? 0 : scene.time, scene.tall);
  const crowd = scene.crowd ?? idle;
  crowd.draw(ctx, placeOf(scene.booth).crowd, scene.time, scene.still);
}

export function drawFront(ctx: Ctx, scene: Scene, sign = true): void {
  blit(
    ctx,
    scene.tall
      ? exactFrame(scene.booth, pixelsPerUnit(ctx))
      : frameLayer(scene.booth)
  );
  if (sign) drawSign(ctx, scene.booth);
  drawBulbs(ctx, scene.time, scene.excite, scene.still);
  // The upright view crops the sides, so its prizes are left off.
  if (!scene.tall) {
    drawPrizes(ctx, scene.still ? 0 : scene.time, scene.wind ?? 0);
  }
}

/**
 * The menus' backdrop on an upright phone: the same booth the player shoots in,
 * under its night sky, dimmed behind whatever cards go over it.
 */
export function drawTallMenuBack(
  ctx: Ctx,
  scene: Scene,
  height: number,
  dim = 0.5
): void {
  const stage = stageFor(height);
  drawTallBack(ctx, scene.booth, stage);
  ctx.save();
  ctx.translate(stage.ox, stage.oy);
  ctx.scale(stage.s, stage.s);
  drawSky(ctx, { ...scene, tall: true });
  drawFront(ctx, { ...scene, tall: true }, false);
  ctx.restore();
  if (dim > 0) {
    ctx.fillStyle = `rgba(14, 5, 22, ${dim})`;
    ctx.fillRect(0, 0, 800, height);
  }
}

/** Menus sit on the whole booth, dimmed so cards read clearly. */
export function drawMenuBack(ctx: Ctx, scene: Scene, dim = 0.45): void {
  drawSky(ctx, scene);
  // Cards cover the middle: a name plate would only peek out under them.
  drawFront(ctx, scene, false);
  if (dim > 0) {
    ctx.fillStyle = `rgba(18, 6, 24, ${dim})`;
    ctx.fillRect(22, 78, 756, 408);
  }
}
