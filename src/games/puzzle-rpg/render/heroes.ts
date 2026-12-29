// The six lantern-bearers, painted in a local space with the feet at (0, 0)
// and the head near (0, -74). Mei and Ysolde share the same hand.

import type { Speaker } from '../content/story';
import { blot, brush, circle, grainInto, poly, sheet, type Ctx, type Point } from './paint';

export type Mood = 'calm' | 'fierce' | 'hurt' | 'glad';
export type Figure = Exclude<Speaker, 'none'>;

interface Look {
  robe: string;
  shade: string;
  trim: string;
  hair: string;
  skin: string;
  /** Half width of shoulders and of hem. */
  build: [number, number];
  height: number;
}

const LOOKS: Record<Figure, Look> = {
  wren: { robe: '#3c4470', shade: '#1d2140', trim: '#ff8a55', hair: '#1a141c', skin: '#f2d9bd', build: [15, 25], height: 1 },
  bao: { robe: '#77705f', shade: '#35312b', trim: '#d8cbb0', hair: '#2b2420', skin: '#dbb08c', build: [25, 31], height: 1.05 },
  ilse: { robe: '#47724a', shade: '#1f3825', trim: '#b9e08f', hair: '#8a4a2c', skin: '#eecdab', build: [15, 27], height: 0.97 },
  tamsin: { robe: '#2f6488', shade: '#15324c', trim: '#8fd0ee', hair: '#231a20', skin: '#c99672', build: [18, 24], height: 1.04 },
  kite: { robe: '#2f7d70', shade: '#143c38', trim: '#9ff0da', hair: '#3a2418', skin: '#e6bd97', build: [13, 20], height: 0.86 },
  orrin: { robe: '#4d3d80', shade: '#231b42', trim: '#d9c6ff', hair: '#e8e4ee', skin: '#e9cdb4', build: [13, 24], height: 1.12 },
  mei: { robe: '#8a5a52', shade: '#442a28', trim: '#f0c9a0', hair: '#b9b2ad', skin: '#e3bd9c', build: [19, 28], height: 0.88 },
  ysolde: { robe: '#4a4a58', shade: '#1c1c26', trim: '#c9c4d6', hair: '#d8d4dc', skin: '#dccbc0', build: [14, 29], height: 1.1 },
};

const OUTLINE = '#0b0910';

function face(ctx: Ctx, mood: Mood, y: number, look: Look, down: boolean): void {
  const ink = '#1a1216';
  const eye = (side: -1 | 1) => {
    const x = side * 5.4;
    if (down || mood === 'hurt') {
      brush(ctx, [[x - 2.6, y - 2], [x, y + 0.4], [x + 2.6, y - 2]], 1.8, ink, 3, 0);
    } else if (mood === 'glad') {
      brush(ctx, [[x - 2.8, y + 0.5], [x, y - 2.2], [x + 2.8, y + 0.5]], 1.9, ink, 3, 0);
    } else {
      blot(ctx, x, y, 2, mood === 'fierce' ? 2.1 : 2.8, ink, 4, 0.05);
      circle(ctx, x + 0.7, y - 1, 0.75, '#fff8ea');
    }
    // Brows carry most of the feeling.
    const tilt = mood === 'fierce' ? 2.6 : mood === 'hurt' ? -2.4 : 0.3;
    brush(
      ctx,
      [
        [x - side * 3.4, y - 6.4 + tilt],
        [x + side * 3.4, y - 6.4 - tilt * 0.4],
      ],
      2,
      look.hair === '#e8e4ee' || look.hair === '#d8d4dc' ? '#8d8794' : look.hair,
      5,
      0
    );
  };
  eye(-1);
  eye(1);
  circle(ctx, -8.6, y + 4, 2.4, 'rgba(214,100,80,0.22)');
  circle(ctx, 8.6, y + 4, 2.4, 'rgba(214,100,80,0.22)');
  const my = y + 7.6;
  if (mood === 'glad') {
    brush(ctx, [[-3.6, my - 1], [0, my + 1.8], [3.6, my - 1]], 1.8, ink, 6, 0);
  } else if (mood === 'fierce') {
    brush(ctx, [[-3, my + 0.6], [0, my - 0.4], [3.2, my]], 1.9, ink, 6, 0);
  } else if (mood === 'hurt' || down) {
    blot(ctx, 0, my + 0.6, 2.2, 2, ink, 8, 0.1);
  } else {
    brush(ctx, [[-2.4, my], [2.4, my + 0.2]], 1.5, ink, 6, 0);
  }
}

