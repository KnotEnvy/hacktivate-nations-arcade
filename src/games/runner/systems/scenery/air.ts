// What hangs in each stage's sky.
//
// Painted once into the cloud strip, which covers the sky from 230 to 560
// units above the ground line and drifts at a twelfth of the road's pace: it
// costs nothing a frame. On an upright phone that strip is most of the screen
// above the run, so each stage has something in it worth a look.
//
// None of it may be taken for part of the run. Everything here is well above
// the highest jump, is faded toward the sky behind it, and has no dark line
// round it and no glow: those belong to the hazards and the pickups. Nothing
// is round and gold.

import type { ThemePalette } from '../EnvironmentSystem';
import { alpha, Ctx, disc, mix, oval, poly } from './kit';

/** A few birds in a loose V, as shallow strokes. */
function flock(
  ctx: Ctx,
  x: number,
  y: number,
  count: number,
  color: string,
  span: number
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const rank = Math.ceil(i / 2);
    const bx = x - rank * span * 1.5 + (i % 3) * 2;
    const by = y + side * rank * span * 0.8;
    const s = span * (0.55 + ((i * 7) % 5) * 0.06);
    ctx.beginPath();
    ctx.moveTo(bx - s, by - s * 0.45);
    ctx.quadraticCurveTo(bx - s * 0.4, by - s * 0.5, bx, by);
    ctx.quadraticCurveTo(bx + s * 0.4, by - s * 0.5, bx + s, by - s * 0.45);
    ctx.stroke();
  }
  ctx.restore();
}

/** A striped hot-air balloon, `fade` of the way gone into the sky. */
function balloon(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  body: string,
  stripe: string,
  sky: string,
  fade: number
): void {
  const into = (color: string) => mix(color, sky, fade);
  const envelope = () => {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.26, y + r * 1.28);
    ctx.bezierCurveTo(x - r * 1.3, y + r * 0.35, x - r * 1.12, y - r, x, y - r);
    ctx.bezierCurveTo(x + r * 1.12, y - r, x + r * 1.3, y + r * 0.35, x + r * 0.26, y + r * 1.28);
    ctx.closePath();
  };

  // Ropes and basket.
  ctx.strokeStyle = into('#6B5A4A');
  ctx.lineWidth = Math.max(0.8, r * 0.04);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.24, y + r * 1.25);
  ctx.lineTo(x - r * 0.15, y + r * 1.62);
  ctx.moveTo(x + r * 0.24, y + r * 1.25);
  ctx.lineTo(x + r * 0.15, y + r * 1.62);
  ctx.stroke();
  ctx.fillStyle = into('#8A6A48');
  ctx.fillRect(x - r * 0.19, y + r * 1.58, r * 0.38, r * 0.27);

  ctx.save();
  envelope();
  ctx.fillStyle = into(body);
  ctx.fill();
  ctx.clip();
  // Gores: the stripes bow with the envelope.
  ctx.fillStyle = into(stripe);
  oval(ctx, x - r * 0.52, y + r * 0.1, r * 0.2, r * 1.34);
  oval(ctx, x + r * 0.52, y + r * 0.1, r * 0.2, r * 1.34);
  // Shade on the side away from the light, a sheen on the other.
  ctx.fillStyle = alpha('#1B2A4A', 0.16);
  oval(ctx, x + r * 0.95, y + r * 0.2, r * 0.62, r * 1.5);
  ctx.fillStyle = alpha('#FFFFFF', 0.26);
  oval(ctx, x - r * 0.42, y - r * 0.42, r * 0.3, r * 0.42, 0.5);
  ctx.restore();
}

/** A diamond kite on a long line, with a tail of bows. */
function kite(
  ctx: Ctx,
  x: number,
  y: number,
  s: number,
  tilt: number,
  color: string,
  trim: string,
  line: string,
  reach: number
): void {
  // The line sags away down the wind and is lost in the air.
  const fadeOut = ctx.createLinearGradient(0, y, 0, y + reach);
  fadeOut.addColorStop(0, alpha(line, 0.7));
  fadeOut.addColorStop(1, alpha(line, 0));
  ctx.strokeStyle = fadeOut;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - reach * 0.15, y + reach * 0.7, x - reach * 0.75, y + reach);
  ctx.stroke();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  // Tail.
  ctx.strokeStyle = trim;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, s * 1.3);
  ctx.bezierCurveTo(s * 0.9, s * 2.2, -s * 0.9, s * 3, s * 0.3, s * 4);
  ctx.stroke();
  ctx.fillStyle = trim;
  for (const [bx, by] of [[0.42, 2.05], [-0.32, 2.85], [0.1, 3.6]]) {
    poly(ctx, [
      bx * s - s * 0.26, by * s - s * 0.16,
      bx * s + s * 0.26, by * s + s * 0.16,
      bx * s + s * 0.26, by * s - s * 0.16,
      bx * s - s * 0.26, by * s + s * 0.16,
    ]);
  }
  // Sail: two halves, one in shade.
  ctx.fillStyle = color;
  poly(ctx, [0, -s, s * 0.78, 0, 0, s * 1.3, -s * 0.78, 0]);
  ctx.fillStyle = alpha('#14081E', 0.22);
  poly(ctx, [0, -s, s * 0.78, 0, 0, s * 1.3]);
  ctx.strokeStyle = trim;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(0, s * 1.3);
  ctx.moveTo(-s * 0.78, 0);
  ctx.lineTo(s * 0.78, 0);
  ctx.stroke();
  ctx.restore();
}

