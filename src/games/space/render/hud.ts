// The cockpit readouts and the title cards that run over the fight.
import { idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { coinGlyph, monoFont, sansFont, UI } from '@/games/shared/hud/canvasUi';
import { GUNS, VIEW } from '../data/constants';
import { stageFor, WAVES_PER_STAGE } from '../data/stages';
import { bossHealth } from '../sim/bosses';
import type { World } from '../sim/world';
import { deviceScale, disc, makeLayer, poly, stamp, type Layer } from './layer';
import { WIDE, type Layout } from './layout';
import { caps, FADED, fitSize, IVORY, titleCard } from './type';

type Ctx = CanvasRenderingContext2D;

export interface Card {
  kind: 'stage' | 'wave' | 'boss' | 'phase' | 'down';
  t: number;
  seconds: number;
  /** The bounty, once the flagship's is counted. */
  note?: string;
}

const GOLD = '#ffd66b';

const ROMAN = ['I', 'II', 'III', 'IV'];

export const reelName = (stage: number): string => {
  const tour = Math.floor((stage - 1) / 4);
  const reel = `REEL ${ROMAN[(stage - 1) % 4]}`;
  return tour ? `${reel} \u00b7 TOUR ${tour + 1}` : reel;
};

function left(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  color: string
): void {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(6, 4, 10, 0.75)';
  ctx.fillText(text, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function scrim(ctx: Ctx, y: number, h: number): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(4, 4, 12, 0.72)');
  g.addColorStop(1, 'rgba(4, 4, 12, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, VIEW.w, h);
}

let deckShade: Layer | null = null;

/**
 * The 4:3 picture's strip behind the ship's state. It is laid over the
 * enemies and under the ship and all fire, so nothing tangles with the
 * readouts and nothing that matters is hidden.
 */
export function drawDeckShade(ctx: Ctx): void {
  deckShade ??= makeLayer(
    VIEW.w,
    80,
    own => {
      const g = own.createLinearGradient(0, 0, 0, 80);
      g.addColorStop(0, 'rgba(5, 7, 16, 0)');
      g.addColorStop(0.4, 'rgba(5, 7, 16, 0.78)');
      g.addColorStop(1, 'rgba(5, 7, 16, 0.94)');
      own.fillStyle = g;
      own.fillRect(0, 0, VIEW.w, 80);
      own.fillStyle = 'rgba(243, 238, 222, 0.16)';
      own.fillRect(0, 34, VIEW.w, 1);
    },
    1
  );
  stamp(ctx, deckShade, VIEW.w / 2, VIEW.h - 40);
}

let rays: Layer | null = null;

/** Gold rays behind something won. `turn` is ignored under reduced motion. */
export function sunburst(
  ctx: Ctx,
  x: number,
  y: number,
  size: number,
  turn: number,
  alpha: number
): void {
  rays ??= makeLayer(
    256,
    256,
    own => {
      const g = own.createRadialGradient(128, 128, 10, 128, 128, 128);
      g.addColorStop(0, 'rgba(255, 224, 140, 0.9)');
      g.addColorStop(1, 'rgba(255, 190, 80, 0)');
      own.fillStyle = g;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        own.beginPath();
        own.moveTo(128, 128);
        own.arc(128, 128, 128, a, a + Math.PI / 16);
        own.closePath();
        own.fill();
      }
    },
    1
  );
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(idleTime(turn) * 0.35);
  ctx.globalAlpha = alpha;
  stamp(ctx, rays, 0, 0, size, size);
  ctx.restore();
}

let alarm: Layer | null = null;

/**
 * Red along the edges of the field while a flagship comes in. It breathes
 * slowly, or holds steady with flashes off.
 */
export function drawAlarm(
  ctx: Ctx,
  top: number,
  height: number,
  t: number
): void {
  alarm ??= makeLayer(
    200,
    150,
    own => {
      const g = own.createRadialGradient(100, 75, 55, 100, 75, 128);
      g.addColorStop(0, 'rgba(255, 30, 50, 0)');
      g.addColorStop(1, 'rgba(255, 30, 50, 0.75)');
      own.fillStyle = g;
      own.fillRect(0, 0, 200, 150);
    },
    1
  );
  const beat = getPlayerSettings().flashes
    ? 0.5 + Math.sin(t * Math.PI * 2.4) * 0.3
    : 0.45;
  ctx.globalAlpha = beat;
  stamp(ctx, alarm, VIEW.w / 2, top + height / 2, VIEW.w, height);
  ctx.globalAlpha = 1;
}

/** A hull plate: full ones are filled and riveted, lost ones are hollow. */
function plate(ctx: Ctx, x: number, y: number, full: boolean, low: boolean) {
  poly(ctx, [
    [x, y],
    [x + 17, y],
    [x + 17, y + 15],
    [x + 8.5, y + 23],
    [x, y + 15],
  ]);
  if (full) {
    ctx.fillStyle = low ? UI.bad : '#cfe4f2';
    ctx.fill();
    disc(ctx, x + 8.5, y + 8, 2.4, 'rgba(10, 16, 30, 0.55)');
  } else {
    ctx.strokeStyle = 'rgba(243, 238, 222, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function bombIcon(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = IVORY;
  ctx.beginPath();
  ctx.ellipse(x, y, 6.5, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  poly(ctx, [
    [x - 6, y - 14],
    [x + 6, y - 14],
    [x + 2.5, y - 8],
    [x - 2.5, y - 8],
  ]);
  ctx.fill();
  ctx.fillStyle = '#243048';
  ctx.fillRect(x - 6, y - 1, 12, 3);
}

function bossBar(ctx: Ctx, w: World, y = 62, size = 20): void {
  const b = w.boss;
  if (!b || w.phase !== 'boss') return;
  const x = 210;
  caps(ctx, b.name, 400, y - 7, size, IVORY, 4);
  ctx.fillStyle = 'rgba(6, 4, 10, 0.75)';
  ctx.fillRect(x - 3, y - 1, 386, 14);
  ctx.fillStyle = '#ff7b86';
  ctx.fillRect(x, y + 2, 380 * bossHealth(b), 8);
  // phase breaks, so the player can see the next turn coming
  ctx.fillStyle = IVORY;
  for (const k of [0.33, 0.66]) ctx.fillRect(x + 380 * k - 1, y - 1, 2, 14);
  for (let i = 0; i < 3; i++) {
    const px = 376 + i * 24;
    poly(ctx, [
      [px, y + 22],
      [px + 6, y + 16],
      [px + 12, y + 22],
      [px + 6, y + 28],
    ]);
    ctx.fillStyle = i < b.phase ? IVORY : 'rgba(243, 238, 222, 0.25)';
    ctx.fill();
  }
}

/** Letters on a panel: 28 units is 11 CSS px on a 320 px phone. */
export const TALL_TEXT = 28;

/** A hull-metal strip, ruled along the side that faces the sky. */
function panel(ctx: Ctx, y: number, h: number, ruleAt: number): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#0d1222');
  g.addColorStop(1, '#06080f');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, VIEW.w, h);
  ctx.fillStyle = IVORY;
  ctx.fillRect(0, ruleAt, VIEW.w, 2);
  ctx.fillStyle = 'rgba(243, 238, 222, 0.28)';
  ctx.fillRect(0, ruleAt === y ? y + 6 : ruleAt - 5, VIEW.w, 1);
  for (let x = 20; x < VIEW.w; x += 76) {
    disc(
      ctx,
      x,
      ruleAt === y ? y + 12 : ruleAt - 11,
      2,
      'rgba(243, 238, 222, 0.22)'
    );
  }
}

const stageLine = (w: World): string =>
  w.phase === 'boss' || w.phase === 'boss-warning'
    ? `STAGE ${w.stage} \u00b7 FLAGSHIP`
    : `STAGE ${w.stage} \u00b7 WAVE ${w.wave + 1}/${WAVES_PER_STAGE}`;

const timers = (w: World): Array<[string, number, string]> =>
  (
    [
      ['SHIELD', w.player.shield, '#9cc4ff'],
      ['RAPID', w.player.rapid, '#fff6a0'],
      ['BOOST', w.player.speed, '#9fe6ff'],
    ] as Array<[string, number, string]>
  ).filter(([, time]) => time > 0);

/** The thumb's patch of the deck: corner marks, so it reads as a place. */
function dragPad(ctx: Ctx, y: number, h: number): void {
  // wide enough to hold the longest start hint
  const x = 44;
  const w = VIEW.w - x * 2;
  const arm = 30;
  ctx.strokeStyle = 'rgba(143, 230, 255, 0.3)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [cx, cy, dx, dy] of [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x + w, y + h, -1, -1],
    [x, y + h, 1, -1],
  ]) {
    ctx.moveTo(cx + arm * dx, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + arm * dy);
  }
  // the four ways it steers
  const mx = 400;
  const my = y + h / 2;
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
  ]) {
    const tx = mx + dx * (w / 2 - 44);
    ctx.moveTo(tx - dx * 14, my - 14 + dy);
    ctx.lineTo(tx, my);
    ctx.lineTo(tx - dx * 14, my + 14);
  }
  ctx.stroke();
}

