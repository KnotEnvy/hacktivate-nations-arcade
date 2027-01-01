// Between stages: the debrief reel and the hangar.
import {
  coinGlyph,
  displayFont,
  monoFont,
  roundRectPath,
  sansFont,
  UI,
} from '@/games/shared/hud/canvasUi';
import { VIEW } from '../data/constants';
import { stageFor } from '../data/stages';
import { UPGRADES } from '../data/upgrades';
import type { Grade, World } from '../sim/world';
import {
  debriefButton,
  debriefButtonFor,
  hangarRects,
  hangarRectsFor,
  LAUNCH,
  type Rect,
} from '../ui/menu';
import { reelName, sunburst } from './hud';
import { caps, FADED, fitSize, IVORY, rules } from './type';

type Ctx = CanvasRenderingContext2D;

const PRAISE: Record<Grade, string> = {
  S: 'DECORATED',
  A: 'OUTSTANDING',
  B: 'WELL FLOWN',
  C: 'SOLID',
  D: 'STILL FLYING',
};

function backing(ctx: Ctx, alpha: number, height: number = VIEW.h): void {
  ctx.fillStyle = `rgba(7, 8, 18, ${alpha})`;
  ctx.fillRect(0, 0, VIEW.w, height);
}

function button(
  ctx: Ctx,
  r: Rect,
  label: string,
  on: boolean,
  size = 22
): void {
  roundRectPath(ctx, r.x, r.y, r.w, r.h, 4);
  ctx.fillStyle = on ? IVORY : 'rgba(243, 238, 222, 0.1)';
  ctx.fill();
  ctx.strokeStyle = IVORY;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = displayFont(size, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = on ? '#10131f' : IVORY;
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

const tally = (w: World): Array<[string, string]> => {
  const s = w.stats;
  return [
    ['Score', String(w.score)],
    ['Craft destroyed', String(s.kills)],
    ['Squadrons wiped out', String(s.groupClears)],
    ['Salvage', String(s.salvage)],
    ['Best chain', `x${s.maxCombo}`],
    ['Hits taken', String(s.damageTaken)],
    ['Flagship time', `${Math.round(s.bossTime)}s`],
  ];
};

/** The grade, rubber-stamped: rings and the letter, `r` units across. */
function stamped(
  ctx: Ctx,
  grade: Grade,
  x: number,
  y: number,
  r: number,
  k: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.16);
  ctx.scale((2 - k) * (r / 88), (2 - k) * (r / 88));
  ctx.globalAlpha = k;
  ctx.strokeStyle = IVORY;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 76, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = displayFont(104, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = IVORY;
  ctx.fillText(grade, 0, 2);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

/** The debrief down a phone: one column, lettered for 320 px. */
function drawTallDebrief(
  ctx: Ctx,
  w: World,
  grade: Grade,
  t: number,
  height: number
): void {
  backing(ctx, Math.min(0.9, t * 2), height);
  rules(ctx, 400, 30, 340);
  caps(ctx, `${reelName(w.stage)} COMPLETE`, 400, 88, 30, FADED, 5, 700);
  const name = stageFor(w.stage).name.toUpperCase();
  caps(ctx, name, 400, 142, fitSize(ctx, name, 48, 740));
  rules(ctx, 400, 166, 340);

  const button_ = debriefButtonFor(height);
  const step = Math.max(44, Math.min(70, (height - 590) / 6));
  const rows = tally(w);
  // gold rays turn behind the grade once it lands
  if (t > 1.2) {
    const under_ = 230 + (rows.length - 1) * step + 20;
    const mid = under_ + (button_.y - under_ - 44) / 2 + 6;
    sunburst(ctx, 400, mid, 420, t, Math.min(0.4, (t - 1.2) * 1.2));
  }
  rows.forEach(([label, value], i) => {
    const shown = t - 0.2 - i * 0.14;
    if (shown <= 0) return;
    const y = 230 + i * step;
    ctx.globalAlpha = Math.min(1, shown * 4);
    ctx.font = sansFont(32, 600);
    ctx.textAlign = 'left';
    ctx.fillStyle = FADED;
    ctx.fillText(label, 60, y);
    ctx.font = monoFont(36, 800);
    ctx.textAlign = 'right';
    ctx.fillStyle = IVORY;
    ctx.fillText(value, 740, y);
    ctx.fillStyle = 'rgba(243, 238, 222, 0.16)';
    ctx.fillRect(60, y + 12, 680, 1);
    ctx.globalAlpha = 1;
  });

  const under = 230 + (rows.length - 1) * step + 20;
  const room = button_.y - under;
  const r = Math.max(52, Math.min(130, room / 2 - 40));
  const cy = under + (room - 44) / 2 + 6;
  if (t > 1.2) {
    stamped(ctx, grade, 400, cy, r, Math.min(1, (t - 1.2) * 6));
    caps(ctx, PRAISE[grade], 400, cy + r + 34, 30, IVORY, 4, 700);
  }
  if (t > 1) button(ctx, button_, 'TO HANGAR', true, 36);
}

export function drawDebrief(
  ctx: Ctx,
  w: World,
  grade: Grade,
  t: number,
  touch: boolean,
  height: number = VIEW.h
): void {
  if (height > VIEW.h) return drawTallDebrief(ctx, w, grade, t, height);
  backing(ctx, Math.min(0.86, t * 2));
  rules(ctx, 400, 36, 300);
  caps(ctx, `${reelName(w.stage)} COMPLETE`, 400, 74, 20, FADED, 6, 700);
  caps(ctx, stageFor(w.stage).name.toUpperCase(), 400, 116, 34);
  rules(ctx, 400, 134, 300);

  tally(w).forEach(([label, value], i) => {
    const shown = t - 0.2 - i * 0.14;
    if (shown <= 0) return;
    const y = 190 + i * 42;
    ctx.globalAlpha = Math.min(1, shown * 4);
    ctx.font = sansFont(22, 600);
    ctx.textAlign = 'left';
    ctx.fillStyle = FADED;
    ctx.fillText(label, 110, y);
    ctx.font = monoFont(24, 800);
    ctx.textAlign = 'right';
    ctx.fillStyle = IVORY;
    ctx.fillText(value, 470, y);
    ctx.fillStyle = 'rgba(243, 238, 222, 0.16)';
    ctx.fillRect(110, y + 12, 360, 1);
    ctx.globalAlpha = 1;
  });

  // the grade is rubber-stamped on once the tally is in
  if (t > 1.2) {
    const k = Math.min(1, (t - 1.2) * 6);
    sunburst(ctx, 610, 300, 340, t, Math.min(0.4, (t - 1.2) * 1.2));
    ctx.save();
    ctx.translate(610, 300);
    ctx.rotate(-0.16);
    ctx.scale(2 - k, 2 - k);
    ctx.globalAlpha = k;
    ctx.strokeStyle = IVORY;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = displayFont(84, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = IVORY;
    ctx.fillText(grade, 0, -6);
    ctx.font = sansFont(20, 800);
    ctx.fillText(PRAISE[grade], 0, 50, 140);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
  }

  if (t > 1) {
    button(ctx, debriefButton, 'TO HANGAR', true);
    if (!touch) {
      caps(ctx, 'SPACE OR ENTER', 400, 586, 13, FADED, 3, 700);
    }
  }
}

function pips(
  ctx: Ctx,
  x: number,
  y: number,
  level: number,
  max: number,
  k = 1
) {
  for (let i = 0; i < max; i++) {
    ctx.fillStyle = i < level ? '#8fe6ff' : 'rgba(243, 238, 222, 0.18)';
    ctx.fillRect(x + i * 17 * k, y, 12 * k, 8 * k);
  }
}

/** Bay doors: ribs and a floor line, so it is a place and not a list. */
function bay(ctx: Ctx, height: number): void {
  ctx.strokeStyle = 'rgba(143, 182, 214, 0.12)';
  ctx.lineWidth = 2;
  for (let x = -200; x <= 1000; x += 100) {
    ctx.beginPath();
    ctx.moveTo(400 + (x - 400) * 0.25, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
}

/** The hangar down a phone: the same eight refits on taller cards. */
function drawTallHangar(
  ctx: Ctx,
  w: World,
  selected: number,
  height: number
): void {
  backing(ctx, 0.95, height);
  bay(ctx, height);
  ctx.textBaseline = 'alphabetic';
  ctx.font = displayFont(46, 800);
  ctx.textAlign = 'left';
  ctx.fillStyle = IVORY;
  ctx.fillText('HANGAR', 16, 62);
  ctx.font = sansFont(28, 600);
  ctx.fillStyle = FADED;
  ctx.fillText(`Refit before stage ${w.stage + 1}`, 16, 106);
  ctx.textAlign = 'center';
  ctx.fillText('score', 400, 106);
  ctx.font = monoFont(34, 800);
  ctx.fillStyle = IVORY;
  ctx.fillText(String(w.score), 400, 60);

  ctx.font = monoFont(44, 800);
  ctx.textAlign = 'right';
  ctx.fillStyle = UI.coin;
  ctx.fillText(String(w.wallet), 784, 62);
  coinGlyph(ctx, 762 - ctx.measureText(String(w.wallet)).width, 47, 16);
  ctx.font = sansFont(28, 600);
  ctx.fillStyle = FADED;
  ctx.fillText('salvage to spend', 784, 106);

  const rects = hangarRectsFor(height);
  UPGRADES.forEach((def, i) => {
    const r = rects[i];
    const { price, can } = frame(ctx, w, i, r, selected === i);
    ctx.textAlign = 'left';
    ctx.font = sansFont(29, 800);
    ctx.fillStyle = IVORY;
    ctx.fillText(def.name, r.x + 14, r.y + 36, r.w - 24);
    ctx.font = sansFont(28, 600);
    ctx.fillStyle = FADED;
    ctx.fillText(def.description, r.x + 14, r.y + 72, r.w - 24);
    const foot = r.y + r.h - 14;
    pips(ctx, r.x + 14, foot - 16, w.upgrades[def.id], def.maxLevel, 1.5);
    ctx.textAlign = 'right';
    if (price === null) {
      ctx.font = sansFont(28, 800);
      ctx.fillStyle = '#a9f2d0';
      ctx.fillText('FITTED', r.x + r.w - 14, foot);
    } else {
      ctx.font = monoFont(32, 800);
      ctx.fillStyle = can ? UI.coin : '#8a8478';
      ctx.fillText(String(price), r.x + r.w - 14, foot);
      coinGlyph(
        ctx,
        r.x + r.w - 30 - ctx.measureText(String(price)).width,
        foot - 11,
        11
      );
    }
  });
  button(ctx, rects[LAUNCH], 'LAUNCH', selected === LAUNCH, 40);
}

/** A card's plate and what it costs. */
function frame(
  ctx: Ctx,
  w: World,
  index: number,
  r: Rect,
  on: boolean
): { price: number | null; can: boolean } {
  const price = w.priceOf(index);
  roundRectPath(ctx, r.x, r.y, r.w, r.h, 6);
  ctx.fillStyle = on ? 'rgba(143, 230, 255, 0.16)' : 'rgba(20, 27, 46, 0.92)';
  ctx.fill();
  ctx.strokeStyle = on ? '#8fe6ff' : 'rgba(243, 238, 222, 0.18)';
  ctx.lineWidth = on ? 3 : 1;
  ctx.stroke();
  return { price, can: price !== null && price <= w.wallet };
}

export function drawHangar(
  ctx: Ctx,
  w: World,
  selected: number,
  touch: boolean,
  height: number = VIEW.h
): void {
  if (height > VIEW.h) return drawTallHangar(ctx, w, selected, height);
  backing(ctx, 0.93);
  bay(ctx, VIEW.h);

  ctx.textBaseline = 'alphabetic';
  ctx.font = displayFont(34, 800);
  ctx.textAlign = 'left';
  ctx.fillStyle = IVORY;
  ctx.fillText('HANGAR', 30, 62);
  ctx.font = sansFont(20, 600);
  ctx.fillStyle = FADED;
  ctx.fillText(`Refit before stage ${w.stage + 1}`, 30, 94);
  ctx.textAlign = 'center';
  ctx.fillText('score', 400, 94);
  ctx.font = monoFont(28, 800);
  ctx.fillStyle = IVORY;
  ctx.fillText(String(w.score), 400, 66);

  ctx.font = monoFont(34, 800);
  ctx.textAlign = 'right';
  ctx.fillStyle = UI.coin;
  ctx.fillText(String(w.wallet), 770, 68);
  coinGlyph(ctx, 752 - ctx.measureText(String(w.wallet)).width, 57, 13);
  ctx.font = sansFont(20, 600);
  ctx.fillStyle = FADED;
  ctx.fillText('salvage to spend', 770, 94);

  UPGRADES.forEach((def, i) => {
    const r = hangarRects[i];
    const { price, can } = frame(ctx, w, i, r, selected === i);

    ctx.textAlign = 'left';
    ctx.font = sansFont(21, 800);
    ctx.fillStyle = IVORY;
    ctx.fillText(def.name, r.x + 14, r.y + 30);
    ctx.font = sansFont(20, 600);
    ctx.fillStyle = FADED;
    ctx.fillText(def.description, r.x + 14, r.y + 56, r.w - 110);
    pips(ctx, r.x + 14, r.y + 67, w.upgrades[def.id], def.maxLevel);

    ctx.textAlign = 'right';
    if (price === null) {
      ctx.font = sansFont(20, 800);
      ctx.fillStyle = '#a9f2d0';
      ctx.fillText('FITTED', r.x + r.w - 14, r.y + 56);
    } else {
      ctx.font = monoFont(23, 800);
      ctx.fillStyle = can ? UI.coin : '#8a8478';
      ctx.fillText(String(price), r.x + r.w - 14, r.y + 56);
      coinGlyph(
        ctx,
        r.x + r.w - 26 - ctx.measureText(String(price)).width,
        r.y + 48,
        8
      );
    }
  });

  button(ctx, hangarRects[LAUNCH], 'LAUNCH', selected === LAUNCH);
  if (!touch) {
    ctx.font = sansFont(14, 600);
    ctx.textAlign = 'right';
    ctx.fillStyle = FADED;
    ctx.fillText('Arrows, Space to fit, X to launch', 776, 592);
  }
}

/** The last frame, held under the shell's results. */
export function drawEnd(ctx: Ctx, w: World, height: number = VIEW.h): void {
  const shotDown = w.phase === 'over';
  backing(ctx, 0.66, height);
  const over = shotDown ? 'SHOT DOWN' : 'RUN ENDED';
  const reached =
    w.totals.stagesCleared === 0
      ? `STAGE 1, WAVE ${w.wave + 1}`
      : `REACHED STAGE ${w.stage}`;
  const kills = `${w.totals.kills} CRAFT DESTROYED`;
  const chain = `BEST CHAIN x${w.maxCombo}`;
  if (height > VIEW.h) {
    // the shell shrinks a finished tall picture to about a quarter
    const top = height / 2 - 250;
    rules(ctx, 400, top, 360);
    caps(ctx, reelName(w.stage), 400, top + 74, 44, FADED, 6, 700);
    caps(ctx, over, 400, top + 180, 80);
    caps(ctx, reached, 400, top + 274, 48, IVORY, 3, 700);
    caps(ctx, kills, 400, top + 356, 44, FADED, 2, 600);
    caps(ctx, chain, 400, top + 424, 44, FADED, 2, 600);
    rules(ctx, 400, top + 470, 360);
    return;
  }
  rules(ctx, 400, 156, 250);
  caps(ctx, reelName(w.stage), 400, 196, 20, FADED, 6, 700);
  caps(ctx, over, 400, 250, 46);
  caps(ctx, reached, 400, 300, 26, IVORY, 3, 700);
  caps(ctx, kills, 400, 340, 22, FADED, 2, 600);
  caps(ctx, chain, 400, 372, 22, FADED, 2, 600);
  rules(ctx, 400, 392, 250);
}
