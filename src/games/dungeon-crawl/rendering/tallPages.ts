// The read-through pages on an upright phone: title, quest won, interlude and
// the fall. The same words and buttons as pageScreens, set for the height.

import { blink } from '@/games/shared/fx/comfort';
import { CAUSE_HINTS, CAUSE_LABELS } from '../data/causes';
import { OVERLAY, PALETTE } from '../data/constants';
import { PROGRESSION } from '../data/progression';
import { bar, frame, label, paragraph, wrap } from '../ui/draw';
import type { UiHits } from '../ui/hits';
import { drawIcon } from '../ui/icons';
import { TALL_FOOTER, tallButton, tallFooter, tallScrim, TEXT } from '../ui/tallChoice';
import type { RecapView, VictoryLedger } from './pageScreens';

export function tallTitle(ctx: CanvasRenderingContext2D, hits: UiHits, gameTime: number, still: boolean): void {
  const h = hits.height;
  tallScrim(ctx, hits, 0.84);
  frame(ctx, 24, 40, 752, h - 80, PALETTE.hudBorder, 'rgba(14, 9, 7, 0.9)');
  const mid = h / 2;
  ctx.globalAlpha = still ? 1 : 0.85 + 0.15 * Math.sin(gameTime * 2.2);
  drawIcon(ctx, 'flame', 400, mid - 250, 150, PALETTE.ember);
  drawIcon(ctx, 'flame', 400, mid - 224, 84, PALETTE.emberBright);
  ctx.globalAlpha = 1;
  label(ctx, 'DUNGEON CRAWL', 400, mid - 96, { size: 32, bold: true, align: 'center', color: PALETTE.textDim });
  label(ctx, 'THE EMBER DEPTHS', 400, mid - 26, { size: 62, bold: true, align: 'center', color: PALETTE.emberBright });
  ctx.fillStyle = PALETTE.hudBorder;
  ctx.fillRect(120, mid + 6, 560, 3);
  paragraph(ctx, 'Below the town of Lastlight, the old dark is turning its pages.', 400, mid + 66, 640, {
    size: 32,
    align: 'center',
  });
  label(ctx, 'TAP TO ENTER LASTLIGHT', 400, h - 150, {
    size: 40,
    bold: true,
    align: 'center',
    color: still || blink(Math.sin(gameTime * 3.5)) > -0.4 ? PALETTE.emberBright : '#8a6a2a',
  });
  hits.add(0, 0, 800, h, { kind: 'key', code: 'Space' });
}

export function tallVictory(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  questName: string,
  ledger: VictoryLedger,
  timer: number,
  over: boolean,
): void {
  const h = hits.height;
  ctx.save();
  ctx.globalAlpha = Math.min(1, timer / 0.3);
  tallScrim(ctx, hits, 0.86);
  frame(ctx, 16, 16, 768, h - 32, PALETTE.gold);
  drawIcon(ctx, 'crown', 400, 76, 64, PALETTE.gold);
  label(ctx, 'QUEST COMPLETE', 400, 160, { size: 52, bold: true, align: 'center', color: PALETTE.gold });
  let y = paragraph(ctx, questName, 400, 204, 700, { size: 32, bold: true, align: 'center', maxLines: 2 });

  const rows: Array<[string, string, string?]> = [
    ['GOLD CARRIED OUT', `${ledger.carried}`],
    ['QUEST REWARD', `${ledger.rewardGold}g · ${ledger.rewardXp} XP`],
    ['GOLD BANKED', `${ledger.banked}`, PALETTE.gold],
    ['HERO TREASURY', `${ledger.treasury}`],
  ];
  if (ledger.bankedFinds > 0) rows.push(['FINDS KEPT', `${ledger.bankedFinds}`]);
  if (ledger.dupeGold > 0) rows.push(['DUPLICATES SOLD', `+${ledger.dupeGold}g`]);
  // Spread the ledger down a tall page; close it up on a short one.
  const notes = (ledger.veiledNames.length > 0 ? 80 : 0) + (ledger.curseName ? 80 : 0);
  const pitch = Math.min(64, Math.floor((h - TALL_FOOTER - 20 - notes - (y + 24)) / rows.length));
  y += 24;
  for (const [name, value, color] of rows) {
    label(ctx, name, 48, y + 12, { size: TEXT, color: PALETTE.textDim });
    label(ctx, value, 752, y + 12, { size: 32, bold: true, align: 'right', color: color ?? PALETTE.textWarm });
    ctx.fillStyle = 'rgba(255, 201, 77, 0.12)';
    ctx.fillRect(48, y + 24, 704, 2);
    y += pitch;
  }
  if (ledger.veiledNames.length > 0) {
    y = paragraph(ctx, `THE VEILS LIFT: ${ledger.veiledNames.join(', ')}`, 48, y + 16, 704, {
      size: TEXT,
      maxLines: 2,
    });
  }
  if (ledger.curseName) {
    paragraph(ctx, `${ledger.curseName} clings. The temple can lift it.`, 48, y + 12, 704, {
      size: TEXT,
      color: '#ff8a8a',
      maxLines: 2,
    });
  }
  if (!over && timer > 1.0) tallFooter(ctx, hits, [{ text: 'TO LASTLIGHT', code: 'Space', primary: true }]);
  ctx.restore();
}