/** The strips themselves never change, so each is painted once. */
const strips = new Map<string, Layer | null>();

function strip(
  ctx: Ctx,
  key: string,
  y: number,
  h: number,
  paint: (own: Ctx) => void
): void {
  const scale = deviceScale(ctx);
  const full = `${key}:${h}:${scale}`;
  let made = strips.get(full);
  if (made === undefined) {
    if (strips.size > 8) strips.clear();
    made = makeLayer(VIEW.w, h, paint, scale);
    strips.set(full, made);
  }
  stamp(ctx, made, VIEW.w / 2, y + h / 2);
}

/** Where the start hints sit on a phone with room for them: under the field. */
export const deckHasRoom = (layout: Layout): boolean =>
  layout.tall && layout.h - layout.top - layout.fieldH >= 230;

/** The score and stage over the sky, the ship's state under it. */
function drawPanels(
  ctx: Ctx,
  w: World,
  touch: boolean,
  layout: Layout,
  flown: boolean
): void {
  const p = w.player;
  const { top, fieldH, h } = layout;
  const foot = top + fieldH;
  const row = foot + 16;
  const base = row + 72;
  // a thumb down here steers without hiding the ship
  const pad = touch ? h - base - 38 : 0;
  strip(ctx, 'top', 0, top, own => panel(own, 0, top, top - 2));
  strip(ctx, `deck:${pad >= 60}`, foot, h - foot, own => {
    panel(own, 0, h - foot, 0);
    if (pad >= 60) dragPad(own, base - foot + 24, pad);
  });
  ctx.textBaseline = 'alphabetic';

  const first = Math.round((top - 104) / 2) + 46;
  const second = first + 40;
  ctx.font = monoFont(46, 800);
  left(ctx, String(w.score).padStart(7, '0'), 16, first, IVORY);
  ctx.font = monoFont(TALL_TEXT, 700);
  left(ctx, stageLine(w), 16, second, FADED);

  ctx.textAlign = 'right';
  ctx.font = monoFont(36, 800);
  ctx.fillStyle = UI.coin;
  ctx.fillText(String(w.coins), VIEW.w - 16, first - 4);
  const coinsAt = VIEW.w - 32 - ctx.measureText(String(w.coins)).width;
  coinGlyph(ctx, coinsAt, first - 16, 13);
  ctx.font = monoFont(TALL_TEXT, 700);
  ctx.fillStyle = UI.coin;
  ctx.fillText('SALVAGE', coinsAt - 22, first - 5);
  if (w.combo > 1) {
    ctx.font = monoFont(32, 800);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffc9a0';
    ctx.fillText(`x${w.combo}`, VIEW.w - 16, second);
    const long = 90 * Math.max(0, w.comboClock / 2);
    ctx.fillRect(VIEW.w - 16 - long, second + 6, long, 4);
  }

  for (let i = 0; i < p.maxHull; i++) {
    ctx.save();
    ctx.translate(16 + i * 37, row);
    ctx.scale(1.8, 1.8);
    plate(ctx, 0, 0, i < p.hull, p.hull === 1);
    ctx.restore();
  }
  for (let i = 0; i < p.bombs; i++) {
    ctx.save();
    ctx.translate(VIEW.w - 28 - i * 28, row + 22);
    ctx.scale(1.5, 1.5);
    bombIcon(ctx, 0, 0);
    ctx.restore();
  }

  ctx.font = monoFont(TALL_TEXT, 800);
  ctx.textAlign = 'right';
  ctx.fillStyle = IVORY;
  const pips = VIEW.w - 16 - GUNS.maxLevel * 24;
  ctx.fillText(p.path.toUpperCase(), pips - 10, base);
  for (let i = 0; i < GUNS.maxLevel; i++) {
    const x = pips + i * 24;
    if (i < p.level) {
      ctx.fillStyle = '#8fe6ff';
      ctx.fillRect(x, base - 24, 17, 28);
    } else {
      ctx.strokeStyle = 'rgba(243, 238, 222, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, base - 24, 17, 28);
    }
  }
  ctx.textAlign = 'left';
  let x = 16;
  for (const [name, time, color] of timers(w)) {
    const label = `${name} ${Math.ceil(time)}`;
    ctx.font = monoFont(TALL_TEXT, 800);
    ctx.fillStyle = color;
    ctx.fillText(label, x, base);
    x += ctx.measureText(label).width + 24;
  }

  // said until it has been done once
  if (pad >= 60 && !flown && w.stage === 1 && w.wave === 0) {
    caps(ctx, 'DRAG HERE TO FLY', 400, base + 58, TALL_TEXT, IVORY, 4, 700);
  }

  ctx.save();
  ctx.translate(0, top);
  bossBar(ctx, w, 46, TALL_TEXT);
  ctx.restore();
}

