// The war film's lettering: wide-tracked capitals on a dark title card, ruled
// top and bottom. Values are set in the mono face.
import {
  displayFont,
  sansFont,
  tracked,
  trackedWidth,
} from '@/games/shared/hud/canvasUi';

type Ctx = CanvasRenderingContext2D;

export const IVORY = '#f3eede';
export const FADED = '#b9b3a2';

export function caps(
  ctx: Ctx,
  text: string,
  cx: number,
  y: number,
  size: number,
  color: string = IVORY,
  spacing = size * 0.16,
  weight = 800
): void {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = weight >= 800 ? displayFont(size, 800) : sansFont(size, weight);
  const x = cx - trackedWidth(ctx, text, spacing) / 2;
  ctx.fillStyle = 'rgba(6, 4, 10, 0.75)';
  tracked(ctx, text, x + 2, y + 2, spacing);
  ctx.fillStyle = color;
  tracked(ctx, text, x, y, spacing);
}

/** Text scaled down to fit `width`, never below 20px. */
export function fitSize(
  ctx: Ctx,
  text: string,
  size: number,
  width: number
): number {
  ctx.font = displayFont(size, 800);
  const wide = trackedWidth(ctx, text, size * 0.16);
  return wide > width ? Math.max(20, (size * width) / wide) : size;
}

export function rules(ctx: Ctx, cx: number, y: number, half: number): void {
  ctx.fillStyle = IVORY;
  ctx.fillRect(cx - half, y, half * 2, 2);
  ctx.fillRect(cx - half + 14, y + 5, half * 2 - 28, 1);
}

/** `k` letters the whole card larger, for a phone held upright. */
export function titleCard(
  ctx: Ctx,
  over: string,
  title: string,
  under: string,
  alpha: number,
  cy = 262,
  k = 1,
  /** The over line's colour: gold when it is something won. */
  tint = FADED
): void {
  const wide = Math.min(760, 620 * k);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const g = ctx.createLinearGradient(0, 0, 800, 0);
  g.addColorStop(0, 'rgba(6, 6, 14, 0)');
  g.addColorStop(0.22, 'rgba(6, 6, 14, 0.82)');
  g.addColorStop(0.78, 'rgba(6, 6, 14, 0.82)');
  g.addColorStop(1, 'rgba(6, 6, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, cy - 68 * k, 800, 136 * k);
  rules(ctx, 400, cy - 62 * k, 230 * k);
  caps(ctx, over, 400, cy - 28 * k, 20 * k, tint, 5, 700);
  const size = fitSize(ctx, title, 40 * k, wide);
  caps(ctx, title, 400, cy + 16 * k, size);
  const small = k > 1 ? fitSize(ctx, under, 21 * k, wide) : 21;
  caps(ctx, under, 400, cy + 49 * k, small, IVORY, 2.5, 600);
  rules(ctx, 400, cy + 60 * k, 230 * k);
  ctx.restore();
}
