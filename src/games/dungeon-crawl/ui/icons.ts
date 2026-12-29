// Path-drawn icons. The data tables name each thing with a symbol glyph, which
// many systems render as an empty box, so the glyph is used only as a key here.

type Ctx = CanvasRenderingContext2D;
/** Draws inside a box running -10..10 on both axes. */
type Shape = (ctx: Ctx) => void;

function poly(ctx: Ctx, points: number[]): void {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fill();
}

function stroke(ctx: Ctx, points: number[], width = 2.4): void {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.stroke();
}

function disc(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx: Ctx, x: number, y: number, r: number, width = 2.4, from = 0, to = Math.PI * 2): void {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.stroke();
}

function star(ctx: Ctx, points: number, outer: number, inner: number): void {
  const path: number[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outer : inner;
    path.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  poly(ctx, path);
}

const heart: Shape = ctx => {
  disc(ctx, -4.2, -3, 5);
  disc(ctx, 4.2, -3, 5);
  poly(ctx, [-8.8, -1, 0, 9.5, 8.8, -1, 0, -3]);
};

const SHAPES = {
  swords: ctx => {
    stroke(ctx, [-8, -8, 6, 6], 2.8);
    stroke(ctx, [8, -8, -6, 6], 2.8);
    stroke(ctx, [2, 8, 8, 2], 2.4);
    stroke(ctx, [-2, 8, -8, 2], 2.4);
  },
  dagger: ctx => {
    poly(ctx, [0, -10, 3, -5, 2, 3, -2, 3, -3, -5]);
    stroke(ctx, [-6, 4, 6, 4]);
    stroke(ctx, [0, 4, 0, 9], 3);
  },
  cross: ctx => poly(ctx, [-3, -9, 3, -9, 3, -3, 9, -3, 9, 3, 3, 3, 3, 9, -3, 9, -3, 3, -9, 3, -9, -3, -3, -3]),
  slash: ctx => {
    stroke(ctx, [-7, -7, 7, 7], 3.2);
    stroke(ctx, [7, -7, -7, 7], 3.2);
  },
  star4: ctx => star(ctx, 4, 10, 3),
  burst: ctx => star(ctx, 8, 10, 4.5),
  snow: ctx => {
    stroke(ctx, [0, -9, 0, 9]);
    stroke(ctx, [-8, -4.5, 8, 4.5]);
    stroke(ctx, [-8, 4.5, 8, -4.5]);
  },
  shield: ctx => poly(ctx, [-8, -8, 8, -8, 8, 0, 0, 10, -8, 0]),
  spade: ctx => {
    disc(ctx, -4.2, 2, 4.8);
    disc(ctx, 4.2, 2, 4.8);
    poly(ctx, [-8.8, 0, 0, -10, 8.8, 0, 0, 3]);
    poly(ctx, [-3, 10, 0, 2, 3, 10]);
  },
  heart,
  diamond: ctx => poly(ctx, [0, -10, 8, 0, 0, 10, -8, 0]),
  eye: ctx => {
    ring(ctx, 0, 0, 8);
    disc(ctx, 0, 0, 3.4);
  },
  ring: ctx => {
    ring(ctx, 0, 0, 7.5, 3);
  },
  square: ctx => {
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-8, -8, 16, 16);
    ctx.fillRect(-3, -3, 6, 6);
  },
  hex: ctx => poly(ctx, [-4.5, -8.5, 4.5, -8.5, 9.5, 0, 4.5, 8.5, -4.5, 8.5, -9.5, 0]),
  die: ctx => {
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-8, -8, 16, 16);
    for (const x of [-3.5, 3.5]) for (const y of [-4, 0, 4]) disc(ctx, x, y, 1.6);
  },
  sun: ctx => {
    disc(ctx, 0, 0, 4.5);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      stroke(ctx, [Math.cos(a) * 6.5, Math.sin(a) * 6.5, Math.cos(a) * 10, Math.sin(a) * 10], 2);
    }
  },
  moon: ctx => {
    ring(ctx, -1, 0, 7, 4, Math.PI * 0.35, Math.PI * 1.65);
  },
  comet: ctx => {
    disc(ctx, 4, 4, 5);
    stroke(ctx, [-9, -5, 1, 1], 2);
    stroke(ctx, [-5, -9, 4, -1], 2);
  },
  leaf: ctx => {
    disc(ctx, 0, -4.5, 4.5);
    disc(ctx, -4.8, 2, 4.5);
    disc(ctx, 4.8, 2, 4.5);
    stroke(ctx, [0, 1, 0, 10]);
  },
  pick: ctx => {
    stroke(ctx, [-9, -2, -3, -7, 3, -7, 9, -2], 3);
    stroke(ctx, [0, -6, 0, 10], 3);
  },
  hammer: ctx => {
    ctx.fillRect(-8, -9, 16, 7);
    stroke(ctx, [0, -3, 0, 10], 3.2);
  },
  flame: ctx => poly(ctx, [0, -10, 6, -2, 7, 4, 3, 9, -3, 9, -7, 4, -5, -3, -2, 1]),
  house: ctx => {
    poly(ctx, [-10, 0, 0, -9, 10, 0]);
    ctx.fillRect(-6, 0, 12, 9);
  },
  quill: ctx => {
    poly(ctx, [9, -10, 2, -8, -5, 2, -3, 4, 5, -3]);
    stroke(ctx, [-4, 2, -9, 9], 2);
  },
  arrow: ctx => {
    stroke(ctx, [-9, 5, 5, -5]);
    poly(ctx, [10, -9, 8, 0, 1, -8]);
    stroke(ctx, [-9, 0, -5, 3, -3, 8], 2);
  },
  up: ctx => {
    poly(ctx, [0, -10, 8, -1, -8, -1]);
    ctx.fillRect(-3, -1, 6, 10);
  },
  down: ctx => {
    poly(ctx, [0, 10, 8, 1, -8, 1]);
    ctx.fillRect(-3, -9, 6, 10);
  },
  waves: ctx => {
    for (const y of [-5, 1, 7]) stroke(ctx, [-9, y, -4.5, y - 3, 0, y, 4.5, y - 3, 9, y], 2);
  },
  bolt: ctx => poly(ctx, [2, -10, -7, 2, -1, 2, -3, 10, 7, -2, 1, -2]),
  letter: ctx => {
    ctx.lineWidth = 2;
    ctx.strokeRect(-9, -6, 18, 13);
    stroke(ctx, [-9, -6, 0, 2, 9, -6], 2);
  },
  cycle: ctx => {
    ring(ctx, 0, 0, 7, 2.6, Math.PI * 0.15, Math.PI * 1.7);
    poly(ctx, [9, -7, 9, 1, 2, -2]);
  },
  scales: ctx => {
    stroke(ctx, [0, -9, 0, 9], 2);
    stroke(ctx, [-8, -6, 8, -6], 2);
    ring(ctx, -7, 0, 3.5, 2, 0, Math.PI);
    ring(ctx, 7, 0, 3.5, 2, 0, Math.PI);
    stroke(ctx, [-5, 9, 5, 9], 2);
  },
  skull: ctx => {
    disc(ctx, 0, -2, 8);
    ctx.fillRect(-4.5, 4, 9, 5);
    ctx.fillStyle = '#110c09';
    disc(ctx, -3.2, -2, 2.4);
    disc(ctx, 3.2, -2, 2.4);
  },
  trident: ctx => {
    stroke(ctx, [0, -9, 0, 10]);
    stroke(ctx, [-7, -9, -7, -2, 0, 1, 7, -2, 7, -9]);
  },
  crown: ctx => poly(ctx, [-9, 7, -9, -6, -4, -1, 0, -9, 4, -1, 9, -6, 9, 7]),
  key: ctx => {
    ring(ctx, -4, -4, 4.5, 2.6);
    stroke(ctx, [-1, -1, 8, 8], 2.8);
    stroke(ctx, [4, 4, 7, 1], 2.4);
  },
  coin: ctx => {
    disc(ctx, 0, 0, 8.5);
    ctx.fillStyle = '#7a5a10';
    ctx.fillRect(-1.5, -5, 3, 10);
  },
  scroll: ctx => {
    ctx.fillRect(-6, -7, 12, 14);
    disc(ctx, -6, -7, 2.6);
    disc(ctx, 6, 7, 2.6);
    ctx.fillStyle = '#110c09';
    for (const y of [-3, 0, 3]) ctx.fillRect(-3.5, y - 0.7, 7, 1.4);
  },
  satchel: ctx => {
    poly(ctx, [-9, -2, 9, -2, 7, 9, -7, 9]);
    ring(ctx, 0, -2, 5, 2.4, Math.PI, Math.PI * 2);
  },
  book: ctx => {
    poly(ctx, [-9, -7, -1, -4, -1, 9, -9, 6]);
    poly(ctx, [9, -7, 1, -4, 1, 9, 9, 6]);
  },
  boot: ctx => poly(ctx, [-5, -9, 2, -9, 2, 2, 9, 5, 9, 9, -5, 9]),
} satisfies Record<string, Shape>;

