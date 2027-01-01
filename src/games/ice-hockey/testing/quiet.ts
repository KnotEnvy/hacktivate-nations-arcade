// A canvas that draws nowhere and remembers nothing. The shared test mock keeps
// every call it is given, which is what makes a long game slow to test.

const noop = (): void => {};
const gradient = { addColorStop: noop };

function quietContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const target: Record<string | symbol, unknown> = {
    canvas,
    measureText: (value: string) => ({ width: value.length * 9 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createConicGradient: () => gradient,
    createPattern: () => null,
    getLineDash: () => [],
  };
  return new Proxy(target, {
    get: (t, key) => (key in t ? t[key] : noop),
  }) as unknown as CanvasRenderingContext2D;
}

/** Hand every canvas in this test file a quiet context of its own. */
export function quietCanvases(): void {
  const made = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    let ctx = made.get(this);
    if (!ctx) {
      ctx = quietContext(this);
      made.set(this, ctx);
    }
    return ctx;
  } as unknown as HTMLCanvasElement['getContext'];
}
