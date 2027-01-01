// The upright phone's chrome. The readouts have a band of their own above the
// world, so nothing they say ever covers a hero or a boss, and the action slots
// run across its foot at thumb size.

import { CLASSES } from '../data/classes';
import { COMBAT, PALETTE, PICKUPS, PLAYER, PotionBuff } from '../data/constants';
import { RELICS } from '../data/relics';
import { bar, frame, label, measure, wrap, font } from '../ui/draw';
import type { UiHits } from '../ui/hits';
import { drawIcon } from '../ui/icons';
import { BUFF_COLORS, HudState, plate, slotList } from './HudRenderer';
import { somethingUnder } from './sightlines';
import { SLOTS } from './view';

/** 11 CSS px on the narrowest phone, which shows these 800 units at 320. */
export const TALL_TEXT = 28;

const SLOT = { w: 110, gap: 4, left: 3, covered: 0.35 } as const;

/** Hit points, the hero's ledger and, when nothing else needs it, the finds. */
export function renderTallBand(ctx: CanvasRenderingContext2D, s: HudState, top: number, boss: boolean): void {
  ctx.fillStyle = '#0e0a07';
  ctx.fillRect(0, 0, 800, top);
  ctx.fillStyle = PALETTE.hudBorder;
  ctx.fillRect(0, top - 2, 800, 2);

  const bloodied = s.hp > 0 && s.hp <= s.maxHp * PLAYER.LOW_HP_FRAC;
  const beat = bloodied && !s.steady ? 0.65 + 0.35 * Math.sin(s.gameTime * 6) : 1;
  ctx.globalAlpha = beat;
  drawIcon(ctx, 'heart', 28, 24, bloodied ? 34 : 30, bloodied ? '#ff3344' : PALETTE.heart);
  ctx.globalAlpha = 1;
  bar(ctx, 54, 12, 356, 24, s.hp / s.maxHp, bloodied ? PALETTE.blood : PALETTE.heart);
  label(ctx, `${s.hp}/${s.maxHp}`, 574, 34, {
    size: 30,
    bold: true,
    align: 'right',
    color: bloodied ? '#ff8a8a' : PALETTE.textWarm,
  });

  if (s.heroLevel !== null) {
    label(ctx, `LV ${s.heroLevel}`, 14, 70, { size: TALL_TEXT, bold: true });
    const color = s.classId ? CLASSES[s.classId].color : PALETTE.emberBright;
    bar(ctx, 116, 52, 294, 18, s.heroXpFrac, color);
  }
  label(ctx, s.inTown ? 'LASTLIGHT' : `FLOOR ${s.floor}`, 574, 70, {
    size: TALL_TEXT,
    align: 'right',
    color: PALETTE.textDim,
  });

  drawIcon(ctx, 'coin', 28, 96, 28, PALETTE.gold);
  label(ctx, `${s.goldBalance}`, 48, 106, { size: TALL_TEXT, bold: true, color: PALETTE.gold });
  drawIcon(ctx, 'dagger', 174, 96, 30, PALETTE.dagger);
  label(ctx, `${s.daggers}`, 194, 106, { size: TALL_TEXT, bold: true, color: PALETTE.dagger });
  drawIcon(ctx, 'key', 268, 96, 30, PALETTE.keyGold);
  label(ctx, `${s.keys}`, 288, 106, { size: TALL_TEXT, bold: true, color: PALETTE.keyGold });
  label(ctx, `${s.score}`, 574, 106, { size: TALL_TEXT, bold: true, align: 'right' });

  // A boss's bar takes the last row, and the finds move under the band.
  statusRow(ctx, s, boss ? top + 6 : top - 34);
}