export function tallInterlude(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  view: { sagaName: string; title: string; text: string },
  timer: number,
  over: boolean,
): void {
  const h = hits.height;
  ctx.save();
  ctx.globalAlpha = Math.min(1, timer / 0.3);
  tallScrim(ctx, hits, 0.92);
  frame(ctx, 16, 16, 768, h - 32);
  // The tale sits in the middle of the height there is to spare.
  const body = wrap(ctx, view.text, 700, 32).length * 42;
  const top = Math.max(90, Math.round((h - TALL_FOOTER - 140 - body) / 2));
  label(ctx, view.sagaName, 400, top, { size: TEXT, bold: true, align: 'center', color: PALETTE.textDim });
  const y = paragraph(ctx, view.title, 400, top + 54, 700, {
    size: 40,
    bold: true,
    align: 'center',
    color: PALETTE.emberBright,
    maxLines: 2,
  });
  const room = Math.floor((h - TALL_FOOTER - 20 - (y + 30)) / 42) + 1;
  paragraph(ctx, view.text, 400, y + 30, 700, { size: 32, align: 'center', maxLines: room });
  if (!over && timer > OVERLAY.INTERLUDE_LOCKOUT) {
    tallFooter(ctx, hits, [{ text: 'CONTINUE', code: 'Space', primary: true }]);
  }
  ctx.restore();
}

export function tallRecap(ctx: CanvasRenderingContext2D, hits: UiHits, recap: RecapView): void {
  const { stats } = recap;
  const h = hits.height;
  ctx.save();
  ctx.globalAlpha = Math.min(1, recap.timer / 0.35);
  tallScrim(ctx, hits, 0.88);
  frame(ctx, 16, 16, 768, h - 32, '#8a2a2a');
  label(ctx, 'YOU HAVE FALLEN', 400, 84, { size: 54, bold: true, align: 'center', color: '#ff5a5a' });
  label(ctx, CAUSE_LABELS[stats.cause], 400, 130, { size: 32, bold: true, align: 'center' });
  let y = paragraph(ctx, CAUSE_HINTS[stats.cause], 400, 170, 700, {
    size: TEXT,
    align: 'center',
    color: PALETTE.textDim,
    maxLines: 2,
  });
  const fate: Array<[string, string]> = recap.retired
    ? [['HERO RETIRED. The class awaits a new legend.', PALETTE.emberBright]]
    : recap.hasHero
      ? [
          ['KEPT: level, XP, training, spells, treasury, gear, stash', PALETTE.emberBright],
          ['LOST: gold carried, relics and finds from this run', '#ff8a8a'],
        ]
      : [];
  for (const [text, color] of fate) {
    y = paragraph(ctx, text, 400, y + 6, 700, { size: TEXT, align: 'center', color, maxLines: 2 });
  }

  const cells: Array<[string, string]> = [
    ['DEPTH', `FLOOR ${stats.depth}`],
    ['SLAIN', `${stats.kills}`],
    ['XP EARNED', `${recap.sessionXp}`],
    ['GOLD', `${stats.gold}`],
    ['GUARDIANS', `${stats.bosses}`],
    ['RELICS', `${stats.relics}`],
    ['BEST COMBO', `x${stats.maxCombo}`],
    ['FINAL SCORE', `${recap.score}`],
  ];
  const notes: Array<[string, string]> = [];
  if (stats.itemsLost > 0) notes.push([`Finds lost to the deep: ${stats.itemsLost}`, '#ff8a8a']);
  if (stats.curseName) notes.push([`${stats.curseName} clings. Seek the temple.`, '#ff8a8a']);
  if (stats.veiledNames.length > 0) notes.push([`The veils lift: ${stats.veiledNames.join(', ')}`, PALETTE.textWarm]);

  // Two to a line with the value under its name, so neither is cramped.
  const floor = h - TALL_FOOTER - 16;
  const pitch = Math.max(66, Math.min(128, Math.floor((floor - y - 20 - notes.length * 36) / 4)));
  y += 24;
  cells.forEach(([name, value], i) => {
    const x = 220 + (i % 2) * 360;
    const row = y + Math.floor(i / 2) * pitch;
    label(ctx, name, x, row + 6, { size: TEXT, align: 'center', color: PALETTE.textDim });
    label(ctx, value, x, row + 40, {
      size: 34,
      bold: true,
      align: 'center',
      color: name === 'FINAL SCORE' ? PALETTE.emberBright : PALETTE.textWarm,
    });
  });
  y += 4 * pitch + 14;
  for (const [text, color] of notes) {
    if (y > floor) break;
    const [line] = wrap(ctx, text, 720, TEXT, false, 1);
    label(ctx, line, 400, y, { size: TEXT, align: 'center', color });
    y += 36;
  }

  if (!recap.over && recap.timer > OVERLAY.RECAP_INPUT_LOCKOUT) {
    const canRetire = !recap.retired && recap.hasHero;
    const top = h - TALL_FOOTER;
    if (canRetire) {
      tallButton(ctx, hits, 24, top, 372, 'HOLD TO RETIRE', { kind: 'hold', code: 'KeyR' });
      tallButton(ctx, hits, 404, top, 372, 'CONTINUE', { kind: 'key', code: 'Space' }, true);
      const frac = recap.retireHold / PROGRESSION.RETIRE_HOLD_SECONDS;
      // Above the button, where the holding thumb does not cover it.
      if (frac > 0) bar(ctx, 24, top - 16, 372, 12, frac, PALETTE.blood);
    } else {
      tallButton(ctx, hits, 24, top, 752, 'CONTINUE', { kind: 'key', code: 'Space' }, true);
    }
  }
  ctx.restore();
}