export type IconName = keyof typeof SHAPES;

const GLYPHS: Partial<Record<IconName, string>> = {
  swords: '⚔',
  dagger: '†‡',
  cross: '✚✙✜✠✟♰⊞',
  slash: '✕✖',
  star4: '✦✧⟡',
  burst: '✹✺✶✱✤❋❉❈✾❢',
  snow: '❆❄',
  shield: '⛨⛊',
  spade: '♠',
  heart: '♥♡',
  diamond: '♦◆◇◈❖',
  eye: '◉◎⊕',
  ring: '◌◍◐Ω',
  square: '▣▦',
  hex: '⬢',
  die: '⚅',
  sun: '☀',
  moon: '☽',
  comet: '☄',
  leaf: '☘❦',
  pick: '⛏',
  hammer: '⚒',
  flame: '♨',
  house: '⌂',
  quill: '✎§',
  arrow: '➳➶➹⇶→',
  boot: '≫',
  up: '▲↟',
  down: '⬇',
  waves: '≈☲',
  bolt: '⌁ϟ',
  letter: '✉',
  cycle: '⇌⟳',
  scales: '⚖',
  skull: '☠',
  trident: '♆',
  crown: '♕',
};

const BY_GLYPH = new Map<string, IconName>();
for (const [name, glyphs] of Object.entries(GLYPHS)) {
  for (const glyph of glyphs!) BY_GLYPH.set(glyph, name as IconName);
}

export function iconFor(glyph: string): IconName {
  return BY_GLYPH.get(glyph) ?? 'diamond';
}

/** `icon` is a shape name or one of the data tables' glyphs. */
export function drawIcon(
  ctx: Ctx,
  icon: string,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  const shape: Shape = SHAPES[(icon in SHAPES ? icon : iconFor(icon)) as IconName];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  shape(ctx);
  ctx.restore();
}