export function drawHud(
  ctx: Ctx,
  w: World,
  touch: boolean,
  layout: Layout = WIDE,
  flown = false
): void {
  if (layout.tall) return drawPanels(ctx, w, touch, layout, flown);
  const p = w.player;
  scrim(ctx, 0, 84);
  ctx.textBaseline = 'alphabetic';

  ctx.font = monoFont(30, 800);
  left(ctx, String(w.score).padStart(7, '0'), 16, 36, IVORY);
  // bigger on phones, where the whole picture is half size
  ctx.font = monoFont(touch ? 21 : 16, 700);
  left(ctx, stageLine(w), 16, touch ? 62 : 58, FADED);

  if (w.combo > 1) {
    ctx.font = monoFont(22, 800);
    left(ctx, `x${w.combo}`, 16, 90, '#ffc9a0');
    ctx.fillStyle = '#ffc9a0';
    ctx.fillRect(16, 96, 52 * Math.max(0, w.comboClock / 2), 3);
  }

  ctx.font = monoFont(22, 800);
  ctx.textAlign = 'right';
  ctx.fillStyle = UI.coin;
  ctx.fillText(String(w.coins), VIEW.w - 16, 34);
  const coinsAt = VIEW.w - 28 - ctx.measureText(String(w.coins)).width;
  coinGlyph(ctx, coinsAt, 27, 9);
  // named, so it is not mistaken for the arcade coins in the shell
  ctx.font = monoFont(touch ? 20 : 14, 700);
  ctx.fillStyle = UI.coin;
  ctx.fillText('SALVAGE', coinsAt - 16, 33);

  bossBar(ctx, w);

  for (let i = 0; i < p.maxHull; i++) {
    plate(ctx, 16 + i * 21, VIEW.h - 36, i < p.hull, p.hull === 1);
  }
  const bombsAt = 30 + p.maxHull * 21;
  for (let i = 0; i < p.bombs; i++) {
    bombIcon(ctx, bombsAt + 6 + i * 18, VIEW.h - 22);
  }

  ctx.textAlign = 'right';
  ctx.font = monoFont(touch ? 20 : 17, 800);
  ctx.fillStyle = IVORY;
  ctx.fillText(p.path.toUpperCase(), VIEW.w - 16 - 5 * 15 - 8, VIEW.h - 18);
  for (let i = 0; i < GUNS.maxLevel; i++) {
    const x = VIEW.w - 16 - (GUNS.maxLevel - i) * 15;
    if (i < p.level) {
      ctx.fillStyle = '#8fe6ff';
      ctx.fillRect(x, VIEW.h - 33, 10, 17);
    } else {
      ctx.strokeStyle = 'rgba(243, 238, 222, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, VIEW.h - 33, 10, 17);
    }
  }

  let y = VIEW.h - 46;
  ctx.font = monoFont(touch ? 20 : 14, 800);
  for (const [name, left_, color] of timers(w)) {
    ctx.fillStyle = color;
    ctx.fillText(`${name} ${Math.ceil(left_)}`, VIEW.w - 16, y);
    y -= touch ? 25 : 19;
  }
}

