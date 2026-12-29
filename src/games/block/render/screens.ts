// Mode select, the get-ready beat and the end-of-run card.

import {
  displayFont,
  roundRectPath,
  sansFont,
  withAlpha,
} from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { MODE_IDS, MODES, type ModeId } from '../logic/modes';
import { KINDS } from '../logic/pieces';
import type { BlockSave } from '../state/save';
import { bestLine, plaque } from './hud';
import { INK, MOODS, MUTED, WELL } from './theme';
import type { Tiles } from './tiles';

type Ctx = CanvasRenderingContext2D;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const inRect = (p: { x: number; y: number }, r: Rect): boolean =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

export const MODE_CARDS: Rect[] = MODE_IDS.map((_, i) => ({
  x: i % 2 ? 408 : 72,
  y: i < 2 ? 190 : 350,
  w: 320,
  h: 144,
}));

/** Upright: one large card per row, sized to the height there is. */
export function tallCards(height: number): Rect[] {
  const scale = tallCardScale(height);
  const w = 360 * scale;
  const h = 126 * scale;
  return MODE_IDS.map((_, i) => ({
    x: (800 - w) / 2,
    y: 220 + i * (h + 12 * scale),
    w,
    h,
  }));
}

const tallCardScale = (height: number): number =>
  Math.min(2, (height - 320) / (4 * 126 + 3 * 12));

export const CHANGE_MODE: Rect = {
  x: WELL.x + 40,
  y: 372,
  w: WELL.w - 80,
  h: 52,
};

const CARD_COLOR: Record<ModeId, string> = {
  climb: '#ff9472',
  dash: '#6fbaff',
  sprint: '#62e59c',
  daily: '#d39bff',
};

/** Small drawn marks: stairs, hourglass, flag and sunrise. */
function icon(
  ctx: Ctx,
  mode: ModeId,
  x: number,
  y: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (mode === 'climb') {
    ctx.moveTo(-18, 16);
    ctx.lineTo(-6, 16);
    ctx.lineTo(-6, 4);
    ctx.lineTo(6, 4);
    ctx.lineTo(6, -8);
    ctx.lineTo(18, -8);
    ctx.lineTo(18, -18);
  } else if (mode === 'dash') {
    ctx.moveTo(-12, -17);
    ctx.lineTo(12, -17);
    ctx.lineTo(-12, 17);
    ctx.lineTo(12, 17);
    ctx.closePath();
  } else if (mode === 'sprint') {
    ctx.moveTo(-12, 18);
    ctx.lineTo(-12, -18);
    ctx.lineTo(16, -10);
    ctx.lineTo(-12, -2);
  } else {
    ctx.arc(0, 8, 10, Math.PI, 0);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i / 4) * Math.PI;
      ctx.moveTo(Math.cos(a) * 15, 8 + Math.sin(a) * 15);
      ctx.lineTo(Math.cos(a) * 20, 8 + Math.sin(a) * 20);
    }
    ctx.moveTo(-20, 14);
    ctx.lineTo(20, 14);
  }
  ctx.stroke();
  ctx.restore();
}

/** Loose panes drifting down behind the menu. */
function drift(ctx: Ctx, tiles: Tiles, time: number, height: number): void {
  const t = getPlayerSettings().reducedMotion ? 0 : time;
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 12; i++) {
    const kind = KINDS[i % KINDS.length];
    const x = 34 + ((i * 197) % 736);
    const y = ((i * 131 + t * (22 + (i % 4) * 9)) % (height + 120)) - 60;
    tiles.piece(ctx, kind, x, y, 18 + (i % 3) * 5);
  }
  ctx.globalAlpha = 1;
}

export interface MenuModel {
  selected: number;
  save: BlockSave;
  today: number;
  touch: boolean;
  time: number;
  /** 600 for the 4:3 cabinet, more for the upright one. */
  height: number;
}

function card(
  ctx: Ctx,
  id: ModeId,
  r: Rect,
  scale: number,
  on: boolean,
  model: MenuModel
): void {
  const color = CARD_COLOR[id];
  const w = r.w / scale;
  const h = r.h / scale;
  ctx.save();
  ctx.translate(r.x, r.y - (on ? 4 : 0));
  ctx.scale(scale, scale);
  plaque(ctx, 0, 0, w, h, on ? color : undefined);
  if (on) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    roundRectPath(ctx, 0, 0, w, h, 12);
    ctx.stroke();
    ctx.fillStyle = withAlpha(color, 0.12);
    ctx.fill();
  }
  icon(ctx, id, 42, 54, color);
  ctx.textAlign = 'left';
  ctx.font = displayFont(28, 800);
  ctx.fillStyle = INK;
  ctx.fillText(MODES[id].name, 82, 46);
  ctx.font = sansFont(19, 600);
  ctx.fillStyle = MUTED;
  ctx.fillText(MODES[id].blurb, 82, 76, w - 94);
  ctx.fillStyle = color;
  ctx.font = sansFont(18, 700);
  ctx.fillText(
    `${id === 'daily' ? "Today's best" : 'Best'}  ${bestLine(id, model.save, model.today)}`,
    22,
    h - 22
  );
  ctx.restore();
}

