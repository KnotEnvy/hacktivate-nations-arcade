// The signboard across the top, the round banner and the two end cards.

import { HEIGHT, MEDIAN_ROW, ROW_Y, START_ROW, WIDTH } from '../content/layout';
import { TALL_HUD, WIDE_VIEW, type View } from './view';
import { PLACES, placeForRound } from '../content/places';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { Crossing, TIME_LIMIT, CLEARED_SKIP_AFTER } from '../sim/crossing';
import { box, ellipse, line, star, type Ctx } from './draw';
import { drawFrog } from './frog';
import { getPlayerSettings } from '@/lib/playerSettings';

const CREAM = '#fff3d2';
const INK = '#2b1a0e';
// Plain ink in high contrast, so the line takes no black rim on the pale card.
const brownInk = () => (getPlayerSettings().highContrast ? INK : '#8a4a12');

function text(g: Ctx, value: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center'): void {
  g.font = font;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(value, x, y);
  g.textBaseline = 'alphabetic';
}

function frogHead(g: Ctx, x: number, y: number): void {
  ellipse(g, x, y + 2, 11, 9, '#1f4a14');
  ellipse(g, x, y + 2, 9.5, 7.5, '#8fe043');
  for (const s of [-6, 6]) {
    ellipse(g, x + s, y - 5, 5, 5, '#1f4a14');
    ellipse(g, x + s, y - 5, 3.6, 3.6, '#ffffff');
    ellipse(g, x + s, y - 5, 1.8, 2, '#14220f');
  }
}

const placeLabel = (sim: Crossing): string =>
  `${((sim.round - 1) % PLACES.length) + 1}. ${sim.place.name}`;

/** Time left: a vine that browns and sheds as it runs out. */
function vine(g: Ctx, sim: Crossing, x: number, y: number, w: number, h: number, size: number): void {
  const k = Math.max(0, sim.timer / TIME_LIMIT);
  const low = sim.timer <= 7;
  box(g, x - 2, y - 2, w + 4, h + 4, (h + 4) / 2, '#2b1a0e');
  box(g, x, y, Math.max(h * 0.8, w * k), h, h / 2, low ? '#f87171' : k < 0.5 ? '#d9c04a' : '#7ccf45');
  if (low) {
    for (let sx = x + 8; sx < x + w * k - 6; sx += 14 * (h / 20)) {
      line(g, sx, y + h - 2, sx + 8 * (h / 20), y + 2, 'rgba(90,10,10,0.55)', 3 * (h / 20));
    }
  }
  ellipse(g, x + Math.max(h * 0.8, w * k) - h * 0.2, y, h * 0.45, h * 0.25, '#4f8f2a', -0.6);
  text(g, `${Math.ceil(sim.timer)}s`, x + w / 2, y + h / 2 + 1, monoFont(size, 800), k > 0.45 ? INK : CREAM);
}

/** An upright phone's sign: frogs, place and score, with the vine below. */
function tallHud(g: Ctx, sim: Crossing): void {
  box(g, -4, -8, WIDTH + 8, TALL_HUD + 8, 12, '#4a2c17');
  box(g, 0, 0, WIDTH, TALL_HUD - 6, 0, '#7a4c27');
  for (const y of [42, 82, 122]) line(g, 0, y, WIDTH, y, 'rgba(60,30,10,0.3)', 2);
  line(g, 0, TALL_HUD - 3, WIDTH, TALL_HUD - 3, '#c89a5c', 4);
  for (let i = 0; i < sim.lives; i++) {
    g.save();
    g.translate(34 + i * 46, 46);
    g.scale(1.8, 1.8);
    frogHead(g, 0, 0);
    g.restore();
  }
  text(g, placeLabel(sim), 416, 47, sansFont(32, 800), CREAM);
  text(g, sim.score.toLocaleString('en-US'), WIDTH - 20, 48, displayFont(42, 800), CREAM, 'right');
  vine(g, sim, 22, 94, WIDTH - 44, 54, 40);
}

/** The near bank's tally, where the thumb is: which coves are home. */
export function drawDeck(g: Ctx, sim: Crossing, view: View): void {
  if (!view.tall) return;
  const top = view.y(HEIGHT) + 10;
  const h = Math.min(84, view.height - top - 10);
  box(g, 106, top + 5, 588, h, 20, 'rgba(0,0,0,0.25)');
  box(g, 106, top, 588, h, 20, '#3b2213');
  box(g, 112, top + 6, 576, h - 12, 15, '#7a4c27');
  const y = top + h / 2;
  let home = 0;
  sim.coves.forEach((c, i) => {
    const x = 160 + i * 64;
    ellipse(g, x, y + 2, 27, 20, '#1f5a34');
    ellipse(g, x, y, 24, 17, c.filled ? '#4da65a' : '#2f6b45');
    if (!c.filled) return;
    home++;
    g.save();
    g.translate(x, y - 1);
    g.scale(1.9, 1.9);
    frogHead(g, 0, 0);
    g.restore();
  });
  text(g, `${home} of ${sim.coves.length} home`, 666, y + 1, sansFont(32, 800), CREAM, 'right');
}

