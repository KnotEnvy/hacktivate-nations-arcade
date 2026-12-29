/** A 2x offscreen drawing of anything that would be costly to repaint. */
export function layer(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.scale(2, 2);
    draw(ctx);
    ctx.restore();
  }
  return canvas;
}