/** Buffs, the relic tally and the combo, along one line. */
function statusRow(ctx: CanvasRenderingContext2D, s: HudState, y: number): void {
  let x = 14;
  for (const [buff, remaining] of s.buffs) {
    const color = BUFF_COLORS[buff as PotionBuff];
    const name = buff.toUpperCase();
    ctx.font = font(TALL_TEXT);
    const wide = Math.max(130, measure(ctx, name, TALL_TEXT));
    plate(ctx, s.world, x - 6, y - 4, wide + 12, 38);
    label(ctx, name, x, y + 22, { size: TALL_TEXT, color });
    ctx.fillStyle = color;
    ctx.fillRect(x, y + 26, 130 * Math.max(0, Math.min(1, remaining / PICKUPS.POTION_DURATION)), 4);
    x += Math.max(150, wide + 20);
  }
  const end = s.combo > 1 ? 630 : 790;
  const relics: Array<{ icon: string; color: string; count: number }> = [];
  for (const [id, count] of s.relics) {
    const known = count - s.veiledRelics.filter(v => v === id).length;
    if (known > 0) relics.push({ icon: RELICS[id].icon, color: RELICS[id].color, count: known });
  }
  for (let i = 0; i < s.veiledRelics.length; i++) relics.push({ icon: '?', color: '#a594c4', count: 1 });
  for (const relic of relics) {
    const width = relic.count > 1 ? 66 : 38;
    if (x + width > end) break;
    if (relic.icon === '?') label(ctx, '?', x + 14, y + 24, { size: TALL_TEXT, bold: true, align: 'center', color: relic.color });
    else drawIcon(ctx, relic.icon, x + 14, y + 14, 28, relic.color);
    if (relic.count > 1) label(ctx, `${relic.count}`, x + 30, y + 24, { size: TALL_TEXT, bold: true });
    x += width;
  }
  if (s.combo > 1) {
    const hot = s.combo >= COMBAT.MAX_COMBO && (s.steady || Math.floor(s.gameTime * 4) % 2 === 0);
    ctx.font = font(TALL_TEXT, true);
    const wide = Math.max(144, measure(ctx, `x${s.combo} COMBO`, TALL_TEXT));
    plate(ctx, s.world, 788 - wide - 6, y - 4, wide + 12, 38);
    label(ctx, `x${s.combo} COMBO`, 788, y + 22, {
      size: TALL_TEXT,
      bold: true,
      align: 'right',
      color: hot ? '#fff6e8' : PALETTE.emberBright,
    });
    ctx.fillStyle = PALETTE.ember;
    ctx.fillRect(644, y + 26, 144 * Math.max(0, s.comboTimer / COMBAT.COMBO_WINDOW), 4);
  }
}

/** The things the hero can do, each with its cooldown, each a thumb wide. */
export function renderTallSlots(ctx: CanvasRenderingContext2D, hits: UiHits, s: HudState): void {
  const slots = slotList(s);
  const y = hits.height - SLOTS;
  const wide = slots.length * (SLOT.w + SLOT.gap);
  const covered = somethingUnder(s.world, SLOT.left, y, wide, SLOTS);
  ctx.globalAlpha = covered ? SLOT.covered : 1;
  let x = SLOT.left;
  for (const slot of slots) {
    ctx.fillStyle = 'rgba(10, 7, 5, 0.84)';
    ctx.fillRect(x, y + 2, SLOT.w, SLOTS - 4);
    const cooling = Math.max(0, Math.min(1, slot.frac));
    drawIcon(ctx, slot.icon, x + SLOT.w / 2, y + SLOTS / 2, 60, slot.color);
    if (cooling > 0) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.66)';
      ctx.fillRect(x, y + 2, SLOT.w, (SLOTS - 4) * cooling);
      ctx.fillStyle = slot.color;
      ctx.fillRect(x, y + (SLOTS - 4) * cooling - 1, SLOT.w, 4);
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = cooling > 0 ? '#4d4238' : slot.color;
    ctx.strokeRect(x + 2, y + 4, SLOT.w - 4, SLOTS - 8);
    ctx.lineWidth = 1;
    if (slot.badge) label(ctx, slot.badge, x + SLOT.w - 10, y + 34, { size: TALL_TEXT, bold: true, align: 'right' });
    hits.add(x, y, SLOT.w, SLOTS, { kind: 'key', code: slot.code });
    x += SLOT.w + SLOT.gap;
  }
  ctx.globalAlpha = 1;
}

/** Name and health on one line of the band, well clear of the fight. */
export function renderTallBossBar(
  ctx: CanvasRenderingContext2D,
  top: number,
  name: string,
  hp: number,
  maxHp: number,
  enraged: boolean,
  flash: number,
): void {
  const y = top - 34;
  ctx.font = font(TALL_TEXT, true);
  const width = measure(ctx, name, TALL_TEXT);
  label(ctx, name, 14, y + 24, { size: TALL_TEXT, bold: true, color: enraged ? '#ff7a6a' : PALETTE.textWarm });
  const x = Math.min(560, 30 + width);
  bar(ctx, x, y + 5, 788 - x, 22, hp / maxHp, flash > 0 ? '#fff2e4' : enraged ? '#e0362f' : PALETTE.ember);
}

/** A walk-up prompt over the slots; the whole plate answers a thumb. */
export function renderTallPrompt(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  message: string,
  border: string,
  color: string,
): void {
  ctx.font = font(TALL_TEXT, true);
  const lines = wrap(ctx, message, 720, TALL_TEXT, true, 3);
  const w = Math.max(360, Math.max(...lines.map(l => measure(ctx, l, TALL_TEXT))) + 56);
  const h = Math.max(112, 30 + lines.length * 36);
  const x = 400 - w / 2;
  const y = hits.height - SLOTS - 8 - h;
  frame(ctx, x, y, w, h, border, 'rgba(10, 7, 5, 0.9)');
  const first = y + h / 2 + 10 - (lines.length - 1) * 18;
  lines.forEach((line, i) =>
    label(ctx, line, 400, first + i * 36, { size: TALL_TEXT, bold: true, align: 'center', color }),
  );
  hits.add(x, y, w, h, { kind: 'key', code: 'KeyE' });
}