export function drawHud(g: Ctx, sim: Crossing, view: View = WIDE_VIEW): void {
  if (view.tall) return tallHud(g, sim);
  box(g, -4, -8, WIDTH + 8, 50, 8, '#4a2c17');
  box(g, 0, 0, WIDTH, 39, 0, '#7a4c27');
  line(g, 0, 13, WIDTH, 13, 'rgba(60,30,10,0.35)', 1);
  line(g, 0, 27, WIDTH, 27, 'rgba(60,30,10,0.35)', 1);
  line(g, 0, 40, WIDTH, 40, '#c89a5c', 2);

  for (let i = 0; i < sim.lives; i++) frogHead(g, 22 + i * 27, 21);

  text(g, placeLabel(sim), 160, 21, sansFont(20, 800), CREAM, 'left');
  vine(g, sim, 405, 11, 210, 20, 18);

  text(g, sim.score.toLocaleString('en-US'), WIDTH - 16, 21, displayFont(24, 800), CREAM, 'right');
}

/**
 * The name of the place for the first moments, along the grass median where
 * nothing moves. It goes as soon as the frog sets off.
 */
export function drawBanner(g: Ctx, sim: Crossing, age: number, view: View = WIDE_VIEW): void {
  if (age > 2.4 || sim.frog.hopping || sim.frog.row < START_ROW) return;
  const alpha = Math.min(1, age * 5, (2.4 - age) * 2.5);
  g.globalAlpha = Math.max(0, alpha);
  const y = view.y(ROW_Y[MEDIAN_ROW]);
  const label = `${sim.place.name} \u00b7 ${sim.place.when}`;
  if (view.tall) {
    box(g, 40, y - 36, 720, 72, 22, 'rgba(24,38,30,0.9)');
    box(g, 47, y - 29, 706, 58, 16, 'rgba(122,76,39,0.55)');
    text(g, label, WIDTH / 2, y + 2, displayFont(32, 800), CREAM);
  } else {
    box(g, 150, y - 21, 500, 42, 14, 'rgba(24,38,30,0.9)');
    box(g, 155, y - 16, 490, 32, 10, 'rgba(122,76,39,0.55)');
    text(g, label, WIDTH / 2, y + 1, displayFont(21, 800), CREAM);
  }
  g.globalAlpha = 1;
}

/** How to hop, after the name, until the first hop is made. */
export function drawHint(g: Ctx, touch: boolean, age: number, view: View = WIDE_VIEW): void {
  const words = touch
    ? 'Swipe to hop. Tap hops forward.'
    : 'Arrows or WASD to hop';
  g.globalAlpha = Math.min(1, Math.max(0, (age - 2.4) * 4));
  if (view.tall) {
    // Under the tally where the bank is deep enough, else along the median.
    const below = view.y(HEIGHT) + 108;
    const y = view.height - below >= 70 ? below + 32 : view.y(ROW_Y[MEDIAN_ROW]);
    box(g, 100, y - 32, 600, 64, 32, 'rgba(20,34,26,0.92)');
    text(g, words, WIDTH / 2, y + 2, sansFont(32, 800), CREAM);
  } else {
    box(g, 196, 326, 408, 44, 22, 'rgba(20,34,26,0.92)');
    text(g, words, WIDTH / 2, 349, sansFont(22, 800), CREAM);
  }
  g.globalAlpha = 1;
}

function panel(g: Ctx, y: number, h: number, height = HEIGHT, x = 132): void {
  g.fillStyle = 'rgba(8,22,20,0.62)';
  g.fillRect(0, 0, WIDTH, height);
  box(g, x, y - 6, WIDTH - x * 2, h + 12, 26, '#3b2213');
  box(g, x + 8, y, WIDTH - x * 2 - 16, h, 22, '#7a4c27');
  box(g, x + 22, y + 12, WIDTH - x * 2 - 44, h - 24, 14, '#f6e6bc');
}

/** Positions and sizes of the score card for each shape of picture. */
const CARD = {
  wide: {
    top: 108, h: 390, x: 132, title: 50, titleSize: 36,
    starY: 112, starR: 34, starGap: 80,
    goalY: 170, goalGap: 30, goalSize: 20, dotX: 268, dot: 9,
    bonusY: 272, bonusSize: 20, nextY: 294, nextH: 34, nextW: 340, nextSize: 20,
    tapY: 358, tapSize: 20,
  },
  tall: {
    top: 0, h: 700, x: 40, title: 78, titleSize: 54,
    starY: 196, starR: 58, starGap: 138,
    goalY: 310, goalGap: 60, goalSize: 36, dotX: 190, dot: 17,
    bonusY: 500, bonusSize: 34, nextY: 536, nextH: 62, nextW: 560, nextSize: 34,
    tapY: 646, tapSize: 32,
  },
};

