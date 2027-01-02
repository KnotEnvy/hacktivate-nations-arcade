// ===== src/games/tapdodge/systems/stamp.ts =====
//
// Art that never changes is painted once, at the screen's own scale, and
// then stamped on whole device pixels: one image copy where there were
// dozens of paths. Where that cannot be done (a test canvas has no real
// transform, a rotated context) the caller paints directly instead.

export interface Real {
  /** Device pixels per unit. */
  s: number;
  e: number;
  f: number;
}

/**
 * The transform really in force, in device pixels; the sharp surface reports
 * a logical one. Null when it is not a plain scale and shift.
 */
export function realMatrix(ctx: CanvasRenderingContext2D): Real | null {
  try {
    const proto =
      typeof CanvasRenderingContext2D === 'undefined'
        ? null
        : CanvasRenderingContext2D.prototype;
    const m = proto?.getTransform?.call(ctx);
    if (!m || m.b !== 0 || m.c !== 0) return null;
    if (!(m.a > 0) || Math.abs(m.a - m.d) > 1e-6) return null;
    if (!Number.isFinite(m.e) || !Number.isFinite(m.f)) return null;
    return { s: m.a, e: m.e, f: m.f };
  } catch {
    return null;
  }
}

/** The scale a stamp is painted and keyed at. */
export const stampScale = (real: Real): number =>
  Math.round(real.s * 1000) / 1000;

/**
 * Paint a `w` by `h` box whose top-left corner is (`x`, `y`) in the painter's
 * own coordinates. Null where there is no canvas to paint on.
 */
export function makeStamp(
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  paint: (g: CanvasRenderingContext2D) => void
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.scale(scale, scale);
  g.translate(-x, -y);
  paint(g);
  return canvas;
}

/** Copy a stamp so its corner lands on the device pixel nearest (`x`, `y`). */
export function drawStamp(
  ctx: CanvasRenderingContext2D,
  real: Real,
  art: HTMLCanvasElement,
  x: number,
  y: number
): void {
  const dx = (Math.round(real.s * x + real.e) - real.e) / real.s;
  const dy = (Math.round(real.s * y + real.f) - real.f) / real.s;
  ctx.drawImage(art, dx, dy, art.width / real.s, art.height / real.s);
}