function robe(ctx: Ctx, look: Look, seed: number): void {
  const [sh, hem] = look.build;
  const body: Point[] = [
    [-sh, -56],
    [-sh * 0.45, -63],
    [sh * 0.45, -63],
    [sh, -56],
    [hem - 2, -26],
    [hem, -3],
    [hem * 0.55, 0],
    [hem * 0.2, -4],
    [-hem * 0.25, 1],
    [-hem * 0.6, -3],
    [-hem, -1],
    [-hem + 2, -27],
  ];
  poly(ctx, body, look.robe);
  poly(
    ctx,
    [
      [-sh, -56],
      [-sh * 0.2, -40],
      [-hem * 0.35, -2],
      [-hem, -1],
      [-hem + 2, -27],
    ],
    look.shade
  );
  brush(ctx, [[-sh - 1, -57], [-hem + 1, -28], [-hem - 1, 0]], 4.4, OUTLINE, seed);
  brush(ctx, [[sh + 1, -57], [hem - 1, -27], [hem + 1, -2]], 3.4, OUTLINE, seed + 1);
  brush(ctx, [[-hem, 0], [-hem * 0.2, -1], [hem, -2]], 3, OUTLINE, seed + 2);
  brush(ctx, [[-sh * 0.5, -61], [0, -46], [sh * 0.55, -60]], 3.4, look.trim, seed + 3, 0.3);
  brush(ctx, [[-sh - 2, -34], [0, -30], [sh + 3, -35]], 5.5, look.trim, seed + 4);
  brush(ctx, [[1, -30], [5, -18], [3, -8]], 3, look.trim, seed + 5);
}

function sleeve(ctx: Ctx, look: Look, from: Point, to: Point, seed: number): void {
  brush(ctx, [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 4], to], 11, OUTLINE, seed, 0);
  brush(ctx, [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 4], to], 8, look.robe, seed, 0);
  circle(ctx, to[0], to[1], 4, look.skin);
}

export function paperLantern(ctx: Ctx, x: number, y: number, r: number, lit = true): void {
  const size = Math.round(r * 2) / 2;
  const image = sheet(`lantern:${size}:${lit}`, size * 3, size * 4.4, g => paintLantern(g, size * 1.5, size * 1.8, size, lit));
  ctx.drawImage(image, x - size * 1.5, y - size * 1.8, size * 3, size * 4.4);
}

function paintLantern(ctx: Ctx, x: number, y: number, r: number, lit: boolean): void {
  blot(ctx, x, y, r, r * 1.18, lit ? '#ffb85f' : '#3b3646', 9, 0.03);
  blot(ctx, x, y, r * 0.62, r * 0.9, lit ? '#ffe2a8' : '#4a4456', 10, 0.04);
  if (lit) blot(ctx, x, y + r * 0.12, r * 0.28, r * 0.46, '#fff8e2', 11, 0.1);
  ctx.strokeStyle = lit ? 'rgba(122,52,20,0.6)' : 'rgba(150,138,160,0.35)';
  ctx.lineWidth = 0.9;
  for (const k of [-0.55, 0, 0.55]) {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.95, y + r * k);
    ctx.quadraticCurveTo(x, y + r * k + r * 0.22, x + r * 0.95, y + r * k);
    ctx.stroke();
  }
  brush(ctx, [[x - r * 0.6, y - r * 1.18], [x + r * 0.6, y - r * 1.18]], r * 0.34, OUTLINE, 12, 0);
  brush(ctx, [[x - r * 0.55, y + r * 1.18], [x + r * 0.55, y + r * 1.18]], r * 0.34, OUTLINE, 13, 0);
  brush(ctx, [[x, y + r * 1.25], [x + 1, y + r * 2]], 2.2, lit ? '#e0703f' : '#6a5560', 14, 0);
}

