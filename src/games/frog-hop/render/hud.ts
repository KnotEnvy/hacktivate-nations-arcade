// The signboard across the top, the round banner and the two end cards.

import { HEIGHT, MEDIAN_ROW, ROW_Y, START_ROW, WIDTH } from '../content/layout';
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

export function drawHud(g: Ctx, sim: Crossing): void {
  box(g, -4, -8, WIDTH + 8, 50, 8, '#4a2c17');
  box(g, 0, 0, WIDTH, 39, 0, '#7a4c27');
  line(g, 0, 13, WIDTH, 13, 'rgba(60,30,10,0.35)', 1);
  line(g, 0, 27, WIDTH, 27, 'rgba(60,30,10,0.35)', 1);
  line(g, 0, 40, WIDTH, 40, '#c89a5c', 2);

  for (let i = 0; i < sim.lives; i++) frogHead(g, 22 + i * 27, 21);

  const place = sim.place;
  const stop = ((sim.round - 1) % PLACES.length) + 1;
  text(g, `${stop}. ${place.name}`, 160, 21, sansFont(20, 800), CREAM, 'left');

  // Time left: a vine that browns and sheds as it runs out.
  const x = 405;
  const w = 210;
  const k = Math.max(0, sim.timer / TIME_LIMIT);
  const low = sim.timer <= 7;
  box(g, x - 2, 9, w + 4, 24, 12, '#2b1a0e');
  box(g, x, 11, Math.max(16, w * k), 20, 10, low ? '#f87171' : k < 0.5 ? '#d9c04a' : '#7ccf45');
  if (low) {
    for (let sx = x + 8; sx < x + w * k - 6; sx += 14) line(g, sx, 29, sx + 8, 13, 'rgba(90,10,10,0.55)', 3);
  }
  ellipse(g, x + Math.max(16, w * k) - 4, 11, 9, 5, '#4f8f2a', -0.6);
  text(g, `${Math.ceil(sim.timer)}s`, x + w / 2, 22, monoFont(18, 800), k > 0.45 ? INK : CREAM);

  text(g, sim.score.toLocaleString('en-US'), WIDTH - 16, 21, displayFont(24, 800), CREAM, 'right');
}

/**
 * The name of the place for the first moments, along the grass median where
 * nothing moves. It goes as soon as the frog sets off.
 */
export function drawBanner(g: Ctx, sim: Crossing, age: number): void {
  if (age > 2.4 || sim.frog.hopping || sim.frog.row < START_ROW) return;
  const alpha = Math.min(1, age * 5, (2.4 - age) * 2.5);
  g.globalAlpha = Math.max(0, alpha);
  const y = ROW_Y[MEDIAN_ROW];
  box(g, 150, y - 21, 500, 42, 14, 'rgba(24,38,30,0.9)');
  box(g, 155, y - 16, 490, 32, 10, 'rgba(122,76,39,0.55)');
  text(
    g,
    `${sim.place.name} \u00b7 ${sim.place.when}`,
    WIDTH / 2,
    y + 1,
    displayFont(21, 800),
    CREAM
  );
  g.globalAlpha = 1;
}

/** How to hop, after the name, until the first hop is made. */
export function drawHint(g: Ctx, touch: boolean, age: number): void {
  const words = touch
    ? 'Swipe to hop. Tap hops forward.'
    : 'Arrows or WASD to hop';
  g.globalAlpha = Math.min(1, Math.max(0, (age - 2.4) * 4));
  box(g, 196, 326, 408, 44, 22, 'rgba(20,34,26,0.92)');
  text(g, words, WIDTH / 2, 349, sansFont(22, 800), CREAM);
  g.globalAlpha = 1;
}

function panel(g: Ctx, y: number, h: number): void {
  g.fillStyle = 'rgba(8,22,20,0.62)';
  g.fillRect(0, 0, WIDTH, HEIGHT);
  box(g, 132, y - 6, 536, h + 12, 26, '#3b2213');
  box(g, 140, y, 520, h, 22, '#7a4c27');
  box(g, 154, y + 12, 492, h - 24, 14, '#f6e6bc');
}

export function drawCleared(g: Ctx, sim: Crossing, touch: boolean): void {
  const { stars, bonus, extraLife, perfect, round } = sim.lastClear;
  const age = sim.phaseT;
  const tour = round % PLACES.length === 0;
  panel(g, 108, 390);
  text(g, tour ? 'Tour complete!' : 'All home!', WIDTH / 2, 158, displayFont(36, 900), INK);
  for (let i = 0; i < 3; i++) {
    const pop = Math.min(1, Math.max(0, (age - 0.25 - i * 0.22) * 5));
    const x = 320 + i * 80;
    star(g, x, 220, 34, '#c9b58a');
    if (i < stars && pop > 0) {
      const size = getPlayerSettings().reducedMotion ? 1 : pop + Math.sin(pop * Math.PI) * 0.25;
      star(g, x, 220, 36 * size, '#2b1a0e');
      star(g, x, 220, 30 * size, '#ffd02e');
    }
  }
  const goals: Array<[string, boolean]> = [
    ['Crossed', true],
    ['No splats', perfect],
    ['2 flies or froglets', sim.treatsThisRound >= 2],
  ];
  goals.forEach(([label, done], i) => {
    const y = 278 + i * 30;
    ellipse(g, 268, y, 9, 9, done ? '#3f8f23' : '#b8a57c');
    if (done) {
      line(g, 263, y, 267, y + 4, '#ffffff', 3);
      line(g, 267, y + 4, 274, y - 4, '#ffffff', 3);
    }
    text(g, label, 290, y, sansFont(20, 700), done ? INK : '#6d5a3c', 'left');
  });
  text(g, `Bonus +${bonus}${extraLife ? '  and a spare frog' : ''}`, WIDTH / 2, 380, sansFont(20, 800), brownInk());

  const next = placeForRound(round + 1);
  box(g, 230, 402, 340, 34, 17, next.palette.water);
  text(g, `Next: ${next.name}`, WIDTH / 2, 420, sansFont(20, 800), '#ffffff');
  if (age > CLEARED_SKIP_AFTER) {
    text(g, touch ? 'Tap to hop on' : 'Press an arrow to hop on', WIDTH / 2, 466, sansFont(20, 700), '#5a4423');
  }
}

/** Kept to the upper part of the screen: the run summary covers the rest. */
export function drawFarewell(g: Ctx, sim: Crossing, title: string): void {
  panel(g, 16, 292);
  drawFrog(g, WIDTH / 2, 66, { facing: 'down', stretch: 0, squash: 0, time: 1, lookX: 0, lookY: 0.4, dizzy: true }, 1.35);
  text(g, title, WIDTH / 2, 120, displayFont(28, 900), INK);
  const rows: Array<[string, number]> = [
    ['Frogs brought home', sim.stats.frogsRescued],
    ['Places crossed', sim.stats.roundsCompleted],
    ['Close calls', sim.stats.closeCallCount],
    ['Stars', sim.stats.starsEarned],
  ];
  rows.forEach(([label, value], i) => {
    const y = 156 + i * 28;
    text(g, label, 260, y, sansFont(20, 700), '#5a4423', 'left');
    text(g, String(value), 540, y, monoFont(22, 800), INK, 'right');
  });
  const ahead = placeForRound(sim.round);
  text(g, `You reached ${ahead.name}`, WIDTH / 2, 276, sansFont(20, 800), brownInk());
}
