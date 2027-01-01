// Pages that are read rather than browsed: the title, a won quest, a saga's
// interlude and the fall.

import { blink } from '@/games/shared/fx/comfort';
import { CAUSE_HINTS, CAUSE_LABELS } from '../data/causes';
import { OVERLAY, PALETTE } from '../data/constants';
import { PROGRESSION } from '../data/progression';
import type { DeathCause } from '../systems/Combat';
import { bar, button, frame, label, paragraph, scrim } from '../ui/draw';
import type { UiHits } from '../ui/hits';
import { drawIcon } from '../ui/icons';
import { tallInterlude, tallRecap, tallTitle, tallVictory } from './tallPages';

/** Frozen at death; the recap assembles its rows from it. */
export interface RecapStats {
  cause: DeathCause;
  depth: number;
  kills: number;
  gold: number;
  bosses: number;
  relics: number;
  maxCombo: number;
  timeMs: number;
  /** Run finds that died unbanked. */
  itemsLost: number;
  /** Death lifts every veil; a clinging curse is named. */
  veiledNames: string[];
  curseName: string | null;
}

export interface RecapView {
  stats: RecapStats;
  sessionXp: number;
  score: number;
  timer: number;
  retired: boolean;
  hasHero: boolean;
  retireHold: number;
  /** The run has ended: the page stays up with nothing left to press. */
  over?: boolean;
}

/** What a victory banked; the ledger rows are built from it. */
export interface VictoryLedger {
  carried: number;
  rewardGold: number;
  rewardXp: number;
  banked: number;
  treasury: number;
  bankedFinds: number;
  dupeGold: number;
  veiledNames: string[];
  curseName: string | null;
}

export function renderTitle(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  gameTime: number,
  still: boolean,
): void {
  if (hits.tall) return tallTitle(ctx, hits, gameTime, still);
  scrim(ctx, 0.84);
  frame(ctx, 56, 70, 688, 460, PALETTE.hudBorder, 'rgba(14, 9, 7, 0.9)');
  const breathe = still ? 1 : 0.85 + 0.15 * Math.sin(gameTime * 2.2);

  ctx.globalAlpha = breathe;
  drawIcon(ctx, 'flame', 400, 132, 68, PALETTE.ember);
  drawIcon(ctx, 'flame', 400, 144, 38, PALETTE.emberBright);
  ctx.globalAlpha = 1;
  label(ctx, 'DUNGEON CRAWL', 400, 204, { bold: true, align: 'center', color: PALETTE.textDim });
  label(ctx, 'THE EMBER DEPTHS', 400, 262, { size: 56, bold: true, align: 'center', color: PALETTE.emberBright });
  ctx.fillStyle = PALETTE.hudBorder;
  ctx.fillRect(180, 284, 440, 2);
  paragraph(ctx, 'Below the town of Lastlight, the old dark is turning its pages.', 400, 326, 560, {
    size: 22,
    align: 'center',
  });

  label(ctx, hits.touch ? 'TAP TO ENTER LASTLIGHT' : 'PRESS SPACE TO ENTER LASTLIGHT', 400, 430, {
    size: 26,
    bold: true,
    align: 'center',
    color: still || blink(Math.sin(gameTime * 3.5)) > -0.4 ? PALETTE.emberBright : '#8a6a2a',
  });
  if (!hits.touch) {
    label(ctx, 'move WASD · sword SPACE · dagger X · dash SHIFT', 400, 478, {
      size: 20,
      align: 'center',
      color: PALETTE.textDim,
    });
    label(ctx, 'ability Q · spell V · use E · pack I · sheet TAB', 400, 504, {
      size: 20,
      align: 'center',
      color: PALETTE.textDim,
    });
  }
  hits.add(0, 0, 800, 600, { kind: 'key', code: 'Space' });
}

function ledgerRow(
  ctx: CanvasRenderingContext2D,
  name: string,
  value: string,
  y: number,
  color: string = PALETTE.textWarm,
): number {
  label(ctx, name, 130, y, { color: PALETTE.textDim });
  label(ctx, value, 670, y, { size: 22, bold: true, align: 'right', color });
  ctx.fillStyle = 'rgba(255, 201, 77, 0.12)';
  ctx.fillRect(130, y + 10, 540, 1);
  return y + 36;
}

function continueButton(ctx: CanvasRenderingContext2D, hits: UiHits, x: number, y: number, text: string): void {
  button(ctx, hits, x, y, 260, 56, text, { kind: 'key', code: 'Space' }, true);
}

