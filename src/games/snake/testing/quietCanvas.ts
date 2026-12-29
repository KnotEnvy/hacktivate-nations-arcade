import type { Harness } from '@/games/shared/gameTestHarness';

/**
 * Swaps the harness context for one that draws nothing and records nothing.
 *
 * The shared canvas mock is built from jest.fn(), which keeps the arguments of
 * every call for the life of the test file. Thousands of rendered frames turn
 * into millions of entries and the run spends its time collecting garbage
 * (single tests took four minutes). Long runs only need render() not to throw.
 *
 * Only the methods the mock already has are copied, so calling anything else
 * still throws.
 */
export function quietCanvas(h: Harness): void {
  const source = h.ctx as unknown as Record<string, unknown>;
  const gradient = { addColorStop: () => {} };
  const pixels = () => ({ data: new Array(4) });
  const returns: Record<string, () => unknown> = {
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createConicGradient: () => gradient,
    createPattern: () => null,
    getImageData: pixels,
    createImageData: pixels,
    measureText: () => ({ width: 0 }),
    getLineDash: () => [],
  };
  const quiet: Record<string, unknown> = {};
  for (const name of Object.keys(source)) {
    const value = source[name];
    quiet[name] =
      typeof value === 'function' ? (returns[name] ?? (() => {})) : value;
  }
  h.ctx = quiet as unknown as CanvasRenderingContext2D;
}