/** An airship seen side on, lit from under by its own cabin. */
function airship(
  ctx: Ctx,
  x: number,
  y: number,
  s: number,
  hull: string,
  lit: string,
  dark: string,
  lamp: string
): void {
  // Tail fins, behind the hull.
  ctx.fillStyle = dark;
  poly(ctx, [x - 50 * s, y, x - 68 * s, y - 17 * s, x - 58 * s, y - 17 * s, x - 34 * s, y - 4 * s]);
  poly(ctx, [x - 50 * s, y, x - 68 * s, y + 17 * s, x - 58 * s, y + 17 * s, x - 34 * s, y + 4 * s]);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, 60 * s, 18 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = hull;
  ctx.fill();
  ctx.clip();
  // Moonlight along the top, shadow along the keel, ribs between.
  ctx.fillStyle = lit;
  oval(ctx, x + 4 * s, y - 15 * s, 58 * s, 10 * s);
  ctx.fillStyle = dark;
  oval(ctx, x, y + 19 * s, 62 * s, 9 * s);
  ctx.strokeStyle = alpha(dark, 0.55);
  ctx.lineWidth = Math.max(0.7, s);
  for (const at of [-34, -12, 12, 34]) {
    ctx.beginPath();
    ctx.ellipse(x + at * s, y, 5 * s, 18 * s, 0, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
  }
  ctx.restore();

  // Cabin, with a row of lit windows: small, square and dim.
  ctx.fillStyle = dark;
  ctx.fillRect(x - 13 * s, y + 16 * s, 28 * s, 7 * s);
  ctx.fillStyle = lamp;
  for (let i = 0; i < 4; i++) ctx.fillRect(x - 10 * s + i * 6.4 * s, y + 18 * s, 3.4 * s, 2.6 * s);
}

// ------------------------------------------------------------- stages ---

/** Meadow Run: balloons out for the morning, and birds. */
export function meadowAir(ctx: Ctx, p: ThemePalette, w: number, h: number): void {
  const sky = p.sky[1].color;
  balloon(ctx, w * 0.17, h - 168, 30, '#E2685A', '#FFF3DC', sky, 0.2);
  balloon(ctx, w * 0.49, h - 236, 17, '#4FA9A3', '#FFF3DC', sky, 0.42);
  balloon(ctx, w * 0.8, h - 128, 23, '#8E79CF', '#FFF3DC', sky, 0.3);
  flock(ctx, w * 0.36, h - 96, 7, mix('#3D5A73', sky, 0.35), 7);
  flock(ctx, w * 0.66, h - 214, 5, mix('#3D5A73', sky, 0.55), 5);
}

/** Ember Coast: kites flown from the beach, and gulls going home. */
export function coastAir(ctx: Ctx, p: ThemePalette, w: number, h: number): void {
  const dusk = p.sky[1].color;
  kite(ctx, w * 0.2, h - 190, 21, 0.35, mix('#3FB6B0', dusk, 0.3), mix('#FFE3C2', dusk, 0.3), '#FFE3C2', 180);
  kite(ctx, w * 0.55, h - 250, 13, -0.2, mix('#F2E2C4', dusk, 0.4), mix('#FF8FA3', dusk, 0.4), '#FFE3C2', 140);
  kite(ctx, w * 0.84, h - 150, 17, 0.5, mix('#E35D7A', dusk, 0.25), mix('#FFE3C2', dusk, 0.3), '#FFE3C2', 150);
  flock(ctx, w * 0.38, h - 120, 7, mix('#2A1430', dusk, 0.25), 6);
  flock(ctx, w * 0.7, h - 232, 5, mix('#2A1430', dusk, 0.45), 4.5);
}

/** Neon city: airships on the night run, and one falling star. */
export function cityAir(ctx: Ctx, p: ThemePalette, w: number, h: number): void {
  const night = p.sky[2].color;
  // A falling star: a stroke that fades to nothing behind it.
  const sx = w * 0.62;
  const sy = h - 270;
  const trail = ctx.createLinearGradient(sx, sy, sx + 84, sy - 34);
  trail.addColorStop(0, alpha('#DCE8FF', 0.8));
  trail.addColorStop(1, alpha('#DCE8FF', 0));
  ctx.strokeStyle = trail;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + 84, sy - 34);
  ctx.stroke();
  ctx.fillStyle = alpha('#FFFFFF', 0.9);
  disc(ctx, sx, sy, 1.6);

  airship(ctx, w * 0.24, h - 176, 1, mix('#3C4F8C', night, 0.25), '#5A70B4', '#1A2448', '#C9B27A');
  airship(ctx, w * 0.78, h - 236, 0.5, mix('#3C4F8C', night, 0.5), mix('#5A70B4', night, 0.4), '#1F2B55', '#A8987A');
}

