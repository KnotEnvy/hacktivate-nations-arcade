// A sharp drawing surface for games that think in 800x600.
//
// Every game reads canvas.width / ctx.canvas.width and draws in logical units.
// This keeps those reads logical while the real backing store is `scale` times
// larger, so vector art and text are crisp on dense or enlarged displays
// without any game knowing. Canvas ignores the transform for shadows, and
// setTransform replaces it, so both are corrected here.

export interface Surface {
  readonly scale: number;
  /** Change the backing resolution. Clears the canvas. */
  setScale(scale: number): void;
  detach(): void;
}

export const MAX_SURFACE_SCALE = 2;

/** Backing scale for a canvas shown `cssWidth` wide, in quarter steps. */
export function pickSurfaceScale(
  cssWidth: number,
  logicalWidth: number,
  dpr: number
): number {
  const wanted = (cssWidth / logicalWidth) * dpr;
  if (!Number.isFinite(wanted) || wanted <= 1) return 1;
  return Math.min(MAX_SURFACE_SCALE, Math.ceil(wanted * 4) / 4);
}

const nativeDescriptor = (target: object, key: string) => {
  for (let o: object | null = target; o; o = Object.getPrototypeOf(o)) {
    const d = Object.getOwnPropertyDescriptor(o, key);
    if (d?.get && d.set) return d;
  }
  return null;
};

export function attachSurface(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  initialScale = 1
): Surface {
  const ctx = canvas.getContext('2d');
  const nativeWidth = nativeDescriptor(HTMLCanvasElement.prototype, 'width');
  const nativeHeight = nativeDescriptor(HTMLCanvasElement.prototype, 'height');
  if (
    !ctx ||
    !nativeWidth ||
    !nativeHeight ||
    typeof ctx.setTransform !== 'function' ||
    typeof DOMMatrix === 'undefined'
  ) {
    canvas.width = width;
    canvas.height = height;
    return { scale: 1, setScale: () => {}, detach: () => {} };
  }

  let scale = initialScale;
  let logicalWidth = width;
  let logicalHeight = height;
  const proto = Object.getPrototypeOf(ctx) as CanvasRenderingContext2D;
  const setNative = proto.setTransform as (
    this: CanvasRenderingContext2D,
    m: DOMMatrix2DInit
  ) => void;
  const getNative = proto.getTransform;

  const base = () => setNative.call(ctx, { a: scale, d: scale });
  const apply = () => {
    nativeWidth.set!.call(canvas, Math.round(logicalWidth * scale));
    nativeHeight.set!.call(canvas, Math.round(logicalHeight * scale));
    base();
  };

  Object.defineProperty(canvas, 'width', {
    configurable: true,
    get: () => logicalWidth,
    set: (v: number) => {
      logicalWidth = v;
      apply();
    },
  });
  Object.defineProperty(canvas, 'height', {
    configurable: true,
    get: () => logicalHeight,
    set: (v: number) => {
      logicalHeight = v;
      apply();
    },
  });

  const define = (key: string, value: unknown) =>
    Object.defineProperty(ctx, key, {
      configurable: true,
      writable: true,
      value,
    });
  define('setTransform', (...args: unknown[]) => {
    const m =
      typeof args[0] === 'number'
        ? new DOMMatrix(args as number[])
        : DOMMatrix.fromMatrix((args[0] ?? {}) as DOMMatrixInit);
    setNative.call(ctx, new DOMMatrix([scale, 0, 0, scale, 0, 0]).multiply(m));
  });
  define('resetTransform', base);
  define('getTransform', () =>
    new DOMMatrix([1 / scale, 0, 0, 1 / scale, 0, 0]).multiply(
      getNative.call(ctx)
    )
  );
  const shadowKeys = ['shadowBlur', 'shadowOffsetX', 'shadowOffsetY'] as const;
  for (const key of shadowKeys) {
    const d = nativeDescriptor(proto, key);
    if (!d) continue;
    Object.defineProperty(ctx, key, {
      configurable: true,
      get: () => (d.get!.call(ctx) as number) / scale,
      set: (v: number) => d.set!.call(ctx, v * scale),
    });
  }

  apply();

  return {
    get scale() {
      return scale;
    },
    setScale(next: number) {
      if (next === scale) return;
      scale = next;
      apply();
    },
    detach() {
      const own = canvas as unknown as Record<string, unknown>;
      delete own.width;
      delete own.height;
      const c = ctx as unknown as Record<string, unknown>;
      for (const k of [
        'setTransform',
        'resetTransform',
        'getTransform',
        ...shadowKeys,
      ]) {
        delete c[k];
      }
    },
  };
}
