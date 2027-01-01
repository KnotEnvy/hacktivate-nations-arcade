// The booth around the range: striped awning and drapes, brass posts, the
// counter you lean on, chasing bulbs and the ribbons that show the wind.

import {
  AWNING,
  AWNING_LO,
  bar,
  BRASS,
  BRASS_HI,
  BRASS_LO,
  BRASS_STOPS,
  BULB,
  CREAM,
  INK,
  exactLayer,
  makeLayer,
  rrect,
  starPath,
  text,
  WOOD,
  WOOD_HI,
  WOOD_LO,
  type Ctx,
  type Layer,
} from './kit';

export const COUNTER_Y = 486;

/** Each booth paints its own boards and drapes. */
export const BOOTH_LOOKS = [
  { stripe: AWNING, stripeLo: AWNING_LO, board: '#2f5d5a', sign: 'TIN ALLEY' },
  {
    stripe: '#2f6f72',
    stripeLo: '#1d4a50',
    board: '#7a4024',
    sign: 'JACK-BOX SALOON',
  },
  {
    stripe: '#5d3a86',
    stripeLo: '#3b2357',
    board: '#33305e',
    sign: 'PENDULUM HALL',
  },
  {
    stripe: '#2d5590',
    stripeLo: '#1b355f',
    board: '#27465c',
    sign: 'GUST PIER',
  },
  {
    stripe: '#4a5a32',
    stripeLo: '#2c381d',
    board: '#4a2f3a',
    sign: 'TRICK CELLAR',
  },
] as const;

export const lookOf = (booth: number) =>
  BOOTH_LOOKS[Math.max(0, Math.min(BOOTH_LOOKS.length - 1, booth))];

