// A 2d context that remembers nothing. The shared test mock keeps every call in
// a jest.fn, and a few thousand painted frames of that is gigabytes of memory.

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => {} };
  const nothing = (): void => {};
  const known: Record<PropertyKey, unknown> = {
    canvas,
    globalAlpha: 1,
    lineWidth: 1,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createConicGradient: () => gradient,
    createPattern: () => null,
    measureText: () => ({ width: 0 }),
    getImageData: () => ({}),
    getLineDash: () => [],
  };
  return new Proxy(known, {
    get: (target, key) => (key in target ? target[key] : nothing),
  }) as unknown as CanvasRenderingContext2D;
}

/** Give every canvas in this test file a context of its own that records nothing. */
export function quietCanvas(): void {
  const made = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value(this: HTMLCanvasElement) {
      let ctx = made.get(this);
      if (!ctx) made.set(this, (ctx = context(this)));
      return ctx;
    },
  });
}
