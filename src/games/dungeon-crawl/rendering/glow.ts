// Small lights and ground marks for things that should catch the eye: loot,
// the hero's footing, a monster's menace. View only. A stand-in context (no
// pixels to blend) draws nothing, so the game plays the same without them.

const SIZE = 64;
const sprites = new Map<string, HTMLCanvasElement | null>();

function real(ctx: CanvasRenderingContext2D): boolean {
  return typeof CanvasRenderingContext2D !== 'undefined' && ctx instanceof CanvasRenderingContext2D;
}

function sprite(color: string): HTMLCanvasElement | null {
  let made = sprites.get(color);
  if (made !== undefined) return made;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d');
  if (g && typeof g.createRadialGradient === 'function') {
    const n = parseInt(color.slice(1), 16);
    const rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
    const half = SIZE / 2;
    const fade = g.createRadialGradient(half, half, 0, half, half, half);
    fade.addColorStop(0, `rgba(${rgb}, 1)`);
    fade.addColorStop(0.3, `rgba(${rgb}, 0.5)`);
    fade.addColorStop(0.65, `rgba(${rgb}, 0.14)`);
    fade.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = fade;
    g.fillRect(0, 0, SIZE, SIZE);
    made = canvas;
  } else {
    made = null;
  }
  sprites.set(color, made);
  return made;
}

/** A soft light of `color` (#rrggbb) added over what is already drawn. */
export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1): void {
  if (!real(ctx) || alpha <= 0) return;
  const disc = sprite(color);
  if (!disc) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(disc, x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = was;
}

/** A flat oval on the floor under someone's feet: a wash, a rim, or both. */
export function groundMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  fill: string | null,
  rim: string | null,
  width = 1.5,
): void {
  if (typeof ctx.ellipse !== 'function') return;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, rx * 0.42, 0, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (rim) {
    ctx.strokeStyle = rim;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.lineWidth = 1;
  }
}
