// Static art is painted once onto offscreen canvases at twice the logical size
// and then only copied.

export const CACHE_SCALE = 2;

export interface Layer {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

export function makeLayer(
  w: number,
  h: number,
  paint: (c: CanvasRenderingContext2D) => void
): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * CACHE_SCALE);
  canvas.height = Math.ceil(h * CACHE_SCALE);
  const c = canvas.getContext('2d')!;
  c.save();
  c.scale(CACHE_SCALE, CACHE_SCALE);
  paint(c);
  c.restore();
  return { canvas, w, h };
}

export class LayerCache {
  private readonly layers = new Map<string, Layer>();

  constructor(private readonly limit = 200) {}

  get(
    key: string,
    w: number,
    h: number,
    paint: (c: CanvasRenderingContext2D) => void
  ): Layer {
    let layer = this.layers.get(key);
    if (!layer) {
      if (this.layers.size >= this.limit) {
        this.layers.delete(this.layers.keys().next().value!);
      }
      layer = makeLayer(w, h, paint);
      this.layers.set(key, layer);
    }
    return layer;
  }

  clear(): void {
    this.layers.clear();
  }
}

export const stamp = (
  c: CanvasRenderingContext2D,
  layer: Layer,
  x: number,
  y: number
): void => c.drawImage(layer.canvas, x, y, layer.w, layer.h);
