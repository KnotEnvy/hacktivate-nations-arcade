/** An offscreen drawing of anything that would be costly to repaint. */
export function layer(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  detail = 2
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w * detail;
  canvas.height = h * detail;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.scale(detail, detail);
    draw(ctx);
    ctx.restore();
  }
  return canvas;
}