export function drawCleared(g: Ctx, sim: Crossing, touch: boolean, view: View = WIDE_VIEW): void {
  const { stars, bonus, extraLife, perfect, round } = sim.lastClear;
  const age = sim.phaseT;
  const tour = round % PLACES.length === 0;
  const c = view.tall ? CARD.tall : CARD.wide;
  const top = view.tall ? Math.round((view.height - c.h) * 0.52) : c.top;
  panel(g, top, c.h, view.height, c.x);
  text(g, tour ? 'Tour complete!' : 'All home!', WIDTH / 2, top + c.title, displayFont(c.titleSize, 900), INK);
  for (let i = 0; i < 3; i++) {
    const pop = Math.min(1, Math.max(0, (age - 0.25 - i * 0.22) * 5));
    const x = WIDTH / 2 + (i - 1) * c.starGap;
    star(g, x, top + c.starY, c.starR, '#c9b58a');
    if (i < stars && pop > 0) {
      const size = getPlayerSettings().reducedMotion ? 1 : pop + Math.sin(pop * Math.PI) * 0.25;
      star(g, x, top + c.starY, c.starR * 1.06 * size, '#2b1a0e');
      star(g, x, top + c.starY, c.starR * 0.88 * size, '#ffd02e');
    }
  }
  const goals: Array<[string, boolean]> = [
    ['Crossed', true],
    ['No splats', perfect],
    ['2 flies or froglets', sim.treatsThisRound >= 2],
  ];
  goals.forEach(([label, done], i) => {
    const y = top + c.goalY + i * c.goalGap;
    const r = c.dot;
    const x = c.dotX;
    ellipse(g, x, y, r, r, done ? '#3f8f23' : '#b8a57c');
    if (done) {
      line(g, x - r * 0.55, y, x - r * 0.1, y + r * 0.45, '#ffffff', r / 3);
      line(g, x - r * 0.1, y + r * 0.45, x + r * 0.65, y - r * 0.45, '#ffffff', r / 3);
    }
    text(g, label, x + r + 13, y, sansFont(c.goalSize, 700), done ? INK : '#6d5a3c', 'left');
  });
  text(g, `Bonus +${bonus}${extraLife ? '  and a spare frog' : ''}`, WIDTH / 2, top + c.bonusY, sansFont(c.bonusSize, 800), brownInk());

  const next = placeForRound(round + 1);
  box(g, (WIDTH - c.nextW) / 2, top + c.nextY, c.nextW, c.nextH, c.nextH / 2, next.palette.water);
  text(g, `Next: ${next.name}`, WIDTH / 2, top + c.nextY + c.nextH / 2 + 1, sansFont(c.nextSize, 800), '#ffffff');
  if (age > CLEARED_SKIP_AFTER) {
    text(g, touch ? 'Tap to hop on' : 'Press an arrow to hop on', WIDTH / 2, top + c.tapY, sansFont(c.tapSize, 700), '#5a4423');
  }
}

/** Kept to the upper part of the screen: the run summary covers the rest. */
export function drawFarewell(g: Ctx, sim: Crossing, title: string, view: View = WIDE_VIEW): void {
  const rows: Array<[string, number]> = [
    ['Frogs brought home', sim.stats.frogsRescued],
    ['Places crossed', sim.stats.roundsCompleted],
    ['Close calls', sim.stats.closeCallCount],
    ['Stars', sim.stats.starsEarned],
  ];
  const ahead = placeForRound(sim.round);
  // A finished run's picture is shrunk by the shell, so a phone letters larger.
  const c = view.tall
    ? { top: Math.round(view.height * 0.16), h: 690, x: 30, frogY: 104, frog: 2.6, titleY: 214, title: 56,
        rowY: 316, rowGap: 72, row: 44, num: 48, left: 88, right: 712, footY: 624, foot: 42 }
    : { top: 16, h: 292, x: 132, frogY: 50, frog: 1.35, titleY: 104, title: 28,
        rowY: 140, rowGap: 28, row: 20, num: 22, left: 260, right: 540, footY: 260, foot: 20 };
  panel(g, c.top, c.h, view.height, c.x);
  drawFrog(g, WIDTH / 2, c.top + c.frogY, { facing: 'down', stretch: 0, squash: 0, time: 1, lookX: 0, lookY: 0.4, dizzy: true }, c.frog);
  text(g, title, WIDTH / 2, c.top + c.titleY, displayFont(c.title, 900), INK);
  rows.forEach(([label, value], i) => {
    const y = c.top + c.rowY + i * c.rowGap;
    text(g, label, c.left, y, sansFont(c.row, 700), '#5a4423', 'left');
    text(g, String(value), c.right, y, monoFont(c.num, 800), INK, 'right');
  });
  text(g, `You reached ${ahead.name}`, WIDTH / 2, c.top + c.footY, sansFont(c.foot, 800), brownInk());
}
