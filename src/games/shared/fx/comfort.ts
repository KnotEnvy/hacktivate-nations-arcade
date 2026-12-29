// What the pause card's comfort settings mean on a canvas. Every helper reads
// the settings as it draws, so a change shows on the next frame.

import { getPlayerSettings } from '@/lib/playerSettings';

/**
 * The clock for anything that only decorates (sway, twinkle, bob, breathing):
 * it stands still with Reduce motion on. Never use it for something that moves
 * a hitbox or that the player has to time.
 */
export const idleTime = (time: number): number =>
  getPlayerSettings().reducedMotion ? 0 : time;

/** Opacity for a flash of the screen or of a big part of it: none when off. */
export const screenFlash = (wanted: number): number =>
  getPlayerSettings().flashes ? wanted : 0;

/** A blinking or strobing opacity, held steady at `steady` when flashes are off. */
export const blink = (wanted: number, steady = 1): number =>
  getPlayerSettings().flashes ? wanted : steady;

/**
 * High contrast: darkens the scenery so that everything drawn afterwards stands
 * off it. Call it between the backdrop and the actors.
 */
export function dimScenery(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  strength = 0.55
): void {
  if (!getPlayerSettings().highContrast) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(2, 4, 10, ${strength})`;
  ctx.fillRect(x, y, width, height);
  ctx.restore();
}

export type MarkKind = 'player' | 'danger' | 'pickup';

/** The outline colours; the shape says the same thing without them. */
export const MARK_COLORS: Record<MarkKind, string> = {
  player: '#ffffff',
  danger: '#ff8a65',
  pickup: '#ffe45c',
};
const KEYLINE = '#000000';

/**
 * High contrast: an outline around something the player must see, centred on
 * (cx, cy). The player gets a solid ring, a danger square corners, a pickup a
 * dashed ring, each over a black keyline so it reads on any background.
 */
export function mark(
  ctx: CanvasRenderingContext2D,
  kind: MarkKind,
  cx: number,
  cy: number,
  rx: number,
  ry: number = rx,
  width = 2.5
): void {
  if (!getPlayerSettings().highContrast) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowColor = 'transparent';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash(
    kind === 'pickup' ? [width * 2.4, width * 2.4] : ([] as number[])
  );
  ctx.beginPath();
  if (kind === 'danger') {
    const lx = Math.min(rx, Math.max(5, rx * 0.5));
    const ly = Math.min(ry, Math.max(5, ry * 0.5));
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const x = cx + sx * rx;
        const y = cy + sy * ry;
        ctx.moveTo(x - sx * lx, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y - sy * ly);
      }
    }
  } else {
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.strokeStyle = KEYLINE;
  ctx.lineWidth = width * 2.2;
  ctx.stroke();
  ctx.strokeStyle = MARK_COLORS[kind];
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

/** `mark` around a top-left box, standing `pad` clear of it. */
export function markBox(
  ctx: CanvasRenderingContext2D,
  kind: MarkKind,
  x: number,
  y: number,
  w: number,
  h: number,
  pad = 4,
  width = 2.5
): void {
  mark(ctx, kind, x + w / 2, y + h / 2, w / 2 + pad, h / 2 + pad, width);
}

// --------------------------------------------------------------- text -----

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Reads the forms a canvas hands back for a colour; null for the rest. */
export function parseColor(style: unknown): Rgba | null {
  if (typeof style !== 'string') return null;
  const hex = /^#([0-9a-f]{3,8})$/i.exec(style.trim())?.[1];
  if (hex) {
    const full =
      hex.length < 6 ? [...hex].map(c => c + c).join('') : (hex as string);
    const at = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return {
      r: at(0),
      g: at(2),
      b: at(4),
      a: full.length === 8 ? at(6) / 255 : 1,
    };
  }
  const parts = /^rgba?\(([^)]+)\)$/i.exec(style.trim())?.[1]?.split(/[,/\s]+/);
  if (!parts) return null;
  const [r, g, b, a = 1] = parts.filter(Boolean).map(Number);
  return [r, g, b, a].every(Number.isFinite) ? { r, g, b, a } : null;
}

/** WCAG relative luminance of an opaque colour. */
export function luminance({ r, g, b }: Rgba): number {
  const linear = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Ink darker than this is meant for a light ground and gets a white rim. */
const DARK_INK = 0.1;
/** Lighter ink is lifted to at least this: 7:1 against its black rim. */
const LIGHT_INK = 0.3;

/** The ink and rim high-contrast text is drawn in. */
export function textColors(ink: Rgba): { fill: string; rim: string } {
  const rgb = (c: Rgba) => `rgb(${c.r}, ${c.g}, ${c.b})`;
  if (luminance(ink) < DARK_INK) return { fill: rgb(ink), rim: '#ffffff' };
  let lifted = ink;
  for (let t = 0.1; luminance(lifted) < LIGHT_INK && t <= 1; t += 0.1) {
    lifted = {
      r: Math.round(ink.r + (255 - ink.r) * t),
      g: Math.round(ink.g + (255 - ink.g) * t),
      b: Math.round(ink.b + (255 - ink.b) * t),
      a: 1,
    };
  }
  return { fill: rgb(lifted), rim: '#000000' };
}

/**
 * High contrast for every word a frame writes: a rim of the opposite tone
 * around each glyph, so text reads at 4.5:1 or better over any picture, and
 * see-through ink made solid. Wraps `ctx.fillText` until the returned function
 * is called. Text a game caches on another canvas is its own to handle.
 */
export function contrastText(ctx: CanvasRenderingContext2D): () => void {
  if (!getPlayerSettings().highContrast) return () => {};
  const own = Object.getOwnPropertyDescriptor(ctx, 'fillText');
  const plain = ctx.fillText;

  ctx.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
    const fill: unknown = ctx.fillStyle;
    const ink = parseColor(fill);
    const rest: [number, number, number?] =
      maxWidth === undefined ? [x, y] : [x, y, maxWidth];
    // Invisible on purpose stays invisible; a faint watermark stays faint.
    if (ink && ink.a < 0.05) return plain.call(ctx, text, ...rest);
    const colors = ink ? textColors(ink) : { fill: null, rim: '#000000' };
    const size = Number(/([\d.]+)px/.exec(ctx.font ?? '')?.[1] ?? 16);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = colors.rim;
    ctx.lineWidth = Math.min(9, Math.max(3, size * 0.24));
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.setLineDash?.([]);
    if (!ink || ink.a >= 0.35) ctx.strokeText?.(text, ...rest);
    if (colors.fill && ink && ink.a >= 0.35) ctx.fillStyle = colors.fill;
    plain.call(ctx, text, ...rest);
    ctx.restore();
  };

  return () => {
    if (own) Object.defineProperty(ctx, 'fillText', own);
    else delete (ctx as unknown as Record<string, unknown>).fillText;
  };
}
