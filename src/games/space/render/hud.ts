// The cockpit readouts and the title cards that run over the fight.
import { idleTime } from '@/games/shared/fx/comfort';
import { coinGlyph, monoFont, UI } from '@/games/shared/hud/canvasUi';
import { GUNS, VIEW } from '../data/constants';
import { stageFor, WAVES_PER_STAGE } from '../data/stages';
import { bossHealth } from '../sim/bosses';
import type { World } from '../sim/world';
import { disc, poly } from './layer';
import { caps, FADED, IVORY, titleCard } from './type';

type Ctx = CanvasRenderingContext2D;

export interface Card {
  kind: 'stage' | 'wave' | 'boss' | 'phase';
  t: number;
  seconds: number;
}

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

function scrim(ctx: Ctx, y: number, h: number, fromTop: boolean): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(fromTop ? 0 : 1, 'rgba(4, 4, 12, 0.72)');
  g.addColorStop(fromTop ? 1 : 0, 'rgba(4, 4, 12, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, VIEW.w, h);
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

function bossBar(ctx: Ctx, w: World): void {
  const b = w.boss;
  if (!b || w.phase !== 'boss') return;
  const x = 210;
  const y = 62;
  caps(ctx, b.name, 400, y - 7, 20, IVORY, 4);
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

export function drawHud(ctx: Ctx, w: World, touch: boolean): void {
  const p = w.player;
  scrim(ctx, 0, 84, true);
  scrim(ctx, VIEW.h - 70, 70, false);
  ctx.textBaseline = 'alphabetic';

  ctx.font = monoFont(30, 800);
  left(ctx, String(w.score).padStart(7, '0'), 16, 36, IVORY);
  // bigger on phones, where the whole picture is half size
  ctx.font = monoFont(touch ? 21 : 16, 700);
  left(
    ctx,
    w.phase === 'boss' || w.phase === 'boss-warning'
      ? `STAGE ${w.stage} \u00b7 FLAGSHIP`
      : `STAGE ${w.stage} \u00b7 WAVE ${w.wave + 1}/${WAVES_PER_STAGE}`,
    16,
    touch ? 62 : 58,
    FADED
  );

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
  const timers: Array<[string, number, string]> = [
    ['SHIELD', p.shield, '#9cc4ff'],
    ['RAPID', p.rapid, '#fff6a0'],
    ['BOOST', p.speed, '#9fe6ff'],
  ];
  ctx.font = monoFont(touch ? 20 : 14, 800);
  for (const [name, left_, color] of timers) {
    if (left_ <= 0) continue;
    ctx.fillStyle = color;
    ctx.fillText(`${name} ${Math.ceil(left_)}`, VIEW.w - 16, y);
    y -= touch ? 25 : 19;
  }
}

/** Seconds the stage title holds the middle, and takes to leave it. */
const TITLE_READ = 1.3;
const TITLE_LIFT = 0.5;

export function drawCard(ctx: Ctx, w: World, card: Card): void {
  const stage = stageFor(w.stage);
  const alpha = Math.min(card.t * 5, (card.seconds - card.t) * 3);
  if (card.kind === 'stage') {
    // Says its piece, then lifts off the sightline before the first squadron
    const leaving = Math.max(
      0,
      Math.min(1, (card.t - TITLE_READ) / TITLE_LIFT)
    );
    if (leaving >= 1) return;
    titleCard(
      ctx,
      reelName(w.stage),
      stage.name.toUpperCase(),
      `WAVE 1: ${stage.waves[0].title.toUpperCase()}`,
      Math.min(card.t * 5, 1 - leaving),
      262 - leaving * 170
    );
    return;
  }
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  if (card.kind === 'wave') {
    caps(ctx, `WAVE ${w.wave + 1}`, 400, 130, 20, FADED, 6, 700);
    caps(ctx, stage.waves[w.wave].title.toUpperCase(), 400, 164, 28);
  } else if (card.kind === 'boss') {
    // hazard bands frame the warning, so it reads without colour
    for (const y of [186, 326]) {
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
      alpha
    );
  } else {
    caps(
      ctx,
      w.boss?.phase === 3 ? 'SHE IS COMING APART' : 'ARMOUR BREACHED',
      400,
      108,
      20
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
  if (!learned.moved) lines.push(touch ? 'STICK OR DRAG TO FLY' : 'ARROWS FLY');
  if (!learned.fired)
    lines.push(touch ? 'GUNS AUTO-FIRE' : 'HOLD SPACE TO FIRE');
  if (!learned.bombed)
    lines.push(touch ? 'BOMB CLEARS THE SKY' : 'B DROPS A BOMB');
  lines.push(
    touch ? 'ONLY YOUR WHITE CORE CAN BE HIT' : 'ONLY THE CORE CAN BE HIT'
  );
  return lines;
}

/** Teaching by doing: quiet lines above the ship while the first wave is flown. */
export function drawHint(
  ctx: Ctx,
  touch: boolean,
  learned: Learned,
  alpha: number
): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  const lines = hintLines(touch, learned);
  lines.forEach((line, i) => {
    const info = i === lines.length - 1;
    caps(
      ctx,
      line,
      400,
      436 - (lines.length - 1 - i) * 30,
      info ? (touch ? 22 : 17) : touch ? 24 : 19,
      info ? FADED : IVORY,
      info ? 1.5 : 2,
      info ? 600 : 700
    );
  });
  ctx.restore();
}