/** Things worn or carried behind the body. */
function behind(ctx: Ctx, who: Figure, look: Look): void {
  if (who === 'kite') {
    poly(ctx, [[-20, -92], [-2, -66], [-24, -36], [-38, -68]], '#d9efe4');
    brush(ctx, [[-20, -92], [-24, -36]], 2.4, OUTLINE, 20);
    brush(ctx, [[-38, -68], [-2, -66]], 2.4, OUTLINE, 21);
    brush(ctx, [[-24, -36], [-34, -22], [-28, -12], [-40, -4]], 2, look.trim, 22);
  } else if (who === 'tamsin') {
    brush(ctx, [[24, -104], [17, -50], [12, 2]], 4.5, '#6b4b32', 23, 0.2);
    brush(ctx, [[25, -106], [22, -88]], 11, '#8a6440', 24);
  } else if (who === 'orrin') {
    brush(ctx, [[26, -100], [24, -40], [22, 2]], 4, '#5a4636', 25, 0.2);
    ctx.fillStyle = '#efe4ff';
    ctx.beginPath();
    ctx.arc(27, -108, 10, Math.PI * 0.35, Math.PI * 1.75);
    ctx.quadraticCurveTo(19, -108, 30, -99);
    ctx.fill();
  } else if (who === 'ilse') {
    blot(ctx, 0, -71, 21, 23, look.shade, 26, 0.06);
  } else if (who === 'bao') {
    brush(ctx, [[-34, -84], [-6, -48]], 5, '#6b4b32', 27, 0.2);
    poly(ctx, [[-50, -94], [-30, -106], [-18, -88], [-40, -76]], '#8f887a');
    brush(ctx, [[-50, -94], [-30, -106], [-18, -88], [-40, -76], [-50, -94]], 3.4, OUTLINE, 28);
  } else if (who === 'ysolde') {
    brush(ctx, [[-14, -80], [-24, -50], [-20, -24]], 14, look.hair, 29);
    brush(ctx, [[14, -80], [23, -52], [22, -30]], 12, look.hair, 30);
  }
}

