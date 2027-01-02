// Four painted skies. Each is a tall plate that wraps, a second plate of
// scenery that scrolls faster, and live stars between them.
import { createRng } from '@/games/shared/fx/juice';
import { VIEW } from '../data/constants';
import type { BackdropId, Stage } from '../data/stages';
import { dab, disc, makeLayer, poly, type Layer, type Point } from './layer';

type Ctx = CanvasRenderingContext2D;
type Rng = () => number;

const TALL = 1200;

interface Palette {
  top: string;
  bottom: string;
  clouds: Array<[string, number]>;
  star: string;
}

const PALETTES: Record<BackdropId, Palette> = {
  picket: {
    top: '#07182c',
    bottom: '#0a2a38',
    clouds: [
      ['24, 112, 128', 0.34],
      ['70, 64, 150', 0.3],
      ['16, 72, 116', 0.4],
      ['150, 212, 214', 0.09],
    ],
    star: '#cfeaff',
  },
  graveyard: {
    top: '#1b0f10',
    bottom: '#2a1712',
    clouds: [
      ['150, 70, 36', 0.32],
      ['96, 36, 30', 0.4],
      ['196, 128, 62', 0.14],
      ['40, 44, 52', 0.45],
    ],
    star: '#ffdcc0',
  },
  storm: {
    top: '#0b1430',
    bottom: '#123448',
    clouds: [
      ['56, 122, 156', 0.36],
      ['44, 40, 104', 0.5],
      ['132, 190, 200', 0.12],
      ['6, 8, 24', 0.62],
    ],
    star: '#d8f0ff',
  },
  gate: {
    top: '#08040f',
    bottom: '#140720',
    clouds: [
      ['112, 16, 50', 0.24],
      ['44, 26, 104', 0.36],
      ['190, 70, 60', 0.07],
      ['4, 0, 12', 0.66],
    ],
    star: '#ffc6d8',
  },
};

/** Paints something at y and at y either side, so the plate wraps. */
function wrapped(y: number, paint: (y: number) => void): void {
  for (const dy of [-TALL, 0, TALL]) paint(y + dy);
}