export function renderVictory(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  questName: string,
  ledger: VictoryLedger,
  timer: number,
  over = false,
): void {
  if (hits.tall) return tallVictory(ctx, hits, questName, ledger, timer, over);
  ctx.save();
  ctx.globalAlpha = Math.min(1, timer / 0.3);
  scrim(ctx, 0.86);
  frame(ctx, 90, 28, 620, 544, PALETTE.gold);
  drawIcon(ctx, 'crown', 400, 68, 40, PALETTE.gold);
  label(ctx, 'QUEST COMPLETE', 400, 130, { size: 42, bold: true, align: 'center', color: PALETTE.gold });
  label(ctx, questName, 400, 166, { size: 22, bold: true, align: 'center' });

  let y = 220;
  y = ledgerRow(ctx, 'GOLD CARRIED OUT', `${ledger.carried}`, y);
  y = ledgerRow(ctx, 'QUEST REWARD', `${ledger.rewardGold}g · ${ledger.rewardXp} XP`, y);
  y = ledgerRow(ctx, 'GOLD BANKED', `${ledger.banked}`, y, PALETTE.gold);
  y = ledgerRow(ctx, 'HERO TREASURY', `${ledger.treasury}`, y);
  if (ledger.bankedFinds > 0) y = ledgerRow(ctx, 'FINDS KEPT', `${ledger.bankedFinds}`, y);
  if (ledger.dupeGold > 0) y = ledgerRow(ctx, 'DUPLICATES SOLD', `+${ledger.dupeGold}g`, y);
  if (ledger.veiledNames.length > 0) {
    y = paragraph(ctx, `THE VEILS LIFT: ${ledger.veiledNames.join(', ')}`, 130, y, 540, {
      size: 20,
      maxLines: 2,
    });
  }
  if (ledger.curseName) {
    paragraph(ctx, `${ledger.curseName} clings. The temple can lift it.`, 130, y + 4, 540, {
      size: 20,
      color: '#ff8a8a',
      maxLines: 2,
    });
  }
  if (!over && timer > 1.0) continueButton(ctx, hits, 270, 500, 'TO LASTLIGHT');
  ctx.restore();
}

export function renderInterlude(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  view: { sagaName: string; title: string; text: string },
  timer: number,
  over = false,
): void {
  if (hits.tall) return tallInterlude(ctx, hits, view, timer, over);
  ctx.save();
  ctx.globalAlpha = Math.min(1, timer / 0.3);
  scrim(ctx, 0.92);
  frame(ctx, 90, 70, 620, 460);
  label(ctx, view.sagaName, 400, 124, { bold: true, align: 'center', color: PALETTE.textDim });
  paragraph(ctx, view.title, 400, 166, 560, {
    size: 26,
    bold: true,
    align: 'center',
    color: PALETTE.emberBright,
    maxLines: 2,
  });
  paragraph(ctx, view.text, 400, 236, 540, { size: 22, align: 'center', maxLines: 8 });
  if (!over && timer > OVERLAY.INTERLUDE_LOCKOUT) continueButton(ctx, hits, 270, 454, 'CONTINUE');
  ctx.restore();
}

export function renderRecap(ctx: CanvasRenderingContext2D, hits: UiHits, recap: RecapView): void {
  if (hits.tall) return tallRecap(ctx, hits, recap);
  const { stats } = recap;
  ctx.save();
  ctx.globalAlpha = Math.min(1, recap.timer / 0.35);
  scrim(ctx, 0.88);
  frame(ctx, 40, 20, 720, 560, '#8a2a2a');
  label(ctx, 'YOU HAVE FALLEN', 400, 78, { size: 44, bold: true, align: 'center', color: '#ff5a5a' });
  label(ctx, CAUSE_LABELS[stats.cause], 400, 114, { size: 22, bold: true, align: 'center' });
  let y = paragraph(ctx, CAUSE_HINTS[stats.cause], 400, 146, 640, {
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
  fate.forEach(([text, color], i) => label(ctx, text, 400, y + 6 + i * 24, { align: 'center', color }));
  y += 62;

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
  cells.forEach(([name, value], i) => {
    const x = 80 + (i % 2) * 340;
    const row = y + Math.floor(i / 2) * 34;
    label(ctx, name, x, row, { color: PALETTE.textDim });
    label(ctx, value, x + 300, row, {
      size: 22,
      bold: true,
      align: 'right',
      color: name === 'FINAL SCORE' ? PALETTE.emberBright : PALETTE.textWarm,
    });
  });
  y += 4 * 34 + 6;

  const notes: Array<[string, string]> = [];
  if (stats.itemsLost > 0) notes.push([`Finds lost to the deep: ${stats.itemsLost}`, '#ff8a8a']);
  if (stats.curseName) notes.push([`${stats.curseName} clings. Seek the temple.`, '#ff8a8a']);
  if (stats.veiledNames.length > 0) notes.push([`The veils lift: ${stats.veiledNames.join(', ')}`, PALETTE.textWarm]);
  for (const [text, color] of notes) {
    if (y > 478) break;
    y = paragraph(ctx, text, 400, y, 660, { size: 20, align: 'center', color, maxLines: 1 });
  }

  if (!recap.over && recap.timer > OVERLAY.RECAP_INPUT_LOCKOUT) {
    const canRetire = !recap.retired && recap.hasHero;
    continueButton(ctx, hits, canRetire ? 420 : 270, 504, hits.touch ? 'CONTINUE' : 'CONTINUE (SPACE)');
    if (canRetire) {
      button(ctx, hits, 120, 504, 260, 56, hits.touch ? 'HOLD TO RETIRE' : 'HOLD R: RETIRE', {
        kind: 'hold',
        code: 'KeyR',
      });
      const frac = recap.retireHold / PROGRESSION.RETIRE_HOLD_SECONDS;
      if (frac > 0) bar(ctx, 120, 562, 260, 8, frac, PALETTE.blood);
    }
  }
  ctx.restore();
}