function hairAndHat(ctx: Ctx, who: Figure, look: Look): void {
  const crown = (w: number, top: number) => {
    poly(
      ctx,
      [[-w, -76], [-w * 0.8, top + 5], [0, top], [w * 0.8, top + 4], [w, -76], [w * 0.55, -83], [0, -81], [-w * 0.6, -84]],
      look.hair
    );
  };
  switch (who) {
    case 'wren':
      crown(15.5, -94);
      brush(ctx, [[-13, -84], [-18, -68], [-15, -62]], 7, look.hair, 31);
      brush(ctx, [[13, -84], [17, -70]], 6, look.hair, 32);
      brush(ctx, [[-13, -87], [0, -90], [13, -86]], 3.6, look.trim, 33, 0);
      brush(ctx, [[13, -86], [23, -88], [28, -80]], 3, look.trim, 34);
      brush(ctx, [[2, -92], [8, -101]], 4, look.hair, 35);
      break;
    case 'bao':
      brush(ctx, [[-13, -86], [0, -91], [13, -86]], 2.6, look.hair, 36);
      poly(ctx, [[-13, -69], [-6, -66], [0, -68], [7, -66], [13, -69], [10, -55], [0, -50], [-9, -56]], look.hair);
      brush(ctx, [[-7, -67], [0, -69.5], [7, -67]], 3, look.hair, 37, 0);
      break;
    case 'ilse':
      crown(16, -93);
      brush(ctx, [[12, -80], [17, -66], [13, -54], [17, -44], [14, -36]], 8, look.hair, 38);
      for (const y of [-66, -54, -44]) brush(ctx, [[11, y], [19, y + 3]], 1.6, OUTLINE, 39, 0);
      brush(ctx, [[-17, -76], [-14, -96], [2, -100], [16, -92], [18, -78]], 6, look.robe, 40);
      blot(ctx, -13, -90, 5, 2.6, look.trim, 41, 0.3);
      break;
    case 'tamsin':
      crown(14.5, -90);
      brush(ctx, [[-13, -82], [-17, -66], [-12, -56]], 7, look.hair, 42);
      poly(ctx, [[-31, -82], [0, -105], [31, -82], [14, -86], [0, -85], [-14, -86]], '#c9a96a');
      brush(ctx, [[-31, -82], [0, -105], [31, -82]], 3.6, OUTLINE, 43);
      brush(ctx, [[-31, -82], [0, -85.5], [31, -82]], 2.6, OUTLINE, 44);
      brush(ctx, [[-8, -99], [-18, -87]], 1.4, '#8a6a3a', 45);
      brush(ctx, [[8, -99], [18, -87]], 1.4, '#8a6a3a', 46);
      break;
    case 'kite':
      crown(15, -92);
      for (const [x, y] of [[-14, -97], [-3, -103], [9, -100], [18, -90]] as Point[]) {
        brush(ctx, [[x * 0.6, -86], [x, y]], 7, look.hair, 47 + x);
      }
      brush(ctx, [[-15, -85], [0, -88], [15, -85]], 3, '#2b2420', 48, 0);
      circle(ctx, -6, -87.5, 4.6, '#2b2420');
      circle(ctx, 6, -87.5, 4.6, '#2b2420');
      circle(ctx, -6, -87.5, 2.6, '#bdf6ff');
      circle(ctx, 6, -87.5, 2.6, '#bdf6ff');
      brush(ctx, [[-10, -60], [8, -58], [22, -64], [36, -56]], 6, '#ff9a5c', 49);
      break;
    case 'orrin':
      brush(ctx, [[-13, -82], [-18, -62], [-15, -46]], 8, look.hair, 50);
      brush(ctx, [[13, -82], [18, -64], [14, -48]], 7, look.hair, 51);
      poly(ctx, [[-8, -66], [0, -68], [8, -66], [3, -44], [0, -38], [-4, -46]], look.hair);
      poly(ctx, [[-15, -85], [-5, -117], [8, -119], [15, -85]], look.shade);
      brush(ctx, [[-20, -84], [0, -88], [20, -84]], 5, look.shade, 52);
      brush(ctx, [[-15, -85], [-5, -117], [8, -119], [15, -85]], 2.8, OUTLINE, 53);
      circle(ctx, 1, -101, 3.4, '#f6e9a8');
      circle(ctx, 2.6, -102, 2.8, look.shade);
      break;
    case 'mei':
      crown(16, -91);
      blot(ctx, 0, -95, 8.5, 7, look.hair, 54, 0.08);
      brush(ctx, [[-8, -99], [9, -92]], 1.8, '#c8743f', 55, 0);
      break;
    case 'ysolde':
      crown(15, -92);
      brush(ctx, [[-2, -91], [-13, -84], [-15, -66]], 5, look.hair, 56);
      brush(ctx, [[2, -91], [13, -84], [15, -66]], 5, look.hair, 57);
      break;
  }
}

function inFront(ctx: Ctx, who: Figure, look: Look): void {
  const [sh] = look.build;
  switch (who) {
    case 'wren':
      sleeve(ctx, look, [-sh + 2, -54], [-20, -34], 60);
      brush(ctx, [[14, -8], [24, -48], [28, -88], [36, -96], [44, -88]], 3.6, '#6b4b32', 61, 0.2);
      sleeve(ctx, look, [sh - 2, -54], [24, -46], 62);
      paperLantern(ctx, 44, -72, 9);
      break;
    case 'bao':
      sleeve(ctx, look, [-sh + 3, -53], [-30, -62], 63);
      sleeve(ctx, look, [sh - 3, -53], [20, -30], 64);
      paperLantern(ctx, 24, -15, 8);
      break;
    case 'ilse':
      brush(ctx, [[-sh, -54], [14, -20]], 3, '#5a3f2a', 65, 0.2);
      blot(ctx, 18, -18, 10, 9, '#8a6240', 66, 0.08);
      brush(ctx, [[10, -22], [26, -22]], 2.6, '#5a3f2a', 67, 0);
      sleeve(ctx, look, [-sh + 2, -53], [-19, -34], 68);
      brush(ctx, [[-20, -34], [-27, -52]], 1.8, '#4d7a3a', 69, 0);
      for (const [x, y] of [[-29, -55], [-23, -49], [-31, -46]] as Point[]) blot(ctx, x, y, 4.4, 2.6, look.trim, x, 0.2);
      sleeve(ctx, look, [sh - 2, -53], [20, -36], 70);
      paperLantern(ctx, 23, -46, 6.5);
      break;
    case 'tamsin':
      sleeve(ctx, look, [-sh + 2, -53], [-20, -30], 71);
      sleeve(ctx, look, [sh - 2, -53], [18, -46], 72);
      paperLantern(ctx, -22, -18, 7);
      break;
    case 'kite':
      sleeve(ctx, look, [-sh + 2, -52], [-18, -38], 73);
      sleeve(ctx, look, [sh - 2, -52], [22, -50], 74);
      paperLantern(ctx, 27, -40, 6.5);
      break;
    case 'orrin':
      sleeve(ctx, look, [-sh + 2, -53], [-17, -32], 75);
      sleeve(ctx, look, [sh - 2, -53], [23, -50], 76);
      paperLantern(ctx, -20, -20, 6.5);
      break;
    case 'mei':
      sleeve(ctx, look, [-sh + 3, -52], [-8, -34], 77);
      sleeve(ctx, look, [sh - 3, -52], [8, -34], 78);
      blot(ctx, 0, -38, 8, 6, '#d8c9a8', 79, 0.05);
      brush(ctx, [[-7, -43], [7, -43]], 2.4, '#7a5a3a', 80, 0);
      break;
    case 'ysolde':
      sleeve(ctx, look, [-sh + 2, -53], [-7, -36], 81);
      sleeve(ctx, look, [sh - 2, -53], [7, -36], 82);
      paperLantern(ctx, 0, -32, 8, false);
      break;
  }
}

