// The run report on a phone: the same plate with six tiles instead of eight,
// every word 20 logical px or more.

import {
  UI,
  displayFont,
  ease,
  monoFont,
  sansFont,
} from '@/games/shared/hud/canvasUi';
import { plate } from './icons';
import type { Grade, RecapView, RunStats } from './RecapRenderer';

const X = 70;
const Y = 70;
const W = 660;
const H = 478;

/** `tip` broken onto as few lines as fit `width` in the current font. */
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number
): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function renderCompactRecap(
  ctx: CanvasRenderingContext2D,
  s: RunStats,
  grade: Grade,
  tip: string,
  accent: string,
  time: number,
  hold: number,
  view: RecapView,
  settled: boolean
): void {
  const drop = view.still ? 1 : ease.outCubic(time / 0.3);
  const y = Y - 26 * (1 - drop);

  ctx.save();
  ctx.globalAlpha = Math.min(1, time / 0.2);
  // With no prompt to hold, the frozen plate ends under the tip.
  plate(ctx, X, y, W, settled ? H - 58 : H, {
    strip: accent,
    cut: 14,
    fill: 'rgba(6, 9, 18, 0.96)',
  });
  ctx.textBaseline = 'alphabetic';

  ctx.textAlign = 'left';
  ctx.font = sansFont(22, 800);
  ctx.fillStyle = UI.inkMuted;
  ctx.fillText('RUN REPORT', X + 28, y + 40);

  const count = Math.floor(s.score * ease.outCubic((time - 0.15) / 0.8));
  ctx.font = displayFont(58, 800);
  ctx.fillStyle = UI.ink;
  ctx.fillText(String(Math.max(0, count)), X + 26, y + 104);
  ctx.font = monoFont(24, 700);
  ctx.fillStyle = s.newBest ? accent : UI.inkMuted;
  ctx.fillText(
    s.newBest ? 'NEW BEST' : `BEST ${Math.max(s.best, s.score)}`,
    X + 28,
    y + 140
  );

  const gx = X + W - 130;
  plate(ctx, gx, y + 28, 102, 108, {
    cut: 12,
    fill: 'rgba(255, 255, 255, 0.04)',
    border: accent,
  });
  ctx.textAlign = 'center';
  ctx.font = displayFont(64, 900);
  ctx.fillStyle = accent;
  ctx.fillText(grade.letter, gx + 51, y + 104);

  const tiles: Array<[string, string]> = [
    ['SURVIVED', `${s.survival.toFixed(1)}s`],
    ['CLOSE PASSES', String(s.nearMisses)],
    ['ZONE', `${s.zone + 1} / 4`],
    ['COINS', String(s.coins)],
    ['GEMS', String(s.gems)],
    ['FEVER', s.maxFeverName],
  ];
  const gap = 10;
  const tw = (W - 52 - gap * 2) / 3;
  tiles.forEach(([label, value], i) => {
    const tx = X + 26 + (i % 3) * (tw + gap);
    const ty = y + 160 + Math.floor(i / 3) * 88;
    plate(ctx, tx, ty, tw, 78, {
      cut: 7,
      fill: 'rgba(255, 255, 255, 0.04)',
    });
    ctx.textAlign = 'left';
    ctx.font = displayFont(28, 700);
    ctx.fillStyle = UI.ink;
    ctx.fillText(value, tx + 14, ty + 40);
    ctx.font = sansFont(20, 700);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText(label, tx + 14, ty + 66);
  });

  ctx.textAlign = 'center';
  ctx.font = sansFont(21, 600);
  ctx.fillStyle = UI.ink;
  wrap(ctx, tip, W - 60)
    .slice(0, 2)
    .forEach((line, i) => ctx.fillText(line, X + W / 2, y + 366 + i * 28));

  // Under the run summary the report is a picture: nothing to continue.
  if (settled) {
    ctx.restore();
    return;
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.fillRect(X + 26, y + H - 60, W - 52, 4);
  ctx.fillStyle = accent;
  ctx.fillRect(X + 26, y + H - 60, (W - 52) * Math.max(0, 1 - hold), 4);
  ctx.font = sansFont(26, 800);
  ctx.fillStyle = UI.ink;
  ctx.fillText(
    view.touch ? 'TAP TO CONTINUE' : 'PRESS A KEY TO CONTINUE',
    X + W / 2,
    y + H - 20
  );
  ctx.restore();
}

/** The report on the upright cabinet: larger, two tiles to a row. */
export function renderTallRecap(
  ctx: CanvasRenderingContext2D,
  s: RunStats,
  grade: Grade,
  tip: string,
  accent: string,
  time: number,
  hold: number,
  view: RecapView,
  settled: boolean,
  height: number
): void {
  const x = 20;
  const w = 760;
  const h = 930;
  const drop = view.still ? 1 : ease.outCubic(time / 0.3);
  const y = Math.round((height - h) / 2) - 26 * (1 - drop);

  ctx.save();
  ctx.globalAlpha = Math.min(1, time / 0.2);
  plate(ctx, x, y, w, settled ? h - 110 : h, {
    strip: accent,
    cut: 18,
    fill: 'rgba(6, 9, 18, 0.96)',
  });
  ctx.textBaseline = 'alphabetic';

  ctx.textAlign = 'left';
  ctx.font = sansFont(42, 800);
  ctx.fillStyle = UI.inkMuted;
  ctx.fillText('RUN REPORT', x + 36, y + 66);
  const count = Math.floor(s.score * ease.outCubic((time - 0.15) / 0.8));
  ctx.font = displayFont(100, 800);
  ctx.fillStyle = UI.ink;
  ctx.fillText(String(Math.max(0, count)), x + 32, y + 176, 500);
  ctx.font = monoFont(42, 700);
  ctx.fillStyle = s.newBest ? accent : UI.inkMuted;
  ctx.fillText(
    s.newBest ? 'NEW BEST' : `BEST ${Math.max(s.best, s.score)}`,
    x + 36,
    y + 240
  );

  const gx = x + w - 206;
  plate(ctx, gx, y + 40, 170, 200, {
    cut: 16,
    fill: 'rgba(255, 255, 255, 0.04)',
    border: accent,
  });
  ctx.textAlign = 'center';
  ctx.font = displayFont(116, 900);
  ctx.fillStyle = accent;
  ctx.fillText(grade.letter, gx + 85, y + 182);

  const tiles: Array<[string, string]> = [
    ['SURVIVED', `${s.survival.toFixed(1)}s`],
    ['CLOSE PASSES', String(s.nearMisses)],
    ['ZONE', `${s.zone + 1} / 4`],
    ['COINS', String(s.coins)],
    ['GEMS', String(s.gems)],
    ['FEVER', s.maxFeverName],
  ];
  const gap = 16;
  const tw = (w - 64 - gap) / 2;
  tiles.forEach(([label, value], i) => {
    const tx = x + 32 + (i % 2) * (tw + gap);
    const ty = y + 274 + Math.floor(i / 2) * 136;
    plate(ctx, tx, ty, tw, 120, {
      cut: 10,
      fill: 'rgba(255, 255, 255, 0.04)',
    });
    ctx.textAlign = 'left';
    ctx.font = displayFont(48, 700);
    ctx.fillStyle = UI.ink;
    ctx.fillText(value, tx + 20, ty + 60, tw - 40);
    ctx.font = sansFont(42, 700);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText(label, tx + 20, ty + 102, tw - 28);
  });

  ctx.textAlign = 'center';
  ctx.font = sansFont(42, 600);
  ctx.fillStyle = UI.ink;
  wrap(ctx, tip, w - 56)
    .slice(0, 2)
    .forEach((line, i) => ctx.fillText(line, x + w / 2, y + 724 + i * 50));

  if (settled) {
    ctx.restore();
    return;
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.fillRect(x + 32, y + h - 100, w - 64, 6);
  ctx.fillStyle = accent;
  ctx.fillRect(x + 32, y + h - 100, (w - 64) * Math.max(0, 1 - hold), 6);
  ctx.font = sansFont(40, 800);
  ctx.fillStyle = UI.ink;
  ctx.fillText(
    view.touch ? 'TAP TO CONTINUE' : 'PRESS A KEY TO CONTINUE',
    x + w / 2,
    y + h - 34
  );
  ctx.restore();
}