/** Dunes: a ringed world and its moon, pale in the day sky, and vultures. */
export function dunesAir(ctx: Ctx, p: ThemePalette, w: number, h: number): void {
  // The sky's colour at the height it hangs (between the palette's first two
  // stops), so its unlit side is simply sky.
  const sky = '#75A6C0';
  const pale = mix(sky, '#FFFFFF', 0.62);
  const x = w * 0.27;
  const y = h - 196;
  const r = 44;

  ctx.save();
  ctx.globalAlpha = 0.62;
  ctx.strokeStyle = pale;
  ctx.lineWidth = 5;
  // The ring's far side, then the world, then the near side over it.
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.85, r * 0.42, -0.32, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = mix(sky, '#FFFFFF', 0.5);
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // Its night side is the sky's own colour: a day moon has no dark on it.
  ctx.fillStyle = mix(sky, '#FFFFFF', 0.06);
  disc(ctx, x + r * 0.55, y + r * 0.3, r * 1.05);
  // Bands.
  ctx.fillStyle = alpha('#FFFFFF', 0.22);
  oval(ctx, x - r * 0.3, y - r * 0.38, r * 0.9, r * 0.09, -0.32);
  oval(ctx, x - r * 0.42, y + r * 0.1, r * 0.8, r * 0.07, -0.32);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.strokeStyle = pale;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.85, r * 0.42, -0.32, 0, Math.PI);
  ctx.stroke();
  ctx.restore();

  // The small moon: a crescent.
  const mx = w * 0.71;
  const my = h - 252;
  ctx.save();
  ctx.beginPath();
  ctx.arc(mx, my, 13, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = mix(sky, '#FFFFFF', 0.55);
  ctx.fillRect(mx - 13, my - 13, 26, 26);
  ctx.fillStyle = mix(sky, '#FFFFFF', 0.04);
  disc(ctx, mx + 7, my + 3, 13);
  ctx.restore();

  flock(ctx, w * 0.52, h - 120, 3, mix('#5A4632', p.sky[2].color, 0.35), 9);
  flock(ctx, w * 0.9, h - 170, 3, mix('#5A4632', p.sky[2].color, 0.5), 7);
}

/**
 * Deep Canopy: there is no sky here, only the underside of the leaves. Holes
 * in it let the day through in shafts, and somebody lives up in the boughs.
 */