export function drawMenu(ctx: Ctx, tiles: Tiles, model: MenuModel): void {
  const tall = model.height > 600;
  drift(ctx, tiles, model.time, model.height);
  const titleY = tall ? 130 : 104;
  ctx.textAlign = 'center';
  ctx.font = displayFont(tall ? 74 : 58, 800);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(8, 5, 14, 0.8)';
  ctx.strokeText('BLOCK PUZZLE', 400, titleY, 760);
  const glass = ctx.createLinearGradient(0, titleY - 48, 0, titleY + 8);
  glass.addColorStop(0, '#ffffff');
  glass.addColorStop(0.55, '#ffd5c8');
  glass.addColorStop(1, '#ff9472');
  ctx.fillStyle = glass;
  ctx.fillText('BLOCK PUZZLE', 400, titleY, 760);
  ['I', 'T', 'O', 'S', 'Z', 'J', 'L'].forEach((_, i) => {
    tiles.draw(ctx, KINDS[i], 309 + i * 26, titleY + 24, 24);
  });

  const cards = tall ? tallCards(model.height) : MODE_CARDS;
  const scale = tall ? tallCardScale(model.height) : 1;
  MODE_IDS.forEach((id, i) => {
    card(ctx, id, cards[i], scale, i === model.selected, model);
  });

  ctx.textAlign = 'center';
  ctx.font = sansFont(tall ? 34 : 20, 700);
  ctx.fillStyle = INK;
  const last = cards[cards.length - 1];
  ctx.fillText(
    model.touch ? 'Tap a card to play' : 'Arrows choose   Space plays',
    400,
    tall ? last.y + last.h + 56 : 548
  );
  ctx.textAlign = 'left';
}

export function drawReady(
  ctx: Ctx,
  mode: ModeId,
  countdown: number,
  touch: boolean
): void {
  const cx = WELL.x + WELL.w / 2;
  ctx.textAlign = 'center';
  ctx.font = displayFont(36, 800);
  ctx.fillStyle = CARD_COLOR[mode];
  ctx.fillText(MODES[mode].name, cx, 232);
  ctx.font = sansFont(18, 600);
  ctx.fillStyle = INK;
  ctx.fillText(MODES[mode].blurb, cx, 264, WELL.w - 20);
  ctx.font = displayFont(30, 700);
  ctx.fillText(countdown > 0.35 ? 'READY' : 'GO', cx, 328);
  plaque(ctx, CHANGE_MODE.x, CHANGE_MODE.y, CHANGE_MODE.w, CHANGE_MODE.h);
  ctx.font = sansFont(18, 700);
  ctx.fillStyle = INK;
  ctx.fillText(
    touch ? 'Change mode' : 'M  change mode',
    cx,
    CHANGE_MODE.y + 33
  );
  ctx.textAlign = 'left';
}

export interface Summary {
  title: string;
  color: string;
  stats: [label: string, value: string][];
  next: string;
}

/** Sits in the top of the frame; the shell's results card docks below it. */
export function drawSummary(ctx: Ctx, summary: Summary, height = 600): void {
  ctx.fillStyle = 'rgba(5, 3, 10, 0.4)';
  ctx.fillRect(0, 0, 800, height);
  ctx.save();
  if (height > 600) {
    // The same card, grown to the width of an upright screen.
    ctx.translate(400 - 400 * 1.42, 0);
    ctx.scale(1.42, 1.42);
  }
  const rows = Math.ceil(summary.stats.length / 3);
  const h = 140 + rows * 66;
  plaque(ctx, 130, 44, 540, h, summary.color);
  ctx.textAlign = 'center';
  ctx.font = displayFont(36, 800);
  ctx.fillStyle = summary.color;
  ctx.fillText(summary.title, 400, 100, 500);
  summary.stats.forEach(([name, value], i) => {
    const x = 220 + (i % 3) * 180;
    const y = 138 + Math.floor(i / 3) * 66;
    ctx.font = sansFont(19, 700);
    ctx.fillStyle = MUTED;
    ctx.fillText(name, x, y);
    ctx.font = displayFont(28, 700);
    ctx.fillStyle = INK;
    ctx.fillText(value, x, y + 32, 165);
  });
  ctx.font = sansFont(19, 700);
  ctx.fillStyle = MOODS[0].lamp;
  ctx.fillText(summary.next, 400, 44 + h - 22, 510);
  ctx.textAlign = 'left';
  ctx.restore();
}