function stripes(
  ctx: Ctx,
  y0: number,
  y1: number,
  a: string,
  spread: number
): void {
  // Stripes fan slightly from the middle, as stretched canvas does.
  const width = 50;
  for (let i = -10; i < 10; i++) {
    const top0 = 400 + i * width;
    const top1 = top0 + width;
    ctx.fillStyle = i % 2 ? CREAM : a;
    ctx.beginPath();
    ctx.moveTo(top0, y0);
    ctx.lineTo(top1, y0);
    ctx.lineTo(400 + (top1 - 400) * spread, y1);
    ctx.lineTo(400 + (top0 - 400) * spread, y1);
    ctx.closePath();
    ctx.fill();
    // Scallop under each stripe.
    const x0 = 400 + (top0 - 400) * spread;
    const x1 = 400 + (top1 - 400) * spread;
    ctx.beginPath();
    ctx.ellipse((x0 + x1) / 2, y1, (x1 - x0) / 2, 13, 0, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = BRASS;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse((x0 + x1) / 2, y1, (x1 - x0) / 2, 13, 0, 0, Math.PI);
    ctx.stroke();
  }
  const shade = ctx.createLinearGradient(0, y0, 0, y1 + 14);
  shade.addColorStop(0, 'rgba(18, 5, 16, 0.55)');
  shade.addColorStop(0.55, 'rgba(18, 5, 16, 0.08)');
  shade.addColorStop(1, 'rgba(18, 5, 16, 0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, y0, 800, y1 - y0 + 1);
}

function drape(ctx: Ctx, left: boolean, a: string, lo: string): void {
  ctx.save();
  if (!left) {
    ctx.translate(800, 0);
    ctx.scale(-1, 1);
  }
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(56, 56);
  ctx.quadraticCurveTo(50, 190, 26, 262);
  ctx.quadraticCurveTo(52, 340, 46, 486);
  ctx.lineTo(0, 486);
  ctx.closePath();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? CREAM : a;
    ctx.fillRect(i * 12 - 4, 50, 12, 440);
  }
  const fold = ctx.createLinearGradient(0, 0, 56, 0);
  fold.addColorStop(0, 'rgba(16, 4, 18, 0.6)');
  fold.addColorStop(0.5, 'rgba(16, 4, 18, 0.12)');
  fold.addColorStop(0.75, 'rgba(16, 4, 18, 0.4)');
  fold.addColorStop(1, 'rgba(16, 4, 18, 0.15)');
  ctx.fillStyle = fold;
  ctx.fillRect(0, 50, 60, 440);
  ctx.restore();
  ctx.strokeStyle = lo;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Tie-back cord.
  bar(ctx, 0, 254, 34, 12, BRASS_STOPS, 5);
  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.moveTo(30, 262);
  ctx.lineTo(24, 298);
  ctx.lineTo(40, 298);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * The booth's name plate on the board under the range. Drawn apart from the
 * frame: menus and messages that would sit on it leave it off.
 */
export function drawSign(ctx: Ctx, booth: number): void {
  ctx.fillStyle = 'rgba(16, 6, 18, 0.72)';
  rrect(ctx, 276, 453, 248, 31, 6);
  ctx.fill();
  text(ctx, lookOf(booth).sign, 400, 469, {
    size: 21,
    display: true,
    color: BRASS_HI,
  });
  for (const x of [256, 544]) {
    ctx.fillStyle = BRASS;
    starPath(ctx, x, 469, 9);
    ctx.fill();
  }
}

function paintFrame(ctx: Ctx, booth: number): void {
  const look = lookOf(booth);

  // The painted board under the range.
  ctx.fillStyle = look.board;
  ctx.fillRect(0, 448, 800, 40);
  ctx.fillStyle = 'rgba(255, 244, 214, 0.1)';
  for (let x = 8; x < 800; x += 64) ctx.fillRect(x, 454, 48, 28);
  ctx.fillStyle = 'rgba(12, 4, 14, 0.35)';
  ctx.fillRect(0, 448, 800, 5);
  bar(ctx, 0, 443, 800, 9, BRASS_STOPS, 2);
  drape(ctx, true, look.stripe, look.stripeLo);
  drape(ctx, false, look.stripe, look.stripeLo);

  // Posts.
  for (const x of [46, 744]) {
    bar(ctx, x, 60, 10, 430, [BRASS_HI, BRASS, BRASS_LO], 4);
    ctx.fillStyle = BRASS;
    ctx.beginPath();
    ctx.arc(x + 5, 448, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Awning.
  stripes(ctx, 0, 58, look.stripe, 1.08);
  bar(ctx, 0, 0, 800, 7, BRASS_STOPS, 0);

  // Counter.
  const top = ctx.createLinearGradient(0, COUNTER_Y, 0, 600);
  top.addColorStop(0, WOOD_HI);
  top.addColorStop(0.35, WOOD);
  top.addColorStop(1, WOOD_LO);
  ctx.fillStyle = top;
  ctx.fillRect(0, COUNTER_Y, 800, 600 - COUNTER_Y);
  ctx.strokeStyle = 'rgba(20, 8, 6, 0.45)';
  ctx.lineWidth = 1;
  for (let y = COUNTER_Y + 30; y < 600; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(800, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 214, 160, 0.14)';
  for (let i = 0; i < 40; i++) {
    const x = (i * 137) % 800;
    const y = COUNTER_Y + 14 + ((i * 53) % 96);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 30, y - 4, x + 68, y);
    ctx.stroke();
  }
  const pool = ctx.createRadialGradient(400, COUNTER_Y, 0, 400, COUNTER_Y, 112);
  pool.addColorStop(0, 'rgba(255, 196, 112, 0.26)');
  pool.addColorStop(1, 'rgba(255, 196, 112, 0)');
  ctx.fillStyle = pool;
  ctx.fillRect(288, COUNTER_Y, 224, 112);
  bar(ctx, 0, COUNTER_Y - 2, 800, 13, BRASS_STOPS, 2);
  // Footlights: brass shells along the foot of the range, throwing light up.
  for (let x = 82; x < 730; x += 58) {
    ctx.drawImage(glow().canvas, x - 30, 402, 60, 60);
    ctx.fillStyle = '#fff6d2';
    ctx.beginPath();
    ctx.ellipse(x, 441, 6, 4, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = BRASS;
    ctx.beginPath();
    ctx.ellipse(x, 441, 11, 9, 0, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  for (let x = 20; x < 800; x += 76) {
    ctx.fillStyle = BRASS_LO;
    ctx.beginPath();
    ctx.arc(x, COUNTER_Y + 4.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

const frames = new Map<number, Layer>();

const sized = new Map<string, Layer>();

/** The frame at exactly the size it shows, for the upright view. */
export function exactFrame(booth: number, scale: number): Layer {
  return exactLayer(sized, `${booth}`, 800, 600, scale, ctx =>
    paintFrame(ctx, booth)
  );
}

export function frameLayer(booth: number): Layer {
  let layer = frames.get(booth);
  if (!layer) {
    layer = makeLayer(800, 600, ctx => paintFrame(ctx, booth));
    frames.set(booth, layer);
  }
  return layer;
}

let glowSprite: Layer | null = null;

function glow(): Layer {
  glowSprite ??= makeLayer(32, 32, ctx => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255, 214, 130, 0.85)');
    g.addColorStop(0.35, 'rgba(255, 190, 90, 0.28)');
    g.addColorStop(1, 'rgba(255, 180, 80, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  });
  return glowSprite;
}

const BULBS: ReadonlyArray<readonly [number, number]> = [
  ...Array.from({ length: 20 }, (_, i) => [20 + i * 40, 72] as const),
  ...Array.from({ length: 9 }, (_, i) => [790, 104 + i * 42] as const),
  ...Array.from({ length: 9 }, (_, i) => [10, 440 - i * 42] as const),
];

export function drawBulb(ctx: Ctx, x: number, y: number, lit: number): void {
  if (lit > 0.3) {
    ctx.globalAlpha = lit;
    ctx.drawImage(glow().canvas, x - 16, y - 16, 32, 32);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = BRASS_LO;
  ctx.fillRect(x - 3, y - 8, 6, 5);
  ctx.fillStyle = lit > 0.6 ? '#fff3cf' : lit > 0.3 ? BULB : '#9c7b48';
  ctx.beginPath();
  ctx.arc(x, y, 4.4, 0, Math.PI * 2);
  ctx.fill();
}

/** `excite` runs 0..1: a good run makes the bulbs hurry and flare. */
export function drawBulbs(
  ctx: Ctx,
  time: number,
  excite: number,
  still: boolean
): void {
  const phase = Math.floor(time * (5 + excite * 9));
  for (let i = 0; i < BULBS.length; i++) {
    const [x, y] = BULBS[i];
    const on = still ? 0.75 : (i + phase) % 3 === 0 ? 1 : 0.42 + excite * 0.4;
    drawBulb(ctx, x, y, on);
  }
}

/** Cloth strips that stand out from the posts as the wind rises. */
export function drawRibbons(
  ctx: Ctx,
  wind: number,
  time: number,
  still: boolean
): void {
  const strength = Math.min(1, Math.abs(wind) / 3);
  const dir = wind >= 0 ? 1 : -1;
  const colors = ['#f6e7c8', '#f0b429'];
  let n = 0;
  for (const x of [51, 749]) {
    for (const y of [112, 232, 352]) {
      const reach = 16 + strength * 62;
      const droop = (1 - strength) * 46;
      const flutter = still
        ? 0
        : Math.sin(time * (7 + strength * 9) + y + x) * (2 + strength * 6);
      const ex = x + dir * reach;
      const ey = y + droop + flutter;
      ctx.fillStyle = colors[n % 2];
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.quadraticCurveTo(
        x + dir * reach * 0.5,
        y - 8 + droop * 0.2 - flutter,
        ex,
        ey
      );
      ctx.lineTo(ex - dir * 7, ey + 3);
      ctx.lineTo(ex + dir * 1, ey + 8);
      ctx.quadraticCurveTo(
        x + dir * reach * 0.5,
        y + 8 + droop * 0.2 - flutter,
        x,
        y + 6
      );
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      n += 1;
    }
  }
}

/** A brass rail on short brackets, thinner the farther off it is. */
export function drawRail(ctx: Ctx, y: number, depth: number): void {
  const h = 11 - depth * 2;
  ctx.fillStyle = 'rgba(14, 4, 20, 0.45)';
  ctx.fillRect(56, y + h, 688, 3);
  bar(ctx, 56, y, 688, h, BRASS_STOPS, 3);
  for (let x = 92; x < 744; x += 154) {
    ctx.fillStyle = BRASS_LO;
    ctx.fillRect(x - 3, y + h, 6, 9);
    ctx.fillRect(x - 9, y + h + 8, 18, 3);
  }
}

/** Little wheels that turn under a target riding a rail. */
export function drawTrolley(
  ctx: Ctx,
  x: number,
  top: number,
  railY: number,
  spin: number,
  scale: number
): void {
  ctx.strokeStyle = BRASS_LO;
  ctx.lineWidth = 3 * scale;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x, railY);
  ctx.stroke();
  for (const dx of [-9 * scale, 9 * scale]) {
    ctx.fillStyle = '#3a2a28';
    ctx.beginPath();
    ctx.arc(x + dx, railY, 4.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = BRASS_HI;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + dx, railY);
    ctx.lineTo(
      x + dx + Math.cos(spin) * 4 * scale,
      railY + Math.sin(spin) * 4 * scale
    );
    ctx.stroke();
  }
}

export function drawChain(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  scale = 1
): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const links = Math.max(1, Math.floor(len / (9 * scale)));
  const angle = Math.atan2(y1 - y0, x1 - x0);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2 * scale;
  for (let i = 0; i < links; i++) {
    const t = (i + 0.5) / links;
    ctx.beginPath();
    ctx.ellipse(
      x0 + (x1 - x0) * t,
      y0 + (y1 - y0) * t,
      5.5 * scale,
      (i % 2 ? 1.2 : 3) * scale,
      angle,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }
}

/** The beam that pendulums, ropes and chandeliers hang from. */
export function drawBeam(ctx: Ctx): void {
  bar(ctx, 50, 82, 700, 11, [WOOD_HI, WOOD, WOOD_LO], 3);
  for (let x = 90; x < 740; x += 90) {
    ctx.fillStyle = BRASS;
    ctx.beginPath();
    ctx.arc(x, 87.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Iron bars: seen through, never shot through. */
export function drawScreen(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.fillStyle = 'rgba(14, 8, 22, 0.28)';
  ctx.fillRect(x, y, w, h);
  for (let bx = x + 9; bx < x + w - 4; bx += 19) {
    bar(ctx, bx, y, 5, h, ['#8f97a8', '#5b6272', '#343a47'], 2);
  }
  ctx.strokeStyle = '#2a2f3b';
  ctx.lineWidth = 7;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = '#8f97a8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - 2.5, y - 2.5, w + 5, h + 5);
  for (const [px, py] of [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h],
  ]) {
    ctx.fillStyle = BRASS_HI;
    ctx.beginPath();
    ctx.arc(px, py, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The lip of a hatch or barrel that a pop-up rises out from behind. */
export function drawHatch(
  ctx: Ctx,
  x: number,
  y: number,
  scale: number,
  lamp: number,
  barrel: boolean
): void {
  const w = 78 * scale;
  const h = 40 * scale;
  const top = y + 27 * scale;
  if (barrel) {
    ctx.fillStyle = WOOD;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.42, top);
    ctx.quadraticCurveTo(
      x - w * 0.56,
      top + h * 0.65,
      x - w * 0.38,
      top + h * 1.3
    );
    ctx.lineTo(x + w * 0.38, top + h * 1.3);
    ctx.quadraticCurveTo(x + w * 0.56, top + h * 0.65, x + w * 0.42, top);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = WOOD_LO;
    ctx.lineWidth = 1.5;
    for (const dx of [-0.22, 0, 0.22]) {
      ctx.beginPath();
      ctx.moveTo(x + w * dx, top);
      ctx.lineTo(x + w * dx, top + h * 1.3);
      ctx.stroke();
    }
    bar(ctx, x - w * 0.48, top + h * 0.28, w * 0.96, 5 * scale, BRASS_STOPS, 2);
    bar(ctx, x - w * 0.47, top + h * 0.95, w * 0.94, 5 * scale, BRASS_STOPS, 2);
    ctx.fillStyle = WOOD_HI;
    ctx.beginPath();
    ctx.ellipse(x, top, w * 0.43, 5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    bar(ctx, x - w / 2, top, w, h * 0.75, [WOOD_HI, WOOD, WOOD_LO], 5);
    bar(ctx, x - w / 2 - 4, top - 3, w + 8, 8 * scale, BRASS_STOPS, 3);
    ctx.strokeStyle = WOOD_LO;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      x - w / 2 + 6,
      top + 9 * scale,
      w - 12,
      h * 0.75 - 14 * scale
    );
  }
  drawBulb(ctx, x, top + (barrel ? h * 0.62 : h * 0.44), lamp);
}