export function canopyAir(ctx: Ctx, p: ThemePalette, w: number, h: number): void {
  // The far trees' own ceiling of leaves is drawn over this strip from here
  // down, with a level top: whatever crossed it would be cut off square.
  const FLOOR = 156;
  const holes: [number, number, number][] = [
    [0.2, 54, 44],
    [0.63, 40, 32],
    [0.87, 70, 26],
  ];
  for (const [at, y, r] of holes) {
    const x = w * at;
    // The shaft: widening as it falls and gone before it reaches the road.
    // Three laid over each other, each narrower, so it has no hard side.
    const fall = FLOOR - y;
    const beam = ctx.createLinearGradient(0, y, 0, y + fall);
    beam.addColorStop(0, alpha('#DDF2AE', 0.17));
    beam.addColorStop(1, alpha('#DDF2AE', 0));
    ctx.fillStyle = beam;
    for (const k of [1, 0.66, 0.34]) {
      poly(ctx, [
        x - r * 0.8 * k, y,
        x + r * 0.8 * k, y,
        x - 24 + r * 0.9 * k, y + fall,
        x - 24 - r * 1.4 * k, y + fall,
      ]);
    }

    // The hole itself: bright in the middle, green where leaves thin it.
    const light = ctx.createRadialGradient(x, y, 0, x, y, r * 1.2);
    light.addColorStop(0, '#E8F7C2');
    light.addColorStop(0.55, '#A4CF7C');
    light.addColorStop(1, alpha('#3E7043', 0));
    ctx.fillStyle = light;
    oval(ctx, x, y, r * 1.2, r * 0.86);
    // Leaves bite into its rim.
    ctx.fillStyle = '#0B1C13';
    for (let k = 0; k < 15; k++) {
      const a = (k / 15) * Math.PI * 2 + ((k * 37) % 10) * 0.03;
      const bite = r * (0.24 + ((k * 53) % 7) * 0.025);
      disc(ctx, x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 0.8, bite);
    }
    ctx.fillStyle = '#16301F';
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.4;
      oval(ctx, x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.6, r * 0.17, r * 0.08, a);
    }
  }

  // Two great boughs across the dark, lit along the top by the holes.
  const boughs: [number, number, number, number, number, number, number][] = [
    [0.03, 118, 0.24, 92, 0.47, 128, 21],
    [0.52, 142, 0.76, 104, 0.97, 122, 17],
  ];
  ctx.lineCap = 'round';
  for (const [ax, ay, bx, by, cx, cy, wide] of boughs) {
    ctx.strokeStyle = '#1D3B27';
    ctx.lineWidth = wide;
    ctx.beginPath();
    ctx.moveTo(w * ax, ay);
    ctx.quadraticCurveTo(w * bx, by, w * cx, cy);
    ctx.stroke();
    ctx.strokeStyle = '#3B6B44';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * ax, ay - wide * 0.36);
    ctx.quadraticCurveTo(w * bx, by - wide * 0.36, w * cx, cy - wide * 0.36);
    ctx.stroke();
    // Vines hanging from it, a spore light on the end of some.
    for (let v = 0; v < 7; v++) {
      const t = 0.08 + v * 0.13;
      const vx = w * ((1 - t) * (1 - t) * ax + 2 * (1 - t) * t * bx + t * t * cx);
      const vy = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * by + t * t * cy;
      const long = Math.min(22 + ((v * 29 + wide) % 40), FLOOR - 6 - vy - wide * 0.3);
      if (long < 8) continue;
      ctx.strokeStyle = '#285034';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(vx, vy + wide * 0.3);
      ctx.quadraticCurveTo(vx + 5, vy + long * 0.6, vx - 2, vy + long);
      ctx.stroke();
      if (v % 3 === 1) {
        ctx.fillStyle = alpha('#7CFFD0', 0.5);
        disc(ctx, vx - 2, vy + long + 2, 1.8);
      }
    }
  }

  // The village: two huts on a deck on the first bough, a bridge to the next.
  const vx = w * 0.32;
  const vy = 101;
  ctx.fillStyle = '#244A30';
  ctx.fillRect(vx - 44, vy - 4, 92, 5);
  ctx.fillRect(vx - 34, vy - 30, 30, 26);
  ctx.fillRect(vx + 8, vy - 22, 24, 18);
  ctx.fillStyle = '#356640';
  poly(ctx, [vx - 40, vy - 28, vx - 19, vy - 48, vx + 2, vy - 28]);
  poly(ctx, [vx + 3, vy - 20, vx + 20, vy - 35, vx + 37, vy - 20]);
  // Lit windows: square and dim, nothing like a coin.
  ctx.fillStyle = alpha('#E7C873', 0.85);
  ctx.fillRect(vx - 28, vy - 21, 5, 7);
  ctx.fillRect(vx - 15, vy - 21, 5, 7);
  ctx.fillRect(vx + 17, vy - 15, 5, 6);
  // A ladder down from the deck.
  ctx.strokeStyle = '#2C5A39';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(vx - 40, vy);
  ctx.lineTo(vx - 40, vy + 44);
  ctx.moveTo(vx - 33, vy);
  ctx.lineTo(vx - 33, vy + 44);
  for (let rung = 1; rung < 6; rung++) {
    ctx.moveTo(vx - 40, vy + rung * 7);
    ctx.lineTo(vx - 33, vy + rung * 7);
  }
  ctx.stroke();
  // The rope bridge sags across to the second bough.
  const from = vx + 48;
  const to = w * 0.56;
  const end = 130;
  ctx.strokeStyle = '#356640';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(from, vy - 2);
  ctx.quadraticCurveTo((from + to) / 2, end + 14, to, end);
  ctx.moveTo(from, vy - 14);
  ctx.quadraticCurveTo((from + to) / 2, end, to, end - 12);
  for (let k = 1; k < 12; k++) {
    const t = k / 12;
    const bx = (1 - t) * (1 - t) * from + 2 * (1 - t) * t * ((from + to) / 2) + t * t * to;
    const low = (1 - t) * (1 - t) * (vy - 2) + 2 * (1 - t) * t * (end + 14) + t * t * end;
    const high = (1 - t) * (1 - t) * (vy - 14) + 2 * (1 - t) * t * end + t * t * (end - 12);
    ctx.moveTo(bx, low);
    ctx.lineTo(bx, high);
  }
  ctx.stroke();

  void p;
  void h;
}
