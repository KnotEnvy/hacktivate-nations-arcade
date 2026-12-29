// The sharp surface: games keep thinking in 800x600 whatever the backing size.
// jsdom has no DOMMatrix or real 2d context, so both are small fakes here.

import { attachSurface, pickSurfaceScale } from '../render/surface';

type Init = Partial<Record<'a' | 'b' | 'c' | 'd' | 'e' | 'f', number>>;

class Matrix {
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;
  constructor(init?: number[] | Init) {
    if (Array.isArray(init)) {
      [this.a, this.b, this.c, this.d, this.e, this.f] = init;
    } else Object.assign(this, init);
  }
  static fromMatrix(init: Init) {
    return new Matrix(init);
  }
  multiply(m: Matrix) {
    return new Matrix([
      this.a * m.a + this.c * m.b,
      this.b * m.a + this.d * m.b,
      this.a * m.c + this.c * m.d,
      this.b * m.c + this.d * m.d,
      this.a * m.e + this.c * m.f + this.e,
      this.b * m.e + this.d * m.f + this.f,
    ]);
  }
}

class FakeContext {
  matrix = new Matrix();
  draws: unknown[][] = [];
  blur = 0;
  setTransform(m: Init) {
    this.matrix = new Matrix(m);
  }
  getTransform() {
    return this.matrix;
  }
  drawImage(...args: unknown[]) {
    this.draws.push(args);
  }
  reset() {
    this.matrix = new Matrix();
  }
  save() {}
  restore() {}
  get shadowBlur() {
    return this.blur;
  }
  set shadowBlur(v: number) {
    this.blur = v;
  }
}

const tuple = (m: Matrix | DOMMatrix) => [m.a, m.b, m.c, m.d, m.e, m.f];

beforeAll(() => {
  Object.assign(globalThis, { DOMMatrix: Matrix });
});

function setup(scale = 2) {
  const canvas = document.createElement('canvas');
  const fake = new FakeContext();
  canvas.getContext = (() => fake) as unknown as typeof canvas.getContext;
  const surface = attachSurface(canvas, 800, 600, scale);
  const ctx = fake as unknown as CanvasRenderingContext2D;
  const native = () => tuple(fake.matrix);
  return { canvas, fake, ctx, surface, native };
}

describe('attachSurface', () => {
  it('reports logical size over a scaled backing store', () => {
    const { canvas, native } = setup();
    expect([canvas.width, canvas.height]).toEqual([800, 600]);
    expect(canvas.getAttribute('width')).toBe('1600');
    expect(native()).toEqual([2, 0, 0, 2, 0, 0]);
  });

  it('keeps a game’s own transforms logical, including reset', () => {
    const { ctx, native } = setup();
    ctx.setTransform(1, 0, 0, 1, 10, 20);
    expect(native()).toEqual([2, 0, 0, 2, 20, 40]);
    expect(tuple(ctx.getTransform())).toEqual([1, 0, 0, 1, 10, 20]);
    ctx.resetTransform();
    expect(native()).toEqual([2, 0, 0, 2, 0, 0]);
    ctx.setTransform(1, 0, 0, 1, 5, 5);
    ctx.reset();
    expect(native()).toEqual([2, 0, 0, 2, 0, 0]);
  });

  it('scales shadows, which canvas draws in backing pixels', () => {
    const { ctx, fake } = setup();
    ctx.shadowBlur = 8;
    expect(fake.blur).toBe(16);
    expect(ctx.shadowBlur).toBe(8);
  });

  it('copies the screen onto itself at the same size', () => {
    const { ctx, canvas, fake } = setup();
    ctx.drawImage(canvas, 4, 5);
    ctx.drawImage(canvas, 10, 10, 20, 20, 0, 0, 20, 20);
    const layer = document.createElement('canvas');
    ctx.drawImage(layer, 0, 0);
    expect(fake.draws).toEqual([
      [canvas, 4, 5, 800, 600],
      [canvas, 20, 20, 40, 40, 0, 0, 20, 20],
      [layer, 0, 0],
    ]);
  });

  it('carries the picture across a resolution change', () => {
    const { surface, canvas, fake, native } = setup();
    fake.draws.length = 0;
    surface.setScale(1);
    expect(canvas.getAttribute('width')).toBe('800');
    expect(native()).toEqual([1, 0, 0, 1, 0, 0]);
    const [kept, ...rect] = fake.draws[fake.draws.length - 1];
    expect((kept as HTMLCanvasElement).getAttribute('width')).toBe('1600');
    expect(rect).toEqual([0, 0, 800, 600]);
  });

  it('leaves a plain logical canvas behind, ready to attach again', () => {
    const { surface, canvas, fake } = setup();
    surface.detach();
    expect(canvas.width).toBe(800);
    expect(Object.keys(canvas)).not.toContain('width');
    expect(fake.setTransform).toBe(FakeContext.prototype.setTransform);
    attachSurface(canvas, 800, 600, 1.5);
    expect(canvas.getAttribute('width')).toBe('1200');
  });
});

describe('pickSurfaceScale', () => {
  it('rounds up to quarter steps between 1 and 2', () => {
    expect(pickSurfaceScale(400, 800, 1)).toBe(1);
    expect(pickSurfaceScale(832, 800, 1)).toBe(1.25);
    expect(pickSurfaceScale(800, 800, 3)).toBe(2);
    expect(pickSurfaceScale(Number.NaN, 800, 1)).toBe(1);
  });
});