/** Seconds the stage title holds the middle, and takes to leave it. */
const TITLE_READ = 1.3;
const TITLE_LIFT = 0.5;

export function drawCard(
  ctx: Ctx,
  w: World,
  card: Card,
  layout: Layout = WIDE
): void {
  const stage = stageFor(w.stage);
  const alpha = Math.min(card.t * 5, (card.seconds - card.t) * 3);
  // upright, the card keeps its height in the field and is lettered larger
  const k = layout.tall ? 1.4 : 1;
  const down = layout.tall ? layout.top + 262 * (layout.k - 1) : 0;
  ctx.save();
  ctx.translate(0, down);
  if (card.kind === 'stage') {
    // Says its piece, then lifts off the sightline before the first squadron
    const leaving = Math.max(
      0,
      Math.min(1, (card.t - TITLE_READ) / TITLE_LIFT)
    );
    if (leaving < 1) {
      titleCard(
        ctx,
        reelName(w.stage),
        stage.name.toUpperCase(),
        `WAVE 1: ${stage.waves[0].title.toUpperCase()}`,
        Math.min(card.t * 5, 1 - leaving),
        262 - leaving * 170,
        k
      );
    }
    ctx.restore();
    return;
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  if (card.kind === 'wave') {
    const title = stage.waves[w.wave].title.toUpperCase();
    caps(ctx, `WAVE ${w.wave + 1}`, 400, 130, 20 * k, FADED, 6, 700);
    const size = layout.tall ? fitSize(ctx, title, 28 * k, 760) : 28;
    caps(ctx, title, 400, 164 + (k - 1) * 30, size);
  } else if (card.kind === 'boss') {
    // hazard bands frame the warning, so it reads without colour
    for (const y of [262 - 76 * k, 262 + 64 * k]) {
      ctx.fillStyle = 'rgba(120, 16, 30, 0.9)';
      ctx.fillRect(0, y, VIEW.w, 16);
      ctx.fillStyle = IVORY;
      const crawl = (idleTime(card.t) * 60) % 32;
      for (let x = -20 + crawl; x < VIEW.w; x += 32) {
        poly(ctx, [
          [x, y + 16],
          [x + 12, y],
          [x + 22, y],
          [x + 10, y + 16],
        ]);
        ctx.fill();
      }
    }
    titleCard(
      ctx,
      'WARNING \u00b7 FLAGSHIP',
      stage.bossName,
      'HOLD THE LINE',
      alpha,
      262,
      k
    );
  } else if (card.kind === 'down') {
    ctx.globalAlpha = 1;
    titleCard(
      ctx,
      'FLAGSHIP DOWN',
      stage.bossName,
      card.note ? `BOUNTY ${card.note}` : 'THE SKY IS YOURS',
      alpha,
      262,
      k,
      GOLD
    );
  } else {
    caps(
      ctx,
      w.boss?.phase === 3 ? 'SHE IS COMING APART' : 'ARMOUR BREACHED',
      400,
      108,
      20 * k
    );
  }
  ctx.restore();
}

export interface Learned {
  moved: boolean;
  fired: boolean;
  bombed: boolean;
}

/** Which lines are still worth saying: each goes once its thing is done. */
export function hintLines(touch: boolean, learned: Learned): string[] {
  const lines: string[] = [];
  if (!learned.moved) lines.push(touch ? 'DRAG TO FLY' : 'ARROWS FLY');
  if (!learned.fired)
    lines.push(touch ? 'GUNS AUTO-FIRE' : 'HOLD SPACE TO FIRE');
  if (!learned.bombed) lines.push(touch ? 'BOMB CLEARS ALL' : 'B DROPS A BOMB');
  lines.push(touch ? 'ONLY YOUR CORE CAN BE HIT' : 'ONLY THE CORE CAN BE HIT');
  return lines;
}

/** As wide as a start hint may run beside the ship, clear of its guns. */
const BESIDE = 300;

/** A line too long for its place, broken into two of about equal length. */
function wrap(ctx: Ctx, line: string, size: number, wide: number): string[] {
  ctx.font = sansFont(size, 700);
  if (ctx.measureText(line).width <= wide) return [line];
  const words = line.split(' ');
  const halves = words.slice(1).map((_, i) => {
    const pair = [
      words.slice(0, i + 1).join(' '),
      words.slice(i + 1).join(' '),
    ];
    return { pair, long: Math.max(pair[0].length, pair[1].length) };
  });
  return halves.sort((a, b) => a.long - b.long)[0]?.pair ?? [line];
}

/**
 * The start hints, never in the firing lane: under the field where a phone has
 * room for them, else down the left beside the ship.
 */
export function drawHint(
  ctx: Ctx,
  touch: boolean,
  learned: Learned,
  alpha: number,
  layout: Layout = WIDE
): void {
  if (alpha <= 0) return;
  const { tall, fieldH, top, h } = layout;
  const deck = deckHasRoom(layout);
  let lines = hintLines(touch, learned);
  // the pad already says how to fly
  if (deck && touch) lines = lines.filter(line => !line.endsWith('TO FLY'));
  const size = tall ? TALL_TEXT : touch ? 20 : 17;
  const step = size + (tall ? 8 : 9);
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.textBaseline = 'alphabetic';
  if (deck) {
    const foot = top + fieldH;
    const first = Math.min(foot + 188, h - 14 - (lines.length - 1) * step);
    lines.forEach((line, i) => {
      const last = i === lines.length - 1;
      caps(
        ctx,
        line,
        400,
        first + i * step,
        size,
        last ? FADED : IVORY,
        1.5,
        700
      );
    });
    ctx.restore();
    return;
  }
  const rows = lines.flatMap(line => wrap(ctx, line, size, BESIDE));
  const bottom = fieldH - (tall ? 34 : 88);
  ctx.textAlign = 'left';
  ctx.font = sansFont(size, 700);
  rows.forEach((row, i) => {
    const y = bottom - (rows.length - 1 - i) * step;
    ctx.fillStyle = 'rgba(6, 6, 14, 0.62)';
    ctx.fillRect(10, y - size, ctx.measureText(row).width + 16, step);
    ctx.fillStyle = IVORY;
    ctx.fillText(row, 18, y);
  });
  ctx.restore();
}