function paintFigure(ctx: Ctx, who: Figure, mood: Mood, down: boolean): void {
  const look = LOOKS[who];
  behind(ctx, who, look);
  robe(ctx, look, who.length * 7);
  blot(ctx, 0, -76, 15.5, 16, OUTLINE, 14, 0.04);
  blot(ctx, 0, -75.6, 13.8, 14.4, look.skin, 15, 0.025);
  face(ctx, mood, -76, look, down);
  hairAndHat(ctx, who, look);
  inFront(ctx, who, look);
}

const figureSheet = (who: Figure, mood: Mood, down: boolean) =>
  sheet(`figure:${who}:${mood}:${down}`, 140, 150, g => {
    g.translate(70, 140);
    g.scale(LOOKS[who].height, LOOKS[who].height);
    paintFigure(g, who, mood, down);
    grainInto(g, 420, 450, 67);
  }, 3);

/** Stand a figure with its feet at (x, y). Scale 1 is about 100 px tall. */
export function drawFigure(
  ctx: Ctx,
  who: Figure,
  x: number,
  y: number,
  scale: number,
  mood: Mood = 'calm',
  down = false,
  lean = 0
): void {
  const image = figureSheet(who, mood, down);
  ctx.save();
  ctx.translate(x, y);
  if (down) {
    ctx.globalAlpha *= 0.45;
    ctx.rotate(-0.22);
  } else if (lean) ctx.rotate(lean);
  ctx.drawImage(image, -70 * scale, -140 * scale, 140 * scale, 150 * scale);
  ctx.restore();
}

/** Head and shoulders inside an ink ring of radius r. */
export function drawPortrait(
  ctx: Ctx,
  who: Figure,
  x: number,
  y: number,
  r: number,
  mood: Mood = 'calm',
  down = false
): void {
  const image = sheet(
    `portrait:${who}:${mood}:${down}`,
    160,
    160,
    g => {
      blot(g, 80, 80, 72, 72, '#2b2438', 91, 0.025);
      blot(g, 80, 70, 52, 50, 'rgba(255,196,120,0.16)', 92, 0.1);
      g.save();
      g.beginPath();
      g.arc(80, 80, 72, 0, Math.PI * 2);
      g.clip();
      const tall = LOOKS[who].height;
      g.translate(80, 80 + 72 * tall * 1.72);
      g.scale(1.72 * tall, 1.72 * tall);
      paintFigure(g, who, mood, down);
      g.restore();
      const ring: Point[] = [];
      for (let i = 0; i <= 40; i++) {
        const a = -1.9 + (i / 40) * Math.PI * 2.05;
        ring.push([80 + Math.cos(a) * 73, 80 + Math.sin(a) * 73]);
      }
      brush(g, ring, 8, '#e9dfc8', 93, 1);
    },
    2
  );
  ctx.save();
  if (down) ctx.globalAlpha *= 0.45;
  const size = (r * 160) / 73;
  ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
  ctx.restore();
}
