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
import { debriefButton, hangarRects, LAUNCH, type Rect } from '../ui/menu';
import { reelName } from './hud';
import { caps, FADED, IVORY, rules } from './type';

type Ctx = CanvasRenderingContext2D;

const PRAISE: Record<Grade, string> = {
  S: 'DECORATED',
  A: 'OUTSTANDING',
  B: 'WELL FLOWN',
  C: 'SOLID',
  D: 'STILL FLYING',
};

function backing(ctx: Ctx, alpha: number): void {
  ctx.fillStyle = `rgba(7, 8, 18, ${alpha})`;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function button(ctx: Ctx, r: Rect, label: string, on: boolean): void {
  roundRectPath(ctx, r.x, r.y, r.w, r.h, 4);
  ctx.fillStyle = on ? IVORY : 'rgba(243, 238, 222, 0.1)';
  ctx.fill();
  ctx.strokeStyle = IVORY;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = displayFont(22, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = on ? '#10131f' : IVORY;
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

export function drawDebrief(
  ctx: Ctx,
  w: World,
  grade: Grade,
  t: number,
  touch: boolean
): void {
  backing(ctx, Math.min(0.86, t * 2));
  rules(ctx, 400, 36, 300);
  caps(ctx, `${reelName(w.stage)} COMPLETE`, 400, 74, 20, FADED, 6, 700);
  caps(ctx, stageFor(w.stage).name.toUpperCase(), 400, 116, 34);
  rules(ctx, 400, 134, 300);

  const s = w.stats;
  const rows: Array<[string, string]> = [
    ['Craft destroyed', String(s.kills)],
    ['Squadrons wiped out', String(s.groupClears)],
    ['Salvage', String(s.salvage)],
    ['Best chain', `x${s.maxCombo}`],
    ['Hits taken', String(s.damageTaken)],
    ['Flagship time', `${Math.round(s.bossTime)}s`],
  ];
  rows.forEach(([label, value], i) => {
    const shown = t - 0.2 - i * 0.14;
    if (shown <= 0) return;
    const y = 196 + i * 44;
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

function pips(ctx: Ctx, x: number, y: number, level: number, max: number) {
  for (let i = 0; i < max; i++) {
    ctx.fillStyle = i < level ? '#8fe6ff' : 'rgba(243, 238, 222, 0.18)';
    ctx.fillRect(x + i * 17, y, 12, 8);
  }
}

export function drawHangar(
  ctx: Ctx,
  w: World,
  selected: number,
  touch: boolean
): void {
  backing(ctx, 0.93);
  // bay doors: ribs and a floor line, so it is a place and not a list
  ctx.strokeStyle = 'rgba(143, 182, 214, 0.12)';
  ctx.lineWidth = 2;
  for (let x = -200; x <= 1000; x += 100) {
    ctx.beginPath();
    ctx.moveTo(400 + (x - 400) * 0.25, 0);
    ctx.lineTo(x, VIEW.h);
    ctx.stroke();
  }

  ctx.textBaseline = 'alphabetic';
  ctx.font = displayFont(34, 800);
  ctx.textAlign = 'left';
  ctx.fillStyle = IVORY;
  ctx.fillText('HANGAR', 30, 62);
  ctx.font = sansFont(20, 600);
  ctx.fillStyle = FADED;
  ctx.fillText(`Refit before stage ${w.stage + 1}`, 30, 94);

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
    const on = selected === i;
    const price = w.priceOf(i);
    const can = price !== null && price <= w.wallet;
    roundRectPath(ctx, r.x, r.y, r.w, r.h, 6);
    ctx.fillStyle = on ? 'rgba(143, 230, 255, 0.16)' : 'rgba(20, 27, 46, 0.92)';
    ctx.fill();
    ctx.strokeStyle = on ? '#8fe6ff' : 'rgba(243, 238, 222, 0.18)';
    ctx.lineWidth = on ? 3 : 1;
    ctx.stroke();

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
export function drawEnd(ctx: Ctx, w: World): void {
  const shotDown = w.phase === 'over';
  backing(ctx, 0.66);
  rules(ctx, 400, 156, 250);
  caps(ctx, reelName(w.stage), 400, 196, 20, FADED, 6, 700);
  caps(ctx, shotDown ? 'SHOT DOWN' : 'RUN ENDED', 400, 250, 46);
  const reached =
    w.totals.stagesCleared === 0
      ? `STAGE 1, WAVE ${w.wave + 1}`
      : `REACHED STAGE ${w.stage}`;
  caps(ctx, reached, 400, 300, 26, IVORY, 3, 700);
  caps(ctx, `${w.totals.kills} CRAFT DESTROYED`, 400, 340, 22, FADED, 2, 600);
  caps(ctx, `BEST CHAIN x${w.maxCombo}`, 400, 372, 22, FADED, 2, 600);
  rules(ctx, 400, 392, 250);
}