function sky(ctx: Ctx, id: BackdropId, rng: Rng): void {
  const palette = PALETTES[id];
  const g = ctx.createLinearGradient(0, 0, 0, TALL);
  g.addColorStop(0, palette.top);
  g.addColorStop(0.5, palette.bottom);
  g.addColorStop(1, palette.top);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, TALL);

  // Broad washes, then streaks dragged through them.
  const squash = id === 'storm' ? 0.28 : 1;
  for (let i = 0; i < 46; i++) {
    const [rgb, alpha] = palette.clouds[i % palette.clouds.length];
    const x = rng() * VIEW.w;
    const y = rng() * TALL;
    const r = 80 + rng() * 190;
    wrapped(y, at => {
      ctx.save();
      ctx.translate(x, at);
      ctx.scale(1 + (1 - squash), squash);
      dab(ctx, 0, 0, r, rgb, alpha);
      ctx.restore();
    });
  }
  const strokes = id === 'storm' ? 620 : 420;
  for (let i = 0; i < strokes; i++) {
    const [rgb, alpha] = palette.clouds[Math.floor(rng() * 4)];
    const x = rng() * VIEW.w;
    const y = rng() * TALL;
    const long = 14 + rng() * (id === 'storm' ? 90 : 42);
    const wide = 1.5 + rng() * 6;
    const tilt =
      id === 'storm'
        ? Math.sin(y / 70 + x / 190) * 0.28
        : -0.9 + Math.sin(y / 160 + x / 130) * 0.8;
    wrapped(y, at => {
      ctx.fillStyle = `rgba(${rgb}, ${alpha * 0.34})`;
      ctx.beginPath();
      ctx.ellipse(x, at, long, wide, tilt, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // dust of distant stars
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(255, 250, 240, ${0.08 + rng() * 0.3})`;
    ctx.fillRect(rng() * VIEW.w, rng() * TALL, 1, 1);
  }
}

/** Cloud banks lit along their upper edge, and the lightning between them. */
function thunderheads(ctx: Ctx, rng: Rng): void {
  for (let bank = 0; bank < 6; bank++) {
    const cx = bank % 2 ? 620 + rng() * 140 : 40 + rng() * 140;
    const cy = 100 + bank * 190 + rng() * 60;
    const lumps = Array.from({ length: 18 }, (_, i) => ({
      x: cx + (i / 17 - 0.5) * 380 + (rng() - 0.5) * 30,
      y: cy + Math.sin(i * 0.8 + bank) * 18 + (rng() - 0.5) * 22,
      r: 26 + rng() * 34 * Math.sin(Math.PI * ((i + 1) / 19)),
    }));
    for (const l of lumps) {
      dab(ctx, l.x, l.y - 14, l.r * 0.9, '176, 214, 232', 0.3);
    }
    for (const l of lumps) {
      dab(ctx, l.x, l.y + 8, l.r * 1.15, '12, 16, 42', 0.82);
    }
  }
  for (const [x, y] of [
    [210, 90],
    [610, 480],
    [330, 880],
  ]) {
    const path: Point[] = [[x, y]];
    for (let i = 1; i < 9; i++) {
      path.push([path[i - 1][0] + (rng() - 0.45) * 50, y + i * 24]);
    }
    for (const [width, style] of [
      [11, 'rgba(120, 170, 255, 0.12)'],
      [4, 'rgba(170, 205, 255, 0.28)'],
      [1.4, 'rgba(232, 244, 255, 0.75)'],
    ] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      path.forEach(([px, py], i) =>
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)
      );
      ctx.stroke();
    }
  }
}

function planet(ctx: Ctx, x: number, y: number, r: number): void {
  dab(ctx, x, y, r * 1.45, '120, 205, 230', 0.22);
  const g = ctx.createRadialGradient(x - r * 0.55, y - r * 0.55, 8, x, y, r);
  g.addColorStop(0, '#8fc4c0');
  g.addColorStop(0.45, '#2d6478');
  g.addColorStop(1, '#071521');
  disc(ctx, x, y, r, g);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  for (let i = -5; i < 6; i++) {
    ctx.fillStyle = `rgba(230, 240, 215, ${i % 2 ? 0.07 : 0.035})`;
    ctx.beginPath();
    ctx.ellipse(x, y + i * r * 0.19, r * 1.2, r * 0.05, -0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(190, 226, 226, 0.3)';
  for (const [rx, width] of [
    [1.5, 7],
    [1.68, 3],
    [1.78, 1.5],
  ]) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(x, y, r * rx, r * rx * 0.26, -0.3, -0.25, Math.PI + 0.25);
    ctx.stroke();
  }
}

/** A broken warship: torn plates, ribs showing, a few lights still on. */
function wreck(ctx: Ctx, rng: Rng, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rng() * Math.PI * 2);
  const outline: Point[] = [
    [-size, -size * 0.14],
    [-size * 0.55, -size * 0.3],
    [size * 0.1, -size * 0.22],
    [size * 0.35, -size * 0.34],
    [size * 0.62, -size * 0.12],
    [size * 0.45, 0],
    [size * 0.7, size * 0.1],
    [size * 0.3, size * 0.24],
    [-size * 0.6, size * 0.26],
    [-size * 0.95, size * 0.08],
  ];
  poly(ctx, outline);
  const g = ctx.createLinearGradient(0, -size * 0.3, 0, size * 0.3);
  g.addColorStop(0, '#4d3a35');
  g.addColorStop(1, '#140d0f');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(214, 140, 90, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(8, 4, 6, 0.8)';
  ctx.lineWidth = 2;
  for (let i = -3; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * size * 0.2, -size * 0.24);
    ctx.lineTo(i * size * 0.2 + size * 0.06, size * 0.22);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = 'rgba(255, 186, 110, 0.7)';
    ctx.fillRect(
      -size * 0.7 + rng() * size,
      -size * 0.12 + rng() * size * 0.22,
      3,
      1.5
    );
  }
  dab(ctx, size * 0.55, 0, size * 0.3, '255, 120, 40', 0.25);
  ctx.restore();
}

function scenery(ctx: Ctx, id: BackdropId, rng: Rng): void {
  if (id === 'picket') {
    planet(ctx, 660, 330, 118);
    const g = ctx.createRadialGradient(90, 884, 2, 110, 900, 34);
    g.addColorStop(0, '#c9d6c8');
    g.addColorStop(1, '#14303c');
    disc(ctx, 110, 900, 34, g);
    return;
  }
  if (id === 'graveyard') {
    wreck(ctx, rng, 130, 260, 170);
    wreck(ctx, rng, 690, 640, 210);
    wreck(ctx, rng, 240, 990, 130);
    for (let i = 0; i < 150; i++) {
      const s = 1 + rng() * 5;
      ctx.fillStyle = `rgba(${rng() < 0.3 ? '190, 120, 80' : '70, 52, 50'}, 0.8)`;
      ctx.save();
      ctx.translate(rng() * VIEW.w, rng() * TALL);
      ctx.rotate(rng() * 3);
      ctx.fillRect(-s, -s / 3, s * 2, s * 0.7);
      ctx.restore();
    }
    return;
  }
  if (id === 'storm') {
    thunderheads(ctx, rng);
    // eyes of great cyclones in the deck below
    for (const [x, y, r] of [
      [170, 330, 150],
      [640, 860, 190],
    ]) {
      for (let i = 0; i < 190; i++) {
        const t = i / 190;
        const a = t * 17;
        const d = r * t;
        ctx.save();
        ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.55);
        ctx.rotate(Math.atan2(Math.cos(a) * 0.55, -Math.sin(a)));
        ctx.fillStyle = `rgba(${i % 3 ? '178, 214, 224' : '64, 70, 128'}, ${0.22 * (1 - t * 0.7)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, 8 + d * 0.22, 2 + d * 0.04, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      dab(ctx, x, y, r * 0.3, '12, 16, 26', 0.8);
    }
    return;
  }
  // The gate: concentric ribs of a structure too big to see whole.
  for (const [x, y, r] of [
    [400, 300, 330],
    [400, 900, 410],
  ]) {
    for (let k = 0; k < 3; k++) {
      const rr = r - k * 34;
      ctx.strokeStyle = `rgba(150, 40, 80, ${0.45 - k * 0.11})`;
      ctx.lineWidth = 15 - k * 4;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 120, 150, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      poly(ctx, [
        [x + Math.cos(a - 0.05) * (r - 70), y + Math.sin(a - 0.05) * (r - 70)],
        [x + Math.cos(a) * (r + 18), y + Math.sin(a) * (r + 18)],
        [x + Math.cos(a + 0.05) * (r - 70), y + Math.sin(a + 0.05) * (r - 70)],
      ]);
      ctx.fillStyle = 'rgba(40, 6, 28, 0.85)';
      ctx.fill();
      dab(
        ctx,
        x + Math.cos(a) * r,
        y + Math.sin(a) * r,
        9,
        '255, 90, 120',
        0.5
      );
    }
  }
}

interface Star {
  x: number;
  y: number;
  speed: number;
  size: number;
}

export class Backdrop {
  private readonly cache = new Map<BackdropId, [Layer | null, Layer | null]>();
  private readonly stars: Star[];
  private id: BackdropId = 'picket';
  private flicker = 0;
  private time = 0;
  scroll = 0;

  constructor() {
    const rng = createRng(99);
    this.stars = Array.from({ length: 70 }, () => {
      const speed = 40 + rng() * 150;
      return {
        x: rng() * VIEW.w,
        y: rng() * VIEW.h,
        speed,
        size: speed > 140 ? 2 : 1,
      };
    });
  }

  show(stage: Stage): void {
    this.id = stage.backdrop;
    this.plates(this.id);
  }

  private plates(id: BackdropId): [Layer | null, Layer | null] {
    let pair = this.cache.get(id);
    if (!pair) {
      const seed = ['picket', 'graveyard', 'storm', 'gate'].indexOf(id) + 11;
      const rng = createRng(seed);
      pair = [
        makeLayer(VIEW.w, TALL, ctx => sky(ctx, id, rng), 1),
        makeLayer(
          VIEW.w,
          TALL,
          ctx => {
            // painted three times over, so nothing is cut where it repeats
            for (const dy of [-TALL, 0, TALL]) {
              ctx.save();
              ctx.translate(0, dy);
              scenery(ctx, id, createRng(seed + 100));
              ctx.restore();
            }
          },
          1
        ),
      ];
      this.cache.set(id, pair);
    }
    return pair;
  }

  update(dt: number, reducedMotion: boolean): void {
    // Reduce motion holds the painted sky and its stars still.
    const pace = reducedMotion ? 0 : 1;
    this.time += dt;
    this.scroll += dt * pace;
    for (const s of this.stars) {
      s.y += s.speed * dt * pace;
      if (s.y > VIEW.h) s.y -= VIEW.h;
    }
    this.flicker = Math.max(0, this.flicker - dt);
    if (this.id === 'storm' && this.flicker === 0) {
      if (Math.floor(this.time * 10) % 47 === 0) this.flicker = 0.24;
    }
  }

  /** Fills a canvas `height` tall with sky. */
  draw(ctx: Ctx, flashes: boolean, height: number = VIEW.h): void {
    const [far, near] = this.plates(this.id);
    // `lap` overlaps an opaque plate on the next, or a seam shows between them
    const paint = (layer: Layer | null, speed: number, lap = 0) => {
      if (!layer) return;
      const y = ((this.scroll * speed) % TALL) - TALL;
      for (let at = y; at < height; at += TALL) {
        if (at + TALL > 0) {
          ctx.drawImage(layer.canvas, 0, at, VIEW.w, TALL + lap);
        }
      }
    };
    if (!far) {
      ctx.fillStyle = PALETTES[this.id].top;
      ctx.fillRect(0, 0, VIEW.w, height);
    }
    paint(far, 18, 1);
    ctx.fillStyle = PALETTES[this.id].star;
    ctx.globalAlpha = 0.7;
    // the same stars, spread over however much sky there is
    const spread = height / VIEW.h;
    for (const s of this.stars) {
      ctx.fillRect(s.x, s.y * spread, s.size, s.speed > 140 ? 7 : s.size);
    }
    ctx.globalAlpha = 1;
    paint(near, 34);
    if (flashes && this.flicker > 0.12) {
      ctx.fillStyle = 'rgba(200, 220, 255, 0.07)';
      ctx.fillRect(0, 0, VIEW.w, height);
    }
  }
}
